package com.example.fieldpulse.ui.screens

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.fieldpulse.data.Casualty
import com.example.fieldpulse.data.SampleData
import com.example.fieldpulse.data.TriageCategory
import com.example.fieldpulse.ui.components.CasualtyCard
import com.example.fieldpulse.ui.theme.*

data class SectorZone(
    val name: String,
    val description: String,
    val immediateCount: Int,
    val delayedCount: Int,
    val isMedevacLZ: Boolean = false
)

@Composable
fun MeshMapScreen(
    casualties: List<Casualty>,
    onSelectCasualty: (Casualty) -> Unit = {}
) {
    var selectedZone by remember { mutableStateOf<String?>("Zone B") }

    val zoneACasualties = casualties.filter { it.locationSector.contains("Zone A") }
    val zoneBCasualties = casualties.filter { it.locationSector.contains("Zone B") }
    val zoneCCasualties = casualties.filter { it.locationSector.contains("Zone C") }

    val zoneAImm = zoneACasualties.count { !it.needsConfirmation && it.category == TriageCategory.IMMEDIATE }
    val zoneADel = zoneACasualties.count { !it.needsConfirmation && it.category == TriageCategory.DELAYED }
    val zoneBImm = zoneBCasualties.count { !it.needsConfirmation && it.category == TriageCategory.IMMEDIATE }
    val zoneBDel = zoneBCasualties.count { !it.needsConfirmation && it.category == TriageCategory.DELAYED }
    val zoneCImm = zoneCCasualties.count { !it.needsConfirmation && it.category == TriageCategory.IMMEDIATE }
    val zoneCDel = zoneCCasualties.count { !it.needsConfirmation && it.category == TriageCategory.DELAYED }

    val zoneAPending = zoneACasualties.count { it.needsConfirmation }
    val zoneBPending = zoneBCasualties.count { it.needsConfirmation }
    val zoneCPending = zoneCCasualties.count { it.needsConfirmation }

    val zones = listOf(
        SectorZone("Zone A", "North Wall Collapse • $zoneAImm Immediate, $zoneADel Delayed" + if (zoneAPending > 0) " ($zoneAPending Pending)" else "", zoneAImm, zoneADel),
        SectorZone("Zone B", "Bridge Collapse & Basements • $zoneBImm Immediate (Air Evac Zone)" + if (zoneBPending > 0) " ($zoneBPending Pending)" else "", zoneBImm, zoneBDel, isMedevacLZ = true),
        SectorZone("Zone C", "Civic Assembly Green • Minor Treatment Tent" + if (zoneCPending > 0) " ($zoneCPending Pending)" else "", zoneCImm, zoneCDel)
    )

    Scaffold(
        contentWindowInsets = WindowInsets(0.dp, 0.dp, 0.dp, 0.dp),
        topBar = {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(MedicalPrimary)
                    .statusBarsPadding()
                    .padding(16.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = "Sector 04 Tactical Mesh",
                        fontSize = 18.sp,
                        fontWeight = FontWeight.ExtraBold,
                        color = Color.White
                    )
                    Box(
                        modifier = Modifier
                            .clip(RoundedCornerShape(12.dp))
                            .background(Color.White.copy(alpha = 0.2f))
                            .padding(horizontal = 8.dp, vertical = 4.dp)
                    ) {
                        Text(
                            text = "4 Nodes Linked",
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Bold,
                            color = Color.White
                        )
                    }
                }
                Text(
                    text = "Offline Peer-to-Peer Relay active via BLE / Wi-Fi Aware",
                    fontSize = 11.sp,
                    color = Color(0xFFE0F2FE),
                    modifier = Modifier.padding(top = 2.dp)
                )
            }
        },
        containerColor = MedicalBackground
    ) { paddingValues ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(paddingValues)
                .verticalScroll(rememberScrollState())
                .padding(16.dp)
        ) {
            // Simulated Vector Map View
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(210.dp)
                    .clip(RoundedCornerShape(16.dp))
                    .background(Color(0xFF0F172A))
                    .border(1.dp, Color(0xFF334155), RoundedCornerShape(16.dp))
            ) {
                // Background Grid & Mesh Links
                Canvas(modifier = Modifier.fillMaxSize()) {
                    val w = size.width
                    val h = size.height

                    // Grid lines
                    val step = 40f
                    for (x in 0..(w / step).toInt()) {
                        drawLine(
                            color = Color(0xFF1E293B),
                            start = Offset(x * step, 0f),
                            end = Offset(x * step, h),
                            strokeWidth = 1f
                        )
                    }
                    for (y in 0..(h / step).toInt()) {
                        drawLine(
                            color = Color(0xFF1E293B),
                            start = Offset(0f, y * step),
                            end = Offset(w, y * step),
                            strokeWidth = 1f
                        )
                    }

                    // Mesh links between nodes
                    val p1 = Offset(w * 0.25f, h * 0.35f)
                    val p2 = Offset(w * 0.65f, h * 0.45f)
                    val p3 = Offset(w * 0.40f, h * 0.75f)
                    val p4 = Offset(w * 0.80f, h * 0.80f)

                    val dash = PathEffect.dashPathEffect(floatArrayOf(10f, 10f), 0f)

                    drawLine(Color(0xFF38BDF8), p1, p2, strokeWidth = 2f, pathEffect = dash)
                    drawLine(Color(0xFF38BDF8), p2, p3, strokeWidth = 2f, pathEffect = dash)
                    drawLine(Color(0xFF38BDF8), p3, p1, strokeWidth = 2f, pathEffect = dash)
                    drawLine(Color(0xFF38BDF8), p2, p4, strokeWidth = 2f, pathEffect = dash)
                }

                // Sector Markers
                SectorPin(
                    modifier = Modifier.align(Alignment.TopStart).padding(start = 24.dp, top = 30.dp),
                    label = "Zone A",
                    badgeColor = if (zoneAPending > 0 && zoneAImm == 0) Color(0xFF64748B) else if (zoneAImm > 0) TriageRed else TriageYellow,
                    badgeText = if (zoneAPending > 0) "$zoneAPending PENDING" else "${zoneACasualties.size} Casualties",
                    isSelected = selectedZone == "Zone A",
                    onClick = { selectedZone = "Zone A" }
                )

                SectorPin(
                    modifier = Modifier.align(Alignment.Center).padding(bottom = 20.dp),
                    label = "Zone B (MEDEVAC LZ)",
                    badgeColor = if (zoneBImm > 0) TriageRed else if (zoneBPending > 0) Color(0xFF64748B) else TriageYellow,
                    badgeText = if (zoneBImm > 0) "$zoneBImm CRITICAL" else if (zoneBPending > 0) "$zoneBPending PENDING" else "${zoneBCasualties.size} Casualties",
                    isSelected = selectedZone == "Zone B",
                    onClick = { selectedZone = "Zone B" }
                )

                SectorPin(
                    modifier = Modifier.align(Alignment.BottomEnd).padding(end = 24.dp, bottom = 24.dp),
                    label = "Zone C (Assembly)",
                    badgeColor = if (zoneCPending > 0 && zoneCImm == 0) Color(0xFF64748B) else if (zoneCImm > 0) TriageRed else TriageGreen,
                    badgeText = if (zoneCPending > 0) "$zoneCPending PENDING" else "Minor Triage",
                    isSelected = selectedZone == "Zone C",
                    onClick = { selectedZone = "Zone C" }
                )

                // Map Legend
                Box(
                    modifier = Modifier
                        .align(Alignment.BottomStart)
                        .padding(8.dp)
                        .clip(RoundedCornerShape(6.dp))
                        .background(Color(0xFF0F172A).copy(alpha = 0.85f))
                        .padding(horizontal = 6.dp, vertical = 4.dp)
                ) {
                    Text(
                        text = "● Red: Immediate  ● Yellow: Delayed  ● Green: Minimal  ● Grey: Pending",
                        color = Color(0xFF94A3B8),
                        fontSize = 9.sp,
                        fontWeight = FontWeight.Bold
                    )
                }
            }

            Spacer(modifier = Modifier.height(16.dp))

            Text(
                text = "Disaster Sectors & Logistics",
                fontSize = 14.sp,
                fontWeight = FontWeight.Bold,
                color = MedicalNavy
            )

            Spacer(modifier = Modifier.height(8.dp))

            // Sector Cards List
            zones.forEach { zone ->
                val isSelected = selectedZone == zone.name
                Card(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(vertical = 4.dp)
                        .clickable { selectedZone = zone.name },
                    shape = RoundedCornerShape(12.dp),
                    colors = CardDefaults.cardColors(
                        containerColor = if (isSelected) Color(0xFFF0F9FF) else Color.White
                    ),
                    border = CardDefaults.outlinedCardBorder(
                        enabled = isSelected
                    )
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(14.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                Text(
                                    text = zone.name,
                                    fontSize = 14.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = MedicalNavy
                                )
                                if (zone.isMedevacLZ) {
                                    Box(
                                        modifier = Modifier
                                            .clip(RoundedCornerShape(4.dp))
                                            .background(TriageRedLight)
                                            .padding(horizontal = 5.dp, vertical = 2.dp)
                                    ) {
                                        Text("🚁 MEDEVAC ACTIVE", fontSize = 9.sp, fontWeight = FontWeight.Black, color = TriageRed)
                                    }
                                }
                            }
                            Text(
                                text = zone.description,
                                fontSize = 12.sp,
                                color = MedicalTextSecondary,
                                modifier = Modifier.padding(top = 2.dp)
                            )
                        }

                        Text(
                            text = if (zone.immediateCount > 0) "${zone.immediateCount} Urgent" else "Stable",
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Bold,
                            color = if (zone.immediateCount > 0) TriageRed else TriageGreen
                        )
                    }
                }
            }

            // Casualties in Selected Zone
            val activeZone = selectedZone ?: "Zone B"
            val zoneCasualties = casualties.filter { it.locationSector.contains(activeZone) }

            Spacer(modifier = Modifier.height(16.dp))
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = "Casualties in $activeZone (${zoneCasualties.size})",
                    fontSize = 14.sp,
                    fontWeight = FontWeight.Bold,
                    color = MedicalNavy
                )
                Text(
                    text = "Tap to view record",
                    fontSize = 11.sp,
                    color = MedicalTextSecondary
                )
            }
            Spacer(modifier = Modifier.height(8.dp))

            if (zoneCasualties.isEmpty()) {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(12.dp))
                        .background(Color.White)
                        .border(1.dp, MedicalBorder, RoundedCornerShape(12.dp))
                        .padding(16.dp),
                    contentAlignment = Alignment.Center
                ) {
                    Text(
                        text = "No casualties logged in $activeZone",
                        fontSize = 12.sp,
                        color = MedicalTextSecondary
                    )
                }
            } else {
                zoneCasualties.forEach { casualty ->
                    CasualtyCard(
                        casualty = casualty,
                        onClick = { onSelectCasualty(casualty) }
                    )
                    Spacer(modifier = Modifier.height(8.dp))
                }
            }

            Spacer(modifier = Modifier.height(36.dp))
        }
    }
}

@Composable
private fun SectorPin(
    modifier: Modifier = Modifier,
    label: String,
    badgeColor: Color,
    badgeText: String,
    isSelected: Boolean,
    onClick: () -> Unit
) {
    Column(
        modifier = modifier.clickable { onClick() },
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        Box(
            modifier = Modifier
                .clip(RoundedCornerShape(10.dp))
                .background(if (isSelected) MedicalPrimary else Color(0xFF1E293B))
                .border(1.dp, badgeColor, RoundedCornerShape(10.dp))
                .padding(horizontal = 8.dp, vertical = 4.dp)
        ) {
            Text(
                text = "$label • $badgeText",
                color = Color.White,
                fontSize = 10.sp,
                fontWeight = FontWeight.Bold
            )
        }
        Box(
            modifier = Modifier
                .size(8.dp)
                .clip(CircleShape)
                .background(badgeColor)
        )
    }
}

@Preview(showBackground = true)
@Composable
fun MeshMapScreenPreview() {
    FieldPulseTheme {
        MeshMapScreen(casualties = SampleData.initialCasualties)
    }
}
