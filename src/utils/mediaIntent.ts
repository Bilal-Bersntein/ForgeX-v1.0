import type {
  MediaAspectRatio,
  MediaGenerationSettings,
  MediaModelProfileId,
  MediaOutputKind,
  QuartzModeId,
} from '../types/quartz';

export interface MediaIntentDetection {
  isMediaRequest: boolean;
  outputKind: MediaOutputKind;
  normalizedPrompt: string;
  aspectRatio: MediaAspectRatio;
  durationSec: number;
  seed?: number;
  steps?: number;
  requestedProfileId?: MediaModelProfileId;
  matchedReason?: string;
}

const EXPLICIT_IMAGE_SLASH = /^\/(image|img|imagine|draw|render)\b\s*/i;
const EXPLICIT_VIDEO_SLASH = /^\/(video|motion|animate|clip|reel)\b\s*/i;

// Strong negative guards so engineering, coding, explanation, or essay prompts never false-trigger
const NON_MEDIA_CODE_OR_EXPLAIN_GUARD =
  /\b(function|component|class|script|code|typescript|javascript|python|rust|kotlin|sql|html|css|svg\s+code|react|api|endpoint|endpoint|regex|algorithm|library|ffmpeg|codec|h\.?264|h\.?265|hevc|av1|compression|resize|upload|crop|parser|benchmark|essay|article|blog\s+post|summarize|summary|explain|what\s+is|what\s+are|how\s+does|how\s+do|why\s+does|compare|difference\s+between|tutorial|documentation|guide|list\s+of|history\s+of)\b/i;

const CREATE_VERB_PATTERN =
  /\b(create|generate|make|draw|render|paint|illustrate|design|produce|visualize|craft|sketch|shoot|animate|film|show\s+me|give\s+me|build\s+me)\b/i;

const IMAGE_NOUN_PATTERN =
  /\b(image|picture|pic|photo|photograph|illustration|artwork|art\s+piece|poster|banner|wallpaper|portrait|landscape\s+scene|concept\s+art|thumbnail|cover\s+art|avatar|sticker|mascot|painting|drawing|sketch|visual|scene|shot)\b/i;

const VIDEO_NOUN_PATTERN =
  /\b(video|clip|animation|animated\s+scene|motion\s+graphic|motion\s+clip|reel|short\s+film|cinematic\s+shot|cinematic\s+video|timelapse|time-lapse|looping\s+video|footage|movie\s+scene|promo\s+video)\b/i;

function extractAspectRatio(
  prompt: string,
  fallback: MediaAspectRatio
): MediaAspectRatio {
  const ratioMatch = prompt.match(/\b(16:9|9:16|1:1|4:3)\b/);
  if (ratioMatch) {
    return ratioMatch[1] as MediaAspectRatio;
  }
  const flagMatch = prompt.match(/(?:--ar|--aspect|--ratio)\s+(16:9|9:16|1:1|4:3)\b/i);
  if (flagMatch) {
    return flagMatch[1] as MediaAspectRatio;
  }
  if (/\b(vertical|portrait|tiktok|reels?|shorts?|mobile\s+wallpaper|9\s*by\s*16)\b/i.test(prompt)) {
    return '9:16';
  }
  if (/\b(square|instagram\s+post|album\s+cover|1\s*by\s*1)\b/i.test(prompt)) {
    return '1:1';
  }
  if (/\b(widescreen|wide\s+shot|banner|youtube\s+thumbnail|cinematic|16\s*by\s*9)\b/i.test(prompt)) {
    return '16:9';
  }
  if (/\b(4\s*by\s*3|classic\s+editorial)\b/i.test(prompt)) {
    return '4:3';
  }
  return fallback;
}

function extractDurationSec(prompt: string, fallback: number): number {
  const match = prompt.match(/\b(\d{1,2})\s*(?:s|sec|secs|second|seconds)\b/i);
  if (match) {
    const parsed = Number(match[1]);
    if (Number.isFinite(parsed)) {
      return Math.max(3, Math.min(10, Math.round(parsed)));
    }
  }
  return Math.max(3, Math.min(10, fallback));
}

