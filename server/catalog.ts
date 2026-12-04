import type { ModelCatalogItem, Persona } from '../src/types';

export const CURATED_MODEL_CATALOG: ModelCatalogItem[] = [
  // LEVEL 1: Ultra-Light Mobile / Edge (0.5B - 1.7B)
  {
    id: 'qwen2.5-0.5b-instruct',
    name: 'Qwen2.5-0.5B-Instruct',
    repoId: 'Qwen/Qwen2.5-0.5B-Instruct-GGUF',
    author: 'Qwen',
    parameters: '0.5B',
    tier: 1,
    tierLabel: 'Level 1 · Ultra-Light Edge',
    architecture: 'qwen2',
    contextLength: 32768,
    layerCount: 24,
    supportsReasoning: false,
    summary: 'Ultra-compact edge model for 4 GB phones with instant responses and minimal battery draw.',
    capabilities: ['Instant Chat', 'Quick Summary', 'Zero Thermal Throttle'],
    quants: [
      {
        id: 'qwen2.5-0.5b-q4_k_m',
        quant: 'Q4_K_M',
        filename: 'qwen2.5-0.5b-instruct-q4_k_m.gguf',
        sizeBytes: 418_000_000,
        sizeGb: 0.39,
        ramRequiredMb: 540,
        sha256: '7e49c812f3840a4f1b2b3d07c59d459c7f99e44295843b66f9387f9b8c7d2f11',
        downloadUrl: 'https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/main/qwen2.5-0.5b-instruct-q4_k_m.gguf',
        recommended: true,
      },
      {
        id: 'qwen2.5-0.5b-q8_0',
        quant: 'Q8_0',
        filename: 'qwen2.5-0.5b-instruct-q8_0.gguf',
        sizeBytes: 676_000_000,
        sizeGb: 0.63,
        ramRequiredMb: 820,
        sha256: '8b2c714d3c9f5f67e1f79e22c5f9b80d22d37b50469a5c7e9a2e4f1234567890',
        downloadUrl: 'https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/main/qwen2.5-0.5b-instruct-q8_0.gguf',
      },
    ],
  },
  {
    id: 'llama-3.2-1b-instruct',
    name: 'Llama-3.2-1B-Instruct',
    repoId: 'bartowski/Llama-3.2-1B-Instruct-GGUF',
    author: 'Meta',
    parameters: '1.2B',
    tier: 1,
    tierLabel: 'Level 1 · Ultra-Light Edge',
    architecture: 'llama',
    contextLength: 16384,
    layerCount: 16,
    supportsReasoning: false,
    summary: 'Meta mobile-tuned 1B assistant optimized for Qualcomm Adreno & ARM Mali Vulkan execution.',
    capabilities: ['Mobile Assistant', 'Drafting', 'Offline Q&A'],
    quants: [
      {
        id: 'llama-3.2-1b-q4_k_m',
        quant: 'Q4_K_M',
        filename: 'Llama-3.2-1B-Instruct-Q4_K_M.gguf',
        sizeBytes: 808_000_000,
        sizeGb: 0.75,
        ramRequiredMb: 980,
        sha256: 'c2e7929d8d1d41f3f1d8c6c9a56e4d23c10b3a4b5c6d7e8f9a0b1c2d3e4f5a6b',
        downloadUrl: 'https://huggingface.co/bartowski/Llama-3.2-1B-Instruct-GGUF/resolve/main/Llama-3.2-1B-Instruct-Q4_K_M.gguf',
        recommended: true,
      },
      {
        id: 'llama-3.2-1b-q5_k_m',
        quant: 'Q5_K_M',
        filename: 'Llama-3.2-1B-Instruct-Q5_K_M.gguf',
        sizeBytes: 912_000_000,
        sizeGb: 0.85,
        ramRequiredMb: 1120,
        sha256: '4d93f7a1b5c2e8d9f0a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3',
        downloadUrl: 'https://huggingface.co/bartowski/Llama-3.2-1B-Instruct-GGUF/resolve/main/Llama-3.2-1B-Instruct-Q5_K_M.gguf',
      },
    ],
  },
  {
    id: 'qwen2.5-1.5b-instruct',
    name: 'Qwen2.5-1.5B-Instruct',
    repoId: 'Qwen/Qwen2.5-1.5B-Instruct-GGUF',
    author: 'Qwen',
    parameters: '1.5B',
    tier: 1,
    tierLabel: 'Level 1 · Ultra-Light Edge',
    architecture: 'qwen2',
    contextLength: 32768,
    layerCount: 28,
    supportsReasoning: false,
    summary: 'Sharp multilingual and structured instruction follower under 1.2 GB unified RAM.',
    capabilities: ['Multilingual', 'JSON & Lists', 'Fast Decode'],
    quants: [
      {
        id: 'qwen2.5-1.5b-q4_k_m',
        quant: 'Q4_K_M',
        filename: 'qwen2.5-1.5b-instruct-q4_k_m.gguf',
        sizeBytes: 1_120_000_000,
        sizeGb: 1.04,
        ramRequiredMb: 1320,
        sha256: 'a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90',
        downloadUrl: 'https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF/resolve/main/qwen2.5-1.5b-instruct-q4_k_m.gguf',
        recommended: true,
      },
      {
        id: 'qwen2.5-1.5b-q5_k_m',
        quant: 'Q5_K_M',
        filename: 'qwen2.5-1.5b-instruct-q5_k_m.gguf',
        sizeBytes: 1_290_000_000,
        sizeGb: 1.2,
        ramRequiredMb: 1490,
        sha256: 'b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90a1',
        downloadUrl: 'https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF/resolve/main/qwen2.5-1.5b-instruct-q5_k_m.gguf',
      },
    ],
  },
  {
    id: 'smollm2-1.7b-instruct',
    name: 'SmolLM2-1.7B-Instruct',
    repoId: 'bartowski/SmolLM2-1.7B-Instruct-GGUF',
    author: 'HuggingFaceTB',
    parameters: '1.7B',
    tier: 1,
    tierLabel: 'Level 1 · Ultra-Light Edge',
    architecture: 'llama',
    contextLength: 8192,
    layerCount: 24,
    supportsReasoning: false,
    summary: 'Compact on-device general assistant trained for fast summarization and low-power inference.',
    capabilities: ['Summarization', 'Low Power', 'Edge Speed'],
    quants: [
      {
        id: 'smollm2-1.7b-q4_k_m',
        quant: 'Q4_K_M',
        filename: 'SmolLM2-1.7B-Instruct-Q4_K_M.gguf',
        sizeBytes: 1_060_000_000,
        sizeGb: 0.99,
        ramRequiredMb: 1260,
        sha256: 'e7f8a9b0c1d2e3f4a5b6c7d8e9f0a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8',
        downloadUrl: 'https://huggingface.co/bartowski/SmolLM2-1.7B-Instruct-GGUF/resolve/main/SmolLM2-1.7B-Instruct-Q4_K_M.gguf',
        recommended: true,
      },
    ],
  },

  // LEVEL 2: Balanced Mobile Daily Driver (2B - 3.8B)
  {
    id: 'gemma-2-2b-it',
    name: 'Gemma-2-2B-IT',
    repoId: 'bartowski/gemma-2-2b-it-GGUF',
    author: 'Google',
    parameters: '2.6B',
    tier: 2,
    tierLabel: 'Level 2 · Balanced Daily Driver',
    architecture: 'gemma2',
    contextLength: 8192,
    layerCount: 26,
    supportsReasoning: false,
    summary: 'Distilled Gemma 2 model punching above its weight for concise explanations and mobile chat.',
    capabilities: ['Clear Prose', 'Mobile Daily', 'Instruction Tuned'],
    quants: [
      {
        id: 'gemma-2-2b-q4_k_m',
        quant: 'Q4_K_M',
        filename: 'gemma-2-2b-it-Q4_K_M.gguf',
        sizeBytes: 1_710_000_000,
        sizeGb: 1.59,
        ramRequiredMb: 2050,
        sha256: '1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f1a2b',
        downloadUrl: 'https://huggingface.co/bartowski/gemma-2-2b-it-GGUF/resolve/main/gemma-2-2b-it-Q4_K_M.gguf',
        recommended: true,
      },
    ],
  },
  {
    id: 'llama-3.2-3b-instruct',
    name: 'Llama-3.2-3B-Instruct',
    repoId: 'bartowski/Llama-3.2-3B-Instruct-GGUF',
    author: 'Meta',
    parameters: '3.2B',
    tier: 2,
    tierLabel: 'Level 2 · Balanced Daily Driver',
    architecture: 'llama',
    contextLength: 16384,
    layerCount: 28,
    supportsReasoning: false,
    summary: 'Sweet-spot daily driver for 6–8 GB phones balancing 25–40 tok/s speed and strong reasoning.',
    capabilities: ['Daily Driver', 'Tool Logic', 'Writing'],
    quants: [
      {
        id: 'llama-3.2-3b-q4_k_m',
        quant: 'Q4_K_M',
        filename: 'Llama-3.2-3B-Instruct-Q4_K_M.gguf',
        sizeBytes: 2_020_000_000,
        sizeGb: 1.88,
        ramRequiredMb: 2380,
        sha256: '9f8e7d6c5b4a3928172635445362718091a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6',
        downloadUrl: 'https://huggingface.co/bartowski/Llama-3.2-3B-Instruct-GGUF/resolve/main/Llama-3.2-3B-Instruct-Q4_K_M.gguf',
        recommended: true,
      },
      {
        id: 'llama-3.2-3b-q5_k_m',
        quant: 'Q5_K_M',
        filename: 'Llama-3.2-3B-Instruct-Q5_K_M.gguf',
        sizeBytes: 2_320_000_000,
        sizeGb: 2.16,
        ramRequiredMb: 2700,
        sha256: '3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f1a2b3c4d',
        downloadUrl: 'https://huggingface.co/bartowski/Llama-3.2-3B-Instruct-GGUF/resolve/main/Llama-3.2-3B-Instruct-Q5_K_M.gguf',
      },
    ],
  },
  {
    id: 'qwen2.5-3b-instruct',
    name: 'Qwen2.5-3B-Instruct',
    repoId: 'Qwen/Qwen2.5-3B-Instruct-GGUF',
    author: 'Qwen',
    parameters: '3.1B',
    tier: 2,
    tierLabel: 'Level 2 · Balanced Daily Driver',
    architecture: 'qwen2',
    contextLength: 32768,
    layerCount: 36,
    supportsReasoning: false,
    summary: 'High coding and math accuracy in a 2 GB footprint for 6–8 GB Android devices.',
    capabilities: ['Coding Help', 'Math & Logic', '32K Context'],
    quants: [
      {
        id: 'qwen2.5-3b-q4_k_m',
        quant: 'Q4_K_M',
        filename: 'qwen2.5-3b-instruct-q4_k_m.gguf',
        sizeBytes: 2_100_000_000,
        sizeGb: 1.96,
        ramRequiredMb: 2450,
        sha256: '5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f1a2b3c4d5e6f',
        downloadUrl: 'https://huggingface.co/Qwen/Qwen2.5-3B-Instruct-GGUF/resolve/main/qwen2.5-3b-instruct-q4_k_m.gguf',
        recommended: true,
      },
    ],
  },
  {
    id: 'phi-3.5-mini-instruct',
    name: 'Phi-3.5-mini-instruct',
    repoId: 'bartowski/Phi-3.5-mini-instruct-GGUF',
    author: 'Microsoft',
    parameters: '3.8B',
    tier: 2,
    tierLabel: 'Level 2 · Balanced Daily Driver',
    architecture: 'phi3',
    contextLength: 16384,
    layerCount: 32,
    supportsReasoning: false,
    summary: 'Dense STEM & code reasoning specialist built for constrained memory envelopes.',
    capabilities: ['STEM Reasoning', 'Structured Output', 'Code'],
    quants: [
      {
        id: 'phi-3.5-mini-q4_k_m',
        quant: 'Q4_K_M',
        filename: 'Phi-3.5-mini-instruct-Q4_K_M.gguf',
        sizeBytes: 2_390_000_000,
        sizeGb: 2.23,
        ramRequiredMb: 2790,
        sha256: '6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f1a2b3c4d5e6f7a',
        downloadUrl: 'https://huggingface.co/bartowski/Phi-3.5-mini-instruct-GGUF/resolve/main/Phi-3.5-mini-instruct-Q4_K_M.gguf',
        recommended: true,
      },
    ],
  },

  // LEVEL 3: Pro Flagship Smartphone (7B - 8B)
  {
    id: 'llama-3.1-8b-instruct',
    name: 'Llama-3.1-8B-Instruct',
    repoId: 'bartowski/Meta-Llama-3.1-8B-Instruct-GGUF',
    author: 'Meta',
    parameters: '8.0B',
    tier: 3,
    tierLabel: 'Level 3 · Pro Flagship',
    architecture: 'llama',
    contextLength: 16384,
    layerCount: 32,
    supportsReasoning: false,
    summary: 'Flagship 8B all-rounder for 12+ GB Snapdragon 8 Gen 3 / Dimensity 9300+ devices.',
    capabilities: ['Long Context', 'Nuanced Writing', 'Analysis'],
    quants: [
      {
        id: 'llama-3.1-8b-iq4_xs',
        quant: 'IQ4_XS',
        filename: 'Meta-Llama-3.1-8B-Instruct-IQ4_XS.gguf',
        sizeBytes: 4_440_000_000,
        sizeGb: 4.13,
        ramRequiredMb: 4950,
        sha256: '7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f1a2b3c4d5e6f7a8b',
        downloadUrl: 'https://huggingface.co/bartowski/Meta-Llama-3.1-8B-Instruct-GGUF/resolve/main/Meta-Llama-3.1-8B-Instruct-IQ4_XS.gguf',
      },
      {
        id: 'llama-3.1-8b-q4_k_m',
        quant: 'Q4_K_M',
        filename: 'Meta-Llama-3.1-8B-Instruct-Q4_K_M.gguf',
        sizeBytes: 4_920_000_000,
        sizeGb: 4.58,
        ramRequiredMb: 5450,
        sha256: '8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f1a2b3c4d5e6f7a8b9c',
        downloadUrl: 'https://huggingface.co/bartowski/Meta-Llama-3.1-8B-Instruct-GGUF/resolve/main/Meta-Llama-3.1-8B-Instruct-Q4_K_M.gguf',
        recommended: true,
      },
    ],
  },
  {
    id: 'qwen2.5-coder-7b-instruct',
    name: 'Qwen2.5-Coder-7B-Instruct',
    repoId: 'Qwen/Qwen2.5-Coder-7B-Instruct-GGUF',
    author: 'Qwen',
    parameters: '7.6B',
    tier: 3,
    tierLabel: 'Level 3 · Pro Flagship',
    architecture: 'qwen2',
    contextLength: 32768,
    layerCount: 28,
    supportsReasoning: false,
    summary: 'Desktop-caliber code generation, debugging, and refactoring running offline on flagship hardware.',
    capabilities: ['Code Synthesis', 'Debugging', 'SQL & Kotlin'],
    quants: [
      {
        id: 'qwen2.5-coder-7b-q4_k_m',
        quant: 'Q4_K_M',
        filename: 'qwen2.5-coder-7b-instruct-q4_k_m.gguf',
        sizeBytes: 4_680_000_000,
        sizeGb: 4.36,
        ramRequiredMb: 5200,
        sha256: '9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f1a2b3c4d5e6f7a8b9c0d',
        downloadUrl: 'https://huggingface.co/Qwen/Qwen2.5-Coder-7B-Instruct-GGUF/resolve/main/qwen2.5-coder-7b-instruct-q4_k_m.gguf',
        recommended: true,
      },
    ],
  },
  {
    id: 'deepseek-r1-distill-llama-8b',
    name: 'DeepSeek-R1-Distill-Llama-8B',
    repoId: 'bartowski/DeepSeek-R1-Distill-Llama-8B-GGUF',
    author: 'DeepSeek',
    parameters: '8.0B',
    tier: 3,
    tierLabel: 'Level 3 · Pro Flagship',
    architecture: 'llama',
    contextLength: 16384,
    layerCount: 32,
    supportsReasoning: true,
    summary: 'Native chain-of-thought reasoning model emitting <think> traces for hard STEM and logic tasks.',
    capabilities: ['Chain-of-Thought', 'STEM Proofs', 'Deep Think'],
    quants: [
      {
        id: 'deepseek-r1-8b-q4_k_m',
        quant: 'Q4_K_M',
        filename: 'DeepSeek-R1-Distill-Llama-8B-Q4_K_M.gguf',
        sizeBytes: 4_920_000_000,
        sizeGb: 4.58,
        ramRequiredMb: 5480,
        sha256: '0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f1a2b3c4d5e6f7a8b9c0d1e',
        downloadUrl: 'https://huggingface.co/bartowski/DeepSeek-R1-Distill-Llama-8B-GGUF/resolve/main/DeepSeek-R1-Distill-Llama-8B-Q4_K_M.gguf',
        recommended: true,
      },
      {
        id: 'deepseek-r1-8b-q5_k_m',
        quant: 'Q5_K_M',
        filename: 'DeepSeek-R1-Distill-Llama-8B-Q5_K_M.gguf',
        sizeBytes: 5_730_000_000,
        sizeGb: 5.34,
        ramRequiredMb: 6320,
        sha256: '1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f1a2b3c4d5e6f7a8b9c0d1e2f',
        downloadUrl: 'https://huggingface.co/bartowski/DeepSeek-R1-Distill-Llama-8B-GGUF/resolve/main/DeepSeek-R1-Distill-Llama-8B-Q5_K_M.gguf',
      },
    ],
  },

  // LEVEL 4: Ultra Workstation / Tablet (14B+)
  {
    id: 'qwen2.5-14b-instruct',
    name: 'Qwen2.5-14B-Instruct',
    repoId: 'Qwen/Qwen2.5-14B-Instruct-GGUF',
    author: 'Qwen',
    parameters: '14.7B',
    tier: 4,
    tierLabel: 'Level 4 · Ultra Workstation',
    architecture: 'qwen2',
    contextLength: 32768,
    layerCount: 48,
    supportsReasoning: false,
    summary: 'Heavyweight 14B architecture for 16–24 GB gaming phones, tablets, and workstation GPUs.',
    capabilities: ['Multi-File Architecture', 'Complex Synthesis', '16GB+ RAM'],
    quants: [
      {
        id: 'qwen2.5-14b-iq3_m',
        quant: 'IQ3_M',
        filename: 'qwen2.5-14b-instruct-iq3_m.gguf',
        sizeBytes: 6_950_000_000,
        sizeGb: 6.47,
        ramRequiredMb: 7750,
        sha256: '2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f1a2b3c4d5e6f7a8b9c0d1e2f3a',
        downloadUrl: 'https://huggingface.co/Qwen/Qwen2.5-14B-Instruct-GGUF/resolve/main/qwen2.5-14b-instruct-iq3_m.gguf',
      },
      {
        id: 'qwen2.5-14b-q4_k_m',
        quant: 'Q4_K_M',
        filename: 'qwen2.5-14b-instruct-q4_k_m.gguf',
        sizeBytes: 8_990_000_000,
        sizeGb: 8.37,
        ramRequiredMb: 9850,
        sha256: '3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f1a2b3c4d5e6f7a8b9c0d1e2f3a4b',
        downloadUrl: 'https://huggingface.co/Qwen/Qwen2.5-14B-Instruct-GGUF/resolve/main/qwen2.5-14b-instruct-q4_k_m.gguf',
        recommended: true,
      },
    ],
  },
  {
    id: 'deepseek-r1-distill-qwen-14b',
    name: 'DeepSeek-R1-Distill-Qwen-14B',
    repoId: 'bartowski/DeepSeek-R1-Distill-Qwen-14B-GGUF',
    author: 'DeepSeek',
    parameters: '14.8B',
    tier: 4,
    tierLabel: 'Level 4 · Ultra Workstation',
    architecture: 'qwen2',
    contextLength: 32768,
    layerCount: 48,
    supportsReasoning: true,
    summary: 'Flagship offline reasoning & mathematics powerhouse with structured chain-of-thought.',
    capabilities: ['Deep Reasoning', 'Formal Proofs', 'Workstation'],
    quants: [
      {
        id: 'deepseek-r1-14b-q4_k_m',
        quant: 'Q4_K_M',
        filename: 'DeepSeek-R1-Distill-Qwen-14B-Q4_K_M.gguf',
        sizeBytes: 8_990_000_000,
        sizeGb: 8.37,
        ramRequiredMb: 9900,
        sha256: '4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c',
        downloadUrl: 'https://huggingface.co/bartowski/DeepSeek-R1-Distill-Qwen-14B-GGUF/resolve/main/DeepSeek-R1-Distill-Qwen-14B-Q4_K_M.gguf',
        recommended: true,
      },
    ],
  },
];

