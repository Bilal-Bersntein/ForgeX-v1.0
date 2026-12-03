package com.threadforge.quartz.data

import com.threadforge.quartz.BuildConfig
import com.threadforge.quartz.model.ChatMessage
import com.threadforge.quartz.model.LicenseEntitlement
import com.threadforge.quartz.model.MessageRole
import com.threadforge.quartz.model.QuartzMode
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.delay
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.flow.flowOn
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedReader
import java.io.InputStreamReader
import java.net.HttpURLConnection
import java.net.URL
import java.util.UUID

/**
 * Supply OIDC / Passkey Bearer tokens from Android Keystore-backed EncryptedSharedPreferences.
 * Never hardcode API keys or static tokens inside the APK.
 */
fun interface AuthTokenProvider {
    suspend fun getBearerToken(): String?
}

sealed interface StreamEvent {
    data class Meta(val model: String, val requestId: String) : StreamEvent
    data class Delta(val text: String) : StreamEvent
    data class Done(val latencyMs: Long, val costMicroUsd: Long) : StreamEvent
    data class Failure(
        val title: String,
        val cause: String,
        val suggestion: String,
        val category: String,
        val httpStatus: Int? = null
    ) : StreamEvent
}

class QuartzRepository(
    private val baseUrl: String = BuildConfig.QUARTZ_API_BASE_URL.trimEnd('/'),
    private val tokenProvider: AuthTokenProvider = AuthTokenProvider { null }
) {
    suspend fun fetchLicenseEntitlement(): LicenseEntitlement = withContext(Dispatchers.IO) {
        try {
            val conn = (URL("$baseUrl/api/quartz/license").openConnection() as HttpURLConnection).apply {
                requestMethod = "GET"
                connectTimeout = 8_000
                readTimeout = 8_000
                setRequestProperty("Accept", "application/json")
                tokenProvider.getBearerToken()?.let { setRequestProperty("Authorization", "Bearer $it") }
            }
            if (conn.responseCode in 200..299) {
                val raw = conn.inputStream.bufferedReader().use { it.readText() }
                val json = JSONObject(raw)
                LicenseEntitlement(
                    version = json.optString("version", BuildConfig.VERSION_NAME),
                    policyKeyId = json.optString("policyKeyId", BuildConfig.OWNER_POLICY_KEY_ID),
                    verificationStatus = json.optString("verificationStatus", "local_preview"),
                    tier = json.optString("tier", "Quartz Pioneer Preview"),
                    sessionSpentMicroUsd = json.optLong("sessionSpentMicroUsd", 0L),
                    zeroChargeOnFailure = json.optBoolean("zeroChargeOnFailure", true)
                )
            } else {
                LicenseEntitlement(policyKeyId = BuildConfig.OWNER_POLICY_KEY_ID)
            }
        } catch (_: Exception) {
            LicenseEntitlement(policyKeyId = BuildConfig.OWNER_POLICY_KEY_ID)
        }
    }

    fun streamCloudTurn(
        mode: QuartzMode,
        prompt: String,
        history: List<ChatMessage>
    ): Flow<StreamEvent> = flow {
        val requestId = "and_${UUID.randomUUID().toString().replace("-", "").take(12)}"
        val startedAt = System.currentTimeMillis()
        var conn: HttpURLConnection? = null
        try {
            val payload = JSONObject().apply {
                put("requestId", requestId)
                put("modeId", mode.id)
                put("prompt", prompt)
                put("history", JSONArray().apply {
                    history.takeLast(12).forEach { msg ->
                        put(JSONObject().apply {
                            put("role", if (msg.role == MessageRole.USER) "user" else "assistant")
                            put("content", msg.content)
                        })
                    }
                })
            }

            conn = (URL("$baseUrl/api/quartz/stream").openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"
                doOutput = true
                connectTimeout = 12_000
                readTimeout = 60_000
                setRequestProperty("Content-Type", "application/json")
                setRequestProperty("Accept", "text/event-stream")
                tokenProvider.getBearerToken()?.let { setRequestProperty("Authorization", "Bearer $it") }
            }

            conn.outputStream.use { os ->
                os.write(payload.toString().toByteArray(Charsets.UTF_8))
            }

            val statusCode = conn.responseCode
            if (statusCode !in 200..299) {
                val errBody = conn.errorStream?.bufferedReader()?.use { it.readText() }.orEmpty()
                val errJson = runCatching { JSONObject(errBody) }.getOrNull()
                emit(
                    StreamEvent.Failure(
                        title = errJson?.optString("title").takeUnless { it.isNullOrBlank() }
                            ?: "Request failed (HTTP $statusCode)",
                        cause = errJson?.optString("cause").takeUnless { it.isNullOrBlank() }
                            ?: "Quartz backend returned HTTP $statusCode.",
                        suggestion = errJson?.optString("suggestion").takeUnless { it.isNullOrBlank() }
                            ?: "Zero credits charged. Tap Retry or Use Local Fallback.",
                        category = errJson?.optString("category").takeUnless { it.isNullOrBlank() }
                            ?: "server",
                        httpStatus = statusCode
                    )
                )
                return@flow
            }

            var currentEvent = "message"
            var sawDone = false
            BufferedReader(InputStreamReader(conn.inputStream, Charsets.UTF_8)).use { reader ->
                while (true) {
                    currentCoroutineContext().ensureActive()
                    val line = reader.readLine() ?: break
                    when {
                        line.startsWith("event:") -> currentEvent = line.removePrefix("event:").trim()
                        line.startsWith("data:") -> {
                            val dataStr = line.removePrefix("data:").trim()
                            val json = runCatching { JSONObject(dataStr) }.getOrNull() ?: continue
                            when (currentEvent) {
                                "meta" -> emit(
                                    StreamEvent.Meta(
                                        model = json.optString("model", "gemini-4-hydrogen"),
                                        requestId = json.optString("requestId", requestId)
                                    )
                                )
                                "delta" -> {
                                    val chunk = json.optString("text", "")
                                    if (chunk.isNotEmpty()) emit(StreamEvent.Delta(chunk))
                                }
                                "done" -> {
                                    sawDone = true
                                    emit(
                                        StreamEvent.Done(
                                            latencyMs = json.optLong(
                                                "latencyMs",
                                                System.currentTimeMillis() - startedAt
                                            ),
                                            costMicroUsd = json.optLong("costMicroUsd", 0L)
                                        )
                                    )
                                }
                                "error" -> {
                                    sawDone = true
                                    emit(
                                        StreamEvent.Failure(
                                            title = json.optString("title", "Stream interrupted"),
                                            cause = json.optString("cause", "Error received over SSE."),
                                            suggestion = json.optString(
                                                "suggestion",
                                                "Zero credits charged. Tap Retry or Use Local Fallback."
                                            ),
                                            category = json.optString("category", "stream_disconnect")
                                        )
                                    )
                                }
                            }
                        }
                    }
                }
            }

            if (!sawDone) {
                emit(
                    StreamEvent.Failure(
                        title = "Stream disconnected mid-response",
                        cause = "Connection closed before completion.",
                        suggestion = "Zero credits charged. Tap Retry or switch to Local Fallback.",
                        category = "stream_disconnect"
                    )
                )
            }
        } catch (ex: Exception) {
            currentCoroutineContext().ensureActive()
            emit(
                StreamEvent.Failure(
                    title = "Network connection unavailable",
                    cause = ex.message ?: "Unable to reach $baseUrl/api/quartz/stream.",
                    suggestion = "Zero credits charged. Tap Retry or switch to Local Fallback.",
                    category = "network"
                )
            )
        } finally {
            conn?.disconnect()
        }
    }.flowOn(Dispatchers.IO)

    fun streamLocalFallback(mode: QuartzMode, prompt: String): Flow<StreamEvent> = flow {
        val startedAt = System.currentTimeMillis()
        delay(280)
        val body = buildString {
            appendLine("Quartz ${mode.label} — Local Fallback ($0.0000)")
            appendLine()
            appendLine("Prompt: \"${prompt.take(120)}\"")
            appendLine()
            when (mode) {
                QuartzMode.CHAT -> append("1. Define 3 clear owners and exit criteria.\n2. Keep ledger math in integer cents (BigInteger).\n3. Switch back to Cloud API when online.")
                QuartzMode.CODE -> append("1. Keep API keys server-side or in Android Keystore.\n2. Expose sealed Idle/Loading/Streaming/Error UI states.\n3. Never auto-loop failed network retries.")
                QuartzMode.MEDIA -> append("1. Anchor palette on #0F172A, #2563EB, and #EA580C.\n2. Keep adaptive icon core inside the 66dp safe circle.\n3. Verify >= 4.5:1 text contrast.")
                QuartzMode.APPS -> append("1. Target API 35 with >= 48dp touch hitboxes.\n2. Persist mode drafts locally across tab switches.\n3. Gate signed AAB release on zero-secret verification.")
                QuartzMode.GAMES -> append("1. Clamp frame delta <= 50ms on Android lifecycle resume.\n2. Cap physics substeps <= 4 per frame.\n3. Design primary input inside one-thumb reach.")
            }
        }
        val words = body.split(" ")
        for (i in words.indices step 3) {
            currentCoroutineContext().ensureActive()
            val chunk = words.subList(i, minOf(i + 3, words.size)).joinToString(" ") + " "
            emit(StreamEvent.Delta(chunk))
            delay(28)
        }
        emit(StreamEvent.Done(latencyMs = System.currentTimeMillis() - startedAt, costMicroUsd = 0L))
    }
}
