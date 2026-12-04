package com.hmz.play.data

import android.accessibilityservice.AccessibilityService
import android.app.Activity
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.view.accessibility.AccessibilityEvent
import com.hmz.play.MainActivity

/**
 * Accessibility service whose only job is the system "split screen" action. Android doesn't let a
 * normal app put another app in split screen, but an enabled accessibility service can.
 */
class SplitService : AccessibilityService() {
    private var dock: Dock? = null
    private var callPanel: CallPanel? = null
    private var hmz: HmzOverlay? = null

    /** HMZ Play drawn over the head unit's Bluetooth app ("son garanti" mode). */
    fun overlay(): HmzOverlay = hmz ?: HmzOverlay(this).also { hmz = it }
    fun overlayShown() = hmz?.shown == true
    private var homes: Set<String> = emptySet()
    private var lastPkg: String? = null

    override fun onServiceConnected() {
        instance = this
        dock = Dock(this)
        callPanel = CallPanel(this).also { it.start() }
        homes = packageManager.queryIntentActivities(
            Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME), 0,
        ).map { it.activityInfo.packageName }.toSet() - packageName
        androidx.core.content.ContextCompat.registerReceiver(this, object : android.content.BroadcastReceiver() {
            override fun onReceive(c: android.content.Context, i: Intent) { hmz?.let { it.refreshKey++ } }
        }, android.content.IntentFilter().apply {
            addAction(Intent.ACTION_PACKAGE_ADDED); addAction(Intent.ACTION_PACKAGE_REMOVED); addDataScheme("package")
        }, androidx.core.content.ContextCompat.RECEIVER_EXPORTED)
    }

    override fun onUnbind(intent: Intent?): Boolean {
        dock?.release()
        dock = null
        hmz?.release()
        hmz = null
        callPanel?.release()
        callPanel = null
        instance = null
        return super.onUnbind(intent)
    }

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        if (event?.eventType != AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) return
        val pkg = event.packageName?.toString() ?: return
        // Nos propres fenêtres (barre, carte de réservation, alertes) ne veulent pas dire que HMZ Play est revenu devant :
        // seul l'écran HMZ Play lui-même (une Activity) compte.
        if (pkg == packageName && event.className?.toString()?.endsWith("Activity") != true) return
        if (pkg == lastPkg) return
        when {
            pkg == packageName -> { lastPkg = pkg; dock?.hide(); com.hmz.play.pro.Popup.poke() }
            pkg in homes -> { lastPkg = pkg; hmz?.hide(); dock?.hide() }
            // Ignore system bars, keyboards, dialogs: they don't change the app on screen.
            packageManager.getLaunchIntentForPackage(pkg) == null -> Unit
            else -> {
                // Another app opened (Spotify, Waze, settings…): the HMZ layer steps aside.
                // The Bluetooth app itself is what's meant to sit under the layer.
                if (!com.hmz.play.ResultProxyActivity.active && pkg != AudioSource.findPackage(this)) hmz?.hide()
                lastPkg = pkg
                Shell.record(this, pkg)
                refresh(pkg)
            }
        }
    }

    /** Called by HMZ Play when its own visibility changes. */
    /** L'appli réellement au premier plan (vue par le service d'accessibilité). */
    val front: String? get() = lastPkg

    /** HMZ Play est-il ce que le chauffeur voit ? (« Son garanti » : HMZ est posé sur l'appli Bluetooth.) */
    fun hmzOnTop(p: String? = lastPkg): Boolean =
        p == null || p == packageName || p in homes || (Shell.hmzVisible && p == AudioSource.findPackage(this))

    fun refresh(pkg: String? = lastPkg) {
        val p = pkg ?: return
        // On se fie à l'appli vraiment devant (Waze…), pas à l'indicateur HMZ qui peut rester « visible » en mode Son garanti.
        if (hmzOnTop(p)) dock?.hide() else dock?.show(p)
        com.hmz.play.pro.Popup.poke()
    }

    fun showDockFor(pkg: String) {
        lastPkg = pkg
        Handler(Looper.getMainLooper()).postDelayed({ refresh(pkg) }, 350)
    }

    override fun onInterrupt() = Unit

    companion object {
        @Volatile
        var instance: SplitService? = null
    }
}

