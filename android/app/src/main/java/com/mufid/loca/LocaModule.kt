package com.mufid.loca

import android.app.Activity
import android.content.ClipData
import android.content.Context
import android.content.Intent
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.MediaRecorder
import android.net.Uri
import android.os.Bundle
import android.provider.MediaStore
import android.provider.Settings
import android.util.Base64
import androidx.biometric.BiometricManager
import androidx.biometric.BiometricPrompt
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import androidx.fragment.app.FragmentActivity
import com.facebook.react.bridge.ActivityEventListener
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.security.SecureRandom
import java.util.concurrent.Executors
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.PBEKeySpec
import org.json.JSONObject
import kotlin.math.max

/**
 * Single React Native bridge module for Loca: models, Cactus inference, local SQLite DB,
 * voice capture, camera/gallery, share, notification access and PIN/biometric security.
 */
class LocaModule(private val rc: ReactApplicationContext) : ReactContextBaseJavaModule(rc), ActivityEventListener {
    private val exec = Executors.newSingleThreadExecutor()
    private var pendingActivityPromise: Promise? = null
    private var pendingCameraFile: File? = null

    init {
        rc.addActivityEventListener(this)
        LocaEvents.attach(rc)
    }

    override fun getName(): String = "Loca"

    // Required by NativeEventEmitter
    @ReactMethod fun addListener(eventName: String) {}
    @ReactMethod fun removeListeners(count: Int) {}

    override fun invalidate() {
        super.invalidate()
        LocaEvents.detach(rc)
        rc.removeActivityEventListener(this)
    }

    private fun run(promise: Promise, block: () -> Any?) {
        exec.execute {
            try {
                when (val v = block()) {
                    null -> promise.resolve(null)
                    is String -> promise.resolve(v)
                    is Boolean -> promise.resolve(v)
                    is Int -> promise.resolve(v)
                    is Double -> promise.resolve(v)
                    is Long -> promise.resolve(v.toDouble())
                    else -> promise.resolve(v.toString())
                }
            } catch (t: Throwable) {
                promise.reject("LOCA_ERROR", t.message ?: t.toString(), t)
            }
        }
    }

    private fun ctx(): Context = reactApplicationContext.applicationContext

    // ---------------- models ----------------

    @ReactMethod
    fun modelStatus(promise: Promise) = run(promise) { LocaModels.statusJson(ctx()) }

    @ReactMethod
    fun downloadModel(id: String, promise: Promise) {
        exec.execute {
            try {
                val info = LocaModels.info(id) ?: throw IllegalArgumentException("model tidak dikenal: $id")
                val dir = LocaModels.modelDir(ctx())
                val tmp = File(dir, "${info.fileName}.part")
                val dst = File(dir, info.fileName)
                emitProgress(id, 0.0)
                var url = URL(info.url)
                var redirects = 0
                var conn: HttpURLConnection
                var response = 0
                while (true) {
                    conn = (url.openConnection() as HttpURLConnection).apply {
                        connectTimeout = 30000
                        readTimeout = 60000
                        instanceFollowRedirects = false
                    }
                    response = conn.responseCode
                    if (response in 300..399 && redirects < 8) {
                        val loc = conn.getHeaderField("Location") ?: break
                        url = URL(url, loc)
                        conn.disconnect()
                        redirects++
                        continue
                    }
                    break
                }
                if (response != 200) throw RuntimeException("HTTP $response saat mengunduh ${info.name}")
                val total = conn.contentLengthLong.takeIf { it > 0 } ?: info.sizeBytes
                conn.inputStream.use { ins ->
                    FileOutputStream(tmp).use { ous ->
                        val buf = ByteArray(256 * 1024)
                        var done = 0L
                        var lastEmit = 0L
                        while (true) {
                            val n = ins.read(buf)
                            if (n <= 0) break
                            ous.write(buf, 0, n)
                            done += n
                            val now = System.currentTimeMillis()
                            if (now - lastEmit > 200) {
                                emitProgress(id, (done.toDouble() / total).coerceIn(0.0, 1.0))
                                lastEmit = now
                            }
                        }
                    }
                }
                val digest = MessageDigest.getInstance("SHA-256")
                tmp.inputStream().use { ins ->
                    val buf = ByteArray(256 * 1024)
                    while (true) {
                        val n = ins.read(buf)
                        if (n <= 0) break
                        digest.update(buf, 0, n)
                    }
                }
                val sha = digest.digest().joinToString("") { "%02x".format(it) }
                if (!sha.equals(info.sha256, ignoreCase = true)) {
                    tmp.delete()
                    throw RuntimeException("SHA-256 tidak cocok untuk ${info.name}")
                }
                if (dst.exists()) dst.delete()
                if (!tmp.renameTo(dst)) throw RuntimeException("Gagal menyimpan ${info.name}")
                emitProgress(id, 1.0)
                LocaEvents.emit("locaModelsChanged", id)
                promise.resolve("{\"ok\":true}")
            } catch (t: Throwable) {
                try {
                    File(LocaModels.modelDir(ctx()), "${LocaModels.info(id)?.fileName ?: id}.part").delete()
                } catch (_: Throwable) {
                }
                promise.reject("LOCA_DOWNLOAD", t.message ?: t.toString(), t)
            }
        }
    }

