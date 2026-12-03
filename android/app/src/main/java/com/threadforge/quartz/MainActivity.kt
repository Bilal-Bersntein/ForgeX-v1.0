package com.threadforge.quartz

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import com.threadforge.quartz.ui.QuartzScreen
import com.threadforge.quartz.ui.QuartzTheme

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            QuartzTheme {
                QuartzScreen()
            }
        }
    }
}