object Split {
    private val NAVIGATION = listOf("com.waze", "com.google.android.apps.maps", "app.organicmaps", "com.here.app.maps", "net.osmand")
    private val main = Handler(Looper.getMainLooper())

    fun isNavigation(pkg: String) = pkg in NAVIGATION

    /** Process-wide: true once Waze was auto-opened since the head unit started. */
    @Volatile
    var autoOpenedThisBoot = false

    /** GPS choisi par le chauffeur (demandé à la première ouverture). */
    const val HMZ_NAV = "hmz"

    fun navChoice(ctx: Context): String? {
        val p = prefs(ctx)
        // GPS intégré HMZ par défaut (comme CarPlay : tout reste dans le même écran) ; Waze reste au choix.
        if (!p.getBoolean("nav_default_hmz", false)) p.edit().putBoolean("nav_default_hmz", true).putString("nav_pkg", HMZ_NAV).apply()
        return p.getString("nav_pkg", null)?.takeIf { it == HMZ_NAV || ctx.packageManager.getLaunchIntentForPackage(it) != null }
    }
    fun internalNav(ctx: Context) = navChoice(ctx) == HMZ_NAV
    fun setNavChoice(ctx: Context, pkg: String) = prefs(ctx).edit().putString("nav_pkg", pkg).apply()

    /** GPS installés sur la tablette : les connus d'abord, puis tout ce qui ouvre une adresse. */
    fun navApps(ctx: Context): List<Pair<String, String>> {
        val pm = ctx.packageManager
        val geo = runCatching { pm.queryIntentActivities(Intent(Intent.ACTION_VIEW, Uri.parse("geo:50.63,3.06?q=Lille")), 0).map { it.activityInfo.packageName } }.getOrDefault(emptyList())
        return listOf("GPS HMZ (intégré)" to HMZ_NAV) + (NAVIGATION + geo).distinct().filter { it != ctx.packageName && pm.getLaunchIntentForPackage(it) != null }
            .map { p -> (runCatching { pm.getApplicationLabel(pm.getApplicationInfo(p, 0)).toString() }.getOrDefault(p)) to p }
    }

    fun navPackage(ctx: Context): String? =
        navChoice(ctx) ?: NAVIGATION.firstOrNull { ctx.packageManager.getLaunchIntentForPackage(it) != null }

    /** Ramène l'écran HMZ Play devant (depuis la barre par-dessus une autre appli, par ex.). */
    fun backToHmz(ctx: Context) {
        if (ctx is Activity && Shell.hmzVisible) return
        runCatching { ctx.startActivity(Intent(ctx, com.hmz.play.MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_REORDER_TO_FRONT)) }
    }

    fun serviceEnabled(): Boolean = SplitService.instance != null

