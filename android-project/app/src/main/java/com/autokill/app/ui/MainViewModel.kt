package com.autokill.app.ui

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.autokill.app.data.AppRepository
import com.autokill.app.data.InstalledAppInfo
import com.autokill.app.data.ThemeMode
import com.autokill.app.data.UserPreferences
import com.autokill.app.service.ForceStopAccessibilityService
import com.autokill.app.service.QueueState
import com.autokill.app.service.StopTarget
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch

enum class AppFilterTab {
    ALL,
    USER,
    RUNNING,
    SYSTEM
}

data class MainUiState(
    val isLoading: Boolean = true,
    val allApps: List<InstalledAppInfo> = emptyList(),
    val filteredApps: List<InstalledAppInfo> = emptyList(),
    val selectedPackages: Set<String> = emptySet(),
    val searchQuery: String = "",
    val activeFilter: AppFilterTab = AppFilterTab.ALL,
    val showSystemApps: Boolean = false,
    val stepDelayMs: Long = ForceStopAccessibilityService.DEFAULT_STEP_DELAY_MS,
    val restrictedTipDismissed: Boolean = false,
    val themeMode: ThemeMode = ThemeMode.SYSTEM,
    val isAccessibilityActive: Boolean = false,
    val hasUsageStatsPermission: Boolean = false,
    val isBatteryOptimizationIgnored: Boolean = false,
    val queueState: QueueState = QueueState.Idle,
    val selectedActionableCount: Int = 0
)

class MainViewModel(application: Application) : AndroidViewModel(application) {

    private val repository = AppRepository(application.applicationContext)

    private val allAppsFlow = MutableStateFlow<List<InstalledAppInfo>>(emptyList())
    private val isLoadingFlow = MutableStateFlow(true)
    private val searchQueryFlow = MutableStateFlow("")
    private val activeFilterFlow = MutableStateFlow(AppFilterTab.ALL)
    private val permissionsFlow = MutableStateFlow(PermissionSnapshot())

    private data class PermissionSnapshot(
        val accessibilityActive: Boolean = false,
        val usageStatsGranted: Boolean = false,
        val batteryIgnored: Boolean = false
    )

    val uiState: StateFlow<MainUiState> = combine(
        allAppsFlow,
        isLoadingFlow,
        searchQueryFlow,
        activeFilterFlow,
        repository.preferencesFlow,
        permissionsFlow,
        ForceStopAccessibilityService.isServiceConnected,
        ForceStopAccessibilityService.queueState
    ) { values ->
        @Suppress("UNCHECKED_CAST")
        val apps = values[0] as List<InstalledAppInfo>
        val isLoading = values[1] as Boolean
        val query = values[2] as String
        val filter = values[3] as AppFilterTab
        val prefs = values[4] as UserPreferences
        val perms = values[5] as PermissionSnapshot
        val serviceConnected = values[6] as Boolean
        val queueState = values[7] as QueueState

        val effectiveFilter = if (!prefs.showSystemApps && filter == AppFilterTab.SYSTEM) {
            AppFilterTab.ALL
        } else {
            filter
        }

        val normalizedQuery = query.trim().lowercase()
        val filtered = apps.filter { app ->
            if (!prefs.showSystemApps && app.isSystemApp) return@filter false

            val matchesTab = when (effectiveFilter) {
                AppFilterTab.ALL -> true
                AppFilterTab.USER -> !app.isSystemApp
                AppFilterTab.RUNNING -> app.isRunningOrRecent
                AppFilterTab.SYSTEM -> app.isSystemApp
            }
            if (!matchesTab) return@filter false

            if (normalizedQuery.isEmpty()) return@filter true
            app.appName.lowercase().contains(normalizedQuery) ||
                app.packageName.lowercase().contains(normalizedQuery)
        }

        val actionableSelectedCount = apps.count { app ->
            !app.isProtected &&
                (prefs.showSystemApps || !app.isSystemApp) &&
                prefs.selectedPackages.contains(app.packageName)
        }

        MainUiState(
            isLoading = isLoading,
            allApps = apps,
            filteredApps = filtered,
            selectedPackages = prefs.selectedPackages,
            searchQuery = query,
            activeFilter = effectiveFilter,
            showSystemApps = prefs.showSystemApps,
            stepDelayMs = prefs.stepDelayMs,
            restrictedTipDismissed = prefs.restrictedTipDismissed,
            themeMode = prefs.themeMode,
            isAccessibilityActive = serviceConnected || perms.accessibilityActive,
            hasUsageStatsPermission = perms.usageStatsGranted,
            isBatteryOptimizationIgnored = perms.batteryIgnored,
            queueState = queueState,
            selectedActionableCount = actionableSelectedCount
        )
    }.stateIn(
        scope = viewModelScope,
        started = SharingStarted.WhileSubscribed(5_000L),
        initialValue = MainUiState()
    )

    init {
        refreshAll()
    }

