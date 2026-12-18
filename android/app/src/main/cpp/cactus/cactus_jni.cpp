// JNI bridge for Cactus 4.2.2 runtime (prebuilt libcactus.a android-arm64).
// Loca uses three Cactus models in the same engine process:
//   - Needle 3  (text)   : cactus_load + cactus_init(tools) + cactus_complete
//   - Mirage    (vision) : cactus_load + cactus_describe
//   - Whistle ID (speech): cactus_load + cactus_transcribe (language "id")
#include <jni.h>
#include <string>
#include <vector>
#include <android/log.h>
#include "cactus.h"

#define TAG "LocaCactusJNI"
#define LOGE(...) __android_log_print(ANDROID_LOG_ERROR, TAG, __VA_ARGS__)

static std::string jstr(JNIEnv *env, jstring s) {
    if (!s) return std::string();
    const char *c = env->GetStringUTFChars(s, nullptr);
    std::string out(c ? c : "");
    if (c) env->ReleaseStringUTFChars(s, c);
    return out;
}

static jstring mkstr(JNIEnv *env, const std::string &s) {
    return env->NewStringUTF(s.c_str());
}

static std::string errstr(const char *fallback) {
    const char *e = cactus_last_error();
    return (e && e[0]) ? std::string(e) : std::string(fallback);
}

extern "C" {

JNIEXPORT jint JNICALL
Java_com_mufid_loca_CactusNative_nativeLoad(JNIEnv *env, jobject, jbyteArray data) {
    jsize n = env->GetArrayLength(data);
    std::vector<unsigned char> buf((size_t)n);
    env->GetByteArrayRegion(data, 0, n, reinterpret_cast<jbyte *>(buf.data()));
    int rc = cactus_load(buf.data(), (unsigned long long)n);
    if (rc < 0) LOGE("cactus_load failed: %s", errstr("(null)").c_str());
    return rc;
}

JNIEXPORT jint JNICALL
Java_com_mufid_loca_CactusNative_nativeModels(JNIEnv *, jobject) {
    return cactus_models();
}

JNIEXPORT jint JNICALL
Java_com_mufid_loca_CactusNative_nativeInit(JNIEnv *env, jobject, jstring systemPrompt, jstring toolsJson, jstring toolIndexPath) {
    std::string sys = jstr(env, systemPrompt);
    std::string tools = jstr(env, toolsJson);
    std::string idx = jstr(env, toolIndexPath);
    const char *idxp = idx.empty() ? nullptr : idx.c_str();
    int rc = cactus_init(sys.c_str(), tools.c_str(), idxp);
    if (rc < 0) LOGE("cactus_init failed: %s", errstr("(null)").c_str());
    return rc;
}

JNIEXPORT jstring JNICALL
Java_com_mufid_loca_CactusNative_nativeComplete(JNIEnv *env, jobject, jstring input, jint maxNewTokens) {
    std::string in = jstr(env, input);
    std::vector<char> out(1 << 20);
    out[0] = 0;
    int rc = cactus_complete(in.c_str(), nullptr, 0, (int)maxNewTokens, out.data(), (int)out.size());
    if (rc < 0) return mkstr(env, errstr("cactus_complete failed"));
    return mkstr(env, std::string(out.data()));
}

JNIEXPORT jstring JNICALL
Java_com_mufid_loca_CactusNative_nativeDescribe(JNIEnv *env, jobject, jbyteArray rgb, jint width, jint height, jstring optionsJson, jstring language) {
    jsize n = env->GetArrayLength(rgb);
    std::vector<unsigned char> buf((size_t)n);
    env->GetByteArrayRegion(rgb, 0, n, reinterpret_cast<jbyte *>(buf.data()));
    std::string opts = jstr(env, optionsJson);
    std::string lang = jstr(env, language);
    std::vector<char> out(16 << 20);
    out[0] = 0;
    int rc = cactus_describe(buf.data(), (int)width, (int)height, opts.c_str(),
                             lang.empty() ? nullptr : lang.c_str(), nullptr,
                             out.data(), (int)out.size());
    if (rc < 0) return mkstr(env, errstr("cactus_describe failed"));
    return mkstr(env, std::string(out.data()));
}

// PCM float samples in [-1, 1], 16 kHz mono.
JNIEXPORT jstring JNICALL
Java_com_mufid_loca_CactusNative_nativeTranscribe(JNIEnv *env, jobject, jfloatArray pcm, jstring language) {
    jsize n = env->GetArrayLength(pcm);
    std::vector<float> buf((size_t)n);
    env->GetFloatArrayRegion(pcm, 0, n, buf.data());
    std::string lang = jstr(env, language);
    const char *langp = lang.empty() ? nullptr : lang.c_str();
    std::vector<char> out(262144 + (n / 16000) * 4096);
    out[0] = 0;
    int rc = cactus_transcribe(buf.data(), (int)n, langp, nullptr, 0, out.data(), (int)out.size());
    if (rc < 0) return mkstr(env, errstr("cactus_transcribe failed"));
    return mkstr(env, std::string(out.data()));
}

JNIEXPORT void JNICALL
Java_com_mufid_loca_CactusNative_nativeReset(JNIEnv *, jobject) {
    cactus_reset();
}

JNIEXPORT void JNICALL
Java_com_mufid_loca_CactusNative_nativeSetThreads(JNIEnv *, jobject, jint threads) {
    cactus_set_threads((int)threads);
}

JNIEXPORT jstring JNICALL
Java_com_mufid_loca_CactusNative_nativeLastError(JNIEnv *env, jobject) {
    return mkstr(env, errstr(""));
}

} // extern "C"
