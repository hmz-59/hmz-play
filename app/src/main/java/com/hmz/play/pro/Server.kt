package com.hmz.play.pro

import com.hmz.play.data.Drive
import com.hmz.play.data.LiveAlert
import com.hmz.play.data.LiveAlerts
import com.hmz.play.data.LiveItem
import com.hmz.play.data.Sounds

import android.content.Context
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

data class Booking(
    val id: String, val date: String, val time: String, val name: String,
    val from: String, val to: String, val note: String, val status: String, val price: Int?,
    val flight: String = "", val bon: String = "", val passengers: Int = 1,
    val km: Double? = null, val min: Int? = null, val partner: String = "", val room: String = "",
    val offer: Boolean = false, val unread: Int = 0, val lastClient: String = "",
)

data class Remote(
    val slug: String, val pending: List<Booking>, val next: Booking?, val dayTotal: Double, val dayCount: Int,
    val inbox: List<Booking> = emptyList(), val costPerKm: Double = 0.15, val target: Double = 30.0,
)

/** Rentabilité d'une course pour le chauffeur : € net de l'heure et verdict (sans l'approche, inconnue ici). */
fun Remote.hourly(b: Booking, price: Int?): Pair<Int, String>? {
    val km = b.km ?: return null; val min = (b.min ?: return null).coerceAtLeast(1); val p = price ?: return null
    val h = ((p - km * costPerKm) / min * 60).toInt()
    return h to when { h >= target -> "Rentable"; h >= 0.7 * target -> "Moyen"; else -> "Peu rentable" }
}

/**
 * Link with the HMZ server (the driver's phone app and booking page): bookings arrive in the car,
 * rides noted in the car show on the phone. Works once the address and the "code de liaison"
 * (shown in the driver app, Profil tab) are set.
 */
object Sync {
    private val _remote = MutableStateFlow<Remote?>(null)
    val remote: StateFlow<Remote?> = _remote.asStateFlow()
    private val _status = MutableStateFlow("")
    val status: StateFlow<String> = _status.asStateFlow()
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private var app: Context? = null
    private var started = false
    private var seen: Set<String>? = null

    private fun p(ctx: Context) = ctx.getSharedPreferences("sync", Context.MODE_PRIVATE)
    const val DEFAULT_SERVER = "https://hmz-pro-beta.vercel.app"
    fun server(ctx: Context) = p(ctx).getString("server", "").orEmpty().ifBlank { DEFAULT_SERVER }
    fun key(ctx: Context) = p(ctx).getString("key", "").orEmpty()
    fun configured(ctx: Context) = server(ctx).isNotBlank() && key(ctx).isNotBlank()

    fun save(ctx: Context, server: String, key: String) {
        var s = server.trim().trimEnd('/')
        if (s.isNotEmpty() && !s.startsWith("http")) s = "https://$s"
        p(ctx).edit().putString("server", s).putString("key", key.trim().uppercase()).apply()
        refreshNow()
    }

    /** The booking link shown as a QR code in client mode. */
    fun bookingLink(ctx: Context): String {
        val slug = _remote.value?.slug ?: return ""
        return "${server(ctx)}/r/$slug?src=qr"
    }

    fun start(ctx: Context) {
        app = ctx.applicationContext
        if (started) return
        started = true
        scope.launch {
            while (isActive) {
                runCatching { pull() }
                runCatching { sendKm() }
                delay(20_000)
            }
        }
    }

    private var lastKm = ""
    private var lastKmAt = 0L
    /** Kilometres of the day, sent every 5 minutes while driving (only when they changed). */
    private fun sendKm() {
        val ctx = app ?: return
        if (!configured(ctx)) return
        val t = Drive.state.value
        val day = java.time.LocalDate.now().toString()
        val minutes = (t.movingSec / 60).toInt()
        val sig = "$day:${"%.1f".format(java.util.Locale.US, t.km)}:$minutes"
        if (sig == lastKm || t.km <= 0 || System.currentTimeMillis() - lastKmAt < 300_000) return
        call(ctx, "POST", JSONObject().put("action", "odometer").put("day", day).put("km", t.km).put("min", minutes).toString())
        lastKm = sig; lastKmAt = System.currentTimeMillis()
    }

    // ---------- liaison rapide avec le téléphone (code à 6 chiffres / QR code) ----------
    data class PairState(val code: String = "", val url: String = "", val msg: String = "", val done: Boolean = false, val busy: Boolean = false)
    private val _pair = MutableStateFlow(PairState())
    val pair: StateFlow<PairState> = _pair.asStateFlow()
    private var pairJob: kotlinx.coroutines.Job? = null

    private fun http(ctx: Context, method: String, path: String, body: String?): Pair<Int, String> {
        val c = URL("${server(ctx)}$path").openConnection() as HttpURLConnection
        c.requestMethod = method
        c.connectTimeout = 8000; c.readTimeout = 8000
        if (body != null) {
            c.doOutput = true
            c.setRequestProperty("Content-Type", "application/json")
            c.outputStream.use { it.write(body.toByteArray()) }
        }
        val code = c.responseCode
        val s = (if (code in 200..299) c.inputStream else c.errorStream)?.bufferedReader()?.use { it.readText() }.orEmpty()
        return code to s
    }

