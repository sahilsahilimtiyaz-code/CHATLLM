import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { GpuBackend, HardwareProfile } from '../src/types';

let bridgeOverride: Partial<HardwareProfile> | null = null;
let simulatedThermalDriftC = 0;

export function setBridgeHardwareOverride(override: Partial<HardwareProfile> | null) {
  bridgeOverride = override;
}

export function adjustSimulatedThermalC(deltaC: number) {
  simulatedThermalDriftC = Math.max(-3, Math.min(10, simulatedThermalDriftC + deltaC));
}

export function getStorageFreeGb(targetDir: string): number {
  try {
    fs.mkdirSync(targetDir, { recursive: true });
    const stats = fs.statfsSync(targetDir);
    const freeBytes = Number(stats.bavail) * Number(stats.bsize);
    return Number((freeBytes / (1024 * 1024 * 1024)).toFixed(1));
  } catch {
    return 64.0;
  }
}

export function detectHardwareProfile(modelsDir: string, activeRamDeltaMb = 0): HardwareProfile {
  const rawTotalMb = Math.round(os.totalmem() / (1024 * 1024));
  const rawFreeMb = Math.round(os.freemem() / (1024 * 1024));
  const cpus = os.cpus();
  const cpuCores = Math.max(1, cpus.length);
  const arch = os.arch();
  const nodePlatform = os.platform();

  // Compute realistic memory metrics while respecting active model footprint
  const totalRamMb = bridgeOverride?.totalRamMb ?? rawTotalMb;
  const baselineFreeMb = bridgeOverride?.freeRamMb ?? rawFreeMb;
  const freeRamMb = Math.max(400, baselineFreeMb - activeRamDeltaMb);
  const usedRamMb = Math.max(0, totalRamMb - freeRamMb);

  const isArm = arch === 'arm64' || arch === 'arm';
  const isMac = nodePlatform === 'darwin';

  const supportedBackends: GpuBackend[] = isMac
    ? ['vulkan', 'cpu']
    : ['vulkan', 'opencl', 'cpu'];

  const batteryTempC = Number(
    ((bridgeOverride?.batteryTempC ?? 35.4) + simulatedThermalDriftC).toFixed(1)
  );
  const thermalStatus: HardwareProfile['thermalStatus'] =
    batteryTempC >= 45
      ? 'severe'
      : batteryTempC >= 42.5
      ? 'moderate'
      : batteryTempC >= 39
      ? 'light'
      : 'nominal';

  const platform: HardwareProfile['platform'] =
    bridgeOverride?.platform ??
    (nodePlatform === 'linux' || nodePlatform === 'darwin' || nodePlatform === 'win32'
      ? nodePlatform
      : 'web');

  const llamaBackendMode = process.env.LLAMA_CPP_SERVER_URL?.trim()
    ? 'native_llama_cpp'
    : 'local_simulator';

  return {
    platform,
    deviceModel:
      bridgeOverride?.deviceModel ??
      (isArm ? 'Android ARM64 Target (arm64-v8a)' : `${os.hostname()} (${arch})`),
    socName:
      bridgeOverride?.socName ??
      (cpus[0]?.model?.replace(/\s+/g, ' ').trim() || 'ARMv8 / x86_64 Compute SoC'),
    cpuArch: bridgeOverride?.cpuArch ?? (isArm ? 'arm64-v8a (NEON/i8mm)' : `${arch} (AVX2)`),
    cpuCores: bridgeOverride?.cpuCores ?? cpuCores,
    primeCores: bridgeOverride?.primeCores ?? Math.max(2, Math.min(6, Math.ceil(cpuCores / 2))),
    gpuVendor: bridgeOverride?.gpuVendor ?? (isArm ? 'Qualcomm / ARM' : 'Vulkan Compute'),
    gpuRenderer:
      bridgeOverride?.gpuRenderer ??
      (isArm ? 'Adreno / Mali Vulkan 1.3' : 'Vulkan 1.3 / OpenCL 3.0 Unified'),
    supportedBackends: bridgeOverride?.supportedBackends ?? supportedBackends,
    totalRamMb,
    freeRamMb,
    usedRamMb,
    storageFreeGb: getStorageFreeGb(modelsDir),
    batteryTempC,
    thermalStatus,
    isAndroidBridge: Boolean(bridgeOverride?.isAndroidBridge),
    llamaBackendMode,
  };
}
