import React, { useState } from 'react';
import { Check, Copy, GitBranch, KeyRound, Smartphone, Terminal } from 'lucide-react';
import type { HardwareProfile } from '../types';

interface AndroidExportViewProps {
  hardware: HardwareProfile | null;
  onSimulateDeviceProfile: (profile: {
    deviceModel: string;
    socName: string;
    gpuRenderer: string;
    totalRamMb: number;
    freeRamMb: number;
    batteryTempC: number;
  }) => Promise<void>;
}

const KEYSTORE_CMD = `# 1. Generate persistent signing key (alias: justwannaberich)
bash android/generate-keystore.sh

# 2. Encode keystore for GitHub Actions secret ANDROID_KEYSTORE_BASE64
base64 -w 0 android/justwannaberich.jks`;

const GITHUB_STEPS = `git init
git add .
git commit -m "Add PocketLLM Android + llama.cpp + GitHub Actions APK"
git branch -M main
git remote add origin https://github.com/<YOUR_USER>/<YOUR_REPO>.git
git push -u origin main`;

export const AndroidExportView: React.FC<AndroidExportViewProps> = ({
  hardware,
  onSimulateDeviceProfile,
}) => {
  const [copied, setCopied] = useState(false);
  const [copiedSigning, setCopiedSigning] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(GITHUB_STEPS);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // ignore
    }
  };

  const handleCopySigning = async () => {
    try {
      await navigator.clipboard.writeText(KEYSTORE_CMD);
      setCopiedSigning(true);
      setTimeout(() => setCopiedSigning(false), 1600);
    } catch {
      // ignore
    }
  };

  const devicePresets = [
    {
      label: '4 GB Budget Phone',
      deviceModel: 'Redmi Note 13 (4 GB)',
      socName: 'Snapdragon 685',
      gpuRenderer: 'Adreno 610 (OpenCL/Vulkan)',
      totalRamMb: 4096,
      freeRamMb: 2150,
      batteryTempC: 35.0,
    },
    {
      label: '8 GB Daily Driver',
      deviceModel: 'Pixel 8 / Galaxy S23',
      socName: 'Snapdragon 8 Gen 2',
      gpuRenderer: 'Adreno 740 (Vulkan 1.3)',
      totalRamMb: 8192,
      freeRamMb: 5100,
      batteryTempC: 37.2,
    },
    {
      label: '16 GB Flagship Tablet',
      deviceModel: 'OnePlus Pad 2 / ROG Phone 8',
      socName: 'Snapdragon 8 Gen 3',
      gpuRenderer: 'Adreno 750 (Vulkan 1.3)',
      totalRamMb: 16384,
      freeRamMb: 11800,
      batteryTempC: 38.4,
    },
  ];

  return (
    <div className="flex-1 overflow-y-auto overflow-x-hidden smooth-scroll px-4 sm:px-8 py-5 sm:py-6 pb-safe">
      <div className="max-w-5xl mx-auto space-y-5 sm:space-y-6 min-w-0">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-semibold text-white tracking-tight">
            Standalone Android APK &amp; Native NDK Engine
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-slate-400">
            100% offline-ready Kotlin + C++ NDK <code>llama.cpp</code> JNI project, Android SQLite3 FTS5 storage, resumable Hugging Face downloader, and automated GitHub Actions APK pipeline.
          </p>
        </div>

        {/* Architecture Blueprint (Hairline-Divided Single Surface) */}
        <section className="rounded-2xl studio-surface overflow-hidden">
          <div className="px-5 py-4 border-b border-white/[0.06] flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-sm sm:text-base font-semibold text-white flex items-center gap-2">
              <Smartphone className="w-4 h-4 text-cyan-400" />
              Native Android APK Modules Included
            </h2>
            <span className="text-xs font-mono text-slate-400">
              Bridge: {hardware?.isAndroidBridge ? 'Native Android APK' : 'Browser Preview'}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-white/[0.06] text-xs">
            <div className="p-5 space-y-1.5 min-w-0">
              <div className="font-semibold text-white">1. C++ NDK llama.cpp JNI</div>
              <div className="font-mono text-cyan-300 break-all">android/app/src/main/cpp/</div>
              <p className="text-slate-400 leading-relaxed">
                <code>CMakeLists.txt</code> &amp; <code>llama_jni.cpp</code> compile{' '}
                <code>llama.cpp</code> (<code>b4820</code>) with Vulkan GPU shader offloading and ARM64 dotprod/fp16 SIMD.
              </p>
            </div>
            <div className="p-5 space-y-1.5 min-w-0">
              <div className="font-semibold text-white">2. Kotlin Offline Runtime</div>
              <div className="font-mono text-cyan-300 break-all">com/pocketllm/app/</div>
              <p className="text-slate-400 leading-relaxed">
                <code>AndroidNativeBridge.kt</code>, <code>PocketSqliteHelper.kt</code> (FTS5),{' '}
                <code>GgufDownloadManager.kt</code> (HTTP Range + SHA-256), and SAF <code>.gguf</code> importer.
              </p>
            </div>
            <div className="p-5 space-y-1.5 min-w-0">
              <div className="font-semibold text-white">3. GitHub Actions APK CI</div>
              <div className="font-mono text-cyan-300 break-all">
                .github/workflows/build-android-apk.yml
              </div>
              <p className="text-slate-400 leading-relaxed">
                Bundles Vite into <code>assets/www</code>, fetches <code>llama.cpp</code>, compiles SDK 35 + NDK 26 APKs via Gradle, and uploads installable Debug &amp; Release APKs.
              </p>
            </div>
          </div>
        </section>

        {/* Test Android Hardware Tiers */}
        <section className="rounded-2xl studio-surface p-5 space-y-3">
          <h2 className="font-display text-sm font-semibold text-white">
            Test Hardware Profiler Against Android Device Profiles
          </h2>
          <p className="text-xs text-slate-400">
            Switch the telemetry bridge profile to inspect how Level 1–4 Memory Safety indicators and Auto-Optimize GPU rules adapt on different phones.
          </p>
          <div className="flex flex-wrap gap-2.5">
            {devicePresets.map((preset) => {
              const active = hardware?.deviceModel === preset.deviceModel;
              return (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => void onSimulateDeviceProfile(preset)}
                  className={`tap-press min-h-[42px] px-4 py-2 rounded-xl border text-xs font-medium cursor-pointer ${
                    active
                      ? 'bg-cyan-500/16 border-cyan-500/40 text-cyan-200 font-semibold'
                      : 'bg-[var(--bg-inset)] hover:bg-white/[0.06] border-[var(--border-default)] text-slate-200'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </section>

        {/* Persistent APK Signing (justwannaberich) */}
        <section className="rounded-2xl studio-surface p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-sm font-semibold text-white flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-cyan-400" />
              Persistent Update Signing (Key Alias: justwannaberich)
            </h2>
            <button
              type="button"
              onClick={handleCopySigning}
              className="tap-press min-h-[38px] px-3 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.11] text-xs text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
            >
              {copiedSigning ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              {copiedSigning ? 'Copied' : 'Copy Signing Setup'}
            </button>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            Gradle and GitHub Actions are configured to sign every Debug &amp; Release APK with your
            persistent <code className="font-mono text-cyan-300">justwannaberich</code> keystore and
            increment <code className="font-mono">versionCode</code> automatically on every build,
            so future APK updates install cleanly over existing installs without an &ldquo;App not
            installed&rdquo; conflict.
          </p>
          <pre className="p-4 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-xs font-mono text-slate-200 overflow-x-auto leading-relaxed">
            {KEYSTORE_CMD}
          </pre>
          <div className="text-xs text-slate-400 leading-relaxed">
            Add 4 GitHub Repository Secrets (<strong>Settings &rarr; Secrets and variables &rarr; Actions</strong>):{' '}
            <code>ANDROID_KEYSTORE_BASE64</code>, <code>ANDROID_KEYSTORE_PASSWORD</code>,{' '}
            <code>ANDROID_KEY_ALIAS</code> (<code>justwannaberich</code>), and{' '}
            <code>ANDROID_KEY_PASSWORD</code>. Keystore files are gitignored so your private key
            never enters version control.
          </div>
        </section>

        {/* GitHub Actions Push Instructions */}
        <section className="rounded-2xl studio-surface p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-sm font-semibold text-white flex items-center gap-2">
              <GitBranch className="w-4 h-4 text-emerald-400" />
              Push to GitHub to Download Your APK
            </h2>
            <button
              type="button"
              onClick={handleCopy}
              className="tap-press min-h-[38px] px-3 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.11] text-xs text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
            >
              {copied ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              {copied ? 'Copied' : 'Copy Commands'}
            </button>
          </div>
          <pre className="p-4 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-xs font-mono text-slate-200 overflow-x-auto leading-relaxed">
            {GITHUB_STEPS}
          </pre>
          <div className="flex items-start gap-2 text-xs text-slate-400">
            <Terminal className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
            <span>
              After pushing to <code>main</code>, open your GitHub repository &rarr;{' '}
              <strong>Actions</strong> &rarr; <strong>Build Android APK</strong> &rarr; download{' '}
              <code>pocketllm-android-debug-apk</code> (or tag <code>v1.0.0</code> for a GitHub Release).
            </span>
          </div>
        </section>
      </div>
    </div>
  );
};
