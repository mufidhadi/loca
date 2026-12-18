package com.mufid.loca

import org.json.JSONObject
import kotlin.math.abs

/** Normalizes raw Cactus structured output (Needle / Mirage / Whistle envelopes) into Loca transaction drafts. */
object LocaExtract {
    private val CATS = LocaDb.CATEGORY_NAMES

    private val MONEY_RE = Regex("(?i)(?:\\brp\\.?|\\bidr)\\s*\\d|\\b\\d{1,3}(?:[.,]\\d{3})+\\b")
    private val FIN_HINT_RE = Regex("(?i)\\b(bayar|membayar|pembayaran|beli|membeli|pembelian|belanja|transfer|terima|diterima|menerima|gaji|refund|tagihan|top\\s*up|topup|tarik|penarikan|debit|kredit|mutasi|transaksi|pesanan|order|total|keluar|masuk|biaya|denda|iuran|langganan|potong|terpotong|saldo)\\b")
    private val OTP_RE = Regex("(?i)\\botp\\b|kode verifikasi|verification code|jangan (?:pernah )?bagikan|kode rahasia")
    private val PROMO_RE = Regex("(?i)\\b(promo|diskon|voucher|kupon|gratis ongkir|undian|hadiah|poin)\\b")
    private val DONE_RE = Regex("(?i)berhasil|selesai|sukses|terbayar|telah dibayar|telah membayar|tercatat|terkirim|masuk|diterima|menerima")

    // Note: bare "terima" is intentionally absent so "Terima kasih" never marks a payment as income.
    private val INCOME_RE = Regex("(?i)\\b(menerima|diterima|penerimaan|pemasukan|gaji|payroll|refund|pengembalian dana|cashback|bonus|thr|tunjangan|dividen|komisi|transfer masuk|dana masuk|uang masuk|masuk ke rekening)\\b")
    private val WEAK_INCOME_RE = Regex("(?i)\\bmasuk\\b")
    private val EXPENSE_RE = Regex("(?i)\\b(membayar|pembayaran|bayar|terbayar|dibayar|membeli|pembelian|beli|belanja|pengeluaran|transfer ke|kirim|mengirim|tarik|penarikan|top up|topup|pulsa|tagihan|langganan|order|pesanan|potong|terpotong|dipotong|debit|keluar)\\b")

    private val CATEGORY_HINTS: List<Pair<String, Regex>> = listOf(
        "Makanan" to Regex("(?i)\\b(kopi|coffee|cafe|kafe|resto|restoran|rumah makan|warung|makan|nasi|bakso|mie|ayam|sate|gofood|grabfood|shopeefood|starbucks|kenangan|janji jiwa|boba|donat|pizza|burger|minuman|es teh|kantin|breadtalk|mcd|kfc|hokben)\\b"),
        "Transportasi" to Regex("(?i)\\b(grab|gojek|goride|gocar|ojek|taksi|taxi|bluebird|bensin|pertamina|shell|tol|krl|mrt|lrt|transjakarta|bus|commuter|kereta|parkir|angkot)\\b"),
        "Belanja" to Regex("(?i)\\b(indomaret|alfamart|alfamidi|supermarket|hypermart|transmart|toko|shopee|tokopedia|lazada|blibli|mall|baju|sepatu|pakaian|elektronik|minimarket|familymart|lawson|circle k|ikea|uniqlo)\\b"),
        "Tagihan" to Regex("(?i)\\b(listrik|pln|pdam|internet|wifi|pulsa|paket data|telkom|telkomsel|indosat|by\\.u|bpjs|tagihan|cicilan|iuran|langganan|gas|air bersih)\\b"),
        "Hiburan" to Regex("(?i)\\b(bioskop|cinema|xxi|cgv|cinepolis|netflix|spotify|youtube|game|konser|tiket film|steam|playstation|karaoke)\\b"),
        "Kesehatan" to Regex("(?i)\\b(apotek|apotik|obat|dokter|rumah sakit|klinik|kimia farma|guardian|watsons|halodoc|vitamin|medis|kesehatan)\\b"),
        "Pendidikan" to Regex("(?i)\\b(sekolah|kuliah|kursus|buku|udemy|les|spp|kampus|universitas|pendidikan|tryout|bimbel)\\b"),
        "Gaji" to Regex("(?i)\\b(gaji|payroll|slip gaji|tunjangan|upah|honor)\\b"),
    )

