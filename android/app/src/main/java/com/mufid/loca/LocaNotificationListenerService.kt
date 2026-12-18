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
        val content = listOf(title, text, big, sub).filter { it.isNotBlank() }.distinct().joinToString("\n")
        if (content.isBlank()) return
        val app = applicationContext
        val pkg = sbn.packageName
        executor.execute { handleNotification(app, pkg, title, content) }
    }

    override fun onNotificationRemoved(sbn: StatusBarNotification) {}

    companion object {
        private val executor = Executors.newSingleThreadExecutor()
        private val recent = ArrayDeque<String>()
        private val lock = Any()

        /**
         * Process one notification text through Needle and insert a transaction if the model
         * returned a function call. Returns the structured result (for simulateNotification tests).
         */
        fun handleNotification(ctx: Context, pkg: String, title: String, content: String): JSONObject {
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

            val resStr = CactusEngine.needleExtract(ctx, content)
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
            val draft = LocaExtract.needleToDraft(raw)
            if (draft == null) {
                db.logNotification(pkg, title, content, "skipped", null, raw)
                result.put("status", "skipped")
                return result
            }
            try {
                val tx = JSONObject()
                    .put("amount", draft.getDouble("amount"))
                    .put("kind", draft.getString("kind"))
                    .put("categoryName", draft.getString("category"))
                    .put("merchant", draft.getString("merchant"))
                    .put("note", draft.optString("note", "").ifBlank { title })
                    .put("date", draft.getString("date"))
                    .put("source", "notification")
                    .put("rawJson", raw)
                val id = db.addTransaction(tx)
                db.logNotification(pkg, title, content, "processed", id, raw)
                result.put("status", "processed")
                result.put("transactionId", id)
                result.put("draft", draft)
                LocaEvents.emit("locaTransactionsChanged", "notification")
            } catch (t: Throwable) {
                db.logNotification(pkg, title, content, "error", null, raw)
                result.put("status", "error")
                result.put("error", t.message ?: "insert_failed")
            }
            return result
        }
    }
}
