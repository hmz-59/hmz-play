package com.hmz.pro

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.provider.Settings
import com.hmz.pro.data.Day
import com.hmz.pro.data.Nav
import com.hmz.pro.data.Panel
import com.hmz.pro.data.Sync

/**
 * Car switched on: the screen boots (or wakes up) and the driver lands straight on his GPS with the
 * HMZ panel on top, already linked to his phone. Head units send different "boot" signals, so we
 * listen to all the common ones.
 */
class BootReceiver : BroadcastReceiver() {
    override fun onReceive(ctx: Context, intent: Intent) {
        val p = ctx.getSharedPreferences("pro", Context.MODE_PRIVATE)
        if (!p.getBoolean("autostart", true)) return
        // tout est maintenant dans HMZ Play : l'ancienne appli séparée ne se lance plus toute seule
        if (runCatching { androidx.core.content.pm.PackageInfoCompat.getLongVersionCode(ctx.packageManager.getPackageInfo("com.hmz.play", 0)) >= 54 }.getOrDefault(false)) return
        val now = System.currentTimeMillis()
        if (now - p.getLong("last_auto", 0) < 60_000) return       // several signals for the same start
        p.edit().putLong("last_auto", now).apply()
        Day.load(ctx)
        Sync.start(ctx)
        if (!Settings.canDrawOverlays(ctx)) {
            ctx.startActivity(Intent(ctx, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            return
        }
        Day.goOnline()
        Panel.expanded.value = true
        PanelService.start(ctx)
        // HMZ Play est l'écran d'accueil : c'est lui qui ouvre déjà le GPS en écran partagé, on ne fait qu'ajouter le panneau
        val home = ctx.packageManager.resolveActivity(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME), 0)?.activityInfo?.packageName
        if (home != "com.hmz.play") Nav.openGps(ctx)
    }
}
