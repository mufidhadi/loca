package com.mufid.loca

import android.os.Handler
import android.os.Looper
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.modules.core.DeviceEventManagerModule

/** Bridge-side event emitter usable from anywhere in the process (e.g. NotificationListenerService). */
object LocaEvents {
    @Volatile
    private var reactContext: ReactApplicationContext? = null

    fun attach(ctx: ReactApplicationContext) {
        reactContext = ctx
    }

    fun detach(ctx: ReactApplicationContext) {
        if (reactContext === ctx) reactContext = null
    }

    fun emit(name: String, payload: String?) {
        val ctx = reactContext ?: return
        try {
            Handler(Looper.getMainLooper()).post {
                try {
                    ctx.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
                        .emit(name, payload)
                } catch (_: Throwable) {
                }
            }
        } catch (_: Throwable) {
        }
    }
}