    fun openAccessibilitySettings(ctx: Context) {
        runCatching {
            ctx.startActivity(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        }
    }

    /**
     * Starts guidance to a destination with a Waze deep link (free, official), in split screen.
     * Falls back to any maps app (geo: link) when Waze isn't installed.
     */
    fun navigateTo(ctx: Context, destination: String) {
        val q = Uri.encode(destination.trim())
        addRecent(ctx, destination.trim())
        if (internalNav(ctx)) { Guide.navigate(ctx, destination); backToHmz(ctx); return }
        val p = navPackage(ctx)
        if (p != null && p != WAZE) {
            openNavigation(ctx, intents = listOfNotNull(
                if (p == "com.google.android.apps.maps") Intent(Intent.ACTION_VIEW, Uri.parse("google.navigation:q=$q")).setPackage(p) else null,
                Intent(Intent.ACTION_VIEW, Uri.parse("geo:0,0?q=$q")).setPackage(p),
                Intent(Intent.ACTION_VIEW, Uri.parse("geo:0,0?q=$q")),
            ))
            return
        }
        openNavigation(
            ctx,
            intents = listOf(
                // waze:// works on every Waze version (5.9.5.4 included); waze.com/ul as second choice.
                Intent(Intent.ACTION_VIEW, Uri.parse("waze://?q=$q&navigate=yes")).setPackage(WAZE),
                Intent(Intent.ACTION_VIEW, Uri.parse("https://waze.com/ul?q=$q&navigate=yes")).setPackage(WAZE),
                Intent(Intent.ACTION_VIEW, Uri.parse("geo:0,0?q=$q")),
            ),
        )
    }

    /** Guidance to exact coordinates (fuel station, station, airport…). */
    fun navigateToCoords(ctx: Context, lat: Double, lon: Double, label: String) {
        if (lat.isNaN() || lon.isNaN()) { navigateTo(ctx, label); return }
        val ll = "%.6f,%.6f".format(java.util.Locale.US, lat, lon)
        if (internalNav(ctx)) { Guide.navigateTo(ctx, lat, lon, label); backToHmz(ctx); return }
        val p = navPackage(ctx)
        if (p != null && p != WAZE) {
            openNavigation(ctx, intents = listOfNotNull(
                if (p == "com.google.android.apps.maps") Intent(Intent.ACTION_VIEW, Uri.parse("google.navigation:q=$ll")).setPackage(p) else null,
                Intent(Intent.ACTION_VIEW, Uri.parse("geo:$ll?q=$ll(${Uri.encode(label)})")).setPackage(p),
                Intent(Intent.ACTION_VIEW, Uri.parse("geo:$ll?q=$ll(${Uri.encode(label)})")),
            ))
            return
        }
        openNavigation(
            ctx,
            intents = listOf(
                Intent(Intent.ACTION_VIEW, Uri.parse("waze://?ll=$ll&navigate=yes")).setPackage(WAZE),
                Intent(Intent.ACTION_VIEW, Uri.parse("https://waze.com/ul?ll=$ll&navigate=yes")).setPackage(WAZE),
                Intent(Intent.ACTION_VIEW, Uri.parse("geo:$ll?q=$ll(${Uri.encode(label)})")),
            ),
        )
    }

    private const val WAZE = "com.waze"

    fun recents(ctx: Context): List<String> =
        prefs(ctx).getString("recents", "").orEmpty().split('\n').filter { it.isNotBlank() }

    private fun addRecent(ctx: Context, d: String) {
        if (d.isBlank()) return
        val list = (listOf(d) + recents(ctx).filterNot { it.equals(d, ignoreCase = true) }).take(6)
        prefs(ctx).edit().putString("recents", list.joinToString("\n")).apply()
    }

    fun home(ctx: Context): String? = prefs(ctx).getString("fav_home", null)
    fun work(ctx: Context): String? = prefs(ctx).getString("fav_work", null)
    fun setHome(ctx: Context, v: String) = prefs(ctx).edit().putString("fav_home", v.trim()).apply()
    fun setWork(ctx: Context, v: String) = prefs(ctx).edit().putString("fav_work", v.trim()).apply()

    private fun prefs(ctx: Context) = ctx.getSharedPreferences("ui", Context.MODE_PRIVATE)
    // Au démarrage on reste sur l'accueil HMZ (Waze en plein écran cachait tout) : à activer soi-même si on veut.
    fun autoOpen(ctx: Context) = prefs(ctx).getBoolean("auto_nav_full", false)
    fun setAutoOpen(ctx: Context, on: Boolean) = prefs(ctx).edit().putBoolean("auto_nav_full", on).apply()
    /** Ancien mode écran partagé : désactivé (jugé illisible), le GPS s'ouvre toujours en plein écran. */
    fun splitScreen(ctx: Context) = false

    /**
     * Opens the navigation app (Waze first) on the left half and HMZ Play on the right half.
     * Falls back to full screen when the tablet can't do split screen.
     */
    fun openNavigation(ctx: Context, pkg: String? = null, intent: Intent? = null, intents: List<Intent>? = null) {
        // GPS HMZ : on reste dans HMZ Play (comme CarPlay), la recherche d'adresse s'ouvre sur la carte.
        if (pkg == null && intent == null && intents == null && internalNav(ctx)) {
            backToHmz(ctx)
            com.hmz.play.ui.Ui.searchOpen = !Guide.active()
            return
        }
        // Première fois : on demande au chauffeur son GPS (Waze, Google Maps…), une seule fois.
        if (pkg == null && intent == null && intents == null && navChoice(ctx) == null && navApps(ctx).size > 1 && ctx is Activity) {
            com.hmz.play.ui.Setup.askGps = true
            return
        }
        val candidates = intents ?: listOfNotNull(intent ?: run {
            val p = pkg ?: navPackage(ctx) ?: run { Apps.openNavigation(ctx); return }
            ctx.packageManager.getLaunchIntentForPackage(p) ?: run { Apps.openNavigation(ctx); return }
        })
        val pm = ctx.packageManager
        // first candidate that an installed app can actually open
        val launch = candidates.firstOrNull { it.resolveActivity(pm) != null }
            ?: run { Apps.openNavigation(ctx); return }
        launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)

        // Plus d'écran partagé : le GPS s'ouvre en plein écran, la barre CarPlay HMZ reste par-dessus (service d'accessibilité).
        if (!splitScreen(ctx)) {
            if (runCatching { ctx.startActivity(launch) }.isFailure) { Apps.openNavigation(ctx); return }
            SplitService.instance?.let { svc -> launch.`package`?.let { svc.showDockFor(it) } ?: launch.component?.packageName?.let { svc.showDockFor(it) } }
            return
        }

        val activity = ctx as? Activity
        if (activity != null && activity.isInMultiWindowMode) {
            // Already split: put the navigation app in the other half.
            launch.addFlags(Intent.FLAG_ACTIVITY_LAUNCH_ADJACENT)
            runCatching { ctx.startActivity(launch) }
            return
        }

        val svc = SplitService.instance
        if (svc == null) {
            // Without the accessibility service: ask Android 9 directly to open the app in split screen
            // (left/top half), then put HMZ Play in the other half.
            val opts = runCatching {
                val o = android.app.ActivityOptions.makeBasic()
                o.javaClass.getMethod("setLaunchWindowingMode", Int::class.javaPrimitiveType).invoke(o, 3) // SPLIT_SCREEN_PRIMARY
                o.toBundle()
            }.getOrNull()
            val started = opts != null && runCatching { ctx.startActivity(launch, opts) }.isSuccess
            if (!started && runCatching { ctx.startActivity(launch) }.isFailure) { Apps.openNavigation(ctx); return }
            if (started) {
                main.postDelayed({
                    // SideActivity closes itself if Android didn't split the screen (Waze stays full screen).
                    runCatching {
                        ctx.startActivity(
                            Intent(ctx, com.hmz.play.SideActivity::class.java).addFlags(
                                Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_LAUNCH_ADJACENT,
                            ),
                        )
                    }
                }, 900)
            } else {
                android.widget.Toast.makeText(ctx, "Pour avoir Waze à côté de HMZ Play : Réglages HMZ › Barre CarPlay › Activer", android.widget.Toast.LENGTH_LONG).show()
            }
            return
        }
        if (runCatching { ctx.startActivity(launch) }.isFailure) { Apps.openNavigation(ctx); return }

        // Waze is now in front: split it (it becomes the left/top half), then bring HMZ Play into the other half.
        main.postDelayed({
            if (svc.performGlobalAction(AccessibilityService.GLOBAL_ACTION_TOGGLE_SPLIT_SCREEN)) {
                main.postDelayed({
                    runCatching {
                        svc.startActivity(
                            Intent(svc, com.hmz.play.SideActivity::class.java).addFlags(
                                Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_LAUNCH_ADJACENT,
                            ),
                        )
                    }
                }, 750)
            }
        }, 1300)
    }
}
