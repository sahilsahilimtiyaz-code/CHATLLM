#include <jni.h>
#include <android/log.h>
#include <algorithm>
#include <atomic>
#include <chrono>
#include <mutex>
#include <string>
#include <vector>

#if HAVE_LLAMA_CPP
#include "llama.h"
#endif

#define LOG_TAG "PocketLlamaJNI"
#define LOGI(...) __android_log_print(ANDROID_LOG_INFO, LOG_TAG, __VA_ARGS__)
#define LOGE(...) __android_log_print(ANDROID_LOG_ERROR, LOG_TAG, __VA_ARGS__)

namespace {
std::mutex g_engine_mutex;
std::atomic<bool> g_abort_requested{false};

#if HAVE_LLAMA_CPP
llama_model* g_model = nullptr;
llama_context* g_ctx = nullptr;
bool g_backend_initialized = false;

ggml_type parse_kv_type(const std::string& kv) {
    if (kv == "FP16") return GGML_TYPE_F16;
    if (kv == "Q4_0") return GGML_TYPE_Q4_0;
    return GGML_TYPE_Q8_0;
}

bool is_valid_utf8_complete(const std::string& s) {
    size_t i = 0;
    while (i < s.size()) {
        unsigned char c = static_cast<unsigned char>(s[i]);
        size_t len = 0;
        if ((c & 0x80) == 0) len = 1;
        else if ((c & 0xE0) == 0xC0) len = 2;
        else if ((c & 0xF0) == 0xE0) len = 3;
        else if ((c & 0xF8) == 0xF0) len = 4;
        else return true;
        if (i + len > s.size()) return false;
        i += len;
    }
    return true;
}
#endif
} // namespace

