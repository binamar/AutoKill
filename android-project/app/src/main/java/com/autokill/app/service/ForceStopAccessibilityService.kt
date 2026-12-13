package com.autokill.app.service

import android.accessibilityservice.AccessibilityService
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo
import android.view.accessibility.AccessibilityWindowInfo
import com.autokill.app.ui.MainActivity
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

data class StopTarget(
    val packageName: String,
    val appName: String
)

sealed interface QueueState {
    data object Idle : QueueState

    data class Running(
        val currentIndex: Int,
        val totalCount: Int,
        val currentAppName: String,
        val currentPackageName: String,
        val stoppedCount: Int,
        val alreadyStoppedCount: Int,
        val statusMessage: String
    ) : QueueState

    data class Completed(
        val stoppedCount: Int,
        val alreadyStoppedCount: Int,
        val timedOutCount: Int,
        val cancelled: Boolean
    ) : QueueState
}

class ForceStopAccessibilityService : AccessibilityService() {

    private enum class StepStage {
        NONE,
        WAITING_APP_INFO,
        WAITING_CONFIRM_DIALOG,
        STEP_SETTLING
    }

    private val mainHandler = Handler(Looper.getMainLooper())
    private val activeQueue = ArrayDeque<StopTarget>()

    private var totalTargets: Int = 0
    private var processedIndex: Int = 0
    private var stoppedCount: Int = 0
    private var alreadyStoppedCount: Int = 0
    private var timedOutCount: Int = 0
    private var stepDelayMs: Long = DEFAULT_STEP_DELAY_MS

    private var currentTarget: StopTarget? = null
    private var currentStage: StepStage = StepStage.NONE
    private var clickAttemptedForStage: Boolean = false

    private val stepTimeoutRunnable = Runnable { handleStepTimeout() }
    private val nextStepRunnable = Runnable { advanceToNextTarget() }
    private val dialogFallbackScanRunnable = Runnable {
        if (currentStage == StepStage.WAITING_CONFIRM_DIALOG) {
            inspectWindowsForStage()
        }
    }

    override fun onServiceConnected() {
        super.onServiceConnected()
        instance = this
        _isServiceConnected.value = true
    }

    override fun onUnbind(intent: Intent?): Boolean {
        cancelInternal(cancelled = currentStage != StepStage.NONE, returnToApp = false)
        _isServiceConnected.value = false
        if (instance === this) {
            instance = null
        }
        return super.onUnbind(intent)
    }

    override fun onDestroy() {
        mainHandler.removeCallbacksAndMessages(null)
        _isServiceConnected.value = false
        if (instance === this) {
            instance = null
        }
        super.onDestroy()
    }

    override fun onInterrupt() {
        cancelInternal(cancelled = true, returnToApp = true)
    }

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        if (currentStage == StepStage.NONE || currentStage == StepStage.STEP_SETTLING) return
        val pkg = event?.packageName?.toString()
        if (pkg != null && pkg !in SETTINGS_PACKAGES) return

