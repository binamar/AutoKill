import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Accessibility,
  AlertCircle,
  BatteryCharging,
  Check,
  CheckCircle2,
  Info,
  Lock,
  Moon,
  Power,
  RefreshCw,
  Search,
  Settings,
  Shield,
  SlidersHorizontal,
  Sun,
  X,
} from 'lucide-react';
import { INITIAL_SIMULATED_APPS, SimulatedApp } from '../data/simulatedApps';

type FilterTab = 'ALL' | 'USER' | 'RUNNING' | 'SYSTEM';
type SimStage = 'IDLE' | 'APP_INFO' | 'CLICKING_FORCE_STOP' | 'CONFIRM_DIALOG' | 'ALREADY_STOPPED' | 'GLOBAL_BACK';

interface QueueRunState {
  active: boolean;
  targets: SimulatedApp[];
  index: number;
  stage: SimStage;
  stoppedCount: number;
  alreadyStoppedCount: number;
}

interface SummaryState {
  stoppedCount: number;
  alreadyStoppedCount: number;
  cancelled: boolean;
}

export const PhoneSimulator: React.FC = () => {
  const [apps, setApps] = useState<SimulatedApp[]>(INITIAL_SIMULATED_APPS);
  const [selectedPackages, setSelectedPackages] = useState<Set<string>>(
    () => new Set(['com.instagram.android', 'com.spotify.music', 'com.google.android.youtube', 'com.zhiliaoapp.musically'])
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<FilterTab>('ALL');
  const [showSystemApps, setShowSystemApps] = useState(false);
  const [isAccessibilityActive, setIsAccessibilityActive] = useState(true);
  const [hasUsageStats, setHasUsageStats] = useState(true);
  const [batteryIgnored, setBatteryIgnored] = useState(false);
  const [restrictedTipDismissed, setRestrictedTipDismissed] = useState(false);
  const [stepDelayMs, setStepDelayMs] = useState(850);
  const [phoneDark, setPhoneDark] = useState(false);
  const [lang, setLang] = useState<'en' | 'ar'>('en');
  const [showSettingsSheet, setShowSettingsSheet] = useState(false);
  const [summary, setSummary] = useState<SummaryState | null>(null);

  const [queueRun, setQueueRun] = useState<QueueRunState>({
    active: false,
    targets: [],
    index: 0,
    stage: 'IDLE',
    stoppedCount: 0,
    alreadyStoppedCount: 0,
  });

  const timerRef = useRef<number | null>(null);

  const clearSimTimer = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  useEffect(() => {
    return () => clearSimTimer();
  }, []);

  const isAr = lang === 'ar';

  const effectiveFilter = !showSystemApps && activeFilter === 'SYSTEM' ? 'ALL' : activeFilter;

  const filteredApps = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return apps.filter((app) => {
      if (!showSystemApps && app.isSystemApp) return false;
      if (effectiveFilter === 'USER' && app.isSystemApp) return false;
      if (effectiveFilter === 'RUNNING' && !app.isRunningOrRecent) return false;
      if (effectiveFilter === 'SYSTEM' && !app.isSystemApp) return false;
      if (!q) return true;
      return (
        app.appName.toLowerCase().includes(q) ||
        app.appNameAr.includes(q) ||
        app.packageName.toLowerCase().includes(q)
      );
    });
  }, [apps, showSystemApps, effectiveFilter, searchQuery]);

  const actionableSelectedCount = useMemo(() => {
    return apps.filter(
      (app) => !app.isProtected && (showSystemApps || !app.isSystemApp) && selectedPackages.has(app.packageName)
    ).length;
  }, [apps, showSystemApps, selectedPackages]);

  const visibleSelectablePackages = useMemo(
    () => filteredApps.filter((a) => !a.isProtected).map((a) => a.packageName),
    [filteredApps]
  );

  const toggleApp = (pkg: string, isProtected: boolean) => {
    if (isProtected) return;
    setSelectedPackages((prev) => {
      const next = new Set(prev);
      if (next.has(pkg)) next.delete(pkg);
      else next.add(pkg);
      return next;
    });
  };

  const selectAllVisible = () => {
    setSelectedPackages((prev) => {
      const next = new Set(prev);
      visibleSelectablePackages.forEach((p) => next.add(p));
      return next;
    });
  };

  const selectNoneVisible = () => {
    setSelectedPackages((prev) => {
      const next = new Set(prev);
      visibleSelectablePackages.forEach((p) => next.delete(p));
      return next;
    });
  };

  const invertVisible = () => {
    setSelectedPackages((prev) => {
      const next = new Set(prev);
      visibleSelectablePackages.forEach((p) => {
        if (next.has(p)) next.delete(p);
        else next.add(p);
      });
      return next;
    });
  };

  const selectHalfVisible = () => {
    if (visibleSelectablePackages.length === 0) return;
    const split = Math.ceil(visibleSelectablePackages.length / 2);
    const firstHalf = visibleSelectablePackages.slice(0, split);
    const secondHalf = visibleSelectablePackages.slice(split);

    const isFirstSelectedOnly =
      firstHalf.length > 0 &&
      firstHalf.every((p) => selectedPackages.has(p)) &&
      secondHalf.every((p) => !selectedPackages.has(p));

    const targetHalf = isFirstSelectedOnly && secondHalf.length > 0 ? secondHalf : firstHalf;

    setSelectedPackages((prev) => {
      const next = new Set(prev);
      visibleSelectablePackages.forEach((p) => next.delete(p));
      targetHalf.forEach((p) => next.add(p));
      return next;
    });
  };

  // State machine driver inside the simulator
  useEffect(() => {
    if (!queueRun.active) return;

    const currentTarget = queueRun.targets[queueRun.index];
    if (!currentTarget) {
      setSummary({
        stoppedCount: queueRun.stoppedCount,
        alreadyStoppedCount: queueRun.alreadyStoppedCount,
        cancelled: false,
      });
      setQueueRun({
        active: false,
        targets: [],
        index: 0,
        stage: 'IDLE',
        stoppedCount: 0,
        alreadyStoppedCount: 0,
      });
      return;
    }

    const baseDelay = Math.max(360, Math.round(stepDelayMs * 0.72));

    if (queueRun.stage === 'APP_INFO') {
      timerRef.current = window.setTimeout(() => {
        setQueueRun((prev) => ({
          ...prev,
          stage: currentTarget.isRunningOrRecent ? 'CLICKING_FORCE_STOP' : 'ALREADY_STOPPED',
        }));
      }, baseDelay);
    } else if (queueRun.stage === 'CLICKING_FORCE_STOP') {
      timerRef.current = window.setTimeout(() => {
        setQueueRun((prev) => ({ ...prev, stage: 'CONFIRM_DIALOG' }));
      }, Math.round(baseDelay * 0.75));
    } else if (queueRun.stage === 'CONFIRM_DIALOG') {
      timerRef.current = window.setTimeout(() => {
        setApps((prevApps) =>
          prevApps.map((a) =>
            a.packageName === currentTarget.packageName
              ? { ...a, isRunningOrRecent: false, memoryMb: 0 }
              : a
          )
        );
        setQueueRun((prev) => ({
          ...prev,
          stoppedCount: prev.stoppedCount + 1,
          stage: 'GLOBAL_BACK',
        }));
      }, baseDelay);
    } else if (queueRun.stage === 'ALREADY_STOPPED') {
      timerRef.current = window.setTimeout(() => {
        setQueueRun((prev) => ({
          ...prev,
          alreadyStoppedCount: prev.alreadyStoppedCount + 1,
          stage: 'GLOBAL_BACK',
        }));
      }, Math.round(baseDelay * 0.75));
    } else if (queueRun.stage === 'GLOBAL_BACK') {
      timerRef.current = window.setTimeout(() => {
        setQueueRun((prev) => ({
          ...prev,
          index: prev.index + 1,
          stage: 'APP_INFO',
        }));
      }, Math.round(baseDelay * 0.65));
    }

    return () => clearSimTimer();
  }, [queueRun, stepDelayMs]);

  const startForceStopQueue = () => {
    if (!isAccessibilityActive) {
      setIsAccessibilityActive(true);
      return;
    }
    const targets = apps.filter(
      (app) => !app.isProtected && (showSystemApps || !app.isSystemApp) && selectedPackages.has(app.packageName)
    );
    if (targets.length === 0) return;

    setSummary(null);
    setQueueRun({
      active: true,
      targets,
      index: 0,
      stage: 'APP_INFO',
      stoppedCount: 0,
      alreadyStoppedCount: 0,
    });
  };

  const cancelQueue = () => {
    clearSimTimer();
    setSummary({
      stoppedCount: queueRun.stoppedCount,
      alreadyStoppedCount: queueRun.alreadyStoppedCount,
      cancelled: true,
    });
    setQueueRun({
      active: false,
      targets: [],
      index: 0,
      stage: 'IDLE',
      stoppedCount: 0,
      alreadyStoppedCount: 0,
    });
  };

  const resetRunningApps = () => {
    setApps(INITIAL_SIMULATED_APPS);
    setSummary(null);
  };

  const currentTarget = queueRun.active ? queueRun.targets[queueRun.index] : null;

  return (
    <div className="flex flex-col gap-3">
      {/* Simulator Environment Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-2.5">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setLang((l) => (l === 'en' ? 'ar' : 'en'))}
            className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            {lang === 'en' ? 'Locale: EN' : 'اللغة: العربية'}
          </button>
          <button
            type="button"
            onClick={() => setIsAccessibilityActive((v) => !v)}
            className={`px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
              isAccessibilityActive
                ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                : 'border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300'
            }`}
          >
            {isAccessibilityActive ? 'Accessibility: On' : 'Accessibility: Off'}
          </button>
          <button
            type="button"
            onClick={() => setHasUsageStats((v) => !v)}
            className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            {hasUsageStats ? 'Usage Stats: On' : 'Usage Stats: Off'}
          </button>
        </div>

        <button
          type="button"
          onClick={resetRunningApps}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
          title="Wake up stopped apps for re-testing"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Reset Apps</span>
        </button>
      </div>

      {/* Android Device Bezel */}
      <div className="mx-auto w-full max-w-[390px] rounded-[38px] border-[7px] border-slate-900 dark:border-slate-700 bg-slate-950 shadow-xl overflow-hidden">
        {/* Phone Status Bar */}
        <div
          className={`flex items-center justify-between px-6 pt-2.5 pb-1.5 text-[11px] font-medium tabular-nums select-none ${
            phoneDark ? 'bg-[#0B1120] text-slate-200' : 'bg-[#F8FAFC] text-slate-800'
          }`}
        >
          <span>10:06</span>
          <div className="w-16 h-4 rounded-full bg-slate-900 dark:bg-slate-800 mx-auto" />
          <span>5G · 88%</span>
        </div>

        {/* Simulated Screen Viewport */}
        <div
          dir={isAr ? 'rtl' : 'ltr'}
          className={`relative h-[670px] flex flex-col overflow-hidden transition-colors duration-200 ${
            phoneDark ? 'bg-[#0B1120] text-slate-100' : 'bg-[#F8FAFC] text-slate-900'
          }`}
        >
          {/* Top App Bar */}
          <div
            className={`flex items-center justify-between px-4 py-2.5 border-b ${
              phoneDark ? 'bg-[#111827] border-slate-800' : 'bg-white border-slate-200/80'
            }`}
          >
            <div>
              <div className="text-base font-bold leading-tight">AutoKill</div>
              <div className={`text-[11px] ${phoneDark ? 'text-slate-400' : 'text-slate-500'}`}>
                {isAr ? 'مجمّد التطبيقات · بدون روت' : 'App Freezer · No Root'}
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={resetRunningApps}
                className={`p-2 rounded-full transition-colors ${
                  phoneDark ? 'hover:bg-slate-800 text-slate-300' : 'hover:bg-slate-100 text-slate-600'
                }`}
                aria-label="Refresh"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setPhoneDark((d) => !d)}
                className={`p-2 rounded-full transition-colors ${
                  phoneDark ? 'hover:bg-slate-800 text-slate-300' : 'hover:bg-slate-100 text-slate-600'
                }`}
                aria-label="Toggle phone dark mode"
              >
                {phoneDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={() => setShowSettingsSheet(true)}
                className={`p-2 rounded-full transition-colors ${
                  phoneDark ? 'hover:bg-slate-800 text-slate-300' : 'hover:bg-slate-100 text-slate-600'
                }`}
                aria-label="Settings"
              >
                <Settings className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Scrollable App Content */}
          <div className="flex-1 overflow-y-auto px-3.5 py-3 space-y-2.5">
            {/* Top Summary Card */}
            <div
              className={`rounded-2xl p-3.5 border ${
                phoneDark ? 'bg-[#111827] border-slate-800' : 'bg-white border-slate-200/90'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-3">
                <button
                  type="button"
                  onClick={() => setIsAccessibilityActive((v) => !v)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold transition-colors ${
                    isAccessibilityActive
                      ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                      : 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {isAccessibilityActive ? (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  ) : (
                    <AlertCircle className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {isAccessibilityActive
                      ? isAr
                        ? 'الخدمة نشطة'
                        : 'Service Active'
                      : isAr
                      ? 'الخدمة متوقفة'
                      : 'Service Inactive'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsAccessibilityActive((v) => !v)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
                >
                  <Accessibility className="w-3.5 h-3.5" />
                  <span>
                    {isAccessibilityActive
                      ? isAr
                        ? 'الإعدادات'
                        : 'Settings'
                      : isAr
                      ? 'تفعيل الخدمة'
                      : 'Enable Service'}
                  </span>
                </button>
              </div>

              <button
                type="button"
                disabled={isAccessibilityActive && actionableSelectedCount === 0}
                onClick={startForceStopQueue}
                className={`w-full h-11 rounded-xl font-semibold text-sm flex items-center justify-center gap-2 transition-all active:scale-[0.99] ${
                  !isAccessibilityActive
                    ? 'bg-rose-600 hover:bg-rose-700 text-white'
                    : actionableSelectedCount > 0
                    ? 'bg-blue-600 hover:bg-blue-700 text-white'
                    : phoneDark
                    ? 'bg-slate-800 text-slate-500 cursor-not-allowed'
                    : 'bg-slate-200 text-slate-400 cursor-not-allowed'
                }`}
              >
                <Power className="w-4 h-4" />
                <span className="tabular-nums">
                  {!isAccessibilityActive
                    ? isAr
                      ? 'فعّل خدمة إمكانية الوصول للبدء'
                      : 'Enable Accessibility to Start'
                    : isAr
                    ? `إيقاف إجباري للمحدد (${actionableSelectedCount})`
                    : `Force Stop Selected (${actionableSelectedCount})`}
                </span>
              </button>
            </div>

            {/* Dismissible Restricted Settings Guide */}
            {!restrictedTipDismissed && !isAccessibilityActive && (
              <div
                className={`rounded-xl p-3 border text-xs ${
                  phoneDark
                    ? 'bg-blue-950/40 border-blue-900/60 text-slate-200'
                    : 'bg-blue-50 border-blue-200 text-slate-700'
                }`}
              >
                <div className="flex items-center justify-between gap-2 font-semibold mb-1">
                  <span className="inline-flex items-center gap-1.5 text-blue-600 dark:text-blue-400">
                    <Info className="w-3.5 h-3.5" />
                    {isAr ? 'ملاحظة Android 13+ / MagicOS' : 'Android 13+ / MagicOS Tip'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setRestrictedTipDismissed(true)}
                    className="p-0.5 rounded hover:bg-black/10"
                    aria-label="Dismiss tip"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <p className="leading-relaxed opacity-90">
                  {isAr
                    ? 'عند التثبيت الجانبي للـ APK: افتح معلومات التطبيق ثم قائمة النقاط الثلاث واختر «السماح بالإعدادات المقيدة».'
                    : 'If Accessibility is greyed out after sideloading: open App Info > 3-dot menu > "Allow restricted settings" (السماح بالإعدادات المقيدة).'}
                </p>
              </div>
            )}

            {/* Search Input */}
            <div className="relative">
              <Search
                className={`w-4 h-4 absolute top-1/2 -translate-y-1/2 ${
                  isAr ? 'right-3' : 'left-3'
                } ${phoneDark ? 'text-slate-400' : 'text-slate-400'}`}
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={isAr ? 'ابحث باسم التطبيق أو الحزمة...' : 'Search app name or package...'}
                className={`w-full h-10 rounded-xl border text-xs transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                  isAr ? 'pr-9 pl-8' : 'pl-9 pr-8'
                } ${
                  phoneDark
                    ? 'bg-[#111827] border-slate-800 text-slate-100 placeholder:text-slate-500'
                    : 'bg-white border-slate-200 text-slate-900 placeholder:text-slate-400'
                }`}
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className={`absolute top-1/2 -translate-y-1/2 ${isAr ? 'left-2.5' : 'right-2.5'} text-slate-400`}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Filter Chips */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {(
                [
                  { id: 'ALL', en: 'All Apps', ar: 'الكل' },
                  { id: 'USER', en: 'User Apps', ar: 'المستخدم' },
                  { id: 'RUNNING', en: 'Running', ar: 'النشطة' },
                  ...(showSystemApps ? [{ id: 'SYSTEM', en: 'System', ar: 'النظام' }] : []),
                ] as { id: FilterTab; en: string; ar: string }[]
              ).map((tab) => {
                const active = effectiveFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveFilter(tab.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                      active
                        ? 'bg-blue-600 text-white'
                        : phoneDark
                        ? 'bg-[#1E293B] text-slate-300 hover:bg-slate-800'
                        : 'bg-slate-200/70 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {isAr ? tab.ar : tab.en}
                  </button>
                );
              })}
            </div>

            {/* Usage Stats Prompt */}
            {effectiveFilter === 'RUNNING' && !hasUsageStats && (
              <div
                className={`rounded-xl p-2.5 border flex items-center justify-between gap-2 text-xs ${
                  phoneDark ? 'bg-slate-900 border-slate-800' : 'bg-slate-100 border-slate-200'
                }`}
              >
                <span className="leading-snug">
                  {isAr
                    ? 'امنح صلاحية الوصول للاستخدام لكشف التطبيقات النشطة.'
                    : 'Grant Usage Access to detect recently active apps.'}
                </span>
                <button
                  type="button"
                  onClick={() => setHasUsageStats(true)}
                  className="px-2.5 py-1 rounded-lg bg-blue-600 text-white font-medium shrink-0"
                >
                  {isAr ? 'منح' : 'Grant'}
                </button>
              </div>
            )}

            {/* Fast Bulk Selection Controls */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              <button
                type="button"
                onClick={selectAllVisible}
                className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-medium whitespace-nowrap shrink-0 ${
                  phoneDark
                    ? 'border-slate-700 text-slate-200 hover:bg-slate-800'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                }`}
              >
                {isAr ? 'تحديد الكل' : 'Select All'}
              </button>
              <button
                type="button"
                onClick={selectNoneVisible}
                className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-medium whitespace-nowrap shrink-0 ${
                  phoneDark
                    ? 'border-slate-700 text-slate-200 hover:bg-slate-800'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                }`}
              >
                {isAr ? 'إلغاء التحديد' : 'Select None'}
              </button>
              <button
                type="button"
                onClick={invertVisible}
                className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-medium whitespace-nowrap shrink-0 ${
                  phoneDark
                    ? 'border-slate-700 text-slate-200 hover:bg-slate-800'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                }`}
              >
                {isAr ? 'عكس التحديد' : 'Invert'}
              </button>
              <button
                type="button"
                onClick={selectHalfVisible}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                  phoneDark
                    ? 'bg-blue-950/80 text-blue-300 hover:bg-blue-900/70'
                    : 'bg-blue-100 text-blue-800 hover:bg-blue-200/80'
                }`}
              >
                {isAr ? 'تحديد النصف' : 'Select Half'}
              </button>
            </div>

            {/* App List */}
            <div className="space-y-1.5 pb-3">
              {filteredApps.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-500">
                  {isAr ? 'لا توجد تطبيقات مطابقة' : 'No matching apps found'}
                </div>
              ) : (
                filteredApps.map((app) => {
                  const selected = selectedPackages.has(app.packageName);
                  return (
                    <div
                      key={app.packageName}
                      onClick={() => toggleApp(app.packageName, app.isProtected)}
                      className={`flex items-center gap-2.5 p-2.5 rounded-xl border transition-colors ${
                        app.isProtected ? 'cursor-default opacity-80' : 'cursor-pointer'
                      } ${
                        selected && !app.isProtected
                          ? phoneDark
                            ? 'bg-blue-950/35 border-blue-800/70'
                            : 'bg-blue-50/90 border-blue-200'
                          : phoneDark
                          ? 'bg-[#111827] border-slate-800/90 hover:border-slate-700'
                          : 'bg-white border-slate-200/80 hover:border-slate-300'
                      }`}
                    >
                      <div
                        className={`w-9 h-9 rounded-lg flex items-center justify-center text-xs font-bold shrink-0 ${app.accentBg} ${app.accentFg}`}
                      >
                        {app.glyph}
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="text-[13px] font-semibold truncate">
                          {isAr ? app.appNameAr : app.appName}
                        </div>
                        <div className="text-[10px] font-mono text-slate-400 truncate">
                          {app.packageName}
                        </div>
                        <div className="flex items-center gap-1.5 mt-0.5 text-[10px]">
                          <span
                            className={`font-medium ${
                              app.isProtected
                                ? 'text-slate-400'
                                : app.isRunningOrRecent
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-slate-400'
                            }`}
                          >
                            {app.isProtected
                              ? `${isAr ? 'محمي' : 'Protected'} · ${
                                  isAr ? app.protectedReasonAr : app.protectedReason
                                }`
                              : app.isRunningOrRecent
                              ? hasUsageStats
                                ? `${isAr ? 'نشط' : 'Running / Active'} · ${app.memoryMb} MB`
                                : isAr
                                ? 'نشط'
                                : 'Active'
                              : isAr
                              ? 'خامل / متوقف'
                              : 'Idle / Stopped'}
                          </span>
                        </div>
                      </div>

                      {app.isProtected ? (
                        <Lock className="w-4 h-4 text-slate-400 shrink-0 mx-1" />
                      ) : (
                        <div
                          className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                            selected
                              ? 'bg-blue-600 border-blue-600 text-white'
                              : phoneDark
                              ? 'border-slate-600'
                              : 'border-slate-300'
                          }`}
                        >
                          {selected && <Check className="w-3.5 h-3.5" />}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* LIVE ACCESSIBILITY SERVICE AUTOMATION OVERLAY (Simulates com.android.settings) */}
          {queueRun.active && currentTarget && (
            <div
              className={`absolute inset-0 z-30 flex flex-col ${
                phoneDark ? 'bg-[#0F172A] text-slate-100' : 'bg-[#F1F5F9] text-slate-900'
              }`}
            >
              {/* Simulated Android Settings App Info Screen */}
              <div
                className={`px-4 py-3 border-b flex items-center justify-between ${
                  phoneDark ? 'bg-[#1E293B] border-slate-700' : 'bg-white border-slate-200'
                }`}
              >
                <div className="text-xs font-semibold">
                  {isAr ? 'معلومات التطبيق (com.android.settings)' : 'App info (com.android.settings)'}
                </div>
                <span className="text-[11px] font-mono tabular-nums text-blue-600 dark:text-blue-400">
                  {queueRun.index + 1}/{queueRun.targets.length}
                </span>
              </div>

              <div className="p-4 flex-1 flex flex-col justify-between">
                <div className="space-y-4">
                  {/* Target App Header */}
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-12 h-12 rounded-2xl flex items-center justify-center text-sm font-bold ${currentTarget.accentBg} ${currentTarget.accentFg}`}
                    >
                      {currentTarget.glyph}
                    </div>
                    <div className="min-w-0">
                      <div className="text-base font-bold truncate">
                        {isAr ? currentTarget.appNameAr : currentTarget.appName}
                      </div>
                      <div className="text-xs font-mono text-slate-400 truncate">
                        {currentTarget.packageName}
                      </div>
                    </div>
                  </div>

                  {/* Simulated Settings Action Buttons */}
                  <div className="grid grid-cols-3 gap-2 pt-2">
                    <div
                      className={`p-2.5 rounded-xl border text-center text-[11px] font-medium ${
                        phoneDark ? 'border-slate-700 bg-slate-800/60' : 'border-slate-200 bg-white'
                      }`}
                    >
                      {isAr ? 'فتح' : 'Open'}
                    </div>
                    <div
                      className={`p-2.5 rounded-xl border text-center text-[11px] font-medium ${
                        phoneDark ? 'border-slate-700 bg-slate-800/60' : 'border-slate-200 bg-white'
                      }`}
                    >
                      {isAr ? 'إلغاء التثبيت' : 'Uninstall'}
                    </div>
                    <div
                      className={`p-2.5 rounded-xl border text-center text-[11px] font-semibold transition-all ${
                        queueRun.stage === 'ALREADY_STOPPED'
                          ? phoneDark
                            ? 'border-slate-800 bg-slate-900 text-slate-600'
                            : 'border-slate-200 bg-slate-100 text-slate-400'
                          : queueRun.stage === 'CLICKING_FORCE_STOP'
                          ? 'border-blue-500 bg-blue-600 text-white ring-2 ring-blue-400/50 scale-[0.97]'
                          : phoneDark
                          ? 'border-slate-700 bg-slate-800 text-slate-100'
                          : 'border-slate-300 bg-white text-slate-900'
                      }`}
                    >
                      {isAr ? 'إيقاف إجباري' : 'Force stop'}
                    </div>
                  </div>

                  {/* Accessibility Service Live State Banner */}
                  <div
                    className={`rounded-xl p-3 border text-xs space-y-1.5 ${
                      phoneDark ? 'bg-slate-900/90 border-slate-700' : 'bg-white border-slate-200'
                    }`}
                  >
                    <div className="font-semibold text-blue-600 dark:text-blue-400">
                      ForceStopAccessibilityService
                    </div>
                    <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                      {queueRun.stage === 'APP_INFO' && 'Stage: WAITING_APP_INFO -> scanning node tree...'}
                      {queueRun.stage === 'CLICKING_FORCE_STOP' &&
                        (isAr
                          ? 'Matched "إيقاف إجباري" (enabled) -> ACTION_CLICK'
                          : 'Matched "Force stop" (enabled) -> ACTION_CLICK')}
                      {queueRun.stage === 'CONFIRM_DIALOG' &&
                        (isAr
                          ? 'Matched dialog "موافق" -> ACTION_CLICK'
                          : 'Matched dialog "OK" -> ACTION_CLICK')}
                      {queueRun.stage === 'ALREADY_STOPPED' &&
                        'Force stop node isDisabled -> already stopped'}
                      {queueRun.stage === 'GLOBAL_BACK' && 'performGlobalAction(GLOBAL_ACTION_BACK)'}
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full bg-blue-600 transition-all duration-300"
                        style={{
                          width: `${Math.round(((queueRun.index + 1) / queueRun.targets.length) * 100)}%`,
                        }}
                      />
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={cancelQueue}
                  className="w-full py-2.5 rounded-xl border border-rose-300 dark:border-rose-800 text-rose-600 dark:text-rose-400 text-xs font-semibold hover:bg-rose-50 dark:hover:bg-rose-950/40"
                >
                  {isAr ? 'إيقاف قائمة الانتظار' : 'Stop Queue'}
                </button>
              </div>

              {/* Simulated Confirmation AlertDialog */}
              {queueRun.stage === 'CONFIRM_DIALOG' && (
                <div className="absolute inset-0 bg-black/50 flex items-center justify-center p-5">
                  <div
                    className={`w-full rounded-2xl p-4 shadow-xl space-y-3 ${
                      phoneDark ? 'bg-[#1E293B] text-slate-100' : 'bg-white text-slate-900'
                    }`}
                  >
                    <div className="text-sm font-bold">
                      {isAr ? 'هل تريد فرض الإيقاف؟' : 'Force stop?'}
                    </div>
                    <div className="text-xs opacity-75">
                      {isAr
                        ? 'إذا فرضت إيقاف تطبيق، فقد يعمل بشكل غير صحيح.'
                        : 'If you force stop an app, it may misbehave.'}
                    </div>
                    <div className="flex justify-end gap-2 pt-1">
                      <span className="px-3 py-1.5 text-xs font-medium opacity-70">
                        {isAr ? 'إلغاء' : 'Cancel'}
                      </span>
                      <span className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold ring-2 ring-blue-400/50">
                        {isAr ? 'موافق' : 'OK'}
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Completion Summary Dialog */}
          {summary && (
            <div className="absolute inset-0 z-30 bg-black/45 flex items-center justify-center p-5">
              <div
                className={`w-full rounded-2xl p-5 shadow-xl space-y-3 ${
                  phoneDark ? 'bg-[#1E293B] text-slate-100' : 'bg-white text-slate-900'
                }`}
              >
                <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="w-5 h-5" />
                  <span className="text-base font-bold">
                    {summary.cancelled
                      ? isAr
                        ? 'تم إيقاف القائمة'
                        : 'Queue Stopped'
                      : isAr
                      ? 'اكتمل التنظيف'
                      : 'Cleanup Complete'}
                  </span>
                </div>
                <p className="text-xs leading-relaxed tabular-nums">
                  {isAr
                    ? `تم إيقاف ${summary.stoppedCount} تطبيقات، و${summary.alreadyStoppedCount} كانت متوقفة بالفعل.`
                    : `Stopped ${summary.stoppedCount} apps, ${summary.alreadyStoppedCount} were already stopped.`}
                </p>
                <button
                  type="button"
                  onClick={() => setSummary(null)}
                  className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
                >
                  {isAr ? 'تم' : 'Done'}
                </button>
              </div>
            </div>
          )}

          {/* Settings & Reliability Bottom Sheet */}
          {showSettingsSheet && (
            <div
              className="absolute inset-0 z-40 bg-black/50 flex items-end"
              onClick={() => setShowSettingsSheet(false)}
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className={`w-full rounded-t-3xl p-4 space-y-4 max-h-[85%] overflow-y-auto ${
                  phoneDark ? 'bg-[#111827] text-slate-100' : 'bg-white text-slate-900'
                }`}
              >
                <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto" />
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 font-bold text-sm">
                    <SlidersHorizontal className="w-4 h-4 text-blue-600" />
                    <span>{isAr ? 'الأتمتة والاعتمادية' : 'Automation & Reliability'}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowSettingsSheet(false)}
                    className="text-xs font-semibold text-blue-600 dark:text-blue-400"
                  >
                    {isAr ? 'تم' : 'Done'}
                  </button>
                </div>

                {/* Step Delay Slider */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium">
                      {isAr ? 'تأخير الخطوة' : 'Step Delay / Timeout Guard'}
                    </span>
                    <span className="font-mono font-semibold text-blue-600 dark:text-blue-400 tabular-nums">
                      {stepDelayMs} ms
                    </span>
                  </div>
                  <input
                    type="range"
                    min={500}
                    max={1500}
                    step={50}
                    value={stepDelayMs}
                    onChange={(e) => setStepDelayMs(Number(e.target.value))}
                    className="w-full accent-blue-600"
                  />
                  <p className="text-[11px] text-slate-500">
                    {isAr
                      ? 'زد التأخير على واجهات MagicOS إذا فتحت شاشات الإعدادات ببطء.'
                      : 'Increase delay on slower devices or Honor MagicOS builds.'}
                  </p>
                </div>

                <div className="border-t border-slate-200 dark:border-slate-800 pt-3 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold">
                      {isAr ? 'إظهار تطبيقات النظام' : 'Show System Apps'}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {isAr ? 'مخفية افتراضياً للأمان' : 'Hidden by default for safety'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowSystemApps((v) => !v)}
                    className={`w-11 h-6 rounded-full transition-colors p-0.5 ${
                      showSystemApps ? 'bg-blue-600' : 'bg-slate-300 dark:bg-slate-700'
                    }`}
                  >
                    <div
                      className={`w-5 h-5 rounded-full bg-white transition-transform ${
                        showSystemApps ? (isAr ? '-translate-x-5' : 'translate-x-5') : ''
                      }`}
                    />
                  </button>
                </div>

                <div className="border-t border-slate-200 dark:border-slate-800 pt-3 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold">
                      {isAr ? 'استثناء تحسين البطارية' : 'Ignore Battery Optimization'}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {batteryIgnored
                        ? 'Exempted from MagicOS background kill'
                        : 'Prevent Honor MagicOS from killing service'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setBatteryIgnored((v) => !v)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium ${
                      batteryIgnored
                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                        : 'bg-blue-600 text-white'
                    }`}
                  >
                    <BatteryCharging className="w-3.5 h-3.5" />
                    <span>{batteryIgnored ? 'Enabled' : 'Allow'}</span>
                  </button>
                </div>

                <div className="rounded-xl bg-slate-100 dark:bg-slate-800/70 p-2.5 flex items-center gap-2.5 text-xs">
                  <Shield className="w-4 h-4 text-blue-600 shrink-0" />
                  <span>
                    {apps.filter((a) => a.isProtected).length} protected packages (Launcher, Keyboard, AutoKill)
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
