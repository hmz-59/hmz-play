package com.hmz.pro.data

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
)

data class Remote(val slug: String, val pending: List<Booking>, val next: Booking?, val dayTotal: Double, val dayCount: Int)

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
    fun server(ctx: Context) = p(ctx).getString("server", "").orEmpty()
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
                delay(20_000)
            }
        }
    }

    fun refreshNow() { scope.launch { runCatching { pull() } } }

    fun accept(id: String) = post(JSONObject().put("action", "accept").put("id", id))
    fun refuse(id: String) = post(JSONObject().put("action", "refuse").put("id", id))
    fun ride(euros: Int) = post(JSONObject().put("action", "ride").put("amount", euros).put("from", "car"))
    fun undo() = post(JSONObject().put("action", "undo"))
    fun enroute(id: String) = post(JSONObject().put("action", "enroute").put("id", id))
    fun arrived(id: String) = post(JSONObject().put("action", "arrived").put("id", id))
    fun done(id: String) = post(JSONObject().put("action", "done").put("id", id))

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
            )
        }
        // a new booking: sound + panel opens, so the driver sees it at once on the car screen
        val pendingIds = all.filter { it.status == "pending" }.map { it.id }.toSet()
        val known = seen
        if (known != null && (pendingIds - known).isNotEmpty()) {
            Panel.expanded.value = true
            if (Ui.state.value.bookingSound) runCatching {
                val t = android.media.ToneGenerator(android.media.AudioManager.STREAM_MUSIC, 80)
                t.startTone(android.media.ToneGenerator.TONE_PROP_ACK, 600)
                android.os.Handler(android.os.Looper.getMainLooper()).postDelayed({ t.release() }, 900)
            }
        }
        seen = pendingIds
        val day = j.getJSONObject("day")
        _remote.value = Remote(
            slug = j.getJSONObject("profile").optString("slug"),
            pending = all.filter { it.status == "pending" },
            next = all.firstOrNull { it.status == "enroute" || it.status == "arrived" }
                ?: all.filter { it.status == "accepted" }.minByOrNull { "${it.date} ${it.time}" },
            dayTotal = day.optDouble("total", 0.0),
            dayCount = day.optInt("count", 0),
        )
        _status.value = "Relié au téléphone"
    }
}