    fun startPair(ctx: Context) {
        val c = ctx.applicationContext
        app = app ?: c
        pairJob?.cancel()
        _pair.value = PairState(busy = true)
        pairJob = scope.launch {
            val first = runCatching { http(c, "POST", "/api/pair", JSONObject().put("action", "start").toString()) }.getOrNull()
            if (first == null || first.first !in 200..299) { _pair.value = PairState(msg = "Pas de connexion internet sur l'écran"); return@launch }
            val j = JSONObject(first.second)
            val secret = j.getString("secret")
            _pair.value = PairState(code = j.getString("code"), url = j.getString("url"))
            val until = System.currentTimeMillis() + 15 * 60_000
            while (isActive && System.currentTimeMillis() < until) {
                delay(3000)
                val r = runCatching { http(c, "GET", "/api/pair?secret=$secret", null) }.getOrNull() ?: continue
                if (r.first == 410) break
                val o = runCatching { JSONObject(r.second) }.getOrNull() ?: continue
                if (o.has("key")) {
                    save(c, server(c), o.getString("key"))
                    _pair.value = PairState(done = true)
                    return@launch
                }
            }
            _pair.value = PairState(msg = "Code expiré : touche à nouveau « Relier mon téléphone ».")
        }
    }

    fun cancelPair() { pairJob?.cancel(); _pair.value = PairState() }

    /** Forget the phone (to link another account). */
    fun unlink(ctx: Context) { p(ctx).edit().remove("key").apply(); _remote.value = null; _status.value = "" }

    fun refreshNow() { scope.launch { runCatching { pull() } } }

    fun accept(id: String) = post(JSONObject().put("action", "accept").put("id", id))
    fun refuse(id: String) = post(JSONObject().put("action", "refuse").put("id", id))
    fun ride(euros: Int) = post(JSONObject().put("action", "ride").put("amount", euros).put("from", "car"))
    fun undo() = post(JSONObject().put("action", "undo"))
    fun enroute(id: String) = post(JSONObject().put("action", "enroute").put("id", id))
    fun arrived(id: String) = post(JSONObject().put("action", "arrived").put("id", id))
    fun done(id: String) = post(JSONObject().put("action", "done").put("id", id))
    fun offer(id: String, take: Boolean) = post(JSONObject().put("action", "offer").put("id", id).put("accept", take))
    fun message(id: String, text: String) { post(JSONObject().put("action", "message").put("id", id).put("body", text).put("quick", true)); post(JSONObject().put("action", "read").put("id", id)) }
    fun read(id: String) = post(JSONObject().put("action", "read").put("id", id))
    private var seenMsg: Set<String>? = null

    private fun post(body: JSONObject) {
        val ctx = app ?: return
        if (!configured(ctx)) return
        scope.launch {
            runCatching { parse(call(ctx, "POST", body.toString())) }
                .onFailure { _status.value = "Hors ligne : ${it.message ?: "erreur"}" }
        }
    }

    private fun pull() {
        val ctx = app ?: return
        if (!configured(ctx)) { _remote.value = null; _status.value = ""; return }
        runCatching { parse(call(ctx, "GET", null)) }
            .onFailure { _status.value = "Hors ligne : ${it.message ?: "erreur"}" }
    }

    private fun call(ctx: Context, method: String, body: String?): String {
        val c = URL("${server(ctx)}/api/driver").openConnection() as HttpURLConnection
        c.requestMethod = method
        c.connectTimeout = 8000; c.readTimeout = 8000
        c.setRequestProperty("x-hmz-key", key(ctx))
        if (body != null) {
            c.doOutput = true
            c.setRequestProperty("Content-Type", "application/json")
            c.outputStream.use { it.write(body.toByteArray()) }
        }
        val code = c.responseCode
        if (code == 401) throw IllegalStateException("code de liaison incorrect")
        if (code !in 200..299) throw IllegalStateException("serveur $code")
        return c.inputStream.bufferedReader().use { it.readText() }
    }

