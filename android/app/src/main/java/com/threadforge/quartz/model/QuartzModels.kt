package com.threadforge.quartz.model

enum class QuartzMode(
    val id: String,
    val label: String,
    val surfaceName: String,
    val placeholder: String,
    val starterPrompts: List<Pair<String, String>>
) {
    CHAT(
        id = "chat",
        label = "Chat",
        surfaceName = "Core Operational Assistant",
        placeholder = "Ask Quartz anything across operations or research…",
        starterPrompts = listOf(
            "Operational brief" to "Draft a concise release checklist for ThreadForge Quartz Android 10.21.0.",
            "TradeMath outline" to "Explain deterministic integer-cent landed cost calculation with zero float drift."
        )
    ),
    CODE(
        id = "code",
        label = "Code",
        surfaceName = "ForgeCore Code & Titanium",
        placeholder = "Paste code, describe a bug, or request a module…",
        starterPrompts = listOf(
            "StateFlow pattern" to "Show a clean Kotlin ViewModel pattern for Loading, Streaming, and recoverable Error states.",
            "Secret preflight" to "List key checks to block hardcoded API keys before an Android release build."
        )
    ),
    MEDIA(
        id = "media",
        label = "Media",
        surfaceName = "Document & Visual Studio",
        placeholder = "Describe a visual spec, storyboard, or icon layout…",
        starterPrompts = listOf(
            "Adaptive icon spec" to "Specify an Android adaptive icon using #0F172A, #2563EB, and #EA580C with 66dp safe zone.",
            "Launch storyboard" to "Outline a 30-second vertical showcase for Quartz Android 10.21.0."
        )
    ),
    APPS(
        id = "apps",
        label = "Apps",
        surfaceName = "App Builder & Craft Forge UI",
        placeholder = "Describe an Android screen, flow, or offline spec…",
        starterPrompts = listOf(
            "Thumb-zone blueprint" to "Design an offline-first Android inspection screen with 48dp touch targets.",
            "WCAG AA audit" to "List essential dark-mode contrast and focus checks for Android Compose screens."
        )
    ),
    GAMES(
        id = "games",
        label = "Games",
        surfaceName = "Interactive Game Lab",
        placeholder = "Describe a one-handed mechanic or frame loop…",
        starterPrompts = listOf(
            "60s puzzle loop" to "Design a tight portrait mobile puzzle loop built around crystal alignment.",
            "Fixed timestep" to "Explain how to clamp frame delta <= 50ms on Android resume."
        )
    )
}

enum class ConnectorRoute { CLOUD_API, LOCAL_FALLBACK }

enum class RequestLifecycle { IDLE, LOADING, STREAMING, ERROR }

enum class MessageRole { USER, ASSISTANT }

data class ChatMessage(
    val id: String,
    val role: MessageRole,
    val content: String,
    val mode: QuartzMode,
    val route: ConnectorRoute,
    val isStreaming: Boolean = false,
    val latencyMs: Long? = null,
    val costMicroUsd: Long = 0L,
    val stoppedEarly: Boolean = false
)

data class QuartzError(
    val title: String,
    val cause: String,
    val suggestion: String,
    val category: String,
    val httpStatus: Int? = null,
    val failedPrompt: String,
    val mode: QuartzMode,
    val costMicroUsd: Long = 0L
)

data class LicenseEntitlement(
    val version: String = "10.21.0",
    val policyKeyId: String = "fecef81a7f13b2de",
    val verificationStatus: String = "local_preview",
    val tier: String = "Quartz Pioneer Preview",
    val sessionSpentMicroUsd: Long = 0L,
    val zeroChargeOnFailure: Boolean = true
)

data class QuartzUiState(
    val activeMode: QuartzMode = QuartzMode.CHAT,
    val messagesByMode: Map<QuartzMode, List<ChatMessage>> = QuartzMode.entries.associateWith { emptyList() },
    val draftsByMode: Map<QuartzMode, String> = QuartzMode.entries.associateWith { "" },
    val lifecycle: RequestLifecycle = RequestLifecycle.IDLE,
    val activeError: QuartzError? = null,
    val connectorRoute: ConnectorRoute = ConnectorRoute.CLOUD_API,
    val entitlement: LicenseEntitlement = LicenseEntitlement()
) {
    val activeMessages: List<ChatMessage> get() = messagesByMode[activeMode].orEmpty()
    val activeDraft: String get() = draftsByMode[activeMode].orEmpty()
}