function extractSeed(prompt: string): number | undefined {
  const match = prompt.match(/(?:--seed|\bseed)\s*[=:]?\s*(\d{1,9})\b/i);
  if (match) {
    const parsed = Number(match[1]);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return undefined;
}

function extractSteps(prompt: string): number | undefined {
  const match = prompt.match(/(?:--steps|\bsteps)\s*[=:]?\s*(\d{1,2})\b/i);
  if (match) {
    const parsed = Number(match[1]);
    if (Number.isFinite(parsed) && parsed >= 4 && parsed <= 50) return parsed;
  }
  return undefined;
}

function extractProfileHint(prompt: string): MediaModelProfileId | undefined {
  if (/\bhunyuan\b/i.test(prompt)) return 'hunyuan-image-3.0-distil';
  if (/\bflux\.?2?\s*\[?klein\]?|\bklein\b/i.test(prompt)) return 'flux-2-klein-4b';
  if (/\bflux\.?2?\s*\[?dev\]?|\bflux\s+dev\b/i.test(prompt)) return 'flux-2-dev';
  if (/\bqwen[- ]?image\b/i.test(prompt)) return 'qwen-image-2.1';
  if (/\bforgex[- ]?motion\b/i.test(prompt)) return 'forgex-motion-v1';
  return undefined;
}

function stripControlFlags(raw: string): string {
  return raw
    .replace(EXPLICIT_IMAGE_SLASH, '')
    .replace(EXPLICIT_VIDEO_SLASH, '')
    .replace(/(?:--ar|--aspect|--ratio)\s+(?:16:9|9:16|1:1|4:3)\b/gi, '')
    .replace(/(?:--seed)\s*[=:]?\s*\d+\b/gi, '')
    .replace(/(?:--steps)\s*[=:]?\s*\d+\b/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function detectMediaIntent(
  rawPrompt: string,
  activeMode: QuartzModeId,
  defaults?: Partial<MediaGenerationSettings>
): MediaIntentDetection {
  const trimmed = rawPrompt.trim();
  const fallbackAspect: MediaAspectRatio = defaults?.aspectRatio ?? '16:9';
  const fallbackDuration = defaults?.durationSec ?? 5;
  const fallbackKind: MediaOutputKind = defaults?.outputKind ?? 'image';

  const baseResult: MediaIntentDetection = {
    isMediaRequest: false,
    outputKind: fallbackKind,
    normalizedPrompt: trimmed,
    aspectRatio: extractAspectRatio(trimmed, fallbackAspect),
    durationSec: extractDurationSec(trimmed, fallbackDuration),
    seed: extractSeed(trimmed),
    steps: extractSteps(trimmed),
    requestedProfileId: extractProfileHint(trimmed),
  };

  if (!trimmed) return baseResult;

  // 1. Explicit slash commands always trigger media pipeline
  if (EXPLICIT_VIDEO_SLASH.test(trimmed)) {
    const cleaned = stripControlFlags(trimmed);
    return {
      ...baseResult,
      isMediaRequest: cleaned.length > 0,
      outputKind: 'video',
      normalizedPrompt: cleaned || trimmed,
      requestedProfileId: baseResult.requestedProfileId ?? 'forgex-motion-v1',
      matchedReason: 'slash_video',
    };
  }

  if (EXPLICIT_IMAGE_SLASH.test(trimmed)) {
    const cleaned = stripControlFlags(trimmed);
    return {
      ...baseResult,
      isMediaRequest: cleaned.length > 0,
      outputKind: 'image',
      normalizedPrompt: cleaned || trimmed,
      matchedReason: 'slash_image',
    };
  }

  // 2. Never hijack coding, essay, or conceptual explanation questions outside Media mode
  const hasCodeOrExplainGuard = NON_MEDIA_CODE_OR_EXPLAIN_GUARD.test(trimmed);

  // 3. AI Studio / Media mode routes direct visual prompts automatically unless asking a conceptual/coding question
  if (activeMode === 'media') {
    if (hasCodeOrExplainGuard && !CREATE_VERB_PATTERN.test(trimmed)) {
      return baseResult;
    }
    const wantsVideo =
      VIDEO_NOUN_PATTERN.test(trimmed) ||
      /\banimate\b/i.test(trimmed) ||
      fallbackKind === 'video';
    return {
      ...baseResult,
      isMediaRequest: true,
      outputKind: wantsVideo ? 'video' : 'image',
      normalizedPrompt: stripControlFlags(trimmed) || trimmed,
      requestedProfileId:
        baseResult.requestedProfileId ??
        (wantsVideo ? 'forgex-motion-v1' : defaults?.profileId),
      matchedReason: 'media_studio_mode',
    };
  }

  // 4. In Chat / Apps / Games / Code: check for explicit media creation intent without false positives
  if (hasCodeOrExplainGuard) {
    return baseResult;
  }

  const hasVerb = CREATE_VERB_PATTERN.test(trimmed);
  const hasVideoNoun = VIDEO_NOUN_PATTERN.test(trimmed);
  const hasImageNoun = IMAGE_NOUN_PATTERN.test(trimmed);

  if (hasVerb && hasVideoNoun) {
    return {
      ...baseResult,
      isMediaRequest: true,
      outputKind: 'video',
      normalizedPrompt: stripControlFlags(trimmed) || trimmed,
      requestedProfileId: baseResult.requestedProfileId ?? 'forgex-motion-v1',
      matchedReason: 'chat_video_intent',
    };
  }

  if (hasVerb && hasImageNoun) {
    return {
      ...baseResult,
      isMediaRequest: true,
      outputKind: 'image',
      normalizedPrompt: stripControlFlags(trimmed) || trimmed,
      matchedReason: 'chat_image_intent',
    };
  }

  // Catch direct shorthand like "a cinematic photo of a lion 16:9" or "animate a neon cyberpunk street"
  if (/^\s*(animate|draw|paint|sketch|render|illustrate)\s+\S+/i.test(trimmed)) {
    const isAnim = /^\s*animate\b/i.test(trimmed) || hasVideoNoun;
    return {
      ...baseResult,
      isMediaRequest: true,
      outputKind: isAnim ? 'video' : 'image',
      normalizedPrompt: stripControlFlags(trimmed) || trimmed,
      requestedProfileId:
        baseResult.requestedProfileId ?? (isAnim ? 'forgex-motion-v1' : undefined),
      matchedReason: isAnim ? 'chat_animate_verb' : 'chat_draw_verb',
    };
  }

  // Catch explicit ratio + visual noun without needing a leading verb (e.g., "lion on savanna wallpaper 16:9")
  if (/\b(16:9|9:16|1:1|4:3)\b/.test(trimmed) && (hasImageNoun || hasVideoNoun)) {
    const isVid = hasVideoNoun;
    return {
      ...baseResult,
      isMediaRequest: true,
      outputKind: isVid ? 'video' : 'image',
      normalizedPrompt: stripControlFlags(trimmed) || trimmed,
      requestedProfileId:
        baseResult.requestedProfileId ?? (isVid ? 'forgex-motion-v1' : undefined),
      matchedReason: 'chat_ratio_media_noun',
    };
  }

  return baseResult;
}