    private fun emitProgress(id: String, progress: Double) {
        val payload = JSONObject().put("id", id).put("progress", progress).toString()
        LocaEvents.emit("locaModelProgress", payload)
    }

    @ReactMethod
    fun deleteModel(id: String, promise: Promise) = run(promise) {
        val f = LocaModels.file(ctx(), id)
        val deleted = f?.let { if (it.exists()) it.delete() else false } ?: false
        LocaEvents.emit("locaModelsChanged", id)
        deleted
    }

    // ---------------- cactus inference ----------------

    @ReactMethod
    fun needleExtract(text: String, promise: Promise) = run(promise) {
        CactusEngine.needleExtract(ctx(), text)
    }

    @ReactMethod
    fun mirageAnalyze(imagePath: String, optionsJson: String, language: String, promise: Promise) = run(promise) {
        val opts = if (optionsJson.isBlank()) CactusEngine.MIRAGE_RECEIPT_OPTIONS else optionsJson
        // Mirage only accepts its own language codes (not Indonesian "id"); blank lets it pick default.
        val lang = language.trim().lowercase()
        val safeLang = if (lang == "id" || lang == "in") "" else lang
        CactusEngine.mirageAnalyze(ctx(), imagePath, opts, safeLang)
    }

    @ReactMethod
    fun transcribeWav(path: String, language: String, promise: Promise) = run(promise) {
        CactusEngine.transcribeWav(ctx(), path, if (language.isBlank()) "id" else language)
    }

    @ReactMethod
    fun normalizeNeedle(raw: String, text: String?, promise: Promise) = run(promise) {
        LocaExtract.needleToDraft(raw, text ?: "")?.toString() ?: "null"
    }

    @ReactMethod
    fun normalizeMirage(raw: String, promise: Promise) = run(promise) {
        LocaExtract.mirageToDraft(raw)?.toString() ?: "null"
    }

    @ReactMethod
    fun normalizeWhistle(raw: String, promise: Promise) = run(promise) {
        LocaExtract.whistleText(raw)
    }

    // ---------------- voice capture (Whistle ID) ----------------

    private var recorder: AudioRecord? = null
    private var recording = false
    private var recordThread: Thread? = null
    private val audioBytes = ByteArrayOutputStream()
    private val audioLock = Any()

