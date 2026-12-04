package com.hmz.pro.data

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.content.FileProvider
import com.hmz.pro.BuildConfig
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.io.File
import java.net.HttpURLConnection
import java.net.URL

/** Mise à jour en un appui : vérifie la dernière version publiée et l'installe (Android demande de confirmer). */
object Updater {
    sealed interface St {
        data object Idle : St
        data object UpToDate : St
        data class Available(val build: Int, val url: String) : St
        data class Downloading(val percent: Int) : St
        data class Failed(val reason: String) : St
    }

    private const val API = "https://api.github.com/repos/hmz-59/hmz-play/releases/tags/pro-latest"
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main)
    private val _state = MutableStateFlow<St>(St.Idle)
    val state: StateFlow<St> = _state.asStateFlow()
    private var last = 0L
    val current get() = BuildConfig.VERSION_CODE

    fun check(force: Boolean = false) {
        val now = System.currentTimeMillis()
        if ((!force && now - last < 30 * 60_000) || _state.value is St.Downloading) return
        last = now
        scope.launch {
            val r = withContext(Dispatchers.IO) {
                runCatching {
                    val c = URL(API).openConnection() as HttpURLConnection
                    c.connectTimeout = 8000; c.readTimeout = 8000
                    c.setRequestProperty("Accept", "application/vnd.github+json")
                    val j = JSONObject(c.inputStream.bufferedReader().use { it.readText() })
                    val build = Regex("build (\\d+)").find(j.optString("body"))?.groupValues?.get(1)?.toIntOrNull() ?: 0
                    val assets = j.getJSONArray("assets")
                    val url = (0 until assets.length()).map { assets.getJSONObject(it) }.firstOrNull { it.getString("name").endsWith(".apk") }?.getString("browser_download_url")
                    build to url
                }
            }
            r.onSuccess { (b, u) -> _state.value = if (b > current && u != null) St.Available(b, u) else St.UpToDate }
                .onFailure { if (force) _state.value = St.Failed("Pas de connexion internet ?") }
        }
    }

    fun install(ctx: Context) {
        val s = _state.value as? St.Available ?: return
        val app = ctx.applicationContext
        if (Build.VERSION.SDK_INT >= 26 && !app.packageManager.canRequestPackageInstalls()) {
            runCatching { ctx.startActivity(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:${app.packageName}")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
            return
        }
        scope.launch {
            _state.value = St.Downloading(0)
            val file = withContext(Dispatchers.IO) {
                runCatching {
                    val dir = File(app.cacheDir, "updates").apply { mkdirs() }
                    dir.listFiles()?.forEach { it.delete() }
                    val out = File(dir, "HMZ-Pro-${s.build}.apk")
                    var url = URL(s.url); var conn: HttpURLConnection; var hops = 0
                    while (true) {
                        conn = url.openConnection() as HttpURLConnection
                        conn.instanceFollowRedirects = false
                        conn.connectTimeout = 10000; conn.readTimeout = 20000
                        val code = conn.responseCode
                        if (code in 300..399 && hops++ < 5) { url = URL(url, conn.getHeaderField("Location")); conn.disconnect(); continue }
                        break
                    }
                    val total = conn.contentLengthLong
                    conn.inputStream.use { input -> out.outputStream().use { output ->
                        val buf = ByteArray(32 * 1024); var done = 0L
                        while (true) { val n = input.read(buf); if (n < 0) break; output.write(buf, 0, n); done += n
                            if (total > 0) _state.value = St.Downloading((done * 100 / total).toInt()) }
                    } }
                    out
                }.getOrNull()
            }
            if (file == null || file.length() < 100_000) { _state.value = St.Failed("Téléchargement interrompu, réessaie."); return@launch }
            _state.value = s
            val uri = FileProvider.getUriForFile(app, "${app.packageName}.files", file)
            runCatching {
                ctx.startActivity(Intent(Intent.ACTION_VIEW).setDataAndType(uri, "application/vnd.android.package-archive")
                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK))
            }
        }
    }
}
