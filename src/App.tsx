import { useEffect, useState } from 'react';
import { Download, Moon, Sun } from 'lucide-react';
import { PhoneSimulator } from './components/PhoneSimulator';
import { CodeExplorer } from './components/CodeExplorer';
import { ANDROID_SOURCE_FILES, downloadAndroidProjectZip } from './data/androidFiles';

export default function App() {
  const [darkMode, setDarkMode] = useState(false);

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) root.classList.add('dark');
    else root.classList.remove('dark');
  }, [darkMode]);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors duration-200">
      {/* Top Bar: 3-Zone Contract */}
      <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-950/90 backdrop-blur-md">
        <div className="max-w-[1440px] mx-auto px-6 py-3.5 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0"
          >
            AutoKill
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-400">
            <a
              href="#simulator"
              className="hover:text-slate-900 dark:hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              Simulator
            </a>
            <a
              href="#source-code"
              className="hover:text-slate-900 dark:hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              Source Code
            </a>
            <a
              href="#state-machine"
              className="hover:text-slate-900 dark:hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              State Machine
            </a>
            <a
              href="#magicos-setup"
              className="hover:text-slate-900 dark:hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              MagicOS Setup
            </a>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={downloadAndroidProjectZip}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download Project (.zip)</span>
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="max-w-[1440px] mx-auto px-6 py-8 space-y-12">
        {/* Intro Header & Workspace Toolbar */}
        <section className="flex flex-col md:flex-row md:items-end justify-between gap-6 border-b border-slate-200 dark:border-slate-800 pb-6">
          <div className="space-y-2 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span>Kotlin</span>
              <span aria-hidden="true">·</span>
              <span>Jetpack Compose Material 3</span>
              <span aria-hidden="true">·</span>
              <span>Min SDK 26 / Target SDK 35</span>
              <span aria-hidden="true">·</span>
              <span>No Root Required</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100 text-balance">
              Android App Freezer with Bilingual Accessibility Automation
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Test the interactive Material 3 Compose flow on the left, inspect all {ANDROID_SOURCE_FILES.length}{' '}
              production Kotlin and XML project files on the right, or export the complete Gradle project for Android Studio.
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              <span>{darkMode ? 'Light Workspace' : 'Dark Workspace'}</span>
            </button>
          </div>
        </section>

        {/* Primary Studio Workspace: Simulator + Code Explorer */}
        <section className="grid grid-cols-1 xl:grid-cols-[410px_1fr] gap-8 items-start">
          <div id="simulator" className="scroll-mt-20">
            <div className="mb-3 flex items-baseline justify-between">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Interactive Device Preview
              </h2>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                EN / AR · Material 3
              </span>
            </div>
            <PhoneSimulator />
          </div>

          <div id="source-code" className="scroll-mt-20 min-w-0">
            <div className="mb-3 flex items-baseline justify-between">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Android Studio Source Explorer
              </h2>
              <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                com.autokill.app
              </span>
            </div>
            <CodeExplorer />
          </div>
        </section>

        {/* Accessibility State Machine Section */}
        <section
          id="state-machine"
          className="scroll-mt-20 pt-4 border-t border-slate-200 dark:border-slate-800 space-y-5"
        >
          <div className="space-y-1">
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              Accessibility Automation State Machine
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
              How ForceStopAccessibilityService safely processes a queue of selected packages without deadlocking on slow OEM screens.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
            {[
              {
                step: '01. Launch App Info',
                detail:
                  'Dispatches Settings.ACTION_APPLICATION_DETAILS_SETTINGS with package:<pkg> and starts a configurable watchdog timer (500–1500ms + grace period).',
              },
              {
                step: '02. Bilingual Node Search',
                detail:
                  'Normalizes Arabic diacritics/Alef variants and scans interactive windows for "Force stop", "إيقاف إجباري", or "فرض الإيقاف".',
              },
              {
                step: '03. Enabled vs Idle Check',
                detail:
                  'Checks both the label node and its clickable ancestor. Disabled buttons immediately count toward already-stopped apps and skip the dialog.',
              },
              {
                step: '04. Confirm & Back',
                detail:
                  'Verifies an AlertDialog context before tapping "OK" / "موافق", executes GLOBAL_ACTION_BACK, and returns cleanly to MainActivity when done.',
              },
            ].map((item) => (
              <div
                key={item.step}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2"
              >
                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {item.step}
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  {item.detail}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* MagicOS & Android 13+ Reliability Guide */}
        <section
          id="magicos-setup"
          className="scroll-mt-20 pt-4 border-t border-slate-200 dark:border-slate-800 space-y-5"
        >
          <div className="space-y-1">
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              Honor MagicOS & Android 13–15 Reliability
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
              Built-in safeguards ensure sideloaded APKs and aggressive OEM memory managers do not interrupt accessibility automation.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Protected Package Whitelist
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                AppRepository dynamically resolves CATEGORY_HOME launchers, enabled InputMethod keyboards, SystemUI, and AutoKill itself so Select All can never freeze navigation.
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Battery Optimization Helper
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                One-tap ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS prompt inside the Settings sheet prevents Honor MagicOS from killing the Accessibility Service in the background.
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Restricted Settings Unlock
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Includes a dismissible in-app card with direct App Info shortcut explaining how to tap the top-right 3-dot menu and enable "Allow restricted settings" (السماح بالإعدادات المقيدة).
              </p>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