    @ReactMethod
    fun startVoiceCapture(promise: Promise) {
        if (recording) {
            promise.reject("LOCA_AUDIO", "rekaman sedang berjalan")
            return
        }
        try {
            val rate = 16000
            val minBuf = AudioRecord.getMinBufferSize(rate, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT)
            val bufSize = max(minBuf, 4096)
            val rec = AudioRecord(
                MediaRecorder.AudioSource.MIC, rate, AudioFormat.CHANNEL_IN_MONO,
                AudioFormat.ENCODING_PCM_16BIT, bufSize * 2,
            )
            if (rec.state != AudioRecord.STATE_INITIALIZED) {
                rec.release()
                promise.reject("LOCA_AUDIO", "AudioRecord tidak dapat diinisialisasi")
                return
            }
            synchronized(audioLock) { audioBytes.reset() }
            recorder = rec
            recording = true
            rec.startRecording()
            recordThread = Thread {
                val buf = ShortArray(2048)
                val startedAt = System.currentTimeMillis()
                while (recording) {
                    val n = rec.read(buf, 0, buf.size)
                    if (n > 0) {
                        synchronized(audioLock) {
                            for (i in 0 until n) {
                                val s = buf[i].toInt()
                                audioBytes.write(s and 0xFF)
                                audioBytes.write((s shr 8) and 0xFF)
                            }
                        }
                    }
                    if (System.currentTimeMillis() - startedAt > 90_000) {
                        recording = false
                    }
                }
            }.also { it.start() }
            promise.resolve(true)
        } catch (t: Throwable) {
            promise.reject("LOCA_AUDIO", t.message ?: t.toString(), t)
        }
    }

    @ReactMethod
    fun stopVoiceCapture(promise: Promise) {
        if (!recording && recorder == null) {
            promise.reject("LOCA_AUDIO", "tidak ada rekaman aktif")
            return
        }
        recording = false
        try {
            recordThread?.join(1500)
        } catch (_: Throwable) {
        }
        try {
            recorder?.stop()
        } catch (_: Throwable) {
        }
        try {
            recorder?.release()
        } catch (_: Throwable) {
        }
        recorder = null
        recordThread = null
        val pcm16 = synchronized(audioLock) { audioBytes.toByteArray() }
        if (pcm16.size < 2) {
            promise.reject("LOCA_AUDIO", "rekaman kosong")
            return
        }
        val count = pcm16.size / 2
        val floats = FloatArray(count)
        for (i in 0 until count) {
            val lo = pcm16[i * 2].toInt() and 0xFF
            val hi = pcm16[i * 2 + 1].toInt()
            val s = ((hi shl 8) or lo).toShort().toInt()
            floats[i] = s / 32768.0f
        }
        exec.execute {
            try {
                promise.resolve(CactusEngine.transcribe(ctx(), floats, "id"))
            } catch (t: Throwable) {
                promise.reject("LOCA_AUDIO", t.message ?: t.toString(), t)
            }
        }
    }

    // ---------------- local database ----------------

    @ReactMethod
    fun listTransactions(promise: Promise) = run(promise) { LocaDb.get(ctx()).listTransactions().toString() }

    @ReactMethod
    fun getTransaction(id: Double, promise: Promise) = run(promise) {
        LocaDb.get(ctx()).getTransaction(id.toLong())?.toString() ?: "null"
    }

    @ReactMethod
    fun addTransaction(json: String, promise: Promise) = run(promise) {
        LocaDb.get(ctx()).addTransaction(JSONObject(json)).toDouble()
    }

    @ReactMethod
    fun updateTransaction(id: Double, json: String, promise: Promise) = run(promise) {
        LocaDb.get(ctx()).updateTransaction(id.toLong(), JSONObject(json))
    }

    @ReactMethod
    fun deleteTransaction(id: Double, promise: Promise) = run(promise) {
        LocaDb.get(ctx()).deleteTransaction(id.toLong())
    }

    @ReactMethod
    fun listPendingTransactions(promise: Promise) = run(promise) { LocaDb.get(ctx()).listPendingTransactions().toString() }

    @ReactMethod
    fun approveTransaction(id: Double, promise: Promise) = run(promise) {
        LocaDb.get(ctx()).approveTransaction(id.toLong())
    }

    @ReactMethod
    fun denyTransaction(id: Double, promise: Promise) = run(promise) {
        LocaDb.get(ctx()).denyTransaction(id.toLong())
    }