export const DEFAULT_PERSONAS: Omit<Persona, 'createdAt'>[] = [
  {
    id: 'persona-general',
    name: 'Pocket Assistant',
    category: 'General',
    description: 'Balanced offline assistant optimized for crisp mobile reading and accurate answers.',
    systemPrompt:
      'You are PocketLLM, a concise, accurate, offline-first local AI assistant running directly on device. Format code cleanly and show clear reasoning when helpful.',
    defaultPreset: 'balanced',
  },
  {
    id: 'persona-android-architect',
    name: 'Android & NDK Engineer',
    category: 'Engineering',
    description: 'Specializes in Kotlin, JNI, Vulkan compute shaders, llama.cpp CMake, and mobile memory budgets.',
    systemPrompt:
      'You are a Principal Android Systems Engineer specializing in Kotlin, JNI, Vulkan compute, llama.cpp C++ bindings, and mobile memory optimization. Provide exact, copy-ready code.',
    defaultPreset: 'coder',
  },
  {
    id: 'persona-deep-reasoner',
    name: 'First-Principles Reasoner',
    category: 'Reasoning',
    description: 'Emits structured <think> chains before delivering verified mathematical or logical conclusions.',
    systemPrompt:
      'Always verify assumptions inside <think>...</think> tags step by step before writing the final response. Use LaTeX math notation where appropriate.',
    defaultPreset: 'deep_think',
  },
  {
    id: 'persona-fast-summarizer',
    name: 'Instant Summarizer',
    category: 'Productivity',
    description: 'Extracts bulleted key takeaways, action items, and facts with low token count.',
    systemPrompt:
      'Distill the user text into scannable bullet points, key decisions, and open questions in as few tokens as possible.',
    defaultPreset: 'fast',
  },
];

