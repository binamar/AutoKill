package com.autokill.app.data

import android.app.AppOpsManager
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.graphics.drawable.Drawable
import android.os.Build
import android.os.PowerManager
import android.os.Process
import android.view.inputmethod.InputMethodManager
import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.longPreferencesKey
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.core.stringSetPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import com.autokill.app.service.ForceStopAccessibilityService
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.withContext

private val Context.dataStore: DataStore<Preferences> by preferencesDataStore(name = "autokill_prefs")

enum class ThemeMode {
    SYSTEM,
    LIGHT,
    DARK
}

data class InstalledAppInfo(
    val packageName: String,
    val appName: String,
    val icon: Drawable?,
    val isSystemApp: Boolean,
    val isRunningOrRecent: Boolean,
    val isStoppedFlagSet: Boolean,
    val isProtected: Boolean,
    val protectedReason: String?,
    val lastUsedTimestamp: Long
)

data class UserPreferences(
    val selectedPackages: Set<String> = emptySet(),
    val stepDelayMs: Long = ForceStopAccessibilityService.DEFAULT_STEP_DELAY_MS,
    val showSystemApps: Boolean = false,
    val restrictedTipDismissed: Boolean = false,
    val themeMode: ThemeMode = ThemeMode.SYSTEM
)

class AppRepository(private val context: Context) {

    private object PrefKeys {
        val SELECTED_PACKAGES = stringSetPreferencesKey("selected_packages")
        val STEP_DELAY_MS = longPreferencesKey("step_delay_ms")
        val SHOW_SYSTEM_APPS = booleanPreferencesKey("show_system_apps")
        val RESTRICTED_TIP_DISMISSED = booleanPreferencesKey("restricted_tip_dismissed")
        val THEME_MODE = stringPreferencesKey("theme_mode")
    }

    val preferencesFlow: Flow<UserPreferences> = context.dataStore.data.map { prefs ->
        val themeStr = prefs[PrefKeys.THEME_MODE] ?: ThemeMode.SYSTEM.name
        val themeMode = runCatching { ThemeMode.valueOf(themeStr) }.getOrDefault(ThemeMode.SYSTEM)
        UserPreferences(
            selectedPackages = prefs[PrefKeys.SELECTED_PACKAGES] ?: emptySet(),
            stepDelayMs = (prefs[PrefKeys.STEP_DELAY_MS]
                ?: ForceStopAccessibilityService.DEFAULT_STEP_DELAY_MS)
                .coerceIn(
                    ForceStopAccessibilityService.MIN_STEP_DELAY_MS,
                    ForceStopAccessibilityService.MAX_STEP_DELAY_MS
                ),
            showSystemApps = prefs[PrefKeys.SHOW_SYSTEM_APPS] ?: false,
            restrictedTipDismissed = prefs[PrefKeys.RESTRICTED_TIP_DISMISSED] ?: false,
            themeMode = themeMode
        )
    }

    suspend fun saveSelectedPackages(packages: Set<String>) {
        context.dataStore.edit { prefs ->
            prefs[PrefKeys.SELECTED_PACKAGES] = packages
        }
    }

    suspend fun setStepDelayMs(delayMs: Long) {
        context.dataStore.edit { prefs ->
            prefs[PrefKeys.STEP_DELAY_MS] = delayMs.coerceIn(
                ForceStopAccessibilityService.MIN_STEP_DELAY_MS,
                ForceStopAccessibilityService.MAX_STEP_DELAY_MS
            )
        }
    }

    suspend fun setShowSystemApps(show: Boolean) {
        context.dataStore.edit { prefs ->
            prefs[PrefKeys.SHOW_SYSTEM_APPS] = show
        }
    }

    suspend fun dismissRestrictedSettingsTip() {
        context.dataStore.edit { prefs ->
            prefs[PrefKeys.RESTRICTED_TIP_DISMISSED] = true
        }
    }

    suspend fun setThemeMode(mode: ThemeMode) {
        context.dataStore.edit { prefs ->
            prefs[PrefKeys.THEME_MODE] = mode.name
        }
    }

