package com.mufid.loca

import org.json.JSONArray
import org.json.JSONObject

/** Normalizes raw Cactus structured output (Needle / Mirage envelopes) into Loca transaction drafts. */
object LocaExtract {
    private val CATS = LocaDb.CATEGORY_NAMES

    private fun argsOf(v: Any?): JSONObject? = when (v) {
        is JSONObject -> v
        is String -> try {
            JSONObject(v)
        } catch (_: Throwable) {
            null
        }
        else -> null
    }

    private fun toAmount(v: Any?): Double? {
        when (v) {
            is Number -> return v.toDouble()
            is String -> {
                val digits = v.replace(Regex("[^0-9]"), "")
                if (digits.isNotEmpty()) return digits.toDoubleOrNull()
            }
        }
        return null
    }

    private fun normKind(s: String): String {
        val t = s.trim().lowercase()
        return if (t == "income" || t == "pemasukan" || t == "masuk") "income" else "expense"
    }

    private fun normCategory(s: String): String {
        val t = s.trim().lowercase()
        return CATS.firstOrNull { it.lowercase() == t } ?: LocaDb.DEFAULT_CATEGORY
    }

    /** Parse a Needle envelope. Returns null when the model refused (no function call) or invalid. */
    fun needleToDraft(raw: String): JSONObject? {
        val env = try {
            JSONObject(raw)
        } catch (_: Throwable) {
            return null
        }
        val calls: JSONArray = env.optJSONArray("function_calls") ?: return null
        if (calls.length() == 0) return null
        val call = calls.optJSONObject(0) ?: return null
        val args = argsOf(call.opt("arguments")) ?: return null
        val amount = toAmount(args.opt("amount")) ?: return null
        if (amount <= 0.0) return null
        val date = args.optString("date", "").trim()
        val draft = JSONObject()
        draft.put("kind", normKind(args.optString("kind", "expense")))
        draft.put("amount", amount)
        draft.put("merchant", args.optString("merchant", "").trim())
        draft.put("category", normCategory(args.optString("category", LocaDb.DEFAULT_CATEGORY)))
        draft.put("date", if (Regex("^\\d{4}-\\d{2}-\\d{2}$").matches(date)) date else LocaDb.today())
        draft.put("note", args.optString("note", "").trim())
        draft.put("confidence", env.optDouble("confidence", 0.0))
        return draft
    }

    /** Unwrap a Mirage form value that may be a plain value or an object with a value field. */
    private fun unwrap(v: Any?): Any? {
        if (v is JSONObject) {
            for (k in listOf("value", "choice", "selected", "label", "text", "result")) {
                if (v.has(k)) return v.opt(k)
            }
        }
        return v
    }

    private fun formField(root: JSONObject, key: String): Any? {
        val form = root.optJSONObject("form")
        if (form != null && form.has(key)) return unwrap(form.opt(key))
        if (root.has(key)) return unwrap(root.opt(key))
        return null
    }

    /** Parse a Mirage describe envelope (with receipt form options). */
    fun mirageToDraft(raw: String): JSONObject? {
        val root = try {
            JSONObject(raw)
        } catch (_: Throwable) {
            return null
        }
        val isReceipt = formField(root, "is_receipt")?.toString()?.trim()?.lowercase()
        if (isReceipt != null && isReceipt == "bukan") return null
        val amount = toAmount(formField(root, "amount"))
        val merchant = formField(root, "merchant")?.toString()?.trim() ?: ""
        val category = normCategory(formField(root, "category")?.toString() ?: LocaDb.DEFAULT_CATEGORY)
        val kind = normKind(formField(root, "kind")?.toString() ?: "expense")
        // Mirage sometimes leaves string fields empty; fall back to OCR text lines when present.
        var finalAmount = amount
        var finalMerchant = merchant
        if ((finalAmount == null || finalAmount <= 0.0) || finalMerchant.isEmpty()) {
            val ocr = root.optJSONArray("text")
            if (ocr != null) {
                val lines = ArrayList<String>()
                for (i in 0 until ocr.length()) {
                    val item = ocr.optJSONObject(i) ?: continue
                    val t = item.optString("text", item.optString("content", "")).trim()
                    if (t.isNotEmpty()) lines.add(t)
                }
                if (finalMerchant.isEmpty()) finalMerchant = lines.firstOrNull() ?: ""
                if (finalAmount == null || finalAmount <= 0.0) {
                    for (line in lines) {
                        val m = Regex("(?:rp\\.?\\s*|idr\\s*)?(\\d[\\d.,]{2,})", RegexOption.IGNORE_CASE).find(line)
                        if (m != null) {
                            finalAmount = toAmount(m.groupValues[1])
                            if (finalAmount != null && finalAmount > 0.0) break
                        }
                    }
                }
            }
        }
        if (finalAmount == null || finalAmount <= 0.0) return null
        val draft = JSONObject()
        draft.put("kind", kind)
        draft.put("amount", finalAmount)
        draft.put("merchant", finalMerchant)
        draft.put("category", category)
        draft.put("date", LocaDb.today())
        draft.put("note", "")
        draft.put("confidence", root.optDouble("confidence", 0.0))
        return draft
    }

    /** Parse a Whistle transcribe envelope: {"text","language","ttft_ms","decode_tps"} */
    fun whistleText(raw: String): String {
        return try {
            JSONObject(raw).optString("text", "").trim()
        } catch (_: Throwable) {
            ""
        }
    }
}
