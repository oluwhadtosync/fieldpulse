package com.example.fieldpulse.ui.components

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.withStyle

object ClinicalTextFormatter {

    /**
     * Parses Markdown text into an AnnotatedString:
     * - Replaces raw **bold** with actual Compose bold SpanStyle (zero asterisks)
     * - Replaces raw * bullet points with clean • symbols
     * - Strips stray asterisks and formats headers
     */
    fun formatMarkdown(text: String, primaryColor: Color = Color(0xFF1E1B4B)): AnnotatedString {
        return buildAnnotatedString {
            val lines = text.split("\n")
            lines.forEachIndexed { index, rawLine ->
                var line = rawLine.trim()

                // Convert markdown list bullets
                if (line.startsWith("* ") || line.startsWith("- ")) {
                    append("• ")
                    line = line.substring(2).trim()
                } else if (line.startsWith("• ")) {
                    append("• ")
                    line = line.substring(2).trim()
                } else if (line.startsWith("*   ") || line.startsWith("-   ")) {
                    append("   • ")
                    line = line.substring(4).trim()
                }

                // Parse **bold** regions
                val parts = line.split("**")
                parts.forEachIndexed { pIndex, part ->
                    val cleanPart = part.replace("*", "")
                    if (pIndex % 2 == 1) { // Inside ** markers -> Bold
                        withStyle(
                            SpanStyle(
                                fontWeight = FontWeight.ExtraBold,
                                color = primaryColor
                            )
                        ) {
                            append(cleanPart)
                        }
                    } else { // Normal text
                        append(cleanPart)
                    }
                }

                if (index < lines.size - 1) {
                    append("\n")
                }
            }
        }
    }
}
