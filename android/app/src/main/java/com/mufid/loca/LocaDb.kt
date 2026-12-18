package com.mufid.loca

import android.content.ContentValues
import android.content.Context
import android.database.Cursor
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper
import org.json.JSONArray
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/** Local-only SQLite database for Loca (transactions, categories, notification log). */
class LocaDb(ctx: Context) : SQLiteOpenHelper(ctx.applicationContext, "loca.db", null, 3) {

    companion object {
        const val DEFAULT_CATEGORY = "Lainnya"
        val CATEGORY_NAMES = listOf(
            "Makanan", "Transportasi", "Belanja", "Tagihan", "Hiburan",
            "Kesehatan", "Pendidikan", "Gaji", "Lainnya",
        )

        // Words too generic to identify a merchant when comparing notifications.
        private val DEDUP_GENERIC_WORDS = setOf(
            "transaksi", "pembayaran", "pembelian", "belanja", "berhasil", "sukses", "notifikasi",
            "kamu", "anda", "dengan", "untuk", "dari", "pada", "dalam", "via", "online", "store",
            "toko", "shop", "indonesia", "tbk", "merchant", "penerima", "pengeluaran", "pemasukan",
            "qris", "debit", "kredit", "kartu", "card", "rupiah", "jumlah", "total", "bayar",
            "membayar", "beli", "membeli", "order", "pesanan", "saldo", "dompet", "digital",
            "aplikasi", "terima", "kasih", "telah", "sudah", "sebesar", "harga", "biaya", "baru",
            "kode", "referensi", "nomor",
        )

        fun today(): String = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date())

        @Volatile
        private var instance: LocaDb? = null

