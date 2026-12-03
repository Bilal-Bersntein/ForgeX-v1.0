package com.threadforge.quartz.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Send
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.viewmodel.compose.viewModel
import com.threadforge.quartz.model.*

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun QuartzScreen(viewModel: QuartzViewModel = viewModel()) {
    val state by viewModel.uiState.collectAsState()
    val isBusy = state.lifecycle == RequestLifecycle.LOADING || state.lifecycle == RequestLifecycle.STREAMING

    Scaffold(
        containerColor = QuartzCanvas,
        topBar = {
            TopAppBar(
                colors = TopAppBarDefaults.topAppBarColors(
                    containerColor = QuartzSurface,
                    titleContentColor = QuartzForeground
                ),
                title = {
                    Column {
                        Text(
                            text = "Quartz ${state.activeMode.label}",
                            fontSize = 16.sp,
                            fontWeight = FontWeight.SemiBold,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                        Text(
                            text = "${state.activeMode.surfaceName} · " +
                                if (state.connectorRoute == ConnectorRoute.CLOUD_API) "Cloud API" else "Local Fallback",
                            fontSize = 12.sp,
                            color = QuartzMutedText,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                },
                actions = {
                    TextButton(
                        onClick = {
                            val next = if (state.connectorRoute == ConnectorRoute.CLOUD_API) {
                                ConnectorRoute.LOCAL_FALLBACK
                            } else {
                                ConnectorRoute.CLOUD_API
                            }
                            viewModel.setConnectorRoute(next)
                        }
                    ) {
                        Text(
                            text = if (state.connectorRoute == ConnectorRoute.CLOUD_API) "Offline" else "Cloud",
                            color = QuartzSecondary,
                            fontWeight = FontWeight.Medium
                        )
                    }
                    if (state.activeMessages.isNotEmpty()) {
                        IconButton(onClick = viewModel::clearCurrentThread) {
                            Icon(Icons.Default.DeleteOutline, contentDescription = "Clear thread", tint = QuartzMutedText)
                        }
                    }
                }
            )
        },
        bottomBar = {
            Column(modifier = Modifier.background(QuartzSurface)) {
                PromptComposerBar(
                    mode = state.activeMode,
                    draft = state.activeDraft,
                    isBusy = isBusy,
                    onDraftChange = viewModel::updateDraft,
                    onSend = { viewModel.sendPrompt() },
                    onStop = viewModel::stopStreaming
                )
                NavigationBar(containerColor = QuartzSurface, tonalElevation = 0.dp) {
                    QuartzMode.entries.forEach { mode ->
                        val selected = mode == state.activeMode
                        val icon = when (mode) {
                            QuartzMode.CHAT -> Icons.Default.ChatBubbleOutline
                            QuartzMode.CODE -> Icons.Default.Code
                            QuartzMode.MEDIA -> Icons.Default.Image
                            QuartzMode.APPS -> Icons.Default.GridView
                            QuartzMode.GAMES -> Icons.Default.SportsEsports
                        }
                        NavigationBarItem(
                            selected = selected,
                            onClick = { viewModel.selectMode(mode) },
                            icon = { Icon(icon, contentDescription = mode.label) },
                            label = { Text(mode.label, maxLines = 1, fontSize = 11.sp) },
                            colors = NavigationBarItemDefaults.colors(
                                selectedIconColor = QuartzSecondary,
                                selectedTextColor = QuartzForeground,
                                indicatorColor = QuartzPrimary.copy(alpha = 0.22f),
                                unselectedIconColor = QuartzMutedText,
                                unselectedTextColor = QuartzMutedText
                            )
                        )
                    }
                }
            }
        }
    ) { innerPadding ->
        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding)
                .background(QuartzCanvas)
        ) {
            if (state.activeMessages.isEmpty() && state.lifecycle == RequestLifecycle.IDLE && state.activeError == null) {
                EmptyModeView(
                    mode = state.activeMode,
                    entitlement = state.entitlement,
                    onSelectStarter = { viewModel.sendPrompt(it) }
                )
            } else {
                LazyColumn(
                    modifier = Modifier.fillMaxSize(),
                    contentPadding = PaddingValues(16.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    items(state.activeMessages, key = { it.id }) { msg ->
                        MessageCard(msg)
                    }

                    if (state.lifecycle == RequestLifecycle.LOADING) {
                        item(key = "loading_card") {
                            LoadingStateCard(
                                mode = state.activeMode,
                                onCancel = viewModel::stopStreaming
                            )
                        }
                    }

                    state.activeError?.let { error ->
                        item(key = "error_card") {
                            ErrorRecoveryCardView(
                                error = error,
                                onRetry = viewModel::retryLastError,
                                onUseFallback = viewModel::recoverWithLocalFallback,
                                onSwitchMode = viewModel::switchModeFromError,
                                onDismiss = viewModel::dismissError
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun EmptyModeView(
    mode: QuartzMode,
    entitlement: LicenseEntitlement,
    onSelectStarter: (String) -> Unit
) {
    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(20.dp),
        verticalArrangement = Arrangement.Center
    ) {
        Text(
            text = "${mode.surfaceName} · ${entitlement.version}",
            color = QuartzMutedText,
            fontSize = 12.sp
        )
        Spacer(Modifier.height(6.dp))
        Text(
            text = "Quartz ${mode.label}",
            color = QuartzForeground,
            fontSize = 26.sp,
            fontWeight = FontWeight.Bold
        )
        Spacer(Modifier.height(16.dp))
        mode.starterPrompts.forEach { (title, prompt) ->
            Surface(
                onClick = { onSelectStarter(prompt) },
                color = QuartzCard,
                shape = RoundedCornerShape(14.dp),
                border = BorderStroke(1.dp, QuartzBorder),
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(bottom = 10.dp)
            ) {
                Column(Modifier.padding(14.dp)) {
                    Text(title, color = QuartzForeground, fontWeight = FontWeight.SemiBold, fontSize = 14.sp)
                    Spacer(Modifier.height(4.dp))
                    Text(prompt, color = QuartzMutedText, fontSize = 12.sp, maxLines = 2, overflow = TextOverflow.Ellipsis)
                }
            }
        }
    }
}

@Composable
private fun MessageCard(message: ChatMessage) {
    val isUser = message.role == MessageRole.USER
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = if (isUser) Arrangement.End else Arrangement.Start
    ) {
        Surface(
            color = if (isUser) QuartzPrimary else QuartzCard,
            shape = RoundedCornerShape(16.dp),
            border = if (isUser) null else BorderStroke(1.dp, QuartzBorder),
            modifier = Modifier.widthIn(max = 340.dp)
        ) {
            Column(Modifier.padding(14.dp)) {
                if (!isUser) {
                    val routeLabel = if (message.route == ConnectorRoute.LOCAL_FALLBACK) "Local Fallback" else "Cloud API"
                    val latency = message.latencyMs?.let { " · ${it}ms" }.orEmpty()
                    val statusSuffix = when {
                        message.isStreaming -> " · Streaming"
                        message.stoppedEarly -> " · Stopped ($0)"
                        else -> ""
                    }
                    Text(
                        text = "Quartz ${message.mode.label} · $routeLabel$latency$statusSuffix",
                        color = QuartzMutedText,
                        fontSize = 11.sp
                    )
                    Spacer(Modifier.height(6.dp))
                }
                Text(
                    text = message.content,
                    color = if (isUser) Color.White else QuartzForeground,
                    fontSize = 15.sp,
                    lineHeight = 22.sp
                )
            }
        }
    }
}

@Composable
private fun LoadingStateCard(mode: QuartzMode, onCancel: () -> Unit) {
    Surface(
        color = QuartzCard,
        shape = RoundedCornerShape(16.dp),
        border = BorderStroke(1.dp, QuartzPrimary.copy(alpha = 0.5f)),
        modifier = Modifier.fillMaxWidth()
    ) {
        Row(
            modifier = Modifier.padding(14.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.weight(1f)) {
                CircularProgressIndicator(modifier = Modifier.size(20.dp), strokeWidth = 2.dp, color = QuartzSecondary)
                Spacer(Modifier.width(12.dp))
                Column {
                    Text("Quartz ${mode.label} is thinking…", color = QuartzForeground, fontWeight = FontWeight.SemiBold, fontSize = 14.sp)
                    Text("Zero charge if cancelled or failed", color = QuartzMutedText, fontSize = 12.sp)
                }
            }
            TextButton(onClick = onCancel) {
                Text("Cancel", color = QuartzForeground)
            }
        }
    }
}

@Composable
private fun ErrorRecoveryCardView(
    error: QuartzError,
    onRetry: () -> Unit,
    onUseFallback: () -> Unit,
    onSwitchMode: (QuartzMode) -> Unit,
    onDismiss: () -> Unit
) {
    Surface(
        color = QuartzCard,
        shape = RoundedCornerShape(16.dp),
        border = BorderStroke(1.dp, QuartzDestructive.copy(alpha = 0.65f)),
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(Modifier.padding(16.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(error.title, color = QuartzForeground, fontWeight = FontWeight.SemiBold, fontSize = 15.sp)
                IconButton(onClick = onDismiss) {
                    Icon(Icons.Default.Close, contentDescription = "Dismiss error", tint = QuartzMutedText)
                }
            }
            Text(
                text = "${error.mode.label} · ${error.category} · Charged $0.0000",
                color = QuartzMutedText,
                fontSize = 12.sp
            )
            Spacer(Modifier.height(8.dp))
            Text(error.cause, color = QuartzForeground, fontSize = 14.sp)
            Spacer(Modifier.height(4.dp))
            Text(error.suggestion, color = QuartzMutedText, fontSize = 13.sp)
            Spacer(Modifier.height(12.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Button(
                    onClick = onRetry,
                    colors = ButtonDefaults.buttonColors(containerColor = QuartzAccent, contentColor = QuartzOnAccent)
                ) {
                    Text("Retry", fontWeight = FontWeight.SemiBold)
                }
                OutlinedButton(
                    onClick = onUseFallback,
                    border = BorderStroke(1.dp, QuartzPrimary)
                ) {
                    Text("Local Fallback", color = QuartzForeground)
                }
            }
            Spacer(Modifier.height(8.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                QuartzMode.entries.filter { it != error.mode }.take(2).forEach { alt ->
                    TextButton(onClick = { onSwitchMode(alt) }) {
                        Text("Switch to ${alt.label}", color = QuartzSecondary, fontSize = 12.sp)
                    }
                }
            }
        }
    }
}

@Composable
private fun PromptComposerBar(
    mode: QuartzMode,
    draft: String,
    isBusy: Boolean,
    onDraftChange: (String) -> Unit,
    onSend: () -> Unit,
    onStop: () -> Unit
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 12.dp, vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        OutlinedTextField(
            value = draft,
            onValueChange = onDraftChange,
            enabled = !isBusy,
            placeholder = { Text(mode.placeholder, maxLines = 1, overflow = TextOverflow.Ellipsis) },
            modifier = Modifier.weight(1f),
            shape = RoundedCornerShape(14.dp),
            maxLines = 4,
            colors = OutlinedTextFieldDefaults.colors(
                focusedContainerColor = QuartzCard,
                unfocusedContainerColor = QuartzCard,
                focusedBorderColor = QuartzPrimary,
                unfocusedBorderColor = QuartzBorder,
                focusedTextColor = QuartzForeground,
                unfocusedTextColor = QuartzForeground
            )
        )
        if (isBusy) {
            IconButton(
                onClick = onStop,
                modifier = Modifier
                    .size(48.dp)
                    .background(QuartzDestructive, RoundedCornerShape(12.dp))
            ) {
                Icon(Icons.Default.Stop, contentDescription = "Stop generation", tint = Color.White)
            }
        } else {
            IconButton(
                onClick = onSend,
                enabled = draft.isNotBlank(),
                modifier = Modifier
                    .size(48.dp)
                    .background(
                        if (draft.isNotBlank()) QuartzAccent else QuartzMuted,
                        RoundedCornerShape(12.dp)
                    )
            ) {
                Icon(
                    Icons.AutoMirrored.Filled.Send,
                    contentDescription = "Send prompt",
                    tint = if (draft.isNotBlank()) QuartzOnAccent else QuartzMutedText
                )
            }
        }
    }
}
