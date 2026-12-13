import androidManifestXml from '../../android-project/app/src/main/AndroidManifest.xml?raw';
import accessibilityConfigXml from '../../android-project/app/src/main/res/xml/accessibility_service_config.xml?raw';
import forceStopServiceKt from '../../android-project/app/src/main/java/com/autokill/app/service/ForceStopAccessibilityService.kt?raw';
import appRepositoryKt from '../../android-project/app/src/main/java/com/autokill/app/data/AppRepository.kt?raw';
import mainViewModelKt from '../../android-project/app/src/main/java/com/autokill/app/ui/MainViewModel.kt?raw';
import mainActivityKt from '../../android-project/app/src/main/java/com/autokill/app/ui/MainActivity.kt?raw';
import themeKt from '../../android-project/app/src/main/java/com/autokill/app/ui/theme/Theme.kt?raw';
import stringsEnXml from '../../android-project/app/src/main/res/values/strings.xml?raw';
import stringsArXml from '../../android-project/app/src/main/res/values-ar/strings.xml?raw';
import themesXml from '../../android-project/app/src/main/res/values/themes.xml?raw';
import dataExtractionXml from '../../android-project/app/src/main/res/xml/data_extraction_rules.xml?raw';
import backupRulesXml from '../../android-project/app/src/main/res/xml/backup_rules.xml?raw';
import appBuildGradle from '../../android-project/app/build.gradle.kts?raw';
import rootBuildGradle from '../../android-project/build.gradle.kts?raw';
import settingsGradle from '../../android-project/settings.gradle.kts?raw';
import gradleProperties from '../../android-project/gradle.properties?raw';
import proguardRules from '../../android-project/app/proguard-rules.pro?raw';

export interface AndroidSourceFile {
  id: string;
  name: string;
  path: string;
  language: 'kotlin' | 'xml' | 'gradle' | 'properties';
  category: 'Core Deliverables' | 'Resources & Theme' | 'Gradle & Build';
  summary: string;
  content: string;
}

