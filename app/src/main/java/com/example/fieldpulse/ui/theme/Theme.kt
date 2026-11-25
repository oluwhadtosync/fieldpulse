package com.example.fieldpulse.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

private val LightColorScheme = lightColorScheme(
    primary = MedicalPrimary,
    onPrimary = Color.White,
    primaryContainer = Color(0xFFE0F2FE),
    onPrimaryContainer = MedicalPrimaryDark,
    secondary = MedicalNavy,
    onSecondary = Color.White,
    background = MedicalBackground,
    onBackground = MedicalTextPrimary,
    surface = MedicalSurface,
    onSurface = MedicalTextPrimary,
    surfaceVariant = Color(0xFFF1F5F9),
    onSurfaceVariant = MedicalTextSecondary,
    outline = MedicalBorder
)

@Composable
fun FieldPulseTheme(
    darkTheme: Boolean = isSystemInDarkTheme(),
    content: @Composable () -> Unit
) {
    // Clinical Lifeline uses high-visibility crisp medical theme
    MaterialTheme(
        colorScheme = LightColorScheme,
        content = content
    )
}