        fun get(ctx: Context): LocaDb = instance ?: synchronized(this) {
            instance ?: LocaDb(ctx.applicationContext).also { instance = it }
        }
    }

    override fun onCreate(db: SQLiteDatabase) {
        db.execSQL(
            """CREATE TABLE categories (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL UNIQUE,
                icon TEXT NOT NULL DEFAULT '📦',
                color TEXT NOT NULL DEFAULT '#6B7280',
                created_at INTEGER NOT NULL
            )""",
        )
        db.execSQL(
            """CREATE TABLE transactions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                amount REAL NOT NULL,
                kind TEXT NOT NULL,
                category_id INTEGER,
                merchant TEXT NOT NULL DEFAULT '',
                note TEXT NOT NULL DEFAULT '',
                date TEXT NOT NULL,
                source TEXT NOT NULL DEFAULT 'manual',
                raw_json TEXT NOT NULL DEFAULT '',
                status TEXT NOT NULL DEFAULT 'approved',
                confidence REAL NOT NULL DEFAULT 1.0,
                created_at INTEGER NOT NULL,
                updated_at INTEGER NOT NULL
            )""",
        )
        db.execSQL(
            """CREATE TABLE notification_log (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                package_name TEXT NOT NULL,
                title TEXT NOT NULL DEFAULT '',
                content TEXT NOT NULL,
                received_at INTEGER NOT NULL,
                status TEXT NOT NULL,
                transaction_id INTEGER,
                raw_json TEXT NOT NULL DEFAULT ''
            )""",
        )
        seedCategories(db)
    }

    override fun onUpgrade(db: SQLiteDatabase, oldVersion: Int, newVersion: Int) {
        if (oldVersion < 2) {
            // v1 stored emoji icons; v2 stores Lucide icon keys (kebab-case names).
            val icons = mapOf(
                "Makanan" to "utensils", "Transportasi" to "bus", "Belanja" to "shopping-bag",
                "Tagihan" to "receipt", "Hiburan" to "gamepad-2", "Kesehatan" to "pill",
                "Pendidikan" to "book-open", "Gaji" to "briefcase", "Lainnya" to "package",
            )
            for ((name, icon) in icons) {
                val cv = ContentValues()
                cv.put("icon", icon)
                db.update("categories", cv, "name = ?", arrayOf(name))
            }
        }
        if (oldVersion < 3) {
            // v3 adds approval status and confidence score for threshold-gated auto capture.
            db.execSQL("ALTER TABLE transactions ADD COLUMN status TEXT NOT NULL DEFAULT 'approved'")
            db.execSQL("ALTER TABLE transactions ADD COLUMN confidence REAL NOT NULL DEFAULT 1.0")
        }
    }

    private fun seedCategories(db: SQLiteDatabase) {
        val now = System.currentTimeMillis()
        val seeds = listOf(
            Triple("Makanan", "utensils", "#F97316"),
            Triple("Transportasi", "bus", "#3B82F6"),
            Triple("Belanja", "shopping-bag", "#EC4899"),
            Triple("Tagihan", "receipt", "#EAB308"),
            Triple("Hiburan", "gamepad-2", "#8B5CF6"),
            Triple("Kesehatan", "pill", "#10B981"),
            Triple("Pendidikan", "book-open", "#06B6D4"),
            Triple("Gaji", "briefcase", "#22C55E"),
            Triple("Lainnya", "package", "#6B7280"),
        )
        for ((name, icon, color) in seeds) {
            val cv = ContentValues()
            cv.put("name", name)
            cv.put("icon", icon)
            cv.put("color", color)
            cv.put("created_at", now)
            db.insert("categories", null, cv)
        }
    }

    // ---------------- categories ----------------

    @Synchronized
    fun listCategories(): JSONArray {
        val arr = JSONArray()
        readableDatabase.rawQuery("SELECT id, name, icon, color FROM categories ORDER BY id ASC", null).use { c ->
            while (c.moveToNext()) {
                arr.put(
                    JSONObject()
                        .put("id", c.getLong(0))
                        .put("name", c.getString(1))
                        .put("icon", c.getString(2))
                        .put("color", c.getString(3)),
                )
            }
        }
        return arr
    }

    @Synchronized
    fun addCategory(name: String, icon: String, color: String): Long {
        val cv = ContentValues()
        cv.put("name", name)
        cv.put("icon", icon)
        cv.put("color", color)
        cv.put("created_at", System.currentTimeMillis())
        return writableDatabase.insertOrThrow("categories", null, cv)
    }

    @Synchronized
    fun updateCategory(id: Long, name: String, icon: String, color: String): Boolean {
        val cv = ContentValues()
        cv.put("name", name)
        cv.put("icon", icon)
        cv.put("color", color)
        return writableDatabase.update("categories", cv, "id = ?", arrayOf(id.toString())) > 0
    }

    @Synchronized
    fun deleteCategory(id: Long): Boolean = deleteCategories(listOf(id)) > 0

    /**
     * Deletes one or more categories atomically. Transactions that referenced a deleted category
     * are moved to a remaining fallback category (Lainnya when available, otherwise the first
     * remaining category; null when no categories are left).
     */
    @Synchronized
    fun deleteCategories(ids: List<Long>): Int {
        if (ids.isEmpty()) return 0
        val db = writableDatabase
        val idStrings = ids.map { it.toString() }
        val placeholders = idStrings.joinToString(",") { "?" }
        val args = (idStrings + listOf(DEFAULT_CATEGORY)).toTypedArray()
        var fallback: Long? = null
        db.rawQuery(
            "SELECT id FROM categories WHERE id NOT IN ($placeholders) ORDER BY CASE WHEN name = ? THEN 0 ELSE 1 END, id ASC LIMIT 1",
            args,
        ).use { c ->
            if (c.moveToFirst()) fallback = c.getLong(0)
        }
        val cv = ContentValues()
        if (fallback != null) cv.put("category_id", fallback) else cv.putNull("category_id")
        var deleted = 0
        db.beginTransaction()
        try {
            db.update("transactions", cv, "category_id IN ($placeholders)", idStrings.toTypedArray())
            deleted = db.delete("categories", "id IN ($placeholders)", idStrings.toTypedArray())
            db.setTransactionSuccessful()
        } finally {
            db.endTransaction()
        }
        return deleted
    }

    @Synchronized
    fun categoryIdByName(name: String): Long? {
        val n = name.trim().ifEmpty { DEFAULT_CATEGORY }
        readableDatabase.rawQuery("SELECT id FROM categories WHERE lower(name) = lower(?)", arrayOf(n)).use { c ->
            if (c.moveToFirst()) return c.getLong(0)
        }
        readableDatabase.rawQuery("SELECT id FROM categories WHERE name = ?", arrayOf(DEFAULT_CATEGORY)).use { c ->
            if (c.moveToFirst()) return c.getLong(0)
        }
        return null
    }

    // ---------------- transactions ----------------

    private fun txJson(c: Cursor): JSONObject = JSONObject()
        .put("id", c.getLong(0))
        .put("amount", c.getDouble(1))
        .put("kind", c.getString(2))
        .put("categoryId", if (c.isNull(3)) JSONObject.NULL else c.getLong(3))
        .put("merchant", c.getString(4))
        .put("note", c.getString(5))
        .put("date", c.getString(6))
        .put("source", c.getString(7))
        .put("rawJson", c.getString(8))
        .put("createdAt", c.getLong(9))
        .put("updatedAt", c.getLong(10))
        .put("categoryName", if (c.isNull(11)) DEFAULT_CATEGORY else c.getString(11))
        .put("categoryIcon", if (c.isNull(12)) "package" else c.getString(12))
        .put("categoryColor", if (c.isNull(13)) "#6B7280" else c.getString(13))
        .put("status", if (c.isNull(14)) "approved" else c.getString(14))
        .put("confidence", if (c.isNull(15)) 1.0 else c.getDouble(15))

    private val TX_SELECT =
        "SELECT t.id, t.amount, t.kind, t.category_id, t.merchant, t.note, t.date, t.source, t.raw_json, t.created_at, t.updated_at, c.name, c.icon, c.color, t.status, t.confidence " +
            "FROM transactions t LEFT JOIN categories c ON c.id = t.category_id "

    /** Approved transactions only — pending (Need approval) rows live in the Approval tab. */
    @Synchronized
    fun listTransactions(): JSONArray {
        val arr = JSONArray()
        readableDatabase.rawQuery("$TX_SELECT WHERE t.status = 'approved' ORDER BY t.date DESC, t.id DESC", null).use { c ->
            while (c.moveToNext()) arr.put(txJson(c))
        }
        return arr
    }

    @Synchronized
    fun listPendingTransactions(): JSONArray {
        val arr = JSONArray()
        readableDatabase.rawQuery("$TX_SELECT WHERE t.status = 'pending' ORDER BY t.created_at DESC, t.id DESC", null).use { c ->
            while (c.moveToNext()) arr.put(txJson(c))
        }
        return arr
    }

    @Synchronized
    fun approveTransaction(id: Long): Boolean {
        val cv = ContentValues()
        cv.put("status", "approved")
        cv.put("updated_at", System.currentTimeMillis())
        return writableDatabase.update("transactions", cv, "id = ?", arrayOf(id.toString())) > 0
    }

    @Synchronized
    fun denyTransaction(id: Long): Boolean =
        writableDatabase.delete("transactions", "id = ? AND status = 'pending'", arrayOf(id.toString())) > 0

    @Synchronized
    fun getTransaction(id: Long): JSONObject? {
        readableDatabase.rawQuery("$TX_SELECT WHERE t.id = ?", arrayOf(id.toString())).use { c ->
            if (c.moveToFirst()) return txJson(c)
        }
        return null
    }

    @Synchronized
    fun addTransaction(o: JSONObject, defaultSource: String = "manual"): Long {
        val amount = o.optDouble("amount", 0.0)
        if (amount <= 0.0) throw IllegalArgumentException("amount must be > 0")
        val kind = if (o.optString("kind") == "income") "income" else "expense"
        val categoryId = when {
            o.has("categoryId") && !o.isNull("categoryId") -> o.optLong("categoryId")
            else -> categoryIdByName(o.optString("categoryName", o.optString("category", DEFAULT_CATEGORY)))
        }
        val now = System.currentTimeMillis()
        val cv = ContentValues()
        cv.put("amount", amount)
        cv.put("kind", kind)
        cv.put("category_id", categoryId)
        cv.put("merchant", o.optString("merchant", ""))
        cv.put("note", o.optString("note", ""))
        cv.put("date", normalizeDate(o.optString("date", "")))
        cv.put("source", o.optString("source", defaultSource))
        cv.put("raw_json", o.optString("rawJson", ""))
        cv.put("status", if (o.optString("status", "approved") == "pending") "pending" else "approved")
        cv.put("confidence", o.optDouble("confidence", 1.0))
        cv.put("created_at", now)
        cv.put("updated_at", now)
        return writableDatabase.insertOrThrow("transactions", null, cv)
    }

    @Synchronized
    fun updateTransaction(id: Long, o: JSONObject): Boolean {
        val amount = o.optDouble("amount", 0.0)
        if (amount <= 0.0) throw IllegalArgumentException("amount must be > 0")
        val kind = if (o.optString("kind") == "income") "income" else "expense"
        val categoryId = when {
            o.has("categoryId") && !o.isNull("categoryId") -> o.optLong("categoryId")
            else -> categoryIdByName(o.optString("categoryName", o.optString("category", DEFAULT_CATEGORY)))
        }
        val cv = ContentValues()
        cv.put("amount", amount)
        cv.put("kind", kind)
        cv.put("category_id", categoryId)
        cv.put("merchant", o.optString("merchant", ""))
        cv.put("note", o.optString("note", ""))
        cv.put("date", normalizeDate(o.optString("date", "")))
        if (o.has("status") && !o.isNull("status")) {
            cv.put("status", if (o.optString("status") == "pending") "pending" else "approved")
        }
        cv.put("updated_at", System.currentTimeMillis())
        return writableDatabase.update("transactions", cv, "id = ?", arrayOf(id.toString())) > 0
    }

    @Synchronized
    fun deleteTransaction(id: Long): Boolean =
        writableDatabase.delete("transactions", "id = ?", arrayOf(id.toString())) > 0

    @Synchronized
    fun deleteTransactions(ids: List<Long>): Int {
        if (ids.isEmpty()) return 0
        val idStrings = ids.map { it.toString() }
        val placeholders = idStrings.joinToString(",") { "?" }
        return writableDatabase.delete("transactions", "id IN ($placeholders)", idStrings.toTypedArray())
    }

    data class RecentNotificationTx(val id: Long, val merchant: String, val createdAt: Long, val content: String)

    private fun normMerchant(s: String): String =
        s.lowercase().replace(Regex("[^a-z0-9\\s]"), " ").replace(Regex("\\s+"), " ").trim()

    private fun merchantWords(s: String): Set<String> =
        normMerchant(s).split(" ").filter { it.length >= 3 && it !in DEDUP_GENERIC_WORDS }.toSet()

    private fun words(s: String): Set<String> =
        s.lowercase().replace(Regex("[^a-z0-9\\s]"), " ").split(Regex("\\s+")).filter { it.isNotEmpty() }.toSet()

    /**
     * Detects a duplicate notification transaction: same amount + kind + date, where
     *  - within [sameMerchantWindowMs] (10 min): merchant names are similar OR one notification's
     *    text mentions the other's merchant (e.g. Tokopedia + GoPay for the same checkout), OR
     *  - within [rapidWindowMs] (2 min): identical amount/kind regardless of merchant (two apps
     *    reporting one payment almost simultaneously).
     * Returns the id of the existing transaction, or null when it is a genuinely new transaction.
     */
    @Synchronized
    fun findDuplicateNotification(
        amount: Double,
        kind: String,
        date: String,
        merchant: String,
        body: String,
        nowMs: Long = System.currentTimeMillis(),
        sameMerchantWindowMs: Long = 10 * 60_000L,
        rapidWindowMs: Long = 2 * 60_000L,
    ): Long? {
        val since = nowMs - maxOf(sameMerchantWindowMs, rapidWindowMs)
        val candidates = ArrayList<RecentNotificationTx>()
        readableDatabase.rawQuery(
            "SELECT t.id, t.merchant, t.created_at, COALESCE((SELECT content FROM notification_log l WHERE l.transaction_id = t.id ORDER BY l.id DESC LIMIT 1), '') " +
                "FROM transactions t WHERE t.source = 'notification' AND ABS(t.amount - ?) < 0.5 AND t.kind = ? AND t.date = ? AND t.created_at >= ? " +
                "ORDER BY t.created_at DESC",
            arrayOf(amount.toString(), kind, date, since.toString()),
        ).use { c ->
            while (c.moveToNext()) {
                candidates.add(RecentNotificationTx(c.getLong(0), c.getString(1) ?: "", c.getLong(2), c.getString(3) ?: ""))
            }
        }
        if (candidates.isEmpty()) return null
        val newNorm = normMerchant(merchant)
        val newWords = merchantWords(merchant)
        val newBodyWords = words(body)
        for (c in candidates) {
            val age = nowMs - c.createdAt
            if (age <= sameMerchantWindowMs) {
                val oldNorm = normMerchant(c.merchant)
                val oldWords = merchantWords(c.merchant)
                val merchantMatch = when {
                    newNorm.isNotEmpty() && oldNorm.isNotEmpty() &&
                        (newNorm == oldNorm || newNorm.contains(oldNorm) || oldNorm.contains(newNorm)) -> true
                    newWords.isNotEmpty() && oldWords.isNotEmpty() -> {
                        val inter = newWords.intersect(oldWords)
                        inter.isNotEmpty() && inter.size.toDouble() / minOf(newWords.size, oldWords.size) >= 0.5
                    }
                    else -> false
                }
                val newMentionsOld = oldWords.isNotEmpty() && oldWords.any { it in newBodyWords }
                val oldMentionsNew = newWords.isNotEmpty() && newWords.any { it in words(c.content) }
                if (merchantMatch || newMentionsOld || oldMentionsNew) return c.id
            }
            // Rapid duplicate: same amount & kind at (possibly) different merchants within 2 minutes.
            if (age <= rapidWindowMs) return c.id
        }
        return null
    }

    @Synchronized
    fun logNotification(
        packageName: String,
        title: String,
        content: String,
        status: String,
        transactionId: Long?,
        rawJson: String,
    ): Long {
        val cv = ContentValues()
        cv.put("package_name", packageName)
        cv.put("title", title)
        cv.put("content", content)
        cv.put("received_at", System.currentTimeMillis())
        cv.put("status", status)
        if (transactionId != null) cv.put("transaction_id", transactionId)
        cv.put("raw_json", rawJson)
        return writableDatabase.insert("notification_log", null, cv)
    }

    fun normalizeDate(input: String): String {
        val s = input.trim()
        if (Regex("^\\d{4}-\\d{2}-\\d{2}$").matches(s)) return s
        return today()
    }
}