    private val BAD_MERCHANTS = setOf(
        "", "kamu", "anda", "saya", "kami", "kamu membayar", "anda membayar", "kamu menerima", "anda menerima",
        "pembayaran", "pembelian", "transaksi", "transaksi berhasil", "berhasil", "notifikasi",
        "kamu baru", "kamu baru aja", "kamu baru saja", "kamu telah", "kamu sudah", "kamu berhasil",
        "anda baru", "anda baru aja", "anda baru saja", "anda telah", "anda sudah", "anda berhasil",
    )

    // ---------------- notification pre-filter & money normalization ----------------

    /**
     * True when a notification body looks like a real money transaction worth sending to Needle.
     * Filters out promos, OTPs and ordinary chat before spending inference time on them.
     */
    fun looksLikeTransaction(text: String): Boolean {
        val t = text.trim()
        if (t.isEmpty()) return false
        if (!MONEY_RE.containsMatchIn(t)) return false
        if (OTP_RE.containsMatchIn(t)) return false
        if (PROMO_RE.containsMatchIn(t) && !DONE_RE.containsMatchIn(t)) return false
        return FIN_HINT_RE.containsMatchIn(t)
    }

    /**
     * Rewrites Indonesian money formatting into plain digits so the small model does not drop or
     * alter the amount: "Rp 25.000" -> "Rp 25000", "Rp 1.250.000,00" -> "Rp 1250000".
     */
    fun normalizeMoneyText(text: String): String {
        val rp = Regex("(?i)\\b(rp\\.?|idr)\\s*([0-9][0-9.,]*)")
        var out = rp.replace(text) { m ->
            val prefix = m.groupValues[1]
            val digits = digitsOf(m.groupValues[2])
            "$prefix $digits"
        }
        out = Regex("\\b(\\d{1,3}(?:\\.\\d{3})+)\\b").replace(out) { it.groupValues[1].replace(".", "") }
        return out
    }

    private fun digitsOf(token: String): String {
        val t = token.trim().trimEnd('.', ',')
        val grouped = Regex("^(\\d{1,3}(?:[.,]\\d{3})+)(?:[.,]\\d{1,2})?$").matchEntire(t)
        return if (grouped != null) grouped.groupValues[1].replace(".", "").replace(",", "") else t.replace(".", "").replace(",", "")
    }

    private fun amountInText(amount: Double, text: String): Boolean {
        if (amount % 1.0 != 0.0) return false
        val want = amount.toLong().toString()
        for (m in Regex("\\d[\\d.,]*").findAll(text)) {
            if (digitsOf(m.value) == want) return true
        }
        return false
    }

    // ---------------- shared helpers ----------------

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

    private fun refineKind(text: String, modelKind: String): String {
        if (text.isBlank()) return modelKind
        val income = INCOME_RE.containsMatchIn(text)
        val weakIncome = WEAK_INCOME_RE.containsMatchIn(text)
        val expense = EXPENSE_RE.containsMatchIn(text)
        return when {
            expense && !income -> "expense"
            income && !expense -> "income"
            weakIncome && !expense -> "income"
            else -> modelKind
        }
    }

    private fun refineCategory(text: String, modelCategory: String): String {
        if (text.isNotBlank()) {
            for ((name, re) in CATEGORY_HINTS) {
                if (re.containsMatchIn(text)) return name
            }
        }
        return normCategory(modelCategory)
    }

    private val MERCHANT_KE_RE = Regex("(?i)\\b(?:ke|di)\\s+([A-Za-z][A-Za-z0-9'&.\\- ]{1,38}?)(?=\\s+(?:berhasil|sebesar|untuk|kategori|senilai|via|pada|tanggal|dengan|sejumlah|pake|pakai|lewat|menggunakan)\\b|[.,!\\n]|$)")
    private val MERCHANT_DARI_RE = Regex("(?i)\\bdari\\s+([A-Za-z][A-Za-z0-9'&.\\- ]{1,38}?)(?=\\s+(?:berhasil|sebesar|untuk|kategori|senilai|via|pada|tanggal|dengan|sejumlah|pake|pakai|lewat|menggunakan)\\b|[.,!\\n]|$)")