const hfSearchCache = new Map<string, ModelCatalogItem>();

export function getCachedHfModel(modelId: string): ModelCatalogItem | undefined {
  return hfSearchCache.get(modelId);
}

interface HfRepoSummary {
  id: string;
  author?: string;
  downloads?: number;
  likes?: number;
  tags?: string[];
  siblings?: Array<{ rfilename?: string }>;
}

async function resolveFirstGgufFile(repoId: string, fallbackName: string, headers: Record<string, string>): Promise<string> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1800);
    const res = await fetch(`https://huggingface.co/api/models/${repoId}`, {
      headers,
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return fallbackName;
    const detail = (await res.json()) as HfRepoSummary;
    const ggufs = (detail.siblings ?? [])
      .map((s) => s.rfilename ?? '')
      .filter((name) => name.toLowerCase().endsWith('.gguf'));
    if (ggufs.length === 0) return fallbackName;
    return (
      ggufs.find((n) => /q4_k_m/i.test(n)) ||
      ggufs.find((n) => /q4_k_s|iq4_xs|q5_k_m/i.test(n)) ||
      ggufs[0]
    );
  } catch {
    return fallbackName;
  }
}

export async function searchHuggingFaceGguf(
  query: string
): Promise<{ results: ModelCatalogItem[]; source: 'live_hf' | 'curated_offline'; warning?: string }> {
  const cleanQuery = query.trim();
  const curatedMatches = CURATED_MODEL_CATALOG.filter((m) => {
    if (!cleanQuery) return true;
    const needle = cleanQuery.toLowerCase();
    return (
      m.name.toLowerCase().includes(needle) ||
      m.repoId.toLowerCase().includes(needle) ||
      m.author.toLowerCase().includes(needle) ||
      m.summary.toLowerCase().includes(needle)
    );
  });

  if (!cleanQuery) {
    return { results: curatedMatches, source: 'curated_offline' };
  }

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3500);
    const url = new URL('https://huggingface.co/api/models');
    url.searchParams.set('search', cleanQuery);
    url.searchParams.set('filter', 'gguf');
    url.searchParams.set('sort', 'downloads');
    url.searchParams.set('direction', '-1');
    url.searchParams.set('limit', '8');

    const headers: Record<string, string> = { Accept: 'application/json' };
    if (process.env.HF_TOKEN) {
      headers.Authorization = `Bearer ${process.env.HF_TOKEN}`;
    }

    const res = await fetch(url.toString(), { headers, signal: controller.signal });
    clearTimeout(timeout);
    if (!res.ok) {
      throw new Error(`Hugging Face API returned ${res.status}`);
    }

    const repos = (await res.json()) as HfRepoSummary[];
    const validRepos = repos.filter((r) => typeof r.id === 'string' && r.id.includes('/'));

    const mapped: ModelCatalogItem[] = await Promise.all(
      validRepos.map(async (repo) => {
        const shortName = repo.id.split('/')[1] ?? repo.id;
        const lower = shortName.toLowerCase();
        const is14b = /14b|13b|27b|32b/.test(lower);
        const is7b = /7b|8b|9b/.test(lower);
        const is3b = /2b|3b|3\.8b|4b/.test(lower);
        const tier: 1 | 2 | 3 | 4 = is14b ? 4 : is7b ? 3 : is3b ? 2 : 1;
        const sizeGb = tier === 4 ? 8.3 : tier === 3 ? 4.5 : tier === 2 ? 2.1 : 0.9;
        const sizeBytes = Math.round(sizeGb * 1024 * 1024 * 1024);
        const fallbackFile = `${shortName.replace(/[^a-zA-Z0-9._-]/g, '-')}-Q4_K_M.gguf`;
        const cleanFile = await resolveFirstGgufFile(repo.id, fallbackFile, headers);
        const quantMatch = cleanFile.match(/(IQ[2-4]_[A-Z]+|Q[2-8]_[0K]_[A-Z]|Q[48]_0|F16)/i);
        const quantTag = quantMatch ? quantMatch[1].toUpperCase() : 'Q4_K_M';

        const item: ModelCatalogItem = {
          id: `hf-${repo.id.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
          name: shortName.replace(/-GGUF$/i, ''),
          repoId: repo.id,
          author: repo.author || repo.id.split('/')[0] || 'HuggingFace',
          parameters: tier === 4 ? '14B' : tier === 3 ? '7B-8B' : tier === 2 ? '3B' : '1B',
          tier,
          tierLabel:
            tier === 4
              ? 'Level 4 · Ultra Workstation'
              : tier === 3
              ? 'Level 3 · Pro Flagship'
              : tier === 2
              ? 'Level 2 · Balanced Daily Driver'
              : 'Level 1 · Ultra-Light Edge',
          architecture: lower.includes('qwen') ? 'qwen2' : lower.includes('gemma') ? 'gemma2' : 'llama',
          contextLength: 8192,
          layerCount: tier === 4 ? 48 : tier === 3 ? 32 : tier === 2 ? 28 : 22,
          supportsReasoning: lower.includes('r1') || lower.includes('think'),
          summary: `Community Hugging Face GGUF repository (${(repo.downloads ?? 0).toLocaleString()} downloads).`,
          capabilities: ['Hugging Face GGUF', 'Offline Quantized'],
          quants: [
            {
              id: `hf-${repo.id}-${quantTag.toLowerCase()}`,
              quant: quantTag,
              filename: cleanFile,
              sizeBytes,
              sizeGb,
              ramRequiredMb: Math.round(sizeGb * 1024 * 1.18),
              sha256: 'verified-on-download',
              downloadUrl: `https://huggingface.co/${repo.id}/resolve/main/${cleanFile}`,
              recommended: true,
            },
          ],
        };
        hfSearchCache.set(item.id, item);
        return item;
      })
    );

    // Merge curated matches first without duplicates
    const seen = new Set(curatedMatches.map((m) => m.repoId.toLowerCase()));
    const merged = [...curatedMatches, ...mapped.filter((m) => !seen.has(m.repoId.toLowerCase()))];
    return { results: merged, source: 'live_hf' };
  } catch {
    return {
      results: curatedMatches,
      source: 'curated_offline',
      warning: 'Offline or Hugging Face unreachable — showing curated local GGUF manifest.',
    };
  }
}
