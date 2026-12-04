package com.hmz.pro.data

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.widget.Toast
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import java.time.LocalDate

/** The driver's settings, kept on the device. */
object ProPrefs {
    private fun p(ctx: Context) = ctx.getSharedPreferences("pro", Context.MODE_PRIVATE)
    fun name(ctx: Context) = p(ctx).getString("name", "").orEmpty()
    fun car(ctx: Context) = p(ctx).getString("car", "").orEmpty()
    fun gps(ctx: Context) = p(ctx).getString("gps", Gps.WAZE.id).orEmpty()
    fun goal(ctx: Context) = p(ctx).getInt("goal", 250)
    fun booking(ctx: Context) = p(ctx).getString("booking", "").orEmpty()
    fun wifiName(ctx: Context) = p(ctx).getString("wifi_name", "").orEmpty()
    fun wifiCode(ctx: Context) = p(ctx).getString("wifi_code", "").orEmpty()

    fun save(ctx: Context, name: String, car: String, gps: String, goal: Int, booking: String, wifiName: String, wifiCode: String) {
        p(ctx).edit()
            .putString("name", name.trim()).putString("car", car.trim()).putString("gps", gps)
            .putInt("goal", goal.coerceIn(10, 2000)).putString("booking", booking.trim())
            .putString("wifi_name", wifiName.trim()).putString("wifi_code", wifiCode.trim())
            .apply()
    }
}

/** The navigation app the driver keeps using; HMZ Pro sits on top of it. */
enum class Gps(val id: String, val label: String, val pkg: String?) {
    WAZE("waze", "Waze", "com.waze"),
    MAPS("maps", "Google Maps", "com.google.android.apps.maps"),
    OTHER("autre", "Autre GPS", null);

    companion object { fun of(id: String) = entries.firstOrNull { it.id == id } ?: WAZE }
}

object Nav {
    fun installed(ctx: Context, g: Gps): Boolean =
        g.pkg == null || runCatching { ctx.packageManager.getPackageInfo(g.pkg, 0) }.isSuccess

    /** Opens the driver's GPS as it is (start of the day). */
    /** GPS apps installed on this screen (everything that opens a "geo:" address). */
    fun navApps(ctx: Context): List<Pair<String, String>> = runCatching {
        ctx.packageManager.queryIntentActivities(Intent(Intent.ACTION_VIEW, Uri.parse("geo:50.63,3.06?q=Lille")), 0)
            .map { it.loadLabel(ctx.packageManager).toString() to it.activityInfo.packageName }
            .filter { it.second != ctx.packageName }.distinctBy { it.second }.sortedBy { it.first }
    }.getOrDefault(emptyList())

    fun otherPkg(ctx: Context) = ctx.getSharedPreferences("pro", Context.MODE_PRIVATE).getString("gps_pkg", "").orEmpty()
    fun setOtherPkg(ctx: Context, pkg: String) = ctx.getSharedPreferences("pro", Context.MODE_PRIVATE).edit().putString("gps_pkg", pkg).apply()

    fun openGps(ctx: Context) {
        val g = Gps.of(ProPrefs.gps(ctx))
        val pkg = g.pkg ?: otherPkg(ctx).ifBlank { null }
        val i = pkg?.let { ctx.packageManager.getLaunchIntentForPackage(it) }
        if (i == null) {
            if (g.pkg != null) toast(ctx, "${g.label} n'est pas installé sur cet écran")
            return
        }
        ctx.startActivity(i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }

    /** Starts guidance to a place in the driver's GPS. */
    fun navigate(ctx: Context, lat: Double, lon: Double, label: String) {
        val g = Gps.of(ProPrefs.gps(ctx))
        val uri = when (g) {
            Gps.WAZE -> Uri.parse("https://waze.com/ul?ll=$lat,$lon&navigate=yes&utm_source=hmzpro")
            Gps.MAPS -> Uri.parse("google.navigation:q=$lat,$lon")
            Gps.OTHER -> Uri.parse("geo:$lat,$lon?q=$lat,$lon(${Uri.encode(label)})")
        }
        val i = Intent(Intent.ACTION_VIEW, uri).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        if (g.pkg != null && installed(ctx, g)) i.setPackage(g.pkg)
        else if (g == Gps.OTHER && otherPkg(ctx).isNotBlank()) i.setPackage(otherPkg(ctx))
        runCatching { ctx.startActivity(i) }.onFailure { toast(ctx, "Aucune appli GPS ne peut ouvrir cette adresse") }
    }

    fun toast(ctx: Context, msg: String) = Toast.makeText(ctx, msg, Toast.LENGTH_LONG).show()
}

/** Today's work: money, rides, time online. Resets by itself every new day. */
data class DayState(val totalCents: Int = 0, val rides: List<Int> = emptyList(), val onlineMs: Long = 0, val since: Long? = null) {
    val paused get() = since == null
    fun online(now: Long = System.currentTimeMillis()) = onlineMs + (since?.let { now - it } ?: 0)
}

object Day {
    private val _state = MutableStateFlow(DayState())
    val state: StateFlow<DayState> = _state.asStateFlow()
    private var app: Context? = null
    private fun p(ctx: Context) = ctx.getSharedPreferences("day", Context.MODE_PRIVATE)