    private fun refineMerchant(text: String, modelMerchant: String): String {
        val m = modelMerchant.trim().trim('.', ',', ';', ':')
        if (m.lowercase() !in BAD_MERCHANTS) return m
        if (text.isBlank()) return ""
        val hit = MERCHANT_KE_RE.find(text) ?: MERCHANT_DARI_RE.find(text) ?: return ""
        return hit.groupValues[1].trim().trim('.', ',', ';', ':')
    }

    // ---------------- Needle ----------------

    private data class PickedCall(val call: JSONObject, val amount: Double, val fromFunctionCalls: Boolean)

    private fun hasMoneyDigits(text: String): Boolean =
        Regex("\\d{3,}").containsMatchIn(text) || Regex("(?i)\\b(?:rp|idr)\\s*\\d").containsMatchIn(text)

    private fun textMoneyValues(text: String): List<Double> {
        val out = ArrayList<Double>()
        for (m in Regex("\\d[\\d.,]*").findAll(text)) {
            val d = digitsOf(m.value)
            if (d.length >= 3) d.toDoubleOrNull()?.let { if (it >= 100.0) out.add(it) }
        }
        return out
    }

    /** Conservative repair when the model drops/adds trailing zeros (e.g. reads "Rp 750.000" as 7500). */
    private fun repairAmount(amount: Double, text: String): Double? {
        if (amount % 1.0 != 0.0 || amount <= 0.0) return null
        val values = textMoneyValues(text).distinct()
        for (factor in doubleArrayOf(10.0, 100.0, 1000.0, 0.1, 0.01)) {
            val cand = amount * factor
            if (cand < 100.0 || cand > 1_000_000_000_000.0 || cand % 1.0 != 0.0) continue
            if (values.count { it == cand } == 1) return cand
        }
        return null
    }

    /**
     * Pick a model call. Needle suppresses low-confidence calls into `suppressed_calls`.
     * When the source text carries digit amounts, accept only a call whose amount literally
     * appears in the text (or, conservatively, differs by a trailing zero) — this rescues
     * correct low-confidence calls even when the validator flagged a sibling hallucination and
     * rejects invented numbers. Without digit amounts (spoken "dua puluh lima ribu"), trust
     * the model's order.
     */
    private fun chooseCall(env: JSONObject, text: String): PickedCall? {
        val validation = env.optJSONObject("validation")
        if (validation?.optBoolean("negation", false) == true) return null
        val ordered = ArrayList<Pair<JSONObject, Boolean>>()
        val fc = env.optJSONArray("function_calls")
        if (fc != null) for (i in 0 until fc.length()) fc.optJSONObject(i)?.let { ordered.add(it to true) }
        val sup = env.optJSONArray("suppressed_calls")
        if (sup != null) for (i in 0 until sup.length()) sup.optJSONObject(i)?.let { ordered.add(it to false) }
        if (ordered.isEmpty()) return null
        if (text.isBlank() || !hasMoneyDigits(text)) {
            for ((c, fromFc) in ordered) {
                val args = argsOf(c.opt("arguments")) ?: continue
                val amt = toAmount(args.opt("amount")) ?: continue
                if (amt <= 0.0) continue
                return PickedCall(c, amt, fromFc)
            }
            return null
        }
        // Pass 1: exact grounding — the amount literally appears in the source text.
        for ((c, fromFc) in ordered) {
            val args = argsOf(c.opt("arguments")) ?: continue
            val amt = toAmount(args.opt("amount")) ?: continue
            if (amt <= 0.0) continue
            if (amountInText(amt, text)) return PickedCall(c, amt, fromFc)
        }
        // Pass 2: conservative trailing-zero repair.
        for ((c, fromFc) in ordered) {
            val args = argsOf(c.opt("arguments")) ?: continue
            val amt = toAmount(args.opt("amount")) ?: continue
            val fixed = repairAmount(amt, text) ?: continue
            return PickedCall(c, fixed, fromFc)
        }
        return null
    }