    fun hasUsageStatsPermission(): Boolean {
        val appOps = context.getSystemService(Context.APP_OPS_SERVICE) as? AppOpsManager
            ?: return false
        val mode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            appOps.unsafeCheckOpNoThrow(
                AppOpsManager.OPSTR_GET_USAGE_STATS,
                Process.myUid(),
                context.packageName
            )
        } else {
            @Suppress("DEPRECATION")
            appOps.checkOpNoThrow(
                AppOpsManager.OPSTR_GET_USAGE_STATS,
                Process.myUid(),
                context.packageName
            )
        }
        return mode == AppOpsManager.MODE_ALLOWED
    }

    fun isIgnoringBatteryOptimizations(): Boolean {
        val powerManager = context.getSystemService(Context.POWER_SERVICE) as? PowerManager
            ?: return false
        return powerManager.isIgnoringBatteryOptimizations(context.packageName)
    }

    suspend fun loadInstalledApps(): List<InstalledAppInfo> = withContext(Dispatchers.IO) {
        val pm = context.packageManager
        val installedApplications = getInstalledApplicationsCompat(pm)
        val protectedReasons = buildProtectedPackagesMap(pm)
        val usageMap = queryRecentUsageMap()

        installedApplications
            .asSequence()
            .filter { appInfo ->
                // Include launchable apps or non-overlay packages with a human-readable label
                val hasLauncherIntent = pm.getLaunchIntentForPackage(appInfo.packageName) != null
                val isSystem = (appInfo.flags and ApplicationInfo.FLAG_SYSTEM) != 0
                hasLauncherIntent || !isSystem || protectedReasons.containsKey(appInfo.packageName)
            }
            .map { appInfo ->
                val pkg = appInfo.packageName
                val isSystemApp = (appInfo.flags and ApplicationInfo.FLAG_SYSTEM) != 0 &&
                    (appInfo.flags and ApplicationInfo.FLAG_UPDATED_SYSTEM_APP) == 0
                val isStopped = (appInfo.flags and ApplicationInfo.FLAG_STOPPED) != 0
                val lastUsed = usageMap[pkg] ?: 0L
                val isRecentlyUsed = lastUsed > 0L

                // Running / Active heuristic: recently active via UsageStats AND not flagged FLAG_STOPPED
                val isRunningOrRecent = if (hasUsageStatsPermission()) {
                    !isStopped && isRecentlyUsed
                } else {
                    !isStopped
                }

                val appLabel = runCatching {
                    pm.getApplicationLabel(appInfo).toString().trim()
                }.getOrDefault(pkg).ifEmpty { pkg }

                val appIcon = runCatching {
                    pm.getApplicationIcon(appInfo)
                }.getOrNull()

                val protectedReason = protectedReasons[pkg]

                InstalledAppInfo(
                    packageName = pkg,
                    appName = appLabel,
                    icon = appIcon,
                    isSystemApp = isSystemApp,
                    isRunningOrRecent = isRunningOrRecent,
                    isStoppedFlagSet = isStopped,
                    isProtected = protectedReason != null,
                    protectedReason = protectedReason,
                    lastUsedTimestamp = lastUsed
                )
            }
            .sortedWith(
                compareByDescending<InstalledAppInfo> { it.isRunningOrRecent }
                    .thenBy { it.isProtected }
                    .thenBy(String.CASE_INSENSITIVE_ORDER) { it.appName }
            )
            .toList()
    }

    private fun getInstalledApplicationsCompat(pm: PackageManager): List<ApplicationInfo> {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            pm.getInstalledApplications(PackageManager.ApplicationInfoFlags.of(0L))
        } else {
            @Suppress("DEPRECATION")
            pm.getInstalledApplications(PackageManager.GET_META_DATA)
        }
    }

    private fun buildProtectedPackagesMap(pm: PackageManager): Map<String, String> {
        val protected = LinkedHashMap<String, String>()

        // 1. Protect AutoKill itself
        protected[context.packageName] = "AutoKill (Self)"

        // 2. Protect installed Home Launchers (prevents breaking phone navigation / Honor MagicOS Home)
        val homeIntent = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME)
        val launchers = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            pm.queryIntentActivities(homeIntent, PackageManager.ResolveInfoFlags.of(0L))
        } else {
            @Suppress("DEPRECATION")
            pm.queryIntentActivities(homeIntent, 0)
        }
        launchers.forEach { info ->
            val pkg = info.activityInfo?.packageName
            if (!pkg.isNullOrBlank()) {
                protected.putIfAbsent(pkg, "System Launcher")
            }
        }

        // 3. Protect enabled Input Methods / Keyboards
        val imm = context.getSystemService(Context.INPUT_METHOD_SERVICE) as? InputMethodManager
        imm?.enabledInputMethodList?.forEach { ime ->
            val pkg = ime.packageName
            if (!pkg.isNullOrBlank()) {
                protected.putIfAbsent(pkg, "Keyboard / IME")
            }
        }

        // 4. Core Android & MagicOS critical system packages
        val criticalSystemPackages = listOf(
            "android" to "Android Core",
            "com.android.systemui" to "System UI",
            "com.android.settings" to "System Settings",
            "com.hihonor.android.launcher" to "MagicOS Launcher",
            "com.huawei.android.launcher" to "System Launcher",
            "com.google.android.inputmethod.latin" to "Gboard"
        )
        criticalSystemPackages.forEach { (pkg, reason) ->
            protected.putIfAbsent(pkg, reason)
        }

        return protected
    }

    private fun queryRecentUsageMap(): Map<String, Long> {
        if (!hasUsageStatsPermission()) return emptyMap()
        val usageStatsManager = context.getSystemService(Context.USAGE_STATS_SERVICE) as? UsageStatsManager
            ?: return emptyMap()

        val now = System.currentTimeMillis()
        val windowStart = now - RECENT_USAGE_WINDOW_MS
        val result = HashMap<String, Long>()

        // Combine aggregated usage stats with fine-grained foreground events
        val stats = usageStatsManager.queryUsageStats(
            UsageStatsManager.INTERVAL_DAILY,
            windowStart,
            now
        ).orEmpty()

        for (stat in stats) {
            if (stat.lastTimeUsed >= windowStart) {
                val existing = result[stat.packageName] ?: 0L
                if (stat.lastTimeUsed > existing) {
                    result[stat.packageName] = stat.lastTimeUsed
                }
            }
        }

        val events = usageStatsManager.queryEvents(now - ACTIVE_EVENT_WINDOW_MS, now)
        val event = UsageEvents.Event()
        while (events.hasNextEvent()) {
            events.getNextEvent(event)
            val isActiveEvent = event.eventType == UsageEvents.Event.ACTIVITY_RESUMED ||
                event.eventType == UsageEvents.Event.USER_INTERACTION
            if (isActiveEvent && event.timeStamp >= windowStart) {
                val existing = result[event.packageName] ?: 0L
                if (event.timeStamp > existing) {
                    result[event.packageName] = event.timeStamp
                }
            }
        }

        return result
    }

    companion object {
        private const val RECENT_USAGE_WINDOW_MS = 6L * 60L * 60L * 1000L // 6 hours
        private const val ACTIVE_EVENT_WINDOW_MS = 60L * 60L * 1000L // 1 hour
    }
}