    @ReactMethod
    fun getApprovalSettings(promise: Promise) = run(promise) {
        val a = LocaSettings.approval(ctx())
        JSONObject().put("threshold", a.threshold).put("allowBelowThreshold", a.allowBelowThreshold).toString()
    }

    @ReactMethod
    fun setApprovalSettings(json: String, promise: Promise) = run(promise) {
        val o = JSONObject(json)
        LocaSettings.setApproval(
            ctx(),
            o.optDouble("threshold", LocaSettings.DEFAULT_THRESHOLD),
            o.optBoolean("allowBelowThreshold", LocaSettings.DEFAULT_ALLOW_BELOW),
        )
        true
    }

    @ReactMethod
    fun listCategories(promise: Promise) = run(promise) { LocaDb.get(ctx()).listCategories().toString() }

    @ReactMethod
    fun addCategory(json: String, promise: Promise) = run(promise) {
        val o = JSONObject(json)
        val name = o.optString("name").trim()
        if (name.isEmpty()) throw IllegalArgumentException("nama kategori wajib diisi")
        LocaDb.get(ctx()).addCategory(name, o.optString("icon", "package"), o.optString("color", "#6B7280")).toDouble()
    }

    @ReactMethod
    fun updateCategory(id: Double, json: String, promise: Promise) = run(promise) {
        val o = JSONObject(json)
        val name = o.optString("name").trim()
        if (name.isEmpty()) throw IllegalArgumentException("nama kategori wajib diisi")
        LocaDb.get(ctx()).updateCategory(id.toLong(), name, o.optString("icon", "package"), o.optString("color", "#6B7280"))
    }

    @ReactMethod
    fun deleteCategory(id: Double, promise: Promise) = run(promise) {
        LocaDb.get(ctx()).deleteCategory(id.toLong())
    }

    // ---------------- camera / gallery / share / notifications ----------------

    private fun makeTempFile(prefix: String, ext: String): File {
        val dir = File(rc.cacheDir, "captures").apply { mkdirs() }
        return File(dir, "$prefix-${System.currentTimeMillis()}.$ext")
    }

