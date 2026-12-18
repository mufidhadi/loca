package com.mufid.loca

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import android.media.ExifInterface
import org.json.JSONObject
import java.io.File
import kotlin.math.max
import kotlin.math.roundToInt

/**
 * Process-wide Cactus engine wrapper. Three models share the same native engine:
 * Needle 3 (text/tool calling), Mirage (vision/forms), Whistle ID (speech, language "id").
 * All native calls are serialized through [lock] because cactus_* is single-threaded state.
 */
object CactusEngine {
    private val lock = Any()
    private val loaded = mutableSetOf<String>()

    const val SYSTEM_PROMPT =
        "You are Loca, an assistant that records personal finance transactions from Indonesian notification or message text. " +
            "Extract only facts stated in the text. Amounts are in Indonesian Rupiah (IDR). " +
            "Words like 'pembayaran', 'membayar', 'bayar', 'membeli', 'pembelian', 'belanja', 'pengeluaran' or 'transfer ke' mean kind=expense. " +
            "Words like 'menerima', 'diterima', 'gaji', 'refund', 'pemasukan' or 'transfer masuk' mean kind=income. " +
            "Never invent a number, merchant or category that the text does not support. " +
            "Do not call the tool for promotions, discounts, vouchers, OTP codes, reminders, or ordinary chat."

    val TX_TOOL_JSON = """
        [
          {
            "name": "record_transaction",
            "description": "Record one completed financial transaction reported in an Indonesian notification or message: payment, purchase, transfer, bill, salary or other income. Do not call for promotions, discounts, OTP or verification codes, reminders, or messages that are not about a financial transaction.",
            "parameters": {
              "type": "object",
              "properties": {
                "kind": {"type": "string", "enum": ["expense", "income"], "description": "expense when money is spent, paid or transferred out; income when money is received (salary, refund, incoming transfer)"},
                "amount": {"type": "integer", "minimum": 1, "description": "transaction amount in Indonesian Rupiah, digits only, no thousand separators"},
                "merchant": {"type": "string", "description": "merchant, recipient or sender name"},
                "category": {"type": "string", "enum": ["Makanan", "Transportasi", "Belanja", "Tagihan", "Hiburan", "Kesehatan", "Pendidikan", "Gaji", "Lainnya"], "description": "best matching category for the transaction"},
                "date": {"type": "string", "description": "transaction date as YYYY-MM-DD only when the text states it"},
                "note": {"type": "string", "description": "short summary of the transaction"}
              },
              "required": ["kind", "amount", "merchant", "category"]
            }
          }
        ]
    """.trimIndent()

    /**
     * Mirage options: ask for structured OCR text lines (bbox + score). Loca's parser then derives
     * merchant/total/category from the structured lines. Note: Mirage 4.2.2 rejects language "id"
     * and free-form string form fields are unreliable, while OCR text is accurate.
     */
    val MIRAGE_RECEIPT_OPTIONS = """
        {
          "sections": ["text"]
        }
    """.trimIndent()

    private fun err(message: String): String =
        JSONObject().put("ok", false).put("error", message).toString()

    private fun ok(raw: String): String =
        JSONObject().put("ok", true).put("raw", raw).toString()

    private fun ensureLoaded(ctx: Context, id: String): Boolean = synchronized(lock) {
        if (loaded.contains(id)) return true
        val f = LocaModels.file(ctx, id) ?: return false
        if (!f.exists() || f.length() == 0L) return false
        val rc = CactusNative.nativeLoad(f.readBytes())
        if (rc < 0) return false
        loaded.add(id)
        true
    }

    fun isLoaded(id: String): Boolean = synchronized(lock) { loaded.contains(id) }

    fun releaseAll() = synchronized(lock) { loaded.clear() }

    fun needleExtract(ctx: Context, text: String): String = synchronized(lock) {
        val trimmed = text.trim()
        if (trimmed.isEmpty()) return err("empty_text")
        if (!ensureLoaded(ctx, "needle")) return err("model_needle_missing")
        val initRc = CactusNative.nativeInit(SYSTEM_PROMPT, TX_TOOL_JSON, "")
        if (initRc < 0) return err(CactusNative.nativeLastError().ifEmpty { "cactus_init_failed" })
        val raw = CactusNative.nativeComplete(trimmed, 256)
        if (!raw.startsWith("{")) return err(raw.ifEmpty { "cactus_complete_failed" })
        ok(raw)
    }

