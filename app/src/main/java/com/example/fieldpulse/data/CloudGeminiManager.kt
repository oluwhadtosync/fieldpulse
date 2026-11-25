package com.example.fieldpulse.data

import android.util.Log
import com.example.fieldpulse.BuildConfig
import com.google.firebase.Firebase
import com.google.firebase.vertexai.vertexAI
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedReader
import java.io.InputStreamReader
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL

object CloudGeminiManager {
    private const val TAG = "CloudGemini"

    suspend fun generateDeepClinicalSynthesis(
        casualty: Casualty
    ): String = withContext(Dispatchers.IO) {
        val prompt = """
            You are a trauma surgeon at an emergency disaster base hospital receiving triage telemetry.
            Patient Profile:
            - Tag: ${casualty.tagNumber}
            - Demographics: ${casualty.approximateAge}, ${casualty.gender}
            - Incident Location: ${casualty.locationSector}
            - Triage Classification: ${casualty.category.title} (${casualty.category.badgeLabel})
            - Trauma Symptoms / Chief Complaint: ${casualty.chiefComplaint}
            - Frontline Vitals: Respiratory Rate: ${casualty.respiratoryRate}/min, Radial Pulse: ${if (casualty.pulsePresent) "Present" else "ABSENT"}, Mental Status: ${casualty.mentalStatus}
            - Field Interventions Applied: ${casualty.actionsApplied.joinToString(", ").ifEmpty { "None recorded yet" }}
            - On-Device First Aid Directive: ${casualty.nanoDirective}

            Provide an actionable, structured clinical trauma synthesis for field paramedics:
            1. Surgical Threat Assessment: Pathophysiology, hemorrhage grading, and acute danger.
            2. Resuscitation & Pharmacotherapy: Precise TXA (Tranexamic Acid), whole blood vs crystalloids, airway control, pain management.
            3. Evacuation Routing: Priority level (Air Evac vs Ground Ambulance) and receiving trauma center preparation.
            Keep it strictly focused and tailored to this specific patient.
            Formatting rule: Do NOT use asterisks for bolding or bullet points (no ** or *). Use clean numbered lists 1., 2., 3. and bullet points with • symbol.
        """.trimIndent()

        val apiKey = BuildConfig.GEMINI_API_KEY
        if (apiKey.isNotBlank() && apiKey != "NONE") {
            // 1. Try Gemini 2.5 Flash via REST endpoint (with thinkingBudget = 0 for sub-2s responses)
            val result25 = callGeminiRest("gemini-2.5-flash", apiKey, prompt)
            if (!result25.isNullOrBlank()) {
                Log.d(TAG, "Successfully generated synthesis via Gemini 2.5 Flash")
                return@withContext result25
            }

            // 2. Try Gemini Flash Latest via REST endpoint as fallback
            val resultLatest = callGeminiRest("gemini-flash-latest", apiKey, prompt)
            if (!resultLatest.isNullOrBlank()) {
                Log.d(TAG, "Successfully generated synthesis via Gemini Flash Latest")
                return@withContext resultLatest
            }
        }

        // 3. Try Firebase Vertex AI
        try {
            val generativeModel = Firebase.vertexAI.generativeModel("gemini-2.5-flash")
            val response = generativeModel.generateContent(prompt)
            val text = response.text
            if (!text.isNullOrBlank()) {
                Log.d(TAG, "Generated synthesis via Firebase Vertex AI")
                return@withContext text
            }
        } catch (e: Exception) {
            Log.w(TAG, "Firebase Vertex AI call failed: ${e.message}")
        }

        // 4. If all network / cloud attempts fail, return a transparent offline notice
        """
        [OFFLINE CACHE - CLOUD UPLINK UNAVAILABLE]
        Live Cloud Gemini could not be reached (device offline or network timeout).
        
        Field Assessment for ${casualty.tagNumber} (${casualty.approximateAge}, ${casualty.gender}):
        • Immediate Trauma: ${casualty.chiefComplaint}
        • Triage Priority: ${casualty.category.badgeLabel}
        • Field Vitals: RR ${casualty.respiratoryRate}/min | Pulse: ${if (casualty.pulsePresent) "Present" else "ABSENT"} | Mental: ${casualty.mentalStatus}
        • Directive: ${casualty.nanoDirective}
        """.trimIndent()
    }

    private fun callGeminiRest(model: String, apiKey: String, prompt: String): String? {
        return try {
            val url = URL("https://generativelanguage.googleapis.com/v1beta/models/$model:generateContent?key=$apiKey")
            val conn = url.openConnection() as HttpURLConnection
            conn.requestMethod = "POST"
            conn.setRequestProperty("Content-Type", "application/json; charset=utf-8")
            conn.connectTimeout = 15000
            conn.readTimeout = 30000
            conn.doOutput = true

            val jsonBody = JSONObject().apply {
                val contents = JSONArray().apply {
                    val partObj = JSONObject().apply {
                        put("parts", JSONArray().apply {
                            put(JSONObject().put("text", prompt))
                        })
                    }
                    put(partObj)
                }
                put("contents", contents)

                // Critical: disable chain-of-thought thinking on gemini-2.5-flash so response
                // returns in 1-2 seconds instead of timing out after 15+ seconds
                val genConfig = JSONObject().apply {
                    put("maxOutputTokens", 1000)
                    put("temperature", 0.2)
                    val thinkingConfig = JSONObject().apply {
                        put("thinkingBudget", 0)
                    }
                    put("thinkingConfig", thinkingConfig)
                }
                put("generationConfig", genConfig)
            }

            conn.outputStream.bufferedWriter(Charsets.UTF_8).use { it.write(jsonBody.toString()) }

            val responseCode = conn.responseCode
            if (responseCode == 200) {
                val reader = BufferedReader(InputStreamReader(conn.inputStream, Charsets.UTF_8))
                val resp = reader.readText()
                reader.close()

                val json = JSONObject(resp)
                val candidates = json.getJSONArray("candidates")
                val firstCandidate = candidates.getJSONObject(0)
                val contentObj = firstCandidate.getJSONObject("content")
                val parts = contentObj.getJSONArray("parts")
                parts.getJSONObject(0).getString("text")
            } else {
                val errorStream = conn.errorStream?.let { BufferedReader(InputStreamReader(it, Charsets.UTF_8)).readText() }
                Log.e(TAG, "Model $model returned HTTP $responseCode: $errorStream")
                null
            }
        } catch (e: Exception) {
            Log.e(TAG, "Call to $model failed: ${e.message}", e)
            null
        }
    }
}
