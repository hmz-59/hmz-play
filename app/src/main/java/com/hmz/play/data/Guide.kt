package com.hmz.play.data

import android.annotation.SuppressLint
import android.content.Context
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.os.Looper
import android.speech.tts.TextToSpeech
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.util.Locale
import kotlin.math.roundToInt

/**
 * Le GPS intégré à HMZ Play, comme sur CarPlay : on tape une adresse, le trajet s'affiche sur la carte
 * de l'accueil avec les instructions et la voix, sans ouvrir d'autre appli.
 * Adresses : Géoplateforme IGN (gratuit). Itinéraire et instructions : OSRM (gratuit), puis IGN en secours.
 */
object Guide {
    data class Step(val text: String, val short: String, val kind: String, val lat: Double, val lon: Double, val at: Double)
    data class State(
        val label: String,
        val points: List<Pair<Double, Double>>, // lat, lon
        val steps: List<Step>,
        val total: Double,            // m
        val duration: Double,         // s
        val stepIndex: Int = 0,
        val toNext: Double = 0.0,     // m jusqu'à la prochaine manœuvre
        val left: Double = total,     // m restants
        val eta: Long = System.currentTimeMillis() + (duration * 1000).toLong(),
        val arrived: Boolean = false,
        val rerouting: Boolean = false,
    ) {
        val next: Step? get() = steps.getOrNull(stepIndex)
        val destLat get() = points.last().first
        val destLon get() = points.last().second
    }