    /**
     * App-level confidence score (0..1) for a Needle draft. Cactus's raw call confidence is tiny
     * (suppressed calls sit around 0.001-0.15), so Loca combines it with deterministic evidence:
     *   financial keyword +0.20, grounded/spoken amount +0.25, direction keyword +0.20,
     *   model confidence (x2, max 0.20), normal function call +0.10, agreeing kind +0.05.
     */
    private fun needleConfidence(
        text: String,
        grounded: Boolean,
        direction: Boolean,
        rawConfidence: Double,
        fromFunctionCall: Boolean,
        kindAgrees: Boolean,
    ): Double {
        var s = 0.0
        if (text.isNotBlank() && FIN_HINT_RE.containsMatchIn(text) && !OTP_RE.containsMatchIn(text)) s += 0.20
        if (grounded) s += 0.25
        if (direction) s += 0.20
        s += (rawConfidence.coerceIn(0.0, 1.0) * 2.0).coerceAtMost(0.20)
        if (fromFunctionCall) s += 0.10
        if (kindAgrees) s += 0.05
        return s.coerceIn(0.0, 1.0)
    }

    /**
     * Parse an Indonesian spoken amount such as "dua puluh lima ribu" -> 25000.
     * Returns the largest phrase with a scale word (ribu/ratus/juta) that is >= 1000.
     */
    fun parseSpokenAmount(text: String): Long? {
        val units = mapOf(
            "satu" to 1L, "dua" to 2L, "tiga" to 3L, "empat" to 4L, "lima" to 5L,
            "enam" to 6L, "tujuh" to 7L, "delapan" to 8L, "sembilan" to 9L,
        )
        val tokens = text.lowercase().split(Regex("[^a-z]+")).filter { it.isNotEmpty() }
        var best: Long? = null
        var total = 0L
        var group = 0L
        var last = 0L
        var hasScale = false
        fun flush() {
            val v = total + group + last
            if (hasScale && v >= 1000L && (best == null || v > best!!)) best = v
            total = 0L; group = 0L; last = 0L; hasScale = false
        }
        for (w in tokens) {
            when {
                units.containsKey(w) -> last = units[w] ?: 0L
                w == "sepuluh" -> { group += 10L; last = 0L }
                w == "sebelas" -> { group += 11L; last = 0L }
                w == "belas" -> { group += 10L + last; last = 0L }
                w == "puluh" -> { group += (if (last == 0L) 1L else last) * 10L; last = 0L }
                w == "seratus" -> { group += 100L; last = 0L }
                w == "ratus" -> { group += (if (last == 0L) 1L else last) * 100L; last = 0L; hasScale = true }
                w == "seribu" -> { total += 1000L; hasScale = true }
                w == "ribu" || w == "rb" -> { total += (if (group + last == 0L) 1L else group + last) * 1000L; group = 0L; last = 0L; hasScale = true }
                w == "sejuta" -> { total += 1_000_000L; hasScale = true }
                w == "juta" -> { total += (if (group + last == 0L) 1L else group + last) * 1_000_000L; group = 0L; last = 0L; hasScale = true }
                w == "miliar" || w == "milyar" -> { total += (if (group + last == 0L) 1L else group + last) * 1_000_000_000L; group = 0L; last = 0L; hasScale = true }
                else -> flush()
            }
        }
        flush()
        return best
    }

    /** Parse a Needle envelope. Returns null when the model refused (no valid call) or invalid. */
    fun needleToDraft(raw: String, text: String = ""): JSONObject? {
        val env = try {
            JSONObject(raw)
        } catch (_: Throwable) {
            return null
        }
        val picked = chooseCall(env, text) ?: return null
        val args = argsOf(picked.call.opt("arguments")) ?: return null
        var amount = picked.amount
        if (amount <= 0.0 || amount > 1_000_000_000_000.0) return null
        // Spoken input ("dua puluh lima ribu") has no digits for Needle to anchor on, so the tiny
        // model often mis-converts it (e.g. 50). Parse the Indonesian words deterministically.
        var grounded = text.isBlank() || hasMoneyDigits(text)
        if (text.isNotBlank() && !hasMoneyDigits(text)) {
            grounded = false
            val spoken = parseSpokenAmount(text)
            if (spoken != null && spoken >= 1000L && spoken <= 1_000_000_000_000L) {
                amount = spoken.toDouble()
                grounded = true
            }
        }
        val date = args.optString("date", "").trim()
        val modelKind = normKind(args.optString("kind", "expense"))
        val modelCategory = args.optString("category", LocaDb.DEFAULT_CATEGORY)
        val modelMerchant = args.optString("merchant", "").trim()
        val kind = refineKind(text, modelKind)
        val category = refineCategory(text, modelCategory)
        val merchant = refineMerchant(text, modelMerchant)
        val direction = text.isNotBlank() && (INCOME_RE.containsMatchIn(text) || EXPENSE_RE.containsMatchIn(text))
        val score = needleConfidence(
            text = text,
            grounded = grounded,
            direction = direction,
            rawConfidence = env.optDouble("confidence", 0.0),
            fromFunctionCall = picked.fromFunctionCalls,
            kindAgrees = kind == modelKind,
        )
        val draft = JSONObject()
        draft.put("kind", kind)
        draft.put("amount", amount)
        draft.put("merchant", merchant)
        draft.put("category", category)
        draft.put("date", if (Regex("^\\d{4}-\\d{2}-\\d{2}$").matches(date)) date else LocaDb.today())
        draft.put("note", args.optString("note", "").trim())
        draft.put("confidence", score)
        return draft
    }

