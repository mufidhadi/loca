package com.mufid.loca

import android.app.Notification
import android.content.Context
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import org.json.JSONObject
import java.util.concurrent.Executors

/**
 * Background listener: reads notification content and turns it into a structured transaction
 * with the on-device Needle model, then inserts it into the local SQLite database.
 */
class LocaNotificationListenerService : NotificationListenerService() {

    override fun onNotificationPosted(sbn: StatusBarNotification) {
        if (sbn.packageName == packageName) return
        val n = sbn.notification ?: return
        val extras = n.extras ?: return
        val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString()?.trim() ?: ""
        val text = extras.getCharSequence(Notification.EXTRA_TEXT)?.toString()?.trim() ?: ""
        val big = extras.getCharSequence(Notification.EXTRA_BIG_TEXT)?.toString()?.trim() ?: ""
        val sub = extras.getCharSequence(Notification.EXTRA_SUB_TEXT)?.toString()?.trim() ?: ""
        val body = listOf(text, big, sub).filter { it.isNotBlank() }.distinct().joinToString("\n")
        val content = listOf(title, text, big, sub).filter { it.isNotBlank() }.distinct().joinToString("\n")
        if (content.isBlank()) return
        val app = applicationContext
        val pkg = sbn.packageName
        executor.execute { handleNotification(app, pkg, title, content, body.ifBlank { title }) }
    }

    override fun onNotificationRemoved(sbn: StatusBarNotification) {}

    companion object {
        private val executor = Executors.newSingleThreadExecutor()
        private val recent = ArrayDeque<String>()
        private val lock = Any()
        private val commitLock = Any()

        /**
         * Process one notification text through Needle and insert a transaction if the model
         * returned a function call. Returns the structured result (for simulateNotification tests).
         */
        fun handleNotification(ctx: Context, pkg: String, title: String, content: String, body: String = content): JSONObject {
            val db = LocaDb.get(ctx)
            val result = JSONObject()
            val key = (pkg + "|" + content).hashCode().toString()
            synchronized(lock) {
                val windowBucket = System.currentTimeMillis() / 45000L
                val bucketKey = "$key|$windowBucket"
                if (recent.contains(bucketKey)) {
                    result.put("status", "duplicate")
                    return result
                }
                recent.addLast(bucketKey)
                if (recent.size > 40) recent.removeFirst()
            }

            if (!LocaModels.isDownloaded(ctx, "needle")) {
                db.logNotification(pkg, title, content, "no_model", null, "")
                result.put("status", "no_model")
                return result
            }

            val analysisText = body.ifBlank { content }
            // Cheap deterministic filter before inference: skip promos, OTPs and chat without money.
            if (!LocaExtract.looksLikeTransaction(analysisText)) {
                db.logNotification(pkg, title, content, "ignored", null, "")
                result.put("status", "ignored")
                return result
            }
            // Normalize "Rp 25.000" -> "Rp 25000" so Needle grounds the amount correctly.
            val modelText = LocaExtract.normalizeMoneyText(analysisText)
            val resStr = CactusEngine.needleExtract(ctx, modelText)
            result.put("engine", resStr)
            val res = try {
                JSONObject(resStr)
            } catch (_: Throwable) {
                JSONObject().put("ok", false).put("error", "bad_engine_result")
            }
            if (!res.optBoolean("ok", false)) {
                db.logNotification(pkg, title, content, "error", null, "")
                result.put("status", "error")
                result.put("error", res.optString("error", ""))
                return result
            }
            val raw = res.optString("raw", "")
            val draft = LocaExtract.needleToDraft(raw, analysisText)
            if (draft == null) {
                db.logNotification(pkg, title, content, "skipped", null, raw)
                result.put("status", "skipped")
                return result
            }
            val amount = draft.getDouble("amount")
            val kind = draft.getString("kind")
            val date = draft.getString("date")
            val merchant = draft.optString("merchant", "")
            val confidence = draft.optDouble("confidence", 0.0)
            val prefs = LocaSettings.approval(ctx)
            val belowThreshold = confidence < prefs.threshold
            result.put("confidence", confidence)
            result.put("threshold", prefs.threshold)
            val status = if (belowThreshold) "pending" else "approved"
            val logStatus = if (belowThreshold) "needs_approval" else "processed"
            val now = System.currentTimeMillis()
            synchronized(commitLock) {
                // Cross-notification dedupe (e.g. Tokopedia + GoPay reporting the same payment):
                // same amount/kind/date within a time window, matched by merchant or text mention.
                val duplicateOf = db.findDuplicateNotification(amount, kind, date, merchant, analysisText, now)
                if (duplicateOf != null) {
                    db.logNotification(pkg, title, content, "duplicate_transaction", duplicateOf, raw)
                    result.put("status", "duplicate")
                    result.put("duplicateOf", duplicateOf)
                    result.put("needsApproval", belowThreshold)
                    return result
                }
                if (belowThreshold && !prefs.allowBelowThreshold) {
                    // Below threshold and the user disabled "Need approval" capture: reject the input.
                    db.logNotification(pkg, title, content, "low_confidence", null, raw)
                    result.put("status", "low_confidence")
                    return result
                }
                try {
                    val tx = JSONObject()
                        .put("amount", amount)
                        .put("kind", kind)
                        .put("categoryName", draft.getString("category"))
                        .put("merchant", merchant)
                        .put("note", draft.optString("note", "").ifBlank { title })
                        .put("date", date)
                        .put("source", "notification")
                        .put("rawJson", raw)
                        .put("status", status)
                        .put("confidence", confidence)
                    val id = db.addTransaction(tx)
                    db.logNotification(pkg, title, content, logStatus, id, raw)
                    result.put("status", logStatus)
                    result.put("needsApproval", belowThreshold)
                    result.put("transactionId", id)
                    result.put("draft", draft)
                    LocaEvents.emit("locaTransactionsChanged", if (belowThreshold) "notification_pending" else "notification")
                } catch (t: Throwable) {
                    db.logNotification(pkg, title, content, "error", null, raw)
                    result.put("status", "error")
                    result.put("error", t.message ?: "insert_failed")
                }
            }
            return result
        }
    }
}