    @ReactMethod
    fun takePhoto(promise: Promise) {
        val activity = reactApplicationContext.currentActivity
        if (activity == null) {
            promise.reject("LOCA_MEDIA", "activity tidak tersedia")
            return
        }
        if (pendingActivityPromise != null) {
            promise.reject("LOCA_MEDIA", "masih ada proses kamera/galeri berjalan")
            return
        }
        try {
            val out = makeTempFile("cam", "jpg")
            pendingCameraFile = out
            val uri = FileProvider.getUriForFile(rc, rc.packageName + ".fileprovider", out)
            val intent = Intent(MediaStore.ACTION_IMAGE_CAPTURE).apply {
                putExtra(MediaStore.EXTRA_OUTPUT, uri)
                addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION or Intent.FLAG_GRANT_READ_URI_PERMISSION)
                clipData = ClipData.newRawUri("foto", uri)
            }
            pendingActivityPromise = promise
            activity.startActivityForResult(intent, REQ_CAMERA)
        } catch (t: Throwable) {
            pendingActivityPromise = null
            promise.reject("LOCA_MEDIA", t.message ?: t.toString(), t)
        }
    }

    @ReactMethod
    fun pickImage(promise: Promise) {
        val activity = reactApplicationContext.currentActivity
        if (activity == null) {
            promise.reject("LOCA_MEDIA", "activity tidak tersedia")
            return
        }
        if (pendingActivityPromise != null) {
            promise.reject("LOCA_MEDIA", "masih ada proses kamera/galeri berjalan")
            return
        }
        try {
            val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
                addCategory(Intent.CATEGORY_OPENABLE)
                type = "image/*"
            }
            pendingActivityPromise = promise
            activity.startActivityForResult(intent, REQ_PICK)
        } catch (t: Throwable) {
            pendingActivityPromise = null
            promise.reject("LOCA_MEDIA", t.message ?: t.toString(), t)
        }
    }

    override fun onActivityResult(activity: Activity, requestCode: Int, resultCode: Int, data: Intent?) {
        if (requestCode != REQ_CAMERA && requestCode != REQ_PICK) return
        val promise = pendingActivityPromise ?: return
        pendingActivityPromise = null
        if (resultCode != Activity.RESULT_OK) {
            promise.reject("LOCA_CANCELLED", "dibatalkan")
            return
        }
        try {
            if (requestCode == REQ_CAMERA) {
                val latest = pendingCameraFile
                pendingCameraFile = null
                if (latest == null || !latest.exists() || latest.length() == 0L) promise.reject("LOCA_MEDIA", "foto kamera tidak ditemukan") else promise.resolve(latest.absolutePath)
            } else {
                val uri: Uri? = data?.data
                if (uri == null) {
                    promise.reject("LOCA_MEDIA", "gambar tidak ditemukan")
                    return
                }
                val out = makeTempFile("pick", "jpg")
                rc.contentResolver.openInputStream(uri)?.use { ins ->
                    FileOutputStream(out).use { ous -> ins.copyTo(ous) }
                }
                if (out.exists() && out.length() > 0) promise.resolve(out.absolutePath)
                else promise.reject("LOCA_MEDIA", "gagal membaca gambar")
            }
        } catch (t: Throwable) {
            promise.reject("LOCA_MEDIA", t.message ?: t.toString(), t)
        }
    }

    override fun onNewIntent(intent: Intent) {}

    @ReactMethod
    fun getPendingShare(promise: Promise) {
        promise.resolve(ShareHandler.takePending())
    }

    @ReactMethod
    fun getPendingDebugVoice(promise: Promise) {
        promise.resolve(ShareHandler.takePendingVoice())
    }

    @ReactMethod
    fun getPendingDebugNotify(promise: Promise) {
        promise.resolve(ShareHandler.takePendingNotify())
    }

    @ReactMethod
    fun notificationAccessGranted(promise: Promise) {
        try {
            val enabled = NotificationManagerCompat.getEnabledListenerPackages(ctx()).contains(rc.packageName)
            promise.resolve(enabled)
        } catch (t: Throwable) {
            promise.reject("LOCA_NOTIF", t.message ?: t.toString(), t)
        }
    }

    @ReactMethod
    fun openNotificationSettings(promise: Promise) {
        try {
            val i = Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            ctx().startActivity(i)
            promise.resolve(true)
        } catch (t: Throwable) {
            promise.reject("LOCA_NOTIF", t.message ?: t.toString(), t)
        }
    }

    @ReactMethod
    fun simulateNotification(title: String, text: String, promise: Promise) = run(promise) {
        LocaNotificationListenerService.handleNotification(ctx(), "simulasi", title, text).toString()
    }

    @ReactMethod
    fun getPendingNotifications(promise: Promise) = run(promise) {
        val c = LocaDb.get(ctx()).readableDatabase.rawQuery(
            "SELECT id, package_name, title, content, received_at, status, transaction_id FROM notification_log ORDER BY id DESC LIMIT 30",
            null,
        )
        val arr = org.json.JSONArray()
        c.use {
            while (it.moveToNext()) {
                arr.put(
                    JSONObject()
                        .put("id", it.getLong(0))
                        .put("packageName", it.getString(1))
                        .put("title", it.getString(2))
                        .put("content", it.getString(3))
                        .put("receivedAt", it.getLong(4))
                        .put("status", it.getString(5))
                        .put("transactionId", if (it.isNull(6)) JSONObject.NULL else it.getLong(6)),
                )
            }
        }
        arr.toString()
    }

    // ---------------- security: PIN + biometric ----------------

    private fun secPrefs() = ctx().getSharedPreferences("loca_sec", Context.MODE_PRIVATE)

    private fun pbkdf2(pin: String, salt: ByteArray): ByteArray {
        val ks = PBEKeySpec(pin.toCharArray(), salt, 120_000, 256)
        return SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(ks).encoded
    }

    @ReactMethod
    fun hasPin(promise: Promise) {
        promise.resolve(secPrefs().contains("pin_hash"))
    }

    @ReactMethod
    fun setPin(pin: String, promise: Promise) {
        try {
            if (pin.length < 4) {
                promise.reject("LOCA_SEC", "PIN minimal 4 digit")
                return
            }
            val salt = ByteArray(16).also { SecureRandom().nextBytes(it) }
            val hash = pbkdf2(pin, salt)
            secPrefs().edit()
                .putString("pin_salt", Base64.encodeToString(salt, Base64.NO_WRAP))
                .putString("pin_hash", Base64.encodeToString(hash, Base64.NO_WRAP))
                .apply()
            promise.resolve(true)
        } catch (t: Throwable) {
            promise.reject("LOCA_SEC", t.message ?: t.toString(), t)
        }
    }

    @ReactMethod
    fun verifyPin(pin: String, promise: Promise) {
        try {
            val p = secPrefs()
            val saltB64 = p.getString("pin_salt", null)
            val hashB64 = p.getString("pin_hash", null)
            if (saltB64 == null || hashB64 == null) {
                promise.resolve(false)
                return
            }
            val salt = Base64.decode(saltB64, Base64.NO_WRAP)
            val expected = Base64.decode(hashB64, Base64.NO_WRAP)
            val actual = pbkdf2(pin, salt)
            promise.resolve(MessageDigest.isEqual(expected, actual))
        } catch (t: Throwable) {
            promise.reject("LOCA_SEC", t.message ?: t.toString(), t)
        }
    }

    @ReactMethod
    fun clearPin(promise: Promise) {
        secPrefs().edit().remove("pin_salt").remove("pin_hash").putBoolean("biometric", false).apply()
        promise.resolve(true)
    }

    @ReactMethod
    fun isBiometricEnabled(promise: Promise) {
        promise.resolve(secPrefs().getBoolean("biometric", false))
    }

    @ReactMethod
    fun setBiometricEnabled(enabled: Boolean, promise: Promise) {
        secPrefs().edit().putBoolean("biometric", enabled).apply()
        promise.resolve(true)
    }

    private fun biometricCan(): Boolean {
        val bm = BiometricManager.from(ctx())
        val allowed = BiometricManager.Authenticators.BIOMETRIC_STRONG or BiometricManager.Authenticators.BIOMETRIC_WEAK
        return bm.canAuthenticate(allowed) == BiometricManager.BIOMETRIC_SUCCESS
    }

    @ReactMethod
    fun biometricAvailable(promise: Promise) {
        promise.resolve(biometricCan())
    }

    @ReactMethod
    fun authenticateBiometric(promise: Promise) {
        val activity = reactApplicationContext.currentActivity
        if (activity !is FragmentActivity) {
            promise.reject("LOCA_SEC", "activity bukan FragmentActivity")
            return
        }
        if (!biometricCan()) {
            promise.reject("LOCA_SEC", "biometrik tidak tersedia di perangkat ini")
            return
        }
        try {
            val executor = ContextCompat.getMainExecutor(ctx())
            val prompt = BiometricPrompt(
                activity,
                executor,
                object : BiometricPrompt.AuthenticationCallback() {
                    override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) {
                        promise.resolve(true)
                    }

                    override fun onAuthenticationError(errorCode: Int, errString: CharSequence) {
                        promise.resolve(false)
                    }

                    override fun onAuthenticationFailed() {}
                },
            )
            val info = BiometricPrompt.PromptInfo.Builder()
                .setTitle("Buka Loca")
                .setSubtitle("Verifikasi biometrik untuk melanjutkan")
                .setNegativeButtonText("Gunakan PIN")
                .setAllowedAuthenticators(
                    BiometricManager.Authenticators.BIOMETRIC_STRONG or BiometricManager.Authenticators.BIOMETRIC_WEAK,
                )
                .build()
            prompt.authenticate(info)
        } catch (t: Throwable) {
            promise.reject("LOCA_SEC", t.message ?: t.toString(), t)
        }
    }

    companion object {
        private const val REQ_CAMERA = 7421
        private const val REQ_PICK = 7422
    }
}
