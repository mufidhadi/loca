package com.mufid.loca

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import java.io.File
import java.io.FileOutputStream

/**
 * Receives Android share intents (ACTION_SEND with an image MIME type): copies the shared image into the app
 * cache and notifies JS via the "locaShareImage" event (or getPendingShare on cold start).
 * Also handles local debug deep links (loca://debug/image?path=... and loca://debug/voice?path=...)
 * so image/voice inference can be exercised end-to-end without the system share sheet or microphone.
 */
object ShareHandler {
    @Volatile
    var pendingShare: String? = null
        private set

    @Volatile
    private var pendingVoice: String? = null

    @Volatile
    private var pendingNotify: String? = null

    fun takePending(): String? {
        val p = pendingShare
        pendingShare = null
        return p
    }

    fun takePendingVoice(): String? {
        val p = pendingVoice
        pendingVoice = null
        return p
    }

    fun takePendingNotify(): String? {
        val p = pendingNotify
        pendingNotify = null
        return p
    }

    fun handle(ctx: Context, intent: Intent?) {
        if (intent == null) return
        val action = intent.action ?: return
        if (action == Intent.ACTION_VIEW) {
            handleDebugLink(intent.data)
            return
        }
        if (action != Intent.ACTION_SEND && action != Intent.ACTION_SEND_MULTIPLE) return
        val type = intent.type ?: ""
        if (!type.startsWith("image/")) return
        val uri: Uri? = if (action == Intent.ACTION_SEND) {
            if (Build.VERSION.SDK_INT >= 33) intent.getParcelableExtra(Intent.EXTRA_STREAM, Uri::class.java)
            else @Suppress("DEPRECATION") (intent.getParcelableExtra(Intent.EXTRA_STREAM) as? Uri)
        } else {
            val list: List<Uri> = if (Build.VERSION.SDK_INT >= 33) {
                intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM, Uri::class.java) ?: emptyList()
            } else {
                @Suppress("DEPRECATION")
                (intent.getParcelableArrayListExtra<Uri>(Intent.EXTRA_STREAM) ?: emptyList())
            }
            list.firstOrNull()
        }
        if (uri == null) return
        try {
            val dir = File(ctx.cacheDir, "shares").apply { mkdirs() }
            val ext = when {
                type.contains("png") -> "png"
                type.contains("webp") -> "webp"
                else -> "jpg"
            }
            val out = File(dir, "share-${System.currentTimeMillis()}.$ext")
            ctx.contentResolver.openInputStream(uri)?.use { ins ->
                FileOutputStream(out).use { ous -> ins.copyTo(ous) }
            }
            if (out.exists() && out.length() > 0) {
                pendingShare = out.absolutePath
                LocaEvents.emit("locaShareImage", out.absolutePath)
            }
        } catch (_: Throwable) {
        }
    }

    private fun handleDebugLink(uri: Uri?) {
        if (uri == null || uri.scheme != "loca" || uri.host != "debug") return
        when (uri.path?.trim('/')?.lowercase()) {
            "notify" -> {
                val title = uri.getQueryParameter("title") ?: "Simulasi"
                val text = uri.getQueryParameter("text") ?: return
                val pkg = uri.getQueryParameter("pkg")?.takeIf { it.isNotBlank() } ?: "simulasi"
                val payload = org.json.JSONObject().put("title", title).put("text", text).put("pkg", pkg).toString()
                pendingNotify = payload
                LocaEvents.emit("locaDebugNotify", payload)
            }
            "voice" -> {
                val path = uri.getQueryParameter("path")?.takeIf { it.isNotBlank() } ?: return
                pendingVoice = path
                LocaEvents.emit("locaDebugVoice", path)
            }
            "image", "mirage" -> {
                val path = uri.getQueryParameter("path")?.takeIf { it.isNotBlank() } ?: return
                pendingShare = path
                LocaEvents.emit("locaShareImage", path)
            }
        }
    }
}