    private val _state = MutableStateFlow<State?>(null)
    val state: StateFlow<State?> = _state.asStateFlow()
    private val _error = MutableStateFlow<String?>(null)
    val error: StateFlow<String?> = _error.asStateFlow()
    private val _busy = MutableStateFlow(false)
    val busy: StateFlow<Boolean> = _busy.asStateFlow()

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main)
    private var app: Context? = null
    private var tts: TextToSpeech? = null
    private var lm: LocationManager? = null
    var last: Location? = null
        private set
    private var offRoute = 0
    private val spoken = mutableSetOf<String>()

    fun active() = _state.value != null

    // ---------------------------------------------------------------- démarrage

    fun navigate(ctx: Context, query: String) {
        val q = query.trim()
        if (q.isEmpty()) return
        start(ctx, q) { geocode(q) }
    }

    fun navigateTo(ctx: Context, lat: Double, lon: Double, label: String) = start(ctx, label) { Triple(lat, lon, label) }

    private fun start(ctx: Context, label: String, where: suspend () -> Triple<Double, Double, String>?) {
        app = ctx.applicationContext
        listen()
        _error.value = null
        _busy.value = true
        scope.launch {
            val dest = withContext(Dispatchers.IO) { runCatching { where() }.getOrNull() }
            val me = last ?: bestLast()
            if (dest == null) { fail("Adresse introuvable : $label"); return@launch }
            if (me == null) { fail("Position GPS pas encore trouvée, réessaie dans quelques secondes"); return@launch }
            val s = withContext(Dispatchers.IO) { runCatching { route(me.latitude, me.longitude, dest.first, dest.second, dest.third) }.getOrNull() }
            _busy.value = false
            if (s == null) { fail("Pas d'itinéraire (pas de connexion internet ?)"); return@launch }
            spoken.clear(); offRoute = 0
            _state.value = s
            say("C'est parti. ${minutes(s.duration)}, ${km(s.total)}. ${s.steps.firstOrNull()?.text ?: ""}")
        }
    }

    fun stop() {
        _state.value = null
        _busy.value = false
        tts?.stop()
    }

    private fun fail(msg: String) { _busy.value = false; _error.value = msg }
    fun clearError() { _error.value = null }

    // ---------------------------------------------------------------- position

    @SuppressLint("MissingPermission")
    private fun listen() {
        val c = app ?: return
        if (lm != null) return
        val m = c.getSystemService(Context.LOCATION_SERVICE) as LocationManager
        runCatching { m.requestLocationUpdates(LocationManager.GPS_PROVIDER, 1000L, 0f, listener, Looper.getMainLooper()) }
        runCatching { m.requestLocationUpdates(LocationManager.NETWORK_PROVIDER, 3000L, 0f, listener, Looper.getMainLooper()) }
        lm = m
        if (tts == null) tts = TextToSpeech(c) { ok -> if (ok == TextToSpeech.SUCCESS) tts?.language = Locale.FRANCE }
    }

    @SuppressLint("MissingPermission")
    private fun bestLast(): Location? {
        val m = lm ?: return null
        return listOfNotNull(
            runCatching { m.getLastKnownLocation(LocationManager.GPS_PROVIDER) }.getOrNull(),
            runCatching { m.getLastKnownLocation(LocationManager.NETWORK_PROVIDER) }.getOrNull(),
        ).maxByOrNull { it.time }
    }

    private val listener = object : LocationListener {
        override fun onLocationChanged(location: Location) = onLocation(location)
        // obligatoires sur Android 9 et avant (sinon plantage quand le GPS s'allume ou s'éteint)
        override fun onProviderEnabled(provider: String) = Unit
        override fun onProviderDisabled(provider: String) = Unit
        @Deprecated("Android < 10")
        override fun onStatusChanged(provider: String?, status: Int, extras: android.os.Bundle?) = Unit
    }

    private fun onLocation(loc: Location) {
        if (loc.provider == LocationManager.NETWORK_PROVIDER && last?.provider == LocationManager.GPS_PROVIDER &&
            loc.time - (last?.time ?: 0) < 10_000
        ) return
        last = loc
        val s = _state.value ?: return
        if (s.arrived || s.rerouting) return
        // point le plus proche sur le tracé
        var best = Double.MAX_VALUE; var bestI = 0
        val from = (s.points.size * 0).coerceAtLeast(0)
        for (i in from until s.points.size) {
            val d = dist(loc.latitude, loc.longitude, s.points[i].first, s.points[i].second)
            if (d < best) { best = d; bestI = i }
        }
        val done = cumul(s.points, bestI)
        val left = (s.total - done).coerceAtLeast(0.0)
        // sortie de route → nouvel itinéraire
        if (best > 70 && loc.accuracy < 40) {
            if (++offRoute >= 3) { reroute(s, loc); return }
        } else offRoute = 0
        // prochaine manœuvre
        var idx = s.stepIndex
        while (idx < s.steps.size - 1 && s.steps[idx].at <= done + 15) idx++
        val next = s.steps.getOrNull(idx)
        val toNext = next?.let { (it.at - done).coerceAtLeast(0.0) } ?: left
        val speed = s.total / s.duration.coerceAtLeast(1.0)
        val arrived = left < 30
        _state.value = s.copy(stepIndex = idx, toNext = toNext, left = left, eta = System.currentTimeMillis() + (left / speed * 1000).toLong(), arrived = arrived)
        // voix : 500 m, 150 m et au moment de tourner
        next?.let { st ->
            val key = "${idx}"
            if (toNext in 350.0..550.0 && spoken.add("$key-500")) say("Dans ${km(toNext)}, ${st.short}")
            if (toNext in 80.0..170.0 && spoken.add("$key-150")) say("Dans ${(toNext / 10).roundToInt() * 10} mètres, ${st.short}")
            if (toNext < 25 && spoken.add("$key-now")) say(st.short.replaceFirstChar { it.uppercase() })
        }
        if (arrived && spoken.add("arrived")) say("Vous êtes arrivé.")
    }

    private fun reroute(s: State, loc: Location) {
        offRoute = 0
        _state.value = s.copy(rerouting = true)
        scope.launch {
            val n = withContext(Dispatchers.IO) { runCatching { route(loc.latitude, loc.longitude, s.destLat, s.destLon, s.label) }.getOrNull() }
            if (_state.value == null) return@launch
            if (n != null) { spoken.clear(); _state.value = n; say("Nouvel itinéraire.") } else _state.value = s.copy(rerouting = false)
        }
    }

    // ---------------------------------------------------------------- réseau

    private fun get(url: String): String {
        val c = URL(url).openConnection() as HttpURLConnection
        c.connectTimeout = 8000; c.readTimeout = 10000
        c.setRequestProperty("User-Agent", "HMZ-Play")
        return c.inputStream.bufferedReader().use { it.readText() }
    }

    private fun geocode(q: String): Triple<Double, Double, String>? {
        // près de la voiture (ou de Lille si la position n'est pas encore connue) : on garde le résultat le plus proche
        val me = last ?: bestLast()
        val lat = me?.latitude ?: 50.6292; val lon = me?.longitude ?: 3.0573
        val j = JSONObject(get("https://data.geopf.fr/geocodage/search?index=address,poi&limit=10&lat=$lat&lon=$lon&q=${URLEncoder.encode(q, "UTF-8")}"))
        val fs = j.getJSONArray("features")
        val cands = (0 until fs.length()).map { i ->
            val f = fs.getJSONObject(i)
            val c = f.getJSONObject("geometry").getJSONArray("coordinates")
            val pr = f.getJSONObject("properties")
            val d = dist(lat, lon, c.getDouble(1), c.getDouble(0))
            // score IGN (0..1) pénalisé par la distance : à score proche, le plus près gagne
            Triple(Triple(c.getDouble(1), c.getDouble(0), pr.optString("label", pr.optJSONArray("name")?.optString(0) ?: q)), pr.optDouble("score", 0.5) - (d / 1000) / 100.0, d)
        }
        return cands.maxByOrNull { it.second }?.first
    }

    /** IGN (Géoplateforme, gratuit, données françaises) d'abord, OSRM en secours. */
    private fun route(aLat: Double, aLon: Double, bLat: Double, bLon: Double, label: String): State =
        runCatching { routeIgn(aLat, aLon, bLat, bLon, label) }.getOrElse { routeOsrm(aLat, aLon, bLat, bLon, label) }

    private fun routeIgn(aLat: Double, aLon: Double, bLat: Double, bLon: Double, label: String): State {
        val j = JSONObject(get("https://data.geopf.fr/navigation/itineraire?resource=bdtopo-osrm&start=$aLon,$aLat&end=$bLon,$bLat" +
            "&profile=car&optimization=fastest&distanceUnit=meter&timeUnit=second&getSteps=true&geometryFormat=geojson"))
        val coords = j.getJSONObject("geometry").getJSONArray("coordinates")
        val pts = (0 until coords.length()).map { coords.getJSONArray(it).let { p -> p.getDouble(1) to p.getDouble(0) } }
        val raw = j.getJSONArray("portions").getJSONObject(0).getJSONArray("steps")
        val steps = mutableListOf<Step>()
        var at = 0.0
        for (i in 0 until raw.length()) {
            val st = raw.getJSONObject(i)
            val ins = st.optJSONObject("instruction") ?: JSONObject()
            val g = st.getJSONObject("geometry").getJSONArray("coordinates").getJSONArray(0)
            val name = street(st.optJSONObject("attributes")?.optString("name").orEmpty())
            val (text, short) = instruction(ins.optString("type"), ins.optString("modifier"), name, ins.optInt("exit", 0))
            if (i > 0) steps += Step(text, short, kind(ins.optString("type"), ins.optString("modifier")), g.getDouble(1), g.getDouble(0), at)
            at += st.optDouble("distance", 0.0)
        }
        if (steps.lastOrNull()?.kind != "arrive") steps += Step("Vous arrivez à destination", "vous arrivez à destination", "arrive", bLat, bLon, j.getDouble("distance"))
        return State(label, pts, steps, j.getDouble("distance"), j.getDouble("duration"))
    }

    /** « R DE SOLFERINO » → « Rue de Solférino » (à peu près : abréviations IGN et casse). */
    private fun street(n: String): String {
        if (n.isBlank()) return ""
        val abbr = mapOf("R" to "Rue", "AV" to "Avenue", "BD" to "Boulevard", "PL" to "Place", "CHE" to "Chemin", "ALL" to "Allée",
            "IMP" to "Impasse", "QU" to "Quai", "RTE" to "Route", "SQ" to "Square", "PASS" to "Passage", "CRS" to "Cours", "PT" to "Pont", "RPT" to "Rond-point")
        val small = setOf("de", "du", "des", "la", "le", "les", "d", "l", "et", "a", "au", "aux")
        return n.lowercase(Locale.FRANCE).split(' ').filter { it.isNotBlank() }.mapIndexed { i, w ->
            if (i == 0) abbr[w.uppercase(Locale.FRANCE)] ?: w.replaceFirstChar { it.titlecase(Locale.FRANCE) }
            else if (w in small) w else w.split('-').joinToString("-") { it.replaceFirstChar { c -> c.titlecase(Locale.FRANCE) } }
        }.joinToString(" ")
    }

    private fun routeOsrm(aLat: Double, aLon: Double, bLat: Double, bLon: Double, label: String): State {
        val j = JSONObject(get("https://router.project-osrm.org/route/v1/driving/$aLon,$aLat;$bLon,$bLat?overview=full&geometries=geojson&steps=true"))
        val r = j.getJSONArray("routes").getJSONObject(0)
        val coords = r.getJSONObject("geometry").getJSONArray("coordinates")
        val pts = (0 until coords.length()).map { coords.getJSONArray(it).let { p -> p.getDouble(1) to p.getDouble(0) } }
        val steps = mutableListOf<Step>()
        var at = 0.0
        val legSteps = r.getJSONArray("legs").getJSONObject(0).getJSONArray("steps")
        for (i in 0 until legSteps.length()) {
            val st = legSteps.getJSONObject(i)
            val m = st.getJSONObject("maneuver")
            val loc = m.getJSONArray("location")
            val (text, short) = instruction(m.optString("type"), m.optString("modifier"), st.optString("name"), m.optInt("exit", 0))
            if (i > 0) steps += Step(text, short, kind(m.optString("type"), m.optString("modifier")), loc.getDouble(1), loc.getDouble(0), at)
            at += st.optDouble("distance", 0.0)
        }
        return State(label, pts, steps, r.getDouble("distance"), r.getDouble("duration"))
    }

    // ---------------------------------------------------------------- textes

    private fun instruction(type: String, mod: String, name: String, exit: Int): Pair<String, String> {
        val sur = if (name.isNotBlank()) " sur $name" else ""
        val dir = when (mod) {
            "left" -> "tournez à gauche"; "right" -> "tournez à droite"
            "slight left" -> "serrez à gauche"; "slight right" -> "serrez à droite"
            "sharp left" -> "tournez franchement à gauche"; "sharp right" -> "tournez franchement à droite"
            "uturn" -> "faites demi-tour"; else -> "continuez tout droit"
        }
        val short = when (type) {
            "arrive" -> "vous arrivez à destination"
            "roundabout", "rotary" -> if (exit > 0) "au rond-point, prenez la ${ordinal(exit)} sortie" else "prenez le rond-point"
            "merge" -> "insérez-vous$sur"
            "on ramp" -> "prenez la bretelle$sur"
            "off ramp" -> "prenez la sortie$sur"
            "fork" -> if (mod.contains("left")) "à la fourche, restez à gauche" else "à la fourche, restez à droite"
            "end of road" -> if (mod.contains("left")) "au bout de la route, tournez à gauche" else "au bout de la route, tournez à droite"
            else -> dir
        }
        return (short.replaceFirstChar { it.uppercase() } + (if (type != "arrive" && type != "roundabout" && type != "rotary" && !short.endsWith(name)) sur else "")) to short
    }

    private fun kind(type: String, mod: String) = when {
        type == "arrive" -> "arrive"
        type == "roundabout" || type == "rotary" -> "roundabout"
        mod.contains("uturn") -> "uturn"
        mod.contains("left") -> if (mod.contains("slight")) "slight_left" else "left"
        mod.contains("right") -> if (mod.contains("slight")) "slight_right" else "right"
        else -> "straight"
    }

    private fun ordinal(n: Int) = if (n == 1) "première" else "${n}e"

    fun km(m: Double) = if (m < 1000) "${(m / 10).roundToInt() * 10} mètres" else "%.1f km".format(Locale.FRANCE, m / 1000)
    fun shortDist(m: Double) = if (m < 1000) "${(m / 10).roundToInt() * 10} m" else "%.1f km".format(Locale.FRANCE, m / 1000)
    fun minutes(s: Double): String { val m = (s / 60).roundToInt(); return if (m < 60) "$m minutes" else "${m / 60} h ${"%02d".format(m % 60)}" }

    private fun say(t: String) {
        if (t.isBlank()) return
        runCatching { tts?.speak(t, TextToSpeech.QUEUE_ADD, null, t.hashCode().toString()) }
    }

    // ---------------------------------------------------------------- géométrie

    private fun dist(a: Double, b: Double, c: Double, d: Double): Double {
        val r = FloatArray(1); Location.distanceBetween(a, b, c, d, r); return r[0].toDouble()
    }

    private fun cumul(p: List<Pair<Double, Double>>, upTo: Int): Double {
        var s = 0.0
        for (i in 1..upTo.coerceAtMost(p.size - 1)) s += dist(p[i - 1].first, p[i - 1].second, p[i].first, p[i].second)
        return s
    }
}
