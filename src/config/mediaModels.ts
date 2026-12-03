import type {
  MediaAspectRatio,
  MediaGenerationSettings,
  MediaModelProfile,
  MediaModelProfileId,
  MediaRuntimeId,
} from '../types/quartz';

export const MEDIA_MODEL_PROFILES: MediaModelProfile[] = [
  {
    id: 'qwen-image-2.1',
    label: 'Qwen-Image 2.1',
    tier: 'local_12_16gb',
    tierLabel: 'Default Local · 12–16 GB VRAM / C++',
    quantization: 'GGUF Q4_K_M / FP8',
    supportedRuntimes: ['sd_server', 'onnx', 'tensorrt', 'cloud_mesh', 'scene_synth'],
    supportsVideo: false,
    defaultSteps: 24,
    defaultCfgScale: 6.5,
    summary:
      'High-fidelity prompt adherence & crisp typography via stable-diffusion.cpp / sd-server, ONNX, or TensorRT.',
  },
  {
    id: 'flux-2-klein-4b',
    label: 'FLUX.2 [klein] 4B',
    tier: 'local_12_16gb',
    tierLabel: 'Fast Local · 12–16 GB VRAM / C++',
    quantization: 'Q4_K_M / FP8 Distilled',
    supportedRuntimes: ['sd_server', 'onnx', 'tensorrt', 'cloud_mesh', 'scene_synth'],
    supportsVideo: false,
    defaultSteps: 12,
    defaultCfgScale: 3.5,
    summary:
      'Ultra-fast 4B distilled diffusion profile tuned for rapid interactive image synthesis on mid-range GPUs.',
  },
  {
    id: 'flux-2-dev',
    label: 'FLUX.2 [dev]',
    tier: 'workstation_24_48gb',
    tierLabel: 'Workstation · 24–48+ GB VRAM',
    quantization: 'BF16 / FP8',
    supportedRuntimes: ['cloud_mesh', 'sd_server', 'tensorrt', 'scene_synth'],
    supportsVideo: false,
    defaultSteps: 28,
    defaultCfgScale: 4.0,
    summary:
      'Flagship photorealistic & cinematic lighting engine for high-VRAM workstations and Cloud Mesh.',
  },
  {
    id: 'hunyuan-image-3.0-distil',
    label: 'HunyuanImage-3.0-Instruct-Distil',
    tier: 'workstation_24_48gb',
    tierLabel: 'Workstation · 24–48+ GB VRAM',
    quantization: 'FP8 / BF16 Instruct',
    supportedRuntimes: ['cloud_mesh', 'tensorrt', 'onnx', 'scene_synth'],
    supportsVideo: false,
    defaultSteps: 20,
    defaultCfgScale: 5.5,
    summary:
      'Instruction-tuned visual synthesis for complex multi-subject compositions, posters, and editorial art.',
  },
  {
    id: 'forgex-motion-v1',
    label: 'FORGEX Motion v1 (Image + Video)',
    tier: 'workstation_24_48gb',
    tierLabel: 'Hybrid Motion · Image & 30fps Video',
    quantization: 'Multi-Tier / WebM Export',
    supportedRuntimes: ['cloud_mesh', 'sd_server', 'tensorrt', 'scene_synth'],
    supportsVideo: true,
    defaultSteps: 24,
    defaultCfgScale: 6.0,
    summary:
      'End-to-end image & cinematic motion video synthesizer supporting 16:9, 1:1, and 9:16 with PNG + WebM export.',
  },
];

export const MEDIA_RUNTIME_OPTIONS: Array<{
  id: MediaRuntimeId;
  label: string;
  shortLabel: string;
  description: string;
}> = [
  {
    id: 'auto',
    label: 'Auto Failover (Cloud Mesh → Local GPU → Neural Scene)',
    shortLabel: 'Auto',
    description:
      'Tries Cloud Mesh, then Local sd-server / TensorRT / ONNX, then FORGEX Neural Scene & Motion Synthesizer.',
  },
  {
    id: 'cloud_mesh',
    label: 'Cloud Mesh Gateway',
    shortLabel: 'Cloud Mesh',
    description: 'Remote Forgecore / Cloud Mesh GPU cluster (CLOUD_MESH_MEDIA_URL).',
  },
  {
    id: 'sd_server',
    label: 'Local sd-server (stable-diffusion.cpp)',
    shortLabel: 'sd-server C++',
    description: 'Local C++ GGUF / safetensors diffusion server (SD_SERVER_URL).',
  },
  {
    id: 'onnx',
    label: 'Local ONNX Runtime',
    shortLabel: 'ONNX',
    description: 'Cross-platform ONNX DirectML / CUDA / CoreML inference endpoint (ONNX_MEDIA_URL).',
  },
  {
    id: 'tensorrt',
    label: 'Local TensorRT Engine',
    shortLabel: 'TensorRT',
    description: 'NVIDIA TensorRT FP8/FP16 workstation accelerator (TENSORRT_MEDIA_URL).',
  },
  {
    id: 'scene_synth',
    label: 'FORGEX Neural Scene & Motion (Hosted)',
    shortLabel: 'Neural Scene',
    description:
      'Zero-GPU hosted multi-layer vector scene & 30fps Canvas Motion synthesis with PNG + WebM export.',
  },
];

export const MEDIA_ASPECT_DIMENSIONS: Record<
  MediaAspectRatio,
  { width: number; height: number; label: string }
> = {
  '16:9': { width: 1280, height: 720, label: '16:9 Widescreen' },
  '1:1': { width: 1024, height: 1024, label: '1:1 Square' },
  '9:16': { width: 720, height: 1280, label: '9:16 Vertical' },
  '4:3': { width: 1152, height: 864, label: '4:3 Editorial' },
};

export const DEFAULT_MEDIA_SETTINGS: MediaGenerationSettings = {
  profileId: 'qwen-image-2.1',
  runtime: 'auto',
  outputKind: 'image',
  aspectRatio: '16:9',
  steps: 24,
  cfgScale: 6.5,
  seed: 0,
  durationSec: 5,
  strictRuntime: false,
};

export function findMediaModelProfile(profileId?: string): MediaModelProfile {
  return (
    MEDIA_MODEL_PROFILES.find((profile) => profile.id === profileId) ??
    MEDIA_MODEL_PROFILES[0]
  );
}

export function getDimensionsForAspectRatio(aspectRatio: MediaAspectRatio): {
  width: number;
  height: number;
} {
  const entry = MEDIA_ASPECT_DIMENSIONS[aspectRatio] ?? MEDIA_ASPECT_DIMENSIONS['16:9'];
  return { width: entry.width, height: entry.height };
}

export function sanitizeMediaProfileId(value: unknown): MediaModelProfileId {
  if (
    value === 'qwen-image-2.1' ||
    value === 'flux-2-klein-4b' ||
    value === 'flux-2-dev' ||
    value === 'hunyuan-image-3.0-distil' ||
    value === 'forgex-motion-v1'
  ) {
    return value;
  }
  return 'qwen-image-2.1';
}

export function sanitizeMediaRuntimeId(value: unknown): MediaRuntimeId {
  if (
    value === 'auto' ||
    value === 'cloud_mesh' ||
    value === 'sd_server' ||
    value === 'onnx' ||
    value === 'tensorrt' ||
    value === 'scene_synth'
  ) {
    return value;
  }
  return 'auto';
}