export const ANDROID_SOURCE_FILES: AndroidSourceFile[] = [
  {
    id: 'manifest',
    name: 'AndroidManifest.xml',
    path: 'app/src/main/AndroidManifest.xml',
    language: 'xml',
    category: 'Core Deliverables',
    summary: 'Declares QUERY_ALL_PACKAGES, PACKAGE_USAGE_STATS, REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, launcher/IME queries, and ForceStopAccessibilityService.',
    content: androidManifestXml,
  },
  {
    id: 'accessibility-xml',
    name: 'accessibility_service_config.xml',
    path: 'app/src/main/res/xml/accessibility_service_config.xml',
    language: 'xml',
    category: 'Core Deliverables',
    summary: 'Configures window state/content change listeners targeting com.android.settings with interactive window retrieval.',
    content: accessibilityConfigXml,
  },
  {
    id: 'service',
    name: 'ForceStopAccessibilityService.kt',
    path: 'app/src/main/java/com/autokill/app/service/ForceStopAccessibilityService.kt',
    language: 'kotlin',
    category: 'Core Deliverables',
    summary: 'Sequential queue state machine with watchdog timeouts, bilingual EN/AR AccessibilityNodeInfo traversal, disabled-button detection, and GLOBAL_ACTION_BACK.',
    content: forceStopServiceKt,
  },
  {
    id: 'repository',
    name: 'AppRepository.kt',
    path: 'app/src/main/java/com/autokill/app/data/AppRepository.kt',
    language: 'kotlin',
    category: 'Core Deliverables',
    summary: 'Enumerates installed packages, resolves protected launchers/keyboards/self, queries UsageStatsManager & FLAG_STOPPED, and persists selections via DataStore.',
    content: appRepositoryKt,
  },
  {
    id: 'viewmodel',
    name: 'MainViewModel.kt',
    path: 'app/src/main/java/com/autokill/app/ui/MainViewModel.kt',
    language: 'kotlin',
    category: 'Core Deliverables',
    summary: 'Combines reactive StateFlow streams for search, filter tabs, system-app safety toggle, and bulk controls (Select All, None, Invert, Select Half).',
    content: mainViewModelKt,
  },
  {
    id: 'activity',
    name: 'MainActivity.kt',
    path: 'app/src/main/java/com/autokill/app/ui/MainActivity.kt',
    language: 'kotlin',
    category: 'Core Deliverables',
    summary: 'Material 3 Jetpack Compose UI featuring the summary card, Restricted Settings banner, search/filters, bulk bar, live queue dialogs, and MagicOS reliability sheet.',
    content: mainActivityKt,
  },
  {
    id: 'theme',
    name: 'Theme.kt',
    path: 'app/src/main/java/com/autokill/app/ui/theme/Theme.kt',
    language: 'kotlin',
    category: 'Resources & Theme',
    summary: 'Material 3 light, dark, system, and Android 12+ dynamic color schemes.',
    content: themeKt,
  },
  {
    id: 'strings-en',
    name: 'strings.xml',
    path: 'app/src/main/res/values/strings.xml',
    language: 'xml',
    category: 'Resources & Theme',
    summary: 'English app name and Accessibility Service description.',
    content: stringsEnXml,
  },
  {
    id: 'strings-ar',
    name: 'values-ar/strings.xml',
    path: 'app/src/main/res/values-ar/strings.xml',
    language: 'xml',
    category: 'Resources & Theme',
    summary: 'Arabic localization for Accessibility Service label and disclosure.',
    content: stringsArXml,
  },
  {
    id: 'themes-xml',
    name: 'themes.xml',
    path: 'app/src/main/res/values/themes.xml',
    language: 'xml',
    category: 'Resources & Theme',
    summary: 'Base Material NoActionBar window theme for edge-to-edge Compose.',
    content: themesXml,
  },
  {
    id: 'data-extraction',
    name: 'data_extraction_rules.xml',
    path: 'app/src/main/res/xml/data_extraction_rules.xml',
    language: 'xml',
    category: 'Resources & Theme',
    summary: 'Android 12+ cloud backup and device transfer rules.',
    content: dataExtractionXml,
  },
  {
    id: 'backup-rules',
    name: 'backup_rules.xml',
    path: 'app/src/main/res/xml/backup_rules.xml',
    language: 'xml',
    category: 'Resources & Theme',
    summary: 'Legacy full-backup content rules.',
    content: backupRulesXml,
  },
  {
    id: 'app-gradle',
    name: 'app/build.gradle.kts',
    path: 'app/build.gradle.kts',
    language: 'gradle',
    category: 'Gradle & Build',
    summary: 'Module Gradle build configuration targeting API 26–35 with Compose BOM and Preferences DataStore.',
    content: appBuildGradle,
  },
  {
    id: 'root-gradle',
    name: 'build.gradle.kts',
    path: 'build.gradle.kts',
    language: 'gradle',
    category: 'Gradle & Build',
    summary: 'Root Android Gradle Plugin & Kotlin Compose compiler setup.',
    content: rootBuildGradle,
  },
  {
    id: 'settings-gradle',
    name: 'settings.gradle.kts',
    path: 'settings.gradle.kts',
    language: 'gradle',
    category: 'Gradle & Build',
    summary: 'Gradle project repository and module declaration.',
    content: settingsGradle,
  },
  {
    id: 'gradle-props',
    name: 'gradle.properties',
    path: 'gradle.properties',
    language: 'properties',
    category: 'Gradle & Build',
    summary: 'JVM memory, AndroidX, and non-transitive R class flags.',
    content: gradleProperties,
  },
  {
    id: 'proguard',
    name: 'proguard-rules.pro',
    path: 'app/proguard-rules.pro',
    language: 'properties',
    category: 'Gradle & Build',
    summary: 'Preserves ForceStopAccessibilityService under R8 minification.',
    content: proguardRules,
  },
];

// Minimal, standard-compliant STORE (uncompressed) ZIP archive builder in TypeScript
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export function downloadAndroidProjectZip(): void {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const file of ANDROID_SOURCE_FILES) {
    const filePath = `AutoKill/${file.path}`;
    const nameBytes = encoder.encode(filePath);
    const dataBytes = encoder.encode(file.content);
    const crc = crc32(dataBytes);

    // Local file header (30 bytes + filename)
    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true); // Local file header signature
    lv.setUint16(4, 20, true); // Version needed
    lv.setUint16(6, 0x0800, true); // UTF-8 filename flag
    lv.setUint16(8, 0, true); // Compression method: 0 (STORE)
    lv.setUint16(10, 0, true); // Mod time
    lv.setUint16(12, 0x5421, true); // Mod date
    lv.setUint32(14, crc, true);
    lv.setUint32(18, dataBytes.length, true);
    lv.setUint32(22, dataBytes.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    localParts.push(localHeader, dataBytes);

    // Central directory header (46 bytes + filename)
    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0x5421, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, dataBytes.length, true);
    cv.setUint32(24, dataBytes.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    centralParts.push(centralHeader);
    offset += localHeader.length + dataBytes.length;
  }

  const centralSize = centralParts.reduce((acc, p) => acc + p.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, ANDROID_SOURCE_FILES.length, true);
  ev.setUint16(10, ANDROID_SOURCE_FILES.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const blobParts: BlobPart[] = [
    ...localParts.map((u) => u.buffer as ArrayBuffer),
    ...centralParts.map((u) => u.buffer as ArrayBuffer),
    eocd.buffer as ArrayBuffer,
  ];

  const blob = new Blob(blobParts, { type: 'application/zip' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'AutoKill-Android-Project.zip';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
