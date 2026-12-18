package com.mufid.loca

import android.content.Context

/** User preferences for confidence-gated auto capture (notification pipeline). */
object LocaSettings {
    private const val PREFS = "loca_prefs"
    private const val KEY_THRESHOLD = "approval_threshold"
    private const val KEY_ALLOW_BELOW = "approval_allow_below"

    const val DEFAULT_THRESHOLD = 0.65
    const val DEFAULT_ALLOW_BELOW = true

    data class Approval(val threshold: Double, val allowBelowThreshold: Boolean)

    private fun prefs(ctx: Context) = ctx.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    fun approval(ctx: Context): Approval {
        val p = prefs(ctx)
        val t = p.getFloat(KEY_THRESHOLD, DEFAULT_THRESHOLD.toFloat()).toDouble().coerceIn(0.0, 1.0)
        return Approval(t, p.getBoolean(KEY_ALLOW_BELOW, DEFAULT_ALLOW_BELOW))
    }

    fun setApproval(ctx: Context, threshold: Double, allowBelowThreshold: Boolean) {
        prefs(ctx).edit()
            .putFloat(KEY_THRESHOLD, threshold.coerceIn(0.0, 1.0).toFloat())
            .putBoolean(KEY_ALLOW_BELOW, allowBelowThreshold)
            .apply()
    }
}
