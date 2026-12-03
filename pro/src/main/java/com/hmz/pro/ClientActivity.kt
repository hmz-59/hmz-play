package com.hmz.pro

import android.os.Bundle
import android.view.WindowManager
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import com.hmz.pro.data.Panel
import com.hmz.pro.ui.ClientScreen

/** The passenger screen. The driver panel steps aside while it is up. */
class ClientActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        setContent { ClientScreen(onBack = { finish() }) }
    }

    override fun onResume() { super.onResume(); Panel.hidden.value = true }
    override fun onPause() { super.onPause(); Panel.hidden.value = false }
}
