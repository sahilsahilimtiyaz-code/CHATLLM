import type { HardwareProfile } from '../types';

interface NativeAndroidHardwareBridge {
  getDeviceTelemetryJson?: () => string;
  triggerHaptic?: (type: 'light' | 'medium' | 'heavy') => void;
  openGgufFilePicker?: () => void;
  speakText?: (text: string) => void;
  stopSpeaking?: () => void;
  startDownloadForegroundService?: (modelName: string, progressPct: number) => void;
  stopDownloadForegroundService?: () => void;
  requestWakeLock?: (acquire: boolean) => void;
}

declare global {
  interface Window {
    AndroidHardwareBridge?: NativeAndroidHardwareBridge;
    __onAndroidGgufPicked?: (payload: { name: string; uri: string; sizeBytes: number }) => void;
    __onAndroidTrimMemory?: (level: number) => void;
  }
}

export function isRunningInAndroidWebView(): boolean {
  return typeof window !== 'undefined' && Boolean(window.AndroidHardwareBridge);
}

export function getNativeAndroidTelemetry(): Partial<HardwareProfile> | null {
  try {
    const raw = window.AndroidHardwareBridge?.getDeviceTelemetryJson?.();
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return {
      platform: 'android',
      deviceModel: parsed.deviceModel,
      socName: parsed.socName,
      cpuArch: parsed.cpuArch,
      cpuCores: parsed.cpuCores,
      primeCores: parsed.primeCores,
      gpuVendor: parsed.gpuVendor,
      gpuRenderer: parsed.gpuRenderer,
      supportedBackends: parsed.supportedBackends,
      totalRamMb: parsed.totalRamMb,
      freeRamMb: parsed.freeRamMb,
      usedRamMb: parsed.usedRamMb,
      storageFreeGb: parsed.storageFreeGb,
      batteryTempC: parsed.batteryTempC,
      thermalStatus: parsed.thermalStatus,
      isAndroidBridge: true,
    };
  } catch {
    return null;
  }
}

export function triggerHapticFeedback(strength: 'light' | 'medium' | 'heavy' = 'light'): void {
  if (window.AndroidHardwareBridge?.triggerHaptic) {
    window.AndroidHardwareBridge.triggerHaptic(strength);
    return;
  }
  if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
    try {
      navigator.vibrate(strength === 'heavy' ? 28 : strength === 'medium' ? 16 : 8);
    } catch {
      // Ignore vibration errors in restricted browsers
    }
  }
}

export function speakViaNativeHook(text: string): { mode: 'android_native' | 'unsupported'; started: boolean } {
  const clean = text.replace(/<think>[\s\S]*?<\/think>/g, '').replace(/[#*`>_~]/g, '').trim();
  if (!clean) return { mode: 'unsupported', started: false };

  if (window.AndroidHardwareBridge?.speakText) {
    window.AndroidHardwareBridge.speakText(clean);
    return { mode: 'android_native', started: true };
  }
  return { mode: 'unsupported', started: false };
}

export function stopNativeSpeech(): void {
  window.AndroidHardwareBridge?.stopSpeaking?.();
}

export function openAndroidSafGgufPicker(): boolean {
  if (window.AndroidHardwareBridge?.openGgufFilePicker) {
    window.AndroidHardwareBridge.openGgufFilePicker();
    return true;
  }
  return false;
}
