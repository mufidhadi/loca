package com.mufid.loca

import android.app.Activity
import android.content.ClipData
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.MediaStore
import androidx.core.content.FileProvider
import com.facebook.react.bridge.Promise
import java.io.File
import java.io.FileOutputStream
import org.json.JSONObject

/**
 * Camera / gallery picker launch + result handling.
 *
 * Android may kill the app process while the external picker (DocumentsUI / camera) is in front.
 * In that case the JS promise that launched the picker is gone and the app restarts cold. To keep
 * the flow intact, results arriving without an awaiting promise are persisted; the next JS start
 * then skips the lock screen once and opens Review for that image directly.
 */
object PickerBridge {
    private const val REQ_CAMERA = 7421
    private const val REQ_PICK = 7422
    private const val PREFS = "loca_prefs"
    private const val KEY_KIND = "picker_pending_kind"
    private const val KEY_CAMERA_PATH = "picker_camera_path"
    private const val KEY_RESULT_JSON = "picker_result_json"
    private const val KEY_UNLOCK = "picker_return_unlock"

    @Volatile
    private var pendingPromise: Promise? = null

    @Volatile
    private var pendingCameraFile: File? = null

    private fun prefs(ctx: Context) = ctx.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    fun isBusy(): Boolean = pendingPromise != null

    private fun makeTempFile(ctx: Context, prefix: String, ext: String): File {
        val dir = File(ctx.cacheDir, "captures").apply { mkdirs() }
        return File(dir, "$prefix-${System.currentTimeMillis()}.$ext")
    }

    fun launchCamera(ctx: Context, activity: Activity, promise: Promise) {
        try {
            val out = makeTempFile(ctx, "cam", "jpg")
            val uri = FileProvider.getUriForFile(ctx, ctx.packageName + ".fileprovider", out)
            val intent = Intent(MediaStore.ACTION_IMAGE_CAPTURE).apply {
                putExtra(MediaStore.EXTRA_OUTPUT, uri)
                addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION or Intent.FLAG_GRANT_READ_URI_PERMISSION)
                clipData = ClipData.newRawUri("foto", uri)
            }
            pendingPromise = promise
            pendingCameraFile = out
            prefs(ctx).edit()
                .putString(KEY_KIND, "camera")
                .putString(KEY_CAMERA_PATH, out.absolutePath)
                .remove(KEY_RESULT_JSON)
                .apply()
            activity.startActivityForResult(intent, REQ_CAMERA)
        } catch (t: Throwable) {
            pendingPromise = null
            pendingCameraFile = null
            prefs(ctx).edit().remove(KEY_KIND).remove(KEY_CAMERA_PATH).apply()
            promise.reject("LOCA_MEDIA", t.message ?: t.toString(), t)
        }
    }

    fun launchGallery(ctx: Context, activity: Activity, promise: Promise) {
        try {
            val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
                addCategory(Intent.CATEGORY_OPENABLE)
                type = "image/*"
            }
            pendingPromise = promise
            prefs(ctx).edit()
                .putString(KEY_KIND, "gallery")
                .remove(KEY_CAMERA_PATH)
                .remove(KEY_RESULT_JSON)
                .apply()
            activity.startActivityForResult(intent, REQ_PICK)
        } catch (t: Throwable) {
            pendingPromise = null
            prefs(ctx).edit().remove(KEY_KIND).remove(KEY_CAMERA_PATH).apply()
            promise.reject("LOCA_MEDIA", t.message ?: t.toString(), t)
        }
    }

    /** Must be called from Activity.onActivityResult (after super). */
    fun onActivityResult(ctx: Context, requestCode: Int, resultCode: Int, data: Intent?) {
        if (requestCode != REQ_CAMERA && requestCode != REQ_PICK) return
        val p = prefs(ctx)
        val promise = pendingPromise
        pendingPromise = null
        val isCamera = requestCode == REQ_CAMERA
        val source = if (isCamera) "mirage_camera" else "mirage_gallery"
        val cameraPath = p.getString(KEY_CAMERA_PATH, null)
        val hadLaunch = p.getString(KEY_KIND, null) != null || promise != null
        val savedCamera = pendingCameraFile
        pendingCameraFile = null
        try {
            var path: String? = null
            var error: String? = null
            if (resultCode == Activity.RESULT_OK) {
                if (isCamera) {
                    val f = savedCamera ?: cameraPath?.let { File(it) }
                    if (f != null && f.exists() && f.length() > 0) path = f.absolutePath else error = "foto kamera tidak ditemukan"
                } else {
                    val uri: Uri? = data?.data
                    if (uri == null) {
                        error = "gambar tidak ditemukan"
                    } else {
                        val out = makeTempFile(ctx, "pick", "jpg")
                        ctx.contentResolver.openInputStream(uri)?.use { ins ->
                            FileOutputStream(out).use { ous -> ins.copyTo(ous) }
                        }
                        if (out.exists() && out.length() > 0) path = out.absolutePath else error = "gagal membaca gambar"
                    }
                }
            }
            p.edit().remove(KEY_KIND).remove(KEY_CAMERA_PATH).apply()
            if (promise != null) {
                if (resultCode != Activity.RESULT_OK) promise.reject("LOCA_CANCELLED", "dibatalkan")
                else if (path != null) promise.resolve(path)
                else promise.reject("LOCA_MEDIA", error ?: "gagal membaca gambar")
                return
            }
            // No awaiting promise: the process was recreated while the picker was open (or JS reloaded).
            if (hadLaunch) {
                val editor = p.edit().putBoolean(KEY_UNLOCK, true)
                if (resultCode == Activity.RESULT_OK && path != null) {
                    val payload = JSONObject().put("path", path).put("source", source).toString()
                    editor.putString(KEY_RESULT_JSON, payload)
                }
                editor.apply()
            }
        } catch (t: Throwable) {
            p.edit().remove(KEY_KIND).remove(KEY_CAMERA_PATH).apply()
            if (promise != null) promise.reject("LOCA_MEDIA", t.message ?: t.toString(), t)
        }
    }

    /** JSON `{path, source}` for a picker result that arrived while the app process was dead. */
    fun takePendingResult(ctx: Context): String? {
        val p = prefs(ctx)
        val json = p.getString(KEY_RESULT_JSON, null)
        if (json != null) p.edit().remove(KEY_RESULT_JSON).apply()
        return json
    }

    /** True once when the app was cold-restarted by returning from its own camera/gallery picker. */
    fun consumeUnlock(ctx: Context): Boolean {
        val p = prefs(ctx)
        val v = p.getBoolean(KEY_UNLOCK, false)
        if (v) p.edit().remove(KEY_UNLOCK).apply()
        return v
    }
}
