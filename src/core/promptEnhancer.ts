import type { MediaAspectRatio, MediaOutputKind } from '../types/quartz';

export interface PromptOptimizationResult {
  originalPrompt: string;
  enhancedPrompt: string;
  wasExpanded: boolean;
  styleTokens: string[];
}

const ALREADY_DETAILED_PATTERN =
  /\b(85mm|50mm|35mm|f\/1\.|f\/2\.|bokeh|cinematic lighting|golden hour|volumetric|photorealistic|hyper-detailed|depth of field|studio lighting|chiaroscuro|ray tracing|editorial photography)\b/i;

function stripLeadingCommand(raw: string): string {
  return raw
    .replace(
      /^(please\s+)?(create|generate|make|draw|render|paint|illustrate|design|produce|show me|give me)\s+(a|an)?\s*(realistic|photorealistic|cinematic|high[- ]res(?:olution)?)?\s*(image|photo|photograph|picture|pic|illustration|artwork|portrait|video|clip|animation)\s*(of\s+)?/i,
      ''
    )
    .replace(/\b(16:9|9:16|1:1|4:3)\b/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function aspectCompositionHint(aspectRatio: MediaAspectRatio): string {
  switch (aspectRatio) {
    case '9:16':
      return 'vertical 9:16 full-frame editorial composition';
    case '1:1':
      return 'balanced 1:1 square studio composition';
    case '4:3':
      return 'classic 4:3 medium-format framing';
    default:
      return 'cinematic 16:9 widescreen framing';
  }
}

export function buildDeterministicEnhancedPrompt(
  rawPrompt: string,
  outputKind: MediaOutputKind,
  aspectRatio: MediaAspectRatio
): PromptOptimizationResult {
  const trimmed = rawPrompt.trim();
  const wordCount = trimmed.split(/\s+/).filter(Boolean).length;

  // Preserve detailed user prompts as-is while still passing clean metadata
  if (wordCount > 18 && ALREADY_DETAILED_PATTERN.test(trimmed)) {
    return {
      originalPrompt: trimmed,
      enhancedPrompt: trimmed,
      wasExpanded: false,
      styleTokens: ['user-specified-detail'],
    };
  }

  const lower = trimmed.toLowerCase();
  const subject = stripLeadingCommand(trimmed) || trimmed;
  const framing = aspectCompositionHint(aspectRatio);
  const motionClause =
    outputKind === 'video'
      ? ', smooth 30fps stabilized dolly camera movement, subtle atmospheric motion'
      : '';

  // Portrait / human subject enrichment
  if (/\b(girl|woman|man|boy|person|portrait|model|face|child|lady|gentleman|athlete|musician)\b/.test(lower)) {
    const wantsRealistic = /\b(realistic|photo|photograph|candid|real|lifelike)\b/.test(lower);
    const tokens = wantsRealistic
      ? ['85mm lens f/1.8', 'golden-hour natural lighting', 'soft bokeh', 'authentic skin texture', 'cinematic photography']
      : ['editorial portrait lighting', 'shallow depth of field', 'expressive facial anatomy', 'warm rim light'];
    const enhanced = wantsRealistic
      ? `A high-resolution, photorealistic candid portrait of ${subject}, natural outdoor golden-hour lighting, 85mm lens with soft shallow bokeh, authentic skin texture and natural hair detail, ${framing}, cinematic photography${motionClause}`
      : `A finely crafted editorial portrait of ${subject}, sculpted natural key and rim lighting, expressive anatomical detail, subtle background depth, ${framing}${motionClause}`;
    return {
      originalPrompt: trimmed,
      enhancedPrompt: enhanced,
      wasExpanded: true,
      styleTokens: tokens,
    };
  }

  // Wildlife / animal subject enrichment
  if (/\b(lion|tiger|wolf|fox|eagle|horse|bear|cat|dog|dragon|bird|deer|panther|whale|shark)\b/.test(lower)) {
    const tokens = ['telephoto 200mm', 'dramatic golden rim light', 'anatomical fidelity', 'rich natural habitat'];
    return {
      originalPrompt: trimmed,
      enhancedPrompt: `A dramatic, high-detail wildlife capture of ${subject} in its natural environment, telephoto 200mm lens compression, golden-hour directional rim lighting, crisp fur and eye detail, layered atmospheric depth, ${framing}${motionClause}`,
      wasExpanded: true,
      styleTokens: tokens,
    };
  }

  // Architecture / cityscape / cyberpunk / vehicle enrichment
  if (/\b(city|street|cyberpunk|neon|building|architecture|car|spaceship|robot|mech|interior|room|tokyo)\b/.test(lower)) {
    const tokens = ['24mm wide-angle', 'volumetric atmospheric lighting', 'reflective wet textures', 'crisp architectural lines'];
    return {
      originalPrompt: trimmed,
      enhancedPrompt: `An ultra-crisp, atmospheric scene of ${subject}, 24mm architectural perspective, volumetric light rays, realistic surface reflections and micro-textures, balanced deep-shadow contrast, ${framing}${motionClause}`,
      wasExpanded: true,
      styleTokens: tokens,
    };
  }

  // General single-line prompt enrichment
  const tokens = ['cinematic lighting', 'natural color grading', 'sharp focal subject', 'layered depth'];
  return {
    originalPrompt: trimmed,
    enhancedPrompt: `A high-resolution, richly detailed visual render of ${subject}, natural cinematic lighting, accurate subject geometry and textures, balanced foreground-to-background depth, ${framing}${motionClause}`,
    wasExpanded: true,
    styleTokens: tokens,
  };
}