    fun load(ctx: Context) {
        app = ctx.applicationContext
        val pr = p(ctx)
        if (pr.getString("date", "") != LocalDate.now().toString()) {
            pr.edit().clear().putString("date", LocalDate.now().toString()).apply()
        }
        val rides = pr.getString("rides", "").orEmpty().split(',').mapNotNull { it.toIntOrNull() }
        val since = pr.getLong("since", 0L).takeIf { it > 0 }
        _state.value = DayState(rides.sum(), rides, pr.getLong("online", 0L), since)
    }

    private fun set(s: DayState) {
        _state.value = s
        app?.let {
            p(it).edit().putString("date", LocalDate.now().toString())
                .putString("rides", s.rides.joinToString(","))
                .putLong("online", s.onlineMs).putLong("since", s.since ?: 0L).apply()
        }
    }

    fun addRide(euros: Int) { val s = _state.value; set(s.copy(totalCents = s.totalCents + euros * 100, rides = s.rides + euros * 100)); Sync.ride(euros) }
    fun undoRide() { val s = _state.value; val last = s.rides.lastOrNull() ?: return; set(s.copy(totalCents = s.totalCents - last, rides = s.rides.dropLast(1))); Sync.undo() }
    fun goOnline() { val s = _state.value; if (s.since == null) set(s.copy(since = System.currentTimeMillis())) }
    fun pause() { val s = _state.value; val since = s.since ?: return; set(s.copy(onlineMs = s.onlineMs + (System.currentTimeMillis() - since), since = null)) }
}

/** What the panel shows: open or folded, hidden while the client screen is up. */
object Panel {
    val expanded = MutableStateFlow(true)
    val hidden = MutableStateFlow(false)
    /** "Client à bord": the driver's money, goal and prices disappear from the screen. */
    val aboard = MutableStateFlow(false)
}

/** Reports between drivers. Kept on the device until the HMZ server shares them. */
object Reports {
    val KINDS = listOf("Bouchon", "Accident", "Affluence gare", "File de taxis", "Bon plan")
    fun send(ctx: Context, kind: String) {
        val pr = ctx.getSharedPreferences("reports", Context.MODE_PRIVATE)
        val list = pr.getString("list", "").orEmpty()
        pr.edit().putString("list", (list + "\n${System.currentTimeMillis()}|$kind").trim()).apply()
        Nav.toast(ctx, "« $kind » noté. Le partage avec les autres chauffeurs arrive avec le serveur HMZ.")
    }
}

/** How the panel looks on the car screen: text size, side, width, booking sound. */
data class UiState(val textScale: Float = 1f, val left: Boolean = false, val wide: Boolean = false, val bookingSound: Boolean = true)

object Ui {
    private val _state = MutableStateFlow(UiState())
    val state: StateFlow<UiState> = _state.asStateFlow()
    private fun p(ctx: Context) = ctx.getSharedPreferences("ui", Context.MODE_PRIVATE)
    fun load(ctx: Context) {
        val pr = p(ctx)
        _state.value = UiState(pr.getFloat("scale", 1f), pr.getBoolean("left", false), pr.getBoolean("wide", false), pr.getBoolean("bsound", true))
    }
    fun set(ctx: Context, v: UiState) {
        _state.value = v
        p(ctx).edit().putFloat("scale", v.textScale).putBoolean("left", v.left).putBoolean("wide", v.wide).putBoolean("bsound", v.bookingSound).apply()
    }
}