    // ---------------- Mirage ----------------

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

    private data class OcrLine(val text: String, val x: Double, val y: Double)

    private fun extractOcrLines(root: JSONObject): List<OcrLine> {
        val out = ArrayList<OcrLine>()
        val arr = root.optJSONArray("text") ?: root.optJSONArray("lines") ?: return out
        for (i in 0 until arr.length()) {
            val item = arr.optJSONObject(i) ?: continue
            val raw = item.optString("string", "")
                .ifEmpty { item.optString("text", "") }
                .ifEmpty { item.optString("content", "") }
                .trim()
            if (raw.isEmpty()) continue
            val bbox = item.optJSONArray("bbox")
            val x = bbox?.optDouble(0, 0.0) ?: 0.0
            val y = bbox?.optDouble(1, (i * 1000).toDouble()) ?: (i * 1000).toDouble()
            out.add(OcrLine(raw, x, y))
        }
        return out
    }

    /** Cluster OCR fragments into visual rows (sorted top→bottom, left→right within a row). */
    private fun ocrRows(lines: List<OcrLine>): List<String> {
        if (lines.isEmpty()) return emptyList()
        val sorted = lines.sortedWith(compareBy({ it.y }, { it.x }))
        val rows = ArrayList<MutableList<OcrLine>>()
        for (ln in sorted) {
            val last = rows.lastOrNull()
            if (last != null) {
                val avgY = last.map { it.y }.average()
                if (abs(ln.y - avgY) <= 16.0) {
                    last.add(ln)
                    continue
                }
            }
            rows.add(mutableListOf(ln))
        }
        return rows.map { r -> r.sortedBy { it.x }.joinToString(" ") { it.text } }
    }

    private val NUMBER_TOKEN_RE = Regex("(?i)(?:rp\\.?|idr)\\s*\\d[\\d.,]*|(?<![A-Za-z0-9])\\d[\\d.,]*")
    private val TOTAL_EXCLUDE_RE = Regex("(?i)\\b(sub\\s*total|subtotal|diskon|discount|hemat|ppn|pajak|tax|kembalian|kembali|tunai|cash|qris|debit|kredit|npwp|tanggal|tgl|struk|telp|phone)\\b")
    private val MERCHANT_SKIP_RE = Regex("(?i)\\b(npwp|no\\.?\\s*struk|struk|nota|invoice|receipt|tanggal|tgl|kasir|jam|waktu|telp|phone|jl\\.?|jalan|alamat|website|www|http|instagram|order|pesanan|meja|table|shift|pos|cabang|kode|ref)\\b")
    private val NUMBER_ONLY_RE = Regex("^[\\d\\s.,:/\\-+()#]+$")

    private fun numberTokens(row: String): List<MatchResult> = NUMBER_TOKEN_RE.findAll(row).toList()

    private fun parseIdr(token: String): Double? {
        var t = token.trim().replace(Regex("(?i)^(rp\\.?|idr)\\s*"), "").trim()
        if (t.isEmpty() || t.none { it.isDigit() }) return null
        t = t.trimEnd('.', ',', '-')
        val digits = digitsOf(t)
        return digits.toDoubleOrNull()
    }

    private fun lastNumber(row: String): Double? {
        for (m in numberTokens(row).reversed()) {
            val n = parseIdr(m.value) ?: continue
            if (n > 0.0) return n
        }
        return null
    }

