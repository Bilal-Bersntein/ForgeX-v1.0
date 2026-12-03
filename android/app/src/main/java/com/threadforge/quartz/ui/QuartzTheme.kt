package com.threadforge.quartz.ui

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

val QuartzCanvas = Color(0xFF0B1120)
val QuartzSurface = Color(0xFF0F172A)
val QuartzCard = Color(0xFF111827)
val QuartzMuted = Color(0xFF1E293B)
val QuartzBorder = Color(0xFF334155)
val QuartzPrimary = Color(0xFF2563EB)
val QuartzSecondary = Color(0xFF3B82F6)
val QuartzAccent = Color(0xFFEA580C)
val QuartzOnAccent = Color(0xFF090D16)
val QuartzDestructive = Color(0xFFDC2626)
val QuartzForeground = Color(0xFFF8FAFC)
val QuartzMutedText = Color(0xFFCBD5E1)

private val QuartzDarkColors = darkColorScheme(
    primary = QuartzPrimary,
    onPrimary = Color.White,
    secondary = QuartzSecondary,
    onSecondary = Color.White,
    tertiary = QuartzAccent,
    onTertiary = QuartzOnAccent,
    background = QuartzCanvas,
    onBackground = QuartzForeground,
    surface = QuartzSurface,
    onSurface = QuartzForeground,
    surfaceVariant = QuartzCard,
    onSurfaceVariant = QuartzMutedText,
    outline = QuartzBorder,
    error = QuartzDestructive,
    onError = Color.White
)

@Composable
fun QuartzTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = QuartzDarkColors,
        content = content
    )
}
