package com.pocketllm.app

object LlamaNative {
    interface TokenCallback {
        fun onToken(
            piece: String,
            decodeTokPerSec: Float,
            prefillTokPerSec: Float,
            ttftMs: Int,
            tokensGenerated: Int
        )
    }

    init {
        try {
            System.loadLibrary("pocketllama")
        } catch (_: UnsatisfiedLinkError) {
            // Native library unavailable in non-NDK test runs
        }
    }

    external fun nativeIsAvailable(): Boolean

    external fun nativeGetLastError(): String

    external fun nativeLoadModel(
        modelPath: String,
        nGpuLayers: Int,
        nCtx: Int,
        nBatch: Int,
        nThreads: Int,
        flashAttn: Boolean,
        kvType: String,
        useMmap: Boolean,
        useMlock: Boolean
    ): Int

    external fun nativeUnloadModel()

    external fun nativeAbort()

    external fun nativeApplyChatTemplate(
        roles: Array<String>,
        contents: Array<String>
    ): String

    external fun nativeGenerateStream(
        prompt: String,
        temperature: Float,
        topP: Float,
        topK: Int,
        minP: Float,
        repeatPenalty: Float,
        seed: Int,
        maxTokens: Int,
        callback: TokenCallback
    ): Int
}
