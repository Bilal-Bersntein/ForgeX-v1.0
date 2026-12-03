package com.threadforge.quartz.ui

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.threadforge.quartz.data.QuartzRepository
import com.threadforge.quartz.data.StreamEvent
import com.threadforge.quartz.model.ChatMessage
import com.threadforge.quartz.model.ConnectorRoute
import com.threadforge.quartz.model.MessageRole
import com.threadforge.quartz.model.QuartzError
import com.threadforge.quartz.model.QuartzMode
import com.threadforge.quartz.model.QuartzUiState
import com.threadforge.quartz.model.RequestLifecycle
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import java.util.UUID

class QuartzViewModel(
    private val repository: QuartzRepository = QuartzRepository()
) : ViewModel() {

    private val _uiState = MutableStateFlow(QuartzUiState())
    val uiState: StateFlow<QuartzUiState> = _uiState.asStateFlow()

    private var activeStreamJob: Job? = null

    init {
        refreshEntitlement()
    }

    fun refreshEntitlement() {
        viewModelScope.launch {
            val entitlement = repository.fetchLicenseEntitlement()
            _uiState.update { it.copy(entitlement = entitlement) }
        }
    }

    fun selectMode(mode: QuartzMode) {
        if (_uiState.value.activeMode == mode) return
        stopStreaming()
        _uiState.update {
            it.copy(
                activeMode = mode,
                lifecycle = RequestLifecycle.IDLE,
                activeError = null
            )
        }
    }

    fun setConnectorRoute(route: ConnectorRoute) {
        _uiState.update { it.copy(connectorRoute = route) }
    }

    fun updateDraft(text: String) {
        val mode = _uiState.value.activeMode
        _uiState.update { state ->
            state.copy(draftsByMode = state.draftsByMode + (mode to text))
        }
    }

    fun clearCurrentThread() {
        stopStreaming()
        val mode = _uiState.value.activeMode
        _uiState.update { state ->
            state.copy(
                messagesByMode = state.messagesByMode + (mode to emptyList()),
                lifecycle = RequestLifecycle.IDLE,
                activeError = null
            )
        }
    }

    fun stopStreaming() {
        activeStreamJob?.cancel()
        activeStreamJob = null
        val mode = _uiState.value.activeMode
        _uiState.update { state ->
            val updatedList = state.messagesByMode[mode].orEmpty().map { msg ->
                if (msg.isStreaming) msg.copy(isStreaming = false, stoppedEarly = true) else msg
            }
            state.copy(
                messagesByMode = state.messagesByMode + (mode to updatedList),
                lifecycle = RequestLifecycle.IDLE
            )
        }
    }

    fun sendPrompt(overridePrompt: String? = null) {
        val state = _uiState.value
        val mode = state.activeMode
        val prompt = (overridePrompt ?: state.activeDraft).trim()
        if (prompt.isEmpty() || activeStreamJob?.isActive == true) return

        _uiState.update { it.copy(draftsByMode = it.draftsByMode + (mode to "")) }
        executeTurn(mode = mode, prompt = prompt, route = state.connectorRoute, appendUser = true)
    }

    fun retryLastError() {
        val err = _uiState.value.activeError ?: return
        executeTurn(
            mode = err.mode,
            prompt = err.failedPrompt,
            route = _uiState.value.connectorRoute,
            appendUser = false
        )
    }

    fun recoverWithLocalFallback() {
        val err = _uiState.value.activeError ?: return
        _uiState.update { it.copy(connectorRoute = ConnectorRoute.LOCAL_FALLBACK) }
        executeTurn(
            mode = err.mode,
            prompt = err.failedPrompt,
            route = ConnectorRoute.LOCAL_FALLBACK,
            appendUser = false
        )
    }

    fun switchModeFromError(targetMode: QuartzMode) {
        val carry = _uiState.value.activeError?.failedPrompt.orEmpty()
        _uiState.update { state ->
            state.copy(
                activeMode = targetMode,
                lifecycle = RequestLifecycle.IDLE,
                activeError = null,
                draftsByMode = if (carry.isNotEmpty()) {
                    state.draftsByMode + (targetMode to carry)
                } else {
                    state.draftsByMode
                }
            )
        }
    }

    fun dismissError() {
        _uiState.update { it.copy(activeError = null, lifecycle = RequestLifecycle.IDLE) }
    }

    private fun executeTurn(
        mode: QuartzMode,
        prompt: String,
        route: ConnectorRoute,
        appendUser: Boolean
    ) {
        activeStreamJob?.cancel()
        val historySnapshot = _uiState.value.messagesByMode[mode].orEmpty()

        if (appendUser) {
            val userMsg = ChatMessage(
                id = "u_${UUID.randomUUID().toString().take(8)}",
                role = MessageRole.USER,
                content = prompt,
                mode = mode,
                route = route
            )
            _uiState.update { state ->
                state.copy(
                    messagesByMode = state.messagesByMode + (mode to (state.messagesByMode[mode].orEmpty() + userMsg))
                )
            }
        }

        _uiState.update { it.copy(lifecycle = RequestLifecycle.LOADING, activeError = null) }

        val assistantId = "a_${UUID.randomUUID().toString().take(8)}"
        var receivedFirstToken = false

        activeStreamJob = viewModelScope.launch {
            val stream = when (route) {
                ConnectorRoute.CLOUD_API -> repository.streamCloudTurn(mode, prompt, historySnapshot)
                ConnectorRoute.LOCAL_FALLBACK -> repository.streamLocalFallback(mode, prompt)
            }

            stream.collect { event ->
                when (event) {
                    is StreamEvent.Meta -> Unit
                    is StreamEvent.Delta -> {
                        if (!receivedFirstToken) {
                            receivedFirstToken = true
                            val assistantMsg = ChatMessage(
                                id = assistantId,
                                role = MessageRole.ASSISTANT,
                                content = event.text,
                                mode = mode,
                                route = route,
                                isStreaming = true
                            )
                            _uiState.update { state ->
                                state.copy(
                                    lifecycle = RequestLifecycle.STREAMING,
                                    messagesByMode = state.messagesByMode +
                                        (mode to (state.messagesByMode[mode].orEmpty() + assistantMsg))
                                )
                            }
                        } else {
                            _uiState.update { state ->
                                val list = state.messagesByMode[mode].orEmpty().map { msg ->
                                    if (msg.id == assistantId) msg.copy(content = msg.content + event.text) else msg
                                }
                                state.copy(messagesByMode = state.messagesByMode + (mode to list))
                            }
                        }
                    }
                    is StreamEvent.Done -> {
                        _uiState.update { state ->
                            val list = state.messagesByMode[mode].orEmpty().map { msg ->
                                if (msg.id == assistantId) {
                                    msg.copy(
                                        isStreaming = false,
                                        latencyMs = event.latencyMs,
                                        costMicroUsd = event.costMicroUsd
                                    )
                                } else {
                                    msg
                                }
                            }
                            state.copy(
                                lifecycle = RequestLifecycle.IDLE,
                                messagesByMode = state.messagesByMode + (mode to list)
                            )
                        }
                        if (route == ConnectorRoute.CLOUD_API) refreshEntitlement()
                    }
                    is StreamEvent.Failure -> {
                        _uiState.update { state ->
                            val list = state.messagesByMode[mode].orEmpty().map { msg ->
                                if (msg.id == assistantId) msg.copy(isStreaming = false, stoppedEarly = true) else msg
                            }
                            state.copy(
                                lifecycle = RequestLifecycle.ERROR,
                                messagesByMode = state.messagesByMode + (mode to list),
                                activeError = QuartzError(
                                    title = event.title,
                                    cause = event.cause,
                                    suggestion = event.suggestion,
                                    category = event.category,
                                    httpStatus = event.httpStatus,
                                    failedPrompt = prompt,
                                    mode = mode,
                                    costMicroUsd = 0L
                                )
                            )
                        }
                    }
                }
            }
        }
    }
}