    private fun extractReceiptAmount(rows: List<String>): Pair<Double, String>? {
        val priority = listOf(
            Regex("(?i)grand\\s*total"),
            Regex("(?i)total\\s*(bayar|belanja|harga|akhir)"),
            Regex("(?i)\\btotal\\b"),
            Regex("(?i)jumlah\\s*bayar"),
            Regex("(?i)\\bjumlah\\b"),
            Regex("(?i)nett?o?\\b"),
            Regex("(?i)\\bamount\\b"),
        )
        // Pass 1: explicit TOTAL label rows (value on the same row, or on the row right below).
        for (re in priority) {
            for (i in rows.indices) {
                val row = rows[i]
                if (!re.containsMatchIn(row)) continue
                if (TOTAL_EXCLUDE_RE.containsMatchIn(row)) continue
                var amt = lastNumber(row)
                var src = "total"
                if (amt == null && i + 1 < rows.size) {
                    amt = lastNumber(rows[i + 1])
                    src = "total-next"
                }
                if (amt != null && amt >= 100.0 && amt <= 1_000_000_000_000.0) return amt to src
            }
        }
        // Pass 2: largest plausible amount on non-metadata rows (receipts usually end with the largest number).
        var best: Double? = null
        for (row in rows) {
            if (TOTAL_EXCLUDE_RE.containsMatchIn(row)) continue
            if (MERCHANT_SKIP_RE.containsMatchIn(row)) continue
            for (m in numberTokens(row)) {
                val n = parseIdr(m.value) ?: continue
                if (n >= 500.0 && n <= 1_000_000_000_000.0 && (best == null || n > best!!)) best = n
            }
        }
        return best?.let { it to "largest" }
    }

    private fun extractMerchant(rows: List<String>): String {
        for (row in rows.take(8)) {
            val t = row.trim()
            if (t.length < 3 || t.length > 48) continue
            if (NUMBER_ONLY_RE.matches(t)) continue
            if (MERCHANT_SKIP_RE.containsMatchIn(t)) continue
            if (t.count { it.isLetter() } < 3) continue
            val letters = t.filter { it.isLetter() }
            if (letters.isNotEmpty() && letters == letters.uppercase() && t == t.uppercase()) {
                return t.lowercase().split(Regex("\\s+")).joinToString(" ") { w -> w.replaceFirstChar { c -> c.titlecase() } }
            }
            return t
        }
        return ""
    }

    /**
     * Parse a Mirage describe envelope. Loca asks Mirage for structured OCR text lines
     * (`sections: ["text"]`), then derives merchant, total amount, category and kind.
     */
    fun mirageToDraft(raw: String): JSONObject? {
        val root = try {
            JSONObject(raw)
        } catch (_: Throwable) {
            return null
        }
        val isReceipt = formField(root, "is_receipt")?.toString()?.trim()?.lowercase()
        val lines = extractOcrLines(root)
        val rows = ocrRows(lines)
        val fullText = rows.joinToString("\n")
        val formCategory = formField(root, "category")?.toString()?.trim().orEmpty()

        var amount: Double? = null
        var merchant = ""
        if (rows.isNotEmpty()) {
            val found = extractReceiptAmount(rows)
            if (found != null) amount = found.first
            merchant = extractMerchant(rows)
        }
        if (amount == null && isReceipt != "bukan") {
            // Fallback when Mirage (or a caller) supplied form fields directly instead of OCR text.
            amount = toAmount(formField(root, "amount"))
            if (merchant.isBlank()) merchant = formField(root, "merchant")?.toString()?.trim().orEmpty()
        }
        if (amount == null || amount <= 0.0 || amount > 1_000_000_000_000.0) return null

        var scoreSum = 0.0
        var scoreN = 0
        val arr = root.optJSONArray("text")
        if (arr != null) for (i in 0 until arr.length()) {
            val o = arr.optJSONObject(i) ?: continue
            if (o.has("score")) {
                scoreSum += o.optDouble("score", 0.0)
                scoreN++
            }
        }
        val draft = JSONObject()
        draft.put("kind", refineKind(fullText.ifBlank { merchant }, "expense"))
        draft.put("amount", amount)
        draft.put("merchant", merchant)
        draft.put("category", refineCategory(fullText, formCategory.ifEmpty { LocaDb.DEFAULT_CATEGORY }))
        draft.put("date", LocaDb.today())
        draft.put("note", "")
        draft.put("confidence", if (scoreN > 0) scoreSum / scoreN else 0.0)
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