    private fun parse(text: String) {
        val j = JSONObject(text)
        val arr = j.getJSONArray("bookings")
        val all = (0 until arr.length()).map { i ->
            val b = arr.getJSONObject(i)
            Booking(
                b.optString("id"), b.optString("date"), b.optString("time"), b.optString("name"),
                b.optString("from"), b.optString("to"), b.optString("note"), b.optString("status"),
                if (b.has("price") && !b.isNull("price")) b.optInt("price") else null,
                b.optString("flight"), b.optJSONObject("bon")?.optString("num").orEmpty(), b.optInt("passengers", 1),
                if (b.isNull("km")) null else b.optDouble("km"), if (b.isNull("min")) null else b.optInt("min"),
                b.optJSONObject("partner")?.optString("name").orEmpty(), b.optString("room"),
                !b.isNull("offer"), b.optInt("unread", 0),
                b.optJSONArray("messages")?.let { m -> (m.length() - 1 downTo 0).map { m.getJSONObject(it) }.firstOrNull { it.optString("sender") == "client" }?.optString("body") }.orEmpty(),
            )
        }
        val newMsg = all.filter { it.unread > 0 }.map { "${it.id}:${it.lastClient}" }.toSet()
        // a new booking: sound + panel opens, so the driver sees it at once on the car screen
        val pendingIds = all.filter { it.status == "pending" }.map { it.id }.toSet()
        val known = seen
        val knownMsg = seenMsg
        val newBookings = if (known != null) all.filter { it.status == "pending" && it.id !in known } else emptyList()
        val newMessages = if (knownMsg != null) all.filter { it.unread > 0 && "${it.id}:${it.lastClient}" !in knownMsg } else emptyList()
        newBookings.firstOrNull()?.let { b ->
            app?.let { Sounds.play(it, if (b.offer) Sounds.Kind.OFFER else Sounds.Kind.BOOKING) }
            Popup.show(Popup.Notice.NewBooking(b.id))
        }
        if (newBookings.isEmpty()) newMessages.firstOrNull()?.let { b ->
            app?.let { Sounds.play(it, Sounds.Kind.MESSAGE) }
            Popup.show(Popup.Notice.Message(b.id))
        }
        seen = pendingIds
        seenMsg = newMsg
        val rates = j.getJSONObject("profile").optJSONObject("rates")
        val day = j.getJSONObject("day")
        _remote.value = Remote(
            slug = j.getJSONObject("profile").optString("slug"),
            pending = all.filter { it.status == "pending" },
            next = all.firstOrNull { it.status == "enroute" || it.status == "arrived" }
                ?: all.filter { it.status == "accepted" }.minByOrNull { "${it.date} ${it.time}" },
            dayTotal = day.optDouble("total", 0.0),
            dayCount = day.optInt("count", 0),
            inbox = all.filter { it.unread > 0 },
            costPerKm = rates?.optDouble("costPerKm", 0.15) ?: 0.15,
            target = rates?.optDouble("targetHourly", 30.0) ?: 30.0,
        )
        app?.let { ctx ->
            runCatching { applyAlerts(ctx, j.getJSONObject("profile").optJSONObject("alerts")) }
            runCatching { reminders(ctx, all) }
        }
        _status.value = "Relié au téléphone"
    }

    /** Same choices as the phone: types, how long before, reminders. Applied only when they change on the phone. */
    private fun applyAlerts(ctx: Context, a: JSONObject?) {
        if (a == null) return
        val sig = a.toString()
        if (p(ctx).getString("srv_alerts", null) == sig) return
        p(ctx).edit().putString("srv_alerts", sig).apply()
        val offs = a.optJSONArray("offsets")?.let { o -> (0 until o.length()).map { o.optInt(it) }.toSet() } ?: emptySet()
        val ev = a.optBoolean("shows", true) || a.optBoolean("matches", true)
        LiveAlerts.setType(ctx, "trains", a.optBoolean("trains", true))
        LiveAlerts.setType(ctx, "flights", a.optBoolean("flights", true))
        LiveAlerts.setType(ctx, "ev_start", ev)
        LiveAlerts.setType(ctx, "ev_end", ev)
        LiveAlerts.setOffsets(ctx, offs)
        LiveAlerts.setEnabled(ctx, offs.isNotEmpty())
        val r = a.optJSONArray("reminderOffsets")?.let { o -> (0 until o.length()).map { o.optInt(it).toString() }.toSet() } ?: emptySet()
        p(ctx).edit().putBoolean("reminders", a.optBoolean("reminders", true)).putStringSet("reminder_offsets", r).apply()
    }

    /** "Course dans 15 min" on the car screen, at the moments the driver chose. */
    private fun reminders(ctx: Context, all: List<Booking>) {
        if (!p(ctx).getBoolean("reminders", true)) return
        val offs = p(ctx).getStringSet("reminder_offsets", setOf("60", "15"))!!.mapNotNull { it.toIntOrNull() }
        val fired = p(ctx).getStringSet("reminded", emptySet())!!.toMutableSet()
        val now = java.time.LocalDateTime.now()
        all.filter { it.status == "accepted" }.forEach { b ->
            val at = runCatching { java.time.LocalDateTime.parse("${b.date}T${b.time}") }.getOrNull() ?: return@forEach
            val left = java.time.Duration.between(now, at).toMinutes().toInt()
            offs.filter { left in (it - 10)..it }.forEach { o ->
                val k = "${b.id}:$o"
                if (fired.add(k)) LiveAlerts.remind(
                    LiveAlert(LiveItem.Kind.EVENT, "COURSE DANS ${if (o >= 60) "${o / 60} H" else "$o MIN"}", at, b.from,
                        listOfNotNull("${b.name} · ${b.time}", "${b.from} → ${b.to}", b.price?.let { "$it €" }), null, null, o),
                )
            }
        }
        p(ctx).edit().putStringSet("reminded", fired.toList().takeLast(200).toSet()).apply()
    }
}
