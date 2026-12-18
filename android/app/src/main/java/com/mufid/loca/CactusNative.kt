package com.mufid.loca

object CactusNative {
    init {
        System.loadLibrary("cactusjni")
    }

    external fun nativeLoad(data: ByteArray): Int
    external fun nativeModels(): Int
    external fun nativeInit(systemPrompt: String, toolsJson: String, toolIndexPath: String): Int
    external fun nativeComplete(input: String, maxNewTokens: Int): String
    external fun nativeDescribe(rgb: ByteArray, width: Int, height: Int, optionsJson: String, language: String): String
    external fun nativeTranscribe(pcm: FloatArray, language: String): String
    external fun nativeReset()
    external fun nativeSetThreads(threads: Int)
    external fun nativeLastError(): String
}