        inspectWindowsForStage()
    }

    private fun beginQueue(targets: List<StopTarget>, delayMs: Long) {
        if (targets.isEmpty()) return

        mainHandler.removeCallbacksAndMessages(null)
        activeQueue.clear()
        activeQueue.addAll(targets)

        totalTargets = targets.size
        processedIndex = 0
        stoppedCount = 0
        alreadyStoppedCount = 0
        timedOutCount = 0
        stepDelayMs = delayMs.coerceIn(MIN_STEP_DELAY_MS, MAX_STEP_DELAY_MS)
        currentTarget = null
        currentStage = StepStage.NONE

        advanceToNextTarget()
    }

    private fun advanceToNextTarget() {
        mainHandler.removeCallbacks(stepTimeoutRunnable)
        mainHandler.removeCallbacks(nextStepRunnable)
        mainHandler.removeCallbacks(dialogFallbackScanRunnable)

        val next = activeQueue.removeFirstOrNull()
        if (next == null) {
            completeQueue(cancelled = false)
            return
        }

        processedIndex += 1
        currentTarget = next
        currentStage = StepStage.WAITING_APP_INFO
        clickAttemptedForStage = false

        _queueState.value = QueueState.Running(
            currentIndex = processedIndex,
            totalCount = totalTargets,
            currentAppName = next.appName,
            currentPackageName = next.packageName,
            stoppedCount = stoppedCount,
            alreadyStoppedCount = alreadyStoppedCount,
            statusMessage = "Opening App Info for ${next.appName}..."
        )

        openAppDetailsSettings(next.packageName)

        // Watchdog ensures slow screens or OEM dialogs never stall the queue
        val watchdogMs = (stepDelayMs + WATCHDOG_GRACE_MS).coerceAtLeast(2000L)
        mainHandler.postDelayed(stepTimeoutRunnable, watchdogMs)
    }

    private fun openAppDetailsSettings(packageName: String) {
        val intent = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
            data = Uri.fromParts("package", packageName, null)
            addFlags(
                Intent.FLAG_ACTIVITY_NEW_TASK or
                    Intent.FLAG_ACTIVITY_CLEAR_TOP or
                    Intent.FLAG_ACTIVITY_NO_ANIMATION
            )
        }
        try {
            startActivity(intent)
        } catch (_: Exception) {
            timedOutCount += 1
            scheduleNextAfterBack(pressBack = false)
        }
    }

    private fun inspectWindowsForStage() {
        val target = currentTarget ?: return
        val roots = collectCandidateRoots()
        if (roots.isEmpty()) return

        when (currentStage) {
            StepStage.WAITING_APP_INFO -> {
                if (clickAttemptedForStage) return

                for (root in roots) {
                    val match = findForceStopButton(root) ?: continue
                    val clickableNode = findClickableNode(match) ?: match
                    val isEnabled = match.isEnabled && clickableNode.isEnabled

                    if (!isEnabled) {
                        // Button is disabled/greyed out -> app is already stopped
                        clickAttemptedForStage = true
                        alreadyStoppedCount += 1
                        mainHandler.removeCallbacks(stepTimeoutRunnable)
                        _queueState.value = QueueState.Running(
                            currentIndex = processedIndex,
                            totalCount = totalTargets,
                            currentAppName = target.appName,
                            currentPackageName = target.packageName,
                            stoppedCount = stoppedCount,
                            alreadyStoppedCount = alreadyStoppedCount,
                            statusMessage = "${target.appName} already stopped"
                        )
                        scheduleNextAfterBack(pressBack = true)
                        return
                    }

                    val clicked = clickableNode.performAction(AccessibilityNodeInfo.ACTION_CLICK)
                    if (clicked) {
                        clickAttemptedForStage = false
                        currentStage = StepStage.WAITING_CONFIRM_DIALOG
                        mainHandler.removeCallbacks(stepTimeoutRunnable)
                        mainHandler.postDelayed(
                            stepTimeoutRunnable,
                            (stepDelayMs + WATCHDOG_GRACE_MS).coerceAtLeast(1800L)
                        )
                        mainHandler.postDelayed(dialogFallbackScanRunnable, 260L)
                        _queueState.value = QueueState.Running(
                            currentIndex = processedIndex,
                            totalCount = totalTargets,
                            currentAppName = target.appName,
                            currentPackageName = target.packageName,
                            stoppedCount = stoppedCount,
                            alreadyStoppedCount = alreadyStoppedCount,
                            statusMessage = "Confirming force stop for ${target.appName}..."
                        )
                        return
                    }
                }
            }

            StepStage.WAITING_CONFIRM_DIALOG -> {
                if (clickAttemptedForStage) return

                for (root in roots) {
                    if (!looksLikeConfirmationDialog(root)) continue

                    val confirmNode = findConfirmationButton(root) ?: continue
                    val clickableConfirm = findClickableNode(confirmNode) ?: confirmNode
                    if (!clickableConfirm.isEnabled) continue

                    val clicked = clickableConfirm.performAction(AccessibilityNodeInfo.ACTION_CLICK)
                    if (clicked) {
                        clickAttemptedForStage = true
                        stoppedCount += 1
                        mainHandler.removeCallbacks(stepTimeoutRunnable)
                        mainHandler.removeCallbacks(dialogFallbackScanRunnable)
                        _queueState.value = QueueState.Running(
                            currentIndex = processedIndex,
                            totalCount = totalTargets,
                            currentAppName = target.appName,
                            currentPackageName = target.packageName,
                            stoppedCount = stoppedCount,
                            alreadyStoppedCount = alreadyStoppedCount,
                            statusMessage = "Stopped ${target.appName}"
                        )
                        scheduleNextAfterBack(pressBack = true)
                        return
                    }
                }
            }

            StepStage.NONE, StepStage.STEP_SETTLING -> Unit
        }
    }

    private fun scheduleNextAfterBack(pressBack: Boolean) {
        currentStage = StepStage.STEP_SETTLING
        val settleDelay = (stepDelayMs / 2L).coerceIn(250L, 650L)

        if (pressBack) {
            mainHandler.postDelayed({
                if (currentStage == StepStage.STEP_SETTLING) {
                    performGlobalAction(GLOBAL_ACTION_BACK)
                    mainHandler.postDelayed(nextStepRunnable, settleDelay)
                }
            }, 180L)
        } else {
            mainHandler.postDelayed(nextStepRunnable, settleDelay)
        }
    }

    private fun handleStepTimeout() {
        if (currentStage == StepStage.NONE || currentStage == StepStage.STEP_SETTLING) return

        // On some ROMs, tapping Force Stop stops the app immediately without a dialog
        if (currentStage == StepStage.WAITING_CONFIRM_DIALOG) {
            val roots = collectCandidateRoots()
            val forceStopBtn = roots.firstNotNullOfOrNull { findForceStopButton(it) }
            val stillEnabled = forceStopBtn?.let { btn ->
                val clickable = findClickableNode(btn) ?: btn
                btn.isEnabled && clickable.isEnabled
            }
            if (stillEnabled == false) {
                stoppedCount += 1
                scheduleNextAfterBack(pressBack = true)
                return
            }
        }

        timedOutCount += 1
        scheduleNextAfterBack(pressBack = true)
    }

    private fun cancelInternal(cancelled: Boolean, returnToApp: Boolean) {
        mainHandler.removeCallbacksAndMessages(null)
        activeQueue.clear()
        val hadWork = currentStage != StepStage.NONE || totalTargets > 0
        currentStage = StepStage.NONE
        currentTarget = null

        if (cancelled && hadWork) {
            _queueState.value = QueueState.Completed(
                stoppedCount = stoppedCount,
                alreadyStoppedCount = alreadyStoppedCount,
                timedOutCount = timedOutCount,
                cancelled = true
            )
            if (returnToApp) {
                returnToMainActivity()
            }
        } else {
            _queueState.value = QueueState.Idle
        }
    }

    private fun completeQueue(cancelled: Boolean) {
        mainHandler.removeCallbacksAndMessages(null)
        activeQueue.clear()
        currentStage = StepStage.NONE
        currentTarget = null

        _queueState.value = QueueState.Completed(
            stoppedCount = stoppedCount,
            alreadyStoppedCount = alreadyStoppedCount,
            timedOutCount = timedOutCount,
            cancelled = cancelled
        )
        returnToMainActivity()
    }

    private fun returnToMainActivity() {
        val intent = Intent(this, MainActivity::class.java).apply {
            addFlags(
                Intent.FLAG_ACTIVITY_NEW_TASK or
                    Intent.FLAG_ACTIVITY_REORDER_TO_FRONT or
                    Intent.FLAG_ACTIVITY_SINGLE_TOP
            )
        }
        try {
            startActivity(intent)
        } catch (_: Exception) {
            performGlobalAction(GLOBAL_ACTION_BACK)
        }
    }

    private fun collectCandidateRoots(): List<AccessibilityNodeInfo> {
        val result = ArrayList<AccessibilityNodeInfo>(4)
        rootInActiveWindow?.let { result.add(it) }

        val windowList = windows ?: emptyList()
        for (window in windowList) {
            if (window.type == AccessibilityWindowInfo.TYPE_APPLICATION ||
                window.type == AccessibilityWindowInfo.TYPE_SYSTEM
            ) {
                val root = window.root ?: continue
                if (result.none { it == root }) {
                    result.add(root)
                }
            }
        }
        return result
    }

    private fun findForceStopButton(root: AccessibilityNodeInfo): AccessibilityNodeInfo? {
        return findFirstNode(root) { node ->
            val text = normalizeLabel(node.text?.toString())
            val desc = normalizeLabel(node.contentDescription?.toString())
            val matchesLabel = FORCE_STOP_LABELS.any { label ->
                text == label || desc == label
            }
            if (matchesLabel) {
                return@findFirstNode true
            }

            // Fallback: exact resource ID when label matches partial stop keyword
            val viewId = node.viewIdResourceName.orEmpty()
            val isKnownId = viewId.endsWith(":id/force_stop_button") ||
                viewId.endsWith(":id/finish_button") ||
                (viewId.endsWith(":id/right_button") && FORCE_STOP_LABELS.any { text.contains(it) })
            isKnownId
        }
    }

    private fun looksLikeConfirmationDialog(root: AccessibilityNodeInfo): Boolean {
        val hasDialogButtons = findFirstNode(root) { node ->
            val id = node.viewIdResourceName.orEmpty()
            val text = normalizeLabel(node.text?.toString())
            id == "android:id/button1" ||
                id == "android:id/button2" ||
                id.endsWith(":id/alertTitle") ||
                CANCEL_LABELS.any { it == text }
        } != null
        return hasDialogButtons
    }

    private fun findConfirmationButton(root: AccessibilityNodeInfo): AccessibilityNodeInfo? {
        // Prefer standard positive AlertDialog button when present
        val positiveButton = findFirstNode(root) { node ->
            node.viewIdResourceName == "android:id/button1" && node.isClickable
        }
        if (positiveButton != null) {
            val btnLabel = normalizeLabel(positiveButton.text?.toString())
            if (btnLabel.isEmpty() || CONFIRM_LABELS.any { btnLabel == it || btnLabel.contains(it) }) {
                return positiveButton
            }
        }

        // Otherwise search explicitly for bilingual confirmation labels
        return findFirstNode(root) { node ->
            val text = normalizeLabel(node.text?.toString())
            val desc = normalizeLabel(node.contentDescription?.toString())
            CONFIRM_LABELS.any { label -> text == label || desc == label }
        }
    }

    private fun findFirstNode(
        node: AccessibilityNodeInfo,
        predicate: (AccessibilityNodeInfo) -> Boolean
    ): AccessibilityNodeInfo? {
        if (predicate(node)) return node
        for (i in 0 until node.childCount) {
            val child = node.getChild(i) ?: continue
            val match = findFirstNode(child, predicate)
            if (match != null) return match
        }
        return null
    }

    private fun findClickableNode(node: AccessibilityNodeInfo): AccessibilityNodeInfo? {
        var current: AccessibilityNodeInfo? = node
        var depth = 0
        while (current != null && depth < 5) {
            if (current.isClickable) return current
            current = current.parent
            depth++
        }
        return null
    }

    private fun normalizeLabel(raw: String?): String {
        if (raw.isNullOrBlank()) return ""
        return raw
            .trim()
            .lowercase()
            // Remove Arabic diacritics (tashkeel) and tatweel
            .replace(Regex("[\u064B-\u065F\u0670\u0640]"), "")
            // Normalize Arabic Alef variants (أ / إ / آ -> ا)
            .replace('أ', 'ا')
            .replace('إ', 'ا')
            .replace('آ', 'ا')
            .replace(Regex("\\s+"), " ")
    }

    companion object {
        const val MIN_STEP_DELAY_MS = 500L
        const val MAX_STEP_DELAY_MS = 1500L
        const val DEFAULT_STEP_DELAY_MS = 850L
        private const val WATCHDOG_GRACE_MS = 1600L

        private val SETTINGS_PACKAGES = setOf(
            "com.android.settings",
            "com.hihonor.settings",
            "com.huawei.settings"
        )

        private val FORCE_STOP_LABELS = setOf(
            "force stop",
            "force close",
            "ايقاف اجباري",
            "فرض الايقاف",
            "ايقاف قسري"
        )

        private val CONFIRM_LABELS = setOf(
            "ok",
            "force stop",
            "موافق",
            "ايقاف اجباري",
            "فرض الايقاف",
            "حسنا",
            "تاكيد",
            "نعم"
        )

        private val CANCEL_LABELS = setOf(
            "cancel",
            "الغاء",
            "لا"
        )

        @Volatile
        private var instance: ForceStopAccessibilityService? = null

        private val _isServiceConnected = MutableStateFlow(false)
        val isServiceConnected: StateFlow<Boolean> = _isServiceConnected.asStateFlow()

        private val _queueState = MutableStateFlow<QueueState>(QueueState.Idle)
        val queueState: StateFlow<QueueState> = _queueState.asStateFlow()

        fun startQueue(targets: List<StopTarget>, stepDelayMs: Long): Boolean {
            val service = instance ?: return false
            service.beginQueue(targets, stepDelayMs)
            return true
        }

        fun cancelQueue() {
            instance?.cancelInternal(cancelled = true, returnToApp = true)
                ?: run { _queueState.value = QueueState.Idle }
        }

        fun clearCompletionState() {
            if (_queueState.value is QueueState.Completed) {
                _queueState.value = QueueState.Idle
            }
        }

        fun isAccessibilityEnabledInSettings(context: Context): Boolean {
            if (_isServiceConnected.value) return true
            val expectedComponent = "${context.packageName}/${ForceStopAccessibilityService::class.java.name}"
            val enabledServices = Settings.Secure.getString(
                context.contentResolver,
                Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES
            ).orEmpty()
            return enabledServices.split(':').any { entry ->
                entry.equals(expectedComponent, ignoreCase = true) ||
                    entry.endsWith("/.service.ForceStopAccessibilityService", ignoreCase = true)
            }
        }
    }
}
