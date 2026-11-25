package com.example.fieldpulse.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.fieldpulse.data.TriageCategory
import com.example.fieldpulse.ui.theme.*

@Composable
fun TriageStatsRow(
    immediateCount: Int,
    delayedCount: Int,
    minimalCount: Int,
    expectantCount: Int,
    pendingCount: Int = 0,
    selectedCategory: TriageCategory?,
    onSelectCategory: (TriageCategory?) -> Unit
) {
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 16.dp, vertical = 10.dp)
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(bottom = 8.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                text = "START Triage Status",
                fontSize = 12.sp,
                fontWeight = FontWeight.Bold,
                color = MedicalTextSecondary,
                letterSpacing = 0.5.sp
            )
            if (selectedCategory != null) {
                Text(
                    text = "Clear Filter (Show All)",
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Bold,
                    color = MedicalPrimary,
                    modifier = Modifier.clickable { onSelectCategory(null) }
                )
            }
        }

        if (pendingCount > 0) {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(bottom = 8.dp)
                    .clip(RoundedCornerShape(8.dp))
                    .background(Color(0xFFF1F5F9))
                    .border(1.dp, Color(0xFFCBD5E1), RoundedCornerShape(8.dp))
                    .padding(horizontal = 10.dp, vertical = 6.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = "⏳ PENDING CONFIRMATION",
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Bold,
                        color = Color(0xFF64748B)
                    )
                    Text(
                        text = "$pendingCount record${if (pendingCount > 1) "s" else ""}",
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Bold,
                        color = Color(0xFF475569)
                    )
                }
            }
        }

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            TriageStatCard(
                modifier = Modifier.weight(1f),
                title = "Immediate",
                count = immediateCount,
                accentColor = TriageRed,
                isSelected = selectedCategory == TriageCategory.IMMEDIATE,
                onClick = { onSelectCategory(if (selectedCategory == TriageCategory.IMMEDIATE) null else TriageCategory.IMMEDIATE) }
            )
            TriageStatCard(
                modifier = Modifier.weight(1f),
                title = "Delayed",
                count = delayedCount,
                accentColor = TriageYellow,
                isSelected = selectedCategory == TriageCategory.DELAYED,
                onClick = { onSelectCategory(if (selectedCategory == TriageCategory.DELAYED) null else TriageCategory.DELAYED) }
            )
            TriageStatCard(
                modifier = Modifier.weight(1f),
                title = "Minimal",
                count = minimalCount,
                accentColor = TriageGreen,
                isSelected = selectedCategory == TriageCategory.MINIMAL,
                onClick = { onSelectCategory(if (selectedCategory == TriageCategory.MINIMAL) null else TriageCategory.MINIMAL) }
            )
            TriageStatCard(
                modifier = Modifier.weight(1f),
                title = "Expectant",
                count = expectantCount,
                accentColor = TriageExpectant,
                isSelected = selectedCategory == TriageCategory.EXPECTANT,
                onClick = { onSelectCategory(if (selectedCategory == TriageCategory.EXPECTANT) null else TriageCategory.EXPECTANT) }
            )
        }
    }
}

@Composable
private fun TriageStatCard(
    modifier: Modifier = Modifier,
    title: String,
    count: Int,
    accentColor: Color,
    isSelected: Boolean,
    onClick: () -> Unit
) {
    val shape = RoundedCornerShape(12.dp)
    Column(
        modifier = modifier
            .clip(shape)
            .background(Color.White)
            .border(
                width = if (isSelected) 2.dp else 1.dp,
                color = if (isSelected) accentColor else MedicalBorder,
                shape = shape
            )
            .clickable { onClick() }
            .padding(vertical = 10.dp, horizontal = 4.dp),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        // Accent top indicator
        Box(
            modifier = Modifier
                .width(24.dp)
                .height(3.dp)
                .clip(RoundedCornerShape(2.dp))
                .background(accentColor)
        )
        Spacer(modifier = Modifier.height(4.dp))
        Text(
            text = "$count",
            fontSize = 20.sp,
            fontWeight = FontWeight.ExtraBold,
            color = MedicalTextPrimary
        )
        Text(
            text = title,
            fontSize = 9.sp,
            fontWeight = FontWeight.Bold,
            color = MedicalTextSecondary
        )
    }
}