    private fun decodeScaled(path: String, maxSide: Int): Bitmap? {
        val clean = path.removePrefix("file://")
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeFile(clean, bounds)
        if (bounds.outWidth <= 0 || bounds.outHeight <= 0) return null
        var sample = 1
        while (max(bounds.outWidth, bounds.outHeight) / sample > maxSide * 2) sample *= 2
        val opts = BitmapFactory.Options().apply { inSampleSize = sample }
        var bmp = BitmapFactory.decodeFile(clean, opts) ?: return null
        // Apply EXIF rotation so receipts from the camera are upright.
        try {
            val exif = ExifInterface(clean)
            val orientation = exif.getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL)
            val degrees = when (orientation) {
                ExifInterface.ORIENTATION_ROTATE_90 -> 90f
                ExifInterface.ORIENTATION_ROTATE_180 -> 180f
                ExifInterface.ORIENTATION_ROTATE_270 -> 270f
                else -> 0f
            }
            if (degrees != 0f) {
                val m = Matrix().apply { postRotate(degrees) }
                val rotated = Bitmap.createBitmap(bmp, 0, 0, bmp.width, bmp.height, m, true)
                if (rotated !== bmp) bmp = rotated
            }
        } catch (_: Throwable) {
        }
        val w = bmp.width
        val h = bmp.height
        if (max(w, h) > maxSide) {
            val scale = maxSide.toFloat() / max(w, h)
            bmp = Bitmap.createScaledBitmap(
                bmp,
                (w * scale).roundToInt().coerceAtLeast(1),
                (h * scale).roundToInt().coerceAtLeast(1),
                true,
            )
        }
        return bmp
    }

    fun mirageAnalyze(ctx: Context, imagePath: String, optionsJson: String = MIRAGE_RECEIPT_OPTIONS, language: String = ""): String = synchronized(lock) {
        if (!ensureLoaded(ctx, "mirage")) return err("model_mirage_missing")
        val bmp = decodeScaled(imagePath, 512) ?: return err("cannot_decode_image")
        val w = bmp.width
        val h = bmp.height
        val pixels = IntArray(w * h)
        bmp.getPixels(pixels, 0, w, 0, 0, w, h)
        val rgb = ByteArray(w * h * 3)
        var j = 0
        for (p in pixels) {
            rgb[j++] = ((p shr 16) and 0xFF).toByte()
            rgb[j++] = ((p shr 8) and 0xFF).toByte()
            rgb[j++] = (p and 0xFF).toByte()
        }
        val raw = CactusNative.nativeDescribe(rgb, w, h, optionsJson, language)
        if (!raw.startsWith("{")) return err(raw.ifEmpty { "cactus_describe_failed" })
        return ok(raw)
    }

    fun transcribe(ctx: Context, pcm: FloatArray, language: String = "id"): String = synchronized(lock) {
        if (!ensureLoaded(ctx, "whistle")) return err("model_whistle_missing")
        if (pcm.isEmpty()) return err("empty_audio")
        val raw = CactusNative.nativeTranscribe(pcm, language)
        if (!raw.startsWith("{")) return err(raw.ifEmpty { "cactus_transcribe_failed" })
        ok(raw)
    }

    /** Test helper: transcribe a 16 kHz mono 16-bit WAV file from disk. */
    fun transcribeWav(ctx: Context, wavPath: String, language: String = "id"): String = synchronized(lock) {
        val clean = wavPath.removePrefix("file://")
        val bytes = File(clean).readBytes()
        if (bytes.size < 44 || String(bytes, 0, 4) != "RIFF") return err("not_wav")
        // locate "data" chunk
        var pos = 12
        var dataStart = -1
        var dataLen = 0
        while (pos + 8 <= bytes.size) {
            val id = String(bytes, pos, 4)
            val len = (bytes[pos + 4].toInt() and 0xFF) or
                ((bytes[pos + 5].toInt() and 0xFF) shl 8) or
                ((bytes[pos + 6].toInt() and 0xFF) shl 16) or
                ((bytes[pos + 7].toInt() and 0xFF) shl 24)
            if (id == "data") {
                dataStart = pos + 8
                dataLen = minOf(len, bytes.size - dataStart)
                break
            }
            pos += 8 + len + (len and 1)
        }
        if (dataStart < 0) return err("wav_no_data")
        val count = dataLen / 2
        val pcm = FloatArray(count)
        for (i in 0 until count) {
            val lo = bytes[dataStart + i * 2].toInt() and 0xFF
            val hi = bytes[dataStart + i * 2 + 1].toInt()
            val s = ((hi shl 8) or lo).toShort().toInt()
            pcm[i] = s / 32768.0f
        }
        return transcribe(ctx, pcm, language)
    }
}