extern "C" {

JNIEXPORT jboolean JNICALL
Java_com_pocketllm_app_LlamaNative_nativeIsAvailable(JNIEnv*, jobject) {
#if HAVE_LLAMA_CPP
    return JNI_TRUE;
#else
    return JNI_FALSE;
#endif
}

JNIEXPORT jint JNICALL
Java_com_pocketllm_app_LlamaNative_nativeLoadModel(
    JNIEnv* env,
    jobject,
    jstring jModelPath,
    jint nGpuLayers,
    jint nCtx,
    jint nBatch,
    jint nThreads,
    jboolean flashAttn,
    jstring jKvType,
    jboolean useMmap,
    jboolean useMlock
) {
#if HAVE_LLAMA_CPP
    std::lock_guard<std::mutex> lock(g_engine_mutex);

    if (!g_backend_initialized) {
        llama_backend_init();
        g_backend_initialized = true;
    }

    if (g_ctx != nullptr) {
        llama_free(g_ctx);
        g_ctx = nullptr;
    }
    if (g_model != nullptr) {
        llama_model_free(g_model);
        g_model = nullptr;
    }

    const char* pathChars = env->GetStringUTFChars(jModelPath, nullptr);
    const char* kvChars = env->GetStringUTFChars(jKvType, nullptr);
    std::string modelPath(pathChars ? pathChars : "");
    std::string kvType(kvChars ? kvChars : "Q8_0");
    if (pathChars) env->ReleaseStringUTFChars(jModelPath, pathChars);
    if (kvChars) env->ReleaseStringUTFChars(jKvType, kvChars);

    llama_model_params mparams = llama_model_default_params();
    mparams.n_gpu_layers = nGpuLayers;
    mparams.use_mmap = (useMmap == JNI_TRUE);
    mparams.use_mlock = (useMlock == JNI_TRUE);

    g_model = llama_model_load_from_file(modelPath.c_str(), mparams);
    if (g_model == nullptr) {
        LOGE("Failed to load GGUF model: %s", modelPath.c_str());
        return -1;
    }

    llama_context_params cparams = llama_context_default_params();
    cparams.n_ctx = static_cast<uint32_t>(nCtx > 0 ? nCtx : 4096);
    cparams.n_batch = static_cast<uint32_t>(nBatch > 0 ? nBatch : 512);
    cparams.n_threads = nThreads > 0 ? nThreads : 4;
    cparams.n_threads_batch = cparams.n_threads;
    cparams.flash_attn = (flashAttn == JNI_TRUE);
    cparams.type_k = parse_kv_type(kvType);
    cparams.type_v = parse_kv_type(kvType);

    g_ctx = llama_init_from_model(g_model, cparams);
    if (g_ctx == nullptr) {
        LOGE("Failed to allocate llama_context (OOM or invalid ctx params)");
        llama_model_free(g_model);
        g_model = nullptr;
        return -2;
    }

    int layers = llama_model_n_layer(g_model);
    LOGI("Loaded GGUF successfully (%d layers, ctx=%u)", layers, cparams.n_ctx);
    return layers;
#else
    return -99;
#endif
}

JNIEXPORT void JNICALL
Java_com_pocketllm_app_LlamaNative_nativeUnloadModel(JNIEnv*, jobject) {
#if HAVE_LLAMA_CPP
    g_abort_requested.store(true);
    std::lock_guard<std::mutex> lock(g_engine_mutex);
    if (g_ctx != nullptr) {
        llama_free(g_ctx);
        g_ctx = nullptr;
    }
    if (g_model != nullptr) {
        llama_model_free(g_model);
        g_model = nullptr;
    }
#endif
}

JNIEXPORT void JNICALL
Java_com_pocketllm_app_LlamaNative_nativeAbort(JNIEnv*, jobject) {
    g_abort_requested.store(true);
}

JNIEXPORT jstring JNICALL
Java_com_pocketllm_app_LlamaNative_nativeApplyChatTemplate(
    JNIEnv* env,
    jobject,
    jobjectArray jRoles,
    jobjectArray jContents
) {
#if HAVE_LLAMA_CPP
    std::lock_guard<std::mutex> lock(g_engine_mutex);
    if (g_model == nullptr) {
        return env->NewStringUTF("");
    }
    jsize count = env->GetArrayLength(jRoles);
    std::vector<std::string> rolesStorage(count);
    std::vector<std::string> contentsStorage(count);
    std::vector<llama_chat_message> msgs(count);

    for (jsize i = 0; i < count; ++i) {
        auto rObj = static_cast<jstring>(env->GetObjectArrayElement(jRoles, i));
        auto cObj = static_cast<jstring>(env->GetObjectArrayElement(jContents, i));
        const char* rStr = env->GetStringUTFChars(rObj, nullptr);
        const char* cStr = env->GetStringUTFChars(cObj, nullptr);
        rolesStorage[i] = rStr ? rStr : "user";
        contentsStorage[i] = cStr ? cStr : "";
        if (rStr) env->ReleaseStringUTFChars(rObj, rStr);
        if (cStr) env->ReleaseStringUTFChars(cObj, cStr);
        env->DeleteLocalRef(rObj);
        env->DeleteLocalRef(cObj);
        msgs[i] = { rolesStorage[i].c_str(), contentsStorage[i].c_str() };
    }

    const char* tmpl = llama_model_chat_template(g_model, nullptr);
    int32_t needed = llama_chat_apply_template(tmpl, msgs.data(), msgs.size(), true, nullptr, 0);
    if (needed < 0) {
        return env->NewStringUTF("");
    }
    std::vector<char> formatted(static_cast<size_t>(needed) + 1, '\0');
    llama_chat_apply_template(tmpl, msgs.data(), msgs.size(), true, formatted.data(), formatted.size());
    return env->NewStringUTF(formatted.data());
#else
    return env->NewStringUTF("");
#endif
}

JNIEXPORT jint JNICALL
Java_com_pocketllm_app_LlamaNative_nativeGenerateStream(
    JNIEnv* env,
    jobject,
    jstring jPrompt,
    jfloat temperature,
    jfloat topP,
    jint topK,
    jfloat minP,
    jfloat repeatPenalty,
    jint seed,
    jint maxTokens,
    jobject callback
) {
#if HAVE_LLAMA_CPP
    std::lock_guard<std::mutex> lock(g_engine_mutex);
    if (g_model == nullptr || g_ctx == nullptr) {
        return -1;
    }

    g_abort_requested.store(false);
    const char* promptChars = env->GetStringUTFChars(jPrompt, nullptr);
    std::string prompt(promptChars ? promptChars : "");
    if (promptChars) env->ReleaseStringUTFChars(jPrompt, promptChars);

    jclass cbClass = env->GetObjectClass(callback);
    jmethodID onTokenMethod = env->GetMethodID(cbClass, "onToken", "(Ljava/lang/String;FFII)V");
    if (!onTokenMethod) {
        return -2;
    }

    llama_kv_cache_clear(g_ctx);

    const llama_vocab* vocab = llama_model_get_vocab(g_model);
    int32_t n_prompt = -llama_tokenize(vocab, prompt.c_str(), static_cast<int32_t>(prompt.size()), nullptr, 0, true, true);
    if (n_prompt <= 0) n_prompt = 1;
    std::vector<llama_token> prompt_tokens(static_cast<size_t>(n_prompt));
    if (llama_tokenize(vocab, prompt.c_str(), static_cast<int32_t>(prompt.size()), prompt_tokens.data(), n_prompt, true, true) < 0) {
        return -3;
    }

    auto t_start = std::chrono::steady_clock::now();
    llama_batch batch = llama_batch_get_one(prompt_tokens.data(), static_cast<int32_t>(prompt_tokens.size()));
    if (llama_decode(g_ctx, batch) != 0) {
        return -4;
    }
    auto t_prefill_end = std::chrono::steady_clock::now();

    double prefillMs = std::chrono::duration<double, std::milli>(t_prefill_end - t_start).count();
    float prefillTokPerSec = prefillMs > 1.0 ? static_cast<float>((prompt_tokens.size() * 1000.0) / prefillMs) : 0.0f;
    int ttftMs = static_cast<int>(prefillMs);

    auto sparams = llama_sampler_chain_default_params();
    llama_sampler* smpl = llama_sampler_chain_init(sparams);
    llama_sampler_chain_add(smpl, llama_sampler_init_penalties(64, repeatPenalty, 0.0f, 0.0f));
    llama_sampler_chain_add(smpl, llama_sampler_init_top_k(topK > 0 ? topK : 40));
    llama_sampler_chain_add(smpl, llama_sampler_init_top_p(topP > 0.0f ? topP : 0.9f, 1));
    llama_sampler_chain_add(smpl, llama_sampler_init_min_p(minP >= 0.0f ? minP : 0.05f, 1));
    llama_sampler_chain_add(smpl, llama_sampler_init_temp(temperature >= 0.0f ? temperature : 0.7f));
    llama_sampler_chain_add(smpl, llama_sampler_init_dist(seed >= 0 ? static_cast<uint32_t>(seed) : LLAMA_DEFAULT_SEED));

    std::string utf8Buffer;
    int generatedCount = 0;
    const int n_ctx = static_cast<int>(llama_n_ctx(g_ctx));

    for (int step = 0; step < maxTokens; ++step) {
        if (g_abort_requested.load()) break;
        if (static_cast<int>(prompt_tokens.size()) + step >= n_ctx - 2) break;

        llama_token new_token = llama_sampler_sample(smpl, g_ctx, -1);
        if (llama_vocab_is_eog(vocab, new_token)) break;

        char pieceBuf[256];
        int n = llama_token_to_piece(vocab, new_token, pieceBuf, sizeof(pieceBuf), 0, false);
        if (n > 0) {
            utf8Buffer.append(pieceBuf, static_cast<size_t>(n));
            if (is_valid_utf8_complete(utf8Buffer)) {
                generatedCount++;
                auto now = std::chrono::steady_clock::now();
                double decodeSec = std::max(0.02, std::chrono::duration<double>(now - t_prefill_end).count());
                float decodeTokSec = static_cast<float>(generatedCount / decodeSec);

                jstring jPiece = env->NewStringUTF(utf8Buffer.c_str());
                env->CallVoidMethod(callback, onTokenMethod, jPiece, decodeTokSec, prefillTokPerSec, ttftMs, generatedCount);
                env->DeleteLocalRef(jPiece);
                utf8Buffer.clear();
            }
        }

        llama_batch next_batch = llama_batch_get_one(&new_token, 1);
        if (llama_decode(g_ctx, next_batch) != 0) break;
    }

    if (!utf8Buffer.empty()) {
        generatedCount++;
        auto now = std::chrono::steady_clock::now();
        double decodeSec = std::max(0.02, std::chrono::duration<double>(now - t_prefill_end).count());
        float decodeTokSec = static_cast<float>(generatedCount / decodeSec);
        jstring jPiece = env->NewStringUTF(utf8Buffer.c_str());
        env->CallVoidMethod(callback, onTokenMethod, jPiece, decodeTokSec, prefillTokPerSec, ttftMs, generatedCount);
        env->DeleteLocalRef(jPiece);
    }

    llama_sampler_free(smpl);
    return static_cast<jint>(prompt_tokens.size());
#else
    return -99;
#endif
}

} // extern "C"