    fun refreshAll() {
        refreshPermissions()
        viewModelScope.launch {
            isLoadingFlow.value = true
            allAppsFlow.value = repository.loadInstalledApps()
            isLoadingFlow.value = false
        }
    }

    fun refreshPermissions() {
        val ctx = getApplication<Application>().applicationContext
        permissionsFlow.value = PermissionSnapshot(
            accessibilityActive = ForceStopAccessibilityService.isAccessibilityEnabledInSettings(ctx),
            usageStatsGranted = repository.hasUsageStatsPermission(),
            batteryIgnored = repository.isIgnoringBatteryOptimizations()
        )
    }

    fun updateSearchQuery(query: String) {
        searchQueryFlow.value = query
    }

    fun selectFilterTab(tab: AppFilterTab) {
        activeFilterFlow.value = tab
    }

    fun toggleAppSelection(packageName: String) {
        val target = uiState.value.allApps.find { it.packageName == packageName }
        if (target?.isProtected == true) return

        viewModelScope.launch {
            val current = uiState.value.selectedPackages.toMutableSet()
            if (!current.add(packageName)) {
                current.remove(packageName)
            }
            repository.saveSelectedPackages(current)
        }
    }

    fun selectAllVisible() {
        val visibleSelectable = uiState.value.filteredApps
            .filter { !it.isProtected }
            .map { it.packageName }

        viewModelScope.launch {
            val updated = uiState.value.selectedPackages.toMutableSet()
            updated.addAll(visibleSelectable)
            repository.saveSelectedPackages(updated)
        }
    }

    fun selectNoneVisible() {
        val visiblePackages = uiState.value.filteredApps.map { it.packageName }.toSet()
        viewModelScope.launch {
            val updated = uiState.value.selectedPackages.toMutableSet()
            updated.removeAll(visiblePackages)
            repository.saveSelectedPackages(updated)
        }
    }

    fun invertVisibleSelection() {
        val visibleSelectable = uiState.value.filteredApps.filter { !it.isProtected }
        viewModelScope.launch {
            val updated = uiState.value.selectedPackages.toMutableSet()
            for (app in visibleSelectable) {
                if (!updated.add(app.packageName)) {
                    updated.remove(app.packageName)
                }
            }
            repository.saveSelectedPackages(updated)
        }
    }

    /**
     * Picks the first half of visible selectable apps on first tap;
     * if the first half is already selected (and second half isn't), switches to the remaining half.
     */
    fun selectHalfVisible() {
        val visibleSelectable = uiState.value.filteredApps
            .filter { !it.isProtected }
            .map { it.packageName }

        if (visibleSelectable.isEmpty()) return

        val splitIndex = (visibleSelectable.size + 1) / 2
        val firstHalf = visibleSelectable.subList(0, splitIndex).toSet()
        val secondHalf = visibleSelectable.subList(splitIndex, visibleSelectable.size).toSet()
        val current = uiState.value.selectedPackages

        val isFirstHalfSelected = firstHalf.isNotEmpty() &&
            firstHalf.all { it in current } &&
            secondHalf.none { it in current }

        val targetHalf = if (isFirstHalfSelected && secondHalf.isNotEmpty()) {
            secondHalf
        } else {
            firstHalf
        }

        viewModelScope.launch {
            val updated = current.toMutableSet()
            updated.removeAll(visibleSelectable.toSet())
            updated.addAll(targetHalf)
            repository.saveSelectedPackages(updated)
        }
    }

    fun setShowSystemApps(show: Boolean) {
        viewModelScope.launch {
            repository.setShowSystemApps(show)
            if (!show && activeFilterFlow.value == AppFilterTab.SYSTEM) {
                activeFilterFlow.value = AppFilterTab.ALL
            }
        }
    }

    fun setStepDelayMs(delayMs: Long) {
        viewModelScope.launch {
            repository.setStepDelayMs(delayMs)
        }
    }

    fun dismissRestrictedTip() {
        viewModelScope.launch {
            repository.dismissRestrictedSettingsTip()
        }
    }

    fun setThemeMode(mode: ThemeMode) {
        viewModelScope.launch {
            repository.setThemeMode(mode)
        }
    }

    fun startForceStopSelected(): Boolean {
        val state = uiState.value
        if (!state.isAccessibilityActive) return false

        val targets = state.allApps
            .filter { app ->
                !app.isProtected &&
                    (state.showSystemApps || !app.isSystemApp) &&
                    state.selectedPackages.contains(app.packageName)
            }
            .map { app ->
                StopTarget(packageName = app.packageName, appName = app.appName)
            }

        if (targets.isEmpty()) return false
        return ForceStopAccessibilityService.startQueue(targets, state.stepDelayMs)
    }

    fun cancelForceStopQueue() {
        ForceStopAccessibilityService.cancelQueue()
    }

    fun dismissCompletionSummary() {
        ForceStopAccessibilityService.clearCompletionState()
        refreshAll()
    }
}
