package com.mufid.loca

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

/** On-device model catalog. All weights are downloaded once and run 100% locally. */
object LocaModels {
    data class ModelInfo(
        val id: String,
        val name: String,
        val description: String,
        val fileName: String,
        val url: String,
        val sizeBytes: Long,
        val sha256: String,
    )

    val CATALOG = listOf(
        ModelInfo(
            id = "needle",
            name = "Needle 3",
            description = "Membaca teks & notifikasi menjadi transaksi terstruktur",
            fileName = "needle3.cact",
            url = "https://huggingface.co/Cactus-Compute/needle3/resolve/d6c7d6a2e9655505e0f8e23339356dd1705900eb/needle3.cact",
            sizeBytes = 35335380L,
            sha256 = "c9d915eca282ed42d1a09b143b592adb4cc6744ffe2d294adf5cfc5548170c38",
        ),
        ModelInfo(
            id = "mirage",
            name = "Mirage",
            description = "Membaca foto struk & gambar menjadi transaksi terstruktur",
            fileName = "mirage.cact",
            url = "https://huggingface.co/Cactus-Compute/mirage/resolve/76c1e9e53381aca8fc3843c636216c96ff220122/mirage.cact",
            sizeBytes = 21611043L,
            sha256 = "4249a0f7515272ff76b9414bec17d7e7daf84b15b66c7fb4f17fce1e66f9f237",
        ),
        ModelInfo(
            id = "whistle",
            name = "Whistle ID",
            description = "Transkripsi suara bahasa Indonesia di perangkat",
            fileName = "whistle-id-v6-soup50.cact",
            url = "https://github.com/mufidhadi/loca/releases/download/models-v1/whistle-id-v6-soup50.cact",
            sizeBytes = 29346940L,
            sha256 = "585d8d3128326a2799e85bf246baae2f4f6adb4248003c59f99138180c224828",
        ),
    )

    fun modelDir(ctx: Context): File = File(ctx.filesDir, "models").apply { mkdirs() }

    fun info(id: String): ModelInfo? = CATALOG.firstOrNull { it.id == id }

    fun file(ctx: Context, id: String): File? = info(id)?.let { File(modelDir(ctx), it.fileName) }

    /** A downloaded model must exist and be close to its expected size. */
    fun isDownloaded(ctx: Context, id: String): Boolean {
        val info = info(id) ?: return false
        val f = file(ctx, id) ?: return false
        return f.exists() && f.length() >= (info.sizeBytes * 0.95).toLong()
    }

    fun statusJson(ctx: Context): String {
        val arr = JSONArray()
        for (m in CATALOG) {
            val f = file(ctx, m.id)
            val o = JSONObject()
            o.put("id", m.id)
            o.put("name", m.name)
            o.put("description", m.description)
            o.put("fileName", m.fileName)
            o.put("url", m.url)
            o.put("sizeBytes", m.sizeBytes)
            o.put("sha256", m.sha256)
            o.put("downloaded", isDownloaded(ctx, m.id))
            o.put("fileSize", if (f != null && f.exists()) f.length() else 0L)
            o.put("loaded", CactusEngine.isLoaded(m.id))
            arr.put(o)
        }
        return arr.toString()
    }
}
