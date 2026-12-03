import type { QuartzModeDefinition, QuartzModeId } from '../types/quartz';

export const QUARTZ_MODE_ORDER: QuartzModeId[] = [
  'chat',
  'apps',
  'media',
  'code',
  'games',
];

export const QUARTZ_MODES: Record<QuartzModeId, QuartzModeDefinition> = {
  chat: {
    id: 'chat',
    label: 'AI Chat',
    shortLabel: 'Chat',
    surfaceName: 'FORGEX Core',
    tagline: 'Writing, research, clear explanations, and practical planning',
    description:
      'INTELLIGENCE. ENGINEERED TO EXECUTE. Draft essays, compare trade-offs, research with grounded sources, and move from prompt to proof.',
    placeholder: 'Ask anything, @ to mention, / for actions…',
    accentHex: '#00D8FF',
    capabilities: [
      'Essays, summaries & clear explanations',
      'Live grounded web search',
      'Structured plans & comparisons',
    ],
    quickActions: [
      {
        id: 'chat-essay',
        label: 'Write a 300-word essay',
        description: 'Draft a clear, engaging piece on on-device AI in smartphones.',
        prompt:
          'Write a crisp ~300-word essay on how on-device AI is reshaping everyday smartphone privacy and battery life.',
      },
      {
        id: 'chat-explain',
        label: 'Explain a concept clearly',
        description: 'Break down a technical topic in plain, memorable language.',
        prompt:
          'Explain how WebAssembly and edge computing work together for everyday web users, using one clear real-world analogy.',
      },
      {
        id: 'chat-outline',
        label: 'Build a launch outline',
        description: 'Turn an idea into a clear, actionable 4-week plan.',
        prompt:
          'Create a practical 4-week launch checklist for a consumer AI productivity app, covering beta feedback, onboarding, and post-launch support.',
      },
    ],
    systemInstruction:
      'You are FORGEX v1.0 by Threadforge Inc., a fast, articulate everyday AI studio assistant. Answer the user directly in natural, well-structured prose tailored to their exact request—whether writing an essay, drafting an email, summarizing notes, or explaining concepts. Avoid robotic templates or unnecessary boilerplate.',
  },
  apps: {
    id: 'apps',
    label: 'AI Agents',
    shortLabel: 'Agents',
    surfaceName: 'Autonomous Workflows',
    tagline: 'Multi-step agent plans, tool orchestration, UX specs, and resilient pipelines',
    description:
      'Design autonomous workflows, orchestrator-to-executor pipelines, MCP tool integrations, and resilient offline-first app architectures.',
    placeholder: 'Describe an agent workflow, automation, or system spec…',
    accentHex: '#0055FF',
    capabilities: [
      'Multi-step agent & MCP tool flows',
      'App blueprints & state machines',
      'Offline sync & error recovery flows',
    ],
    quickActions: [
      {
        id: 'agents-pipeline',
        label: 'Design an agent workflow',
        description: 'Orchestrate research, validation, and artifact delivery.',
        prompt:
          'Design a 4-step autonomous agent workflow that researches a competitor landscape, validates claims with sources, and compiles an executive brief.',
      },
      {
        id: 'agents-mcp',
        label: 'MCP connector blueprint',
        description: 'Plan a safe local MCP tool bridge with least-privilege permissions.',
        prompt:
          'Outline a secure local MCP server connector architecture with allowlisted folders, schema validation, and explicit approval prompts.',
      },
      {
        id: 'agents-offline-flow',
        label: 'Offline queue pattern',
        description: 'Resilient retry and draft persistence architecture.',
        prompt:
          'Outline a clean offline draft queue and reconnect pattern for an AI studio app that never loses user work on flaky networks.',
      },
    ],
    systemInstruction:
      'You are FORGEX v1.0 in AI Agents mode, a principal autonomous systems and product architect at Threadforge Inc. Deliver crisp multi-step agent architectures, MCP connector specifications, state machines, and practical reliability guidance.',
  },
  media: {
    id: 'media',
    label: 'AI Studio',
    shortLabel: 'Studio',
    surfaceName: 'Visual & Media Lab',
    tagline: 'Storyboards, brand direction, visual specs, and design systems',
    description:
      'Plan visual concepts, shot lists, design token systems, brand guidelines, and structured Media Asset Specs directly from the composer.',
    placeholder: 'Describe a visual concept, storyboard, or design spec…',
    accentHex: '#7B2CBF',
    capabilities: [
      'Structured visual asset specs',
      'Video storyboards & shot lists',
      'Brand systems & launch copy',
    ],
    quickActions: [
      {
        id: 'media-storyboard',
        label: '30s launch storyboard',
        description: '5-beat vertical showcase with pacing and captions.',
        prompt:
          'Create a 5-beat 30-second vertical product video storyboard for FORGEX v1.0 showing smooth transitions between writing, coding, and autonomous workflows.',
      },
      {
        id: 'media-icon-spec',
        label: 'Design system tokens',
        description: 'Obsidian, electric cyan, cobalt, and violet palette tokens.',
        prompt:
          'Specify a cohesive design token sheet for a futuristic dark studio interface using obsidian #0B0D12, electric cyan #00F0FF, cobalt #0055FF, and violet #7B2CBF.',
      },
      {
        id: 'media-art-prompt',
        label: 'Product showcase prompts',
        description: 'Editorial art direction prompts for launch graphics.',
        prompt:
          'Write three high-craft visual direction prompts for launch feature graphics with crisp obsidian contrast and luminous cyan rim lighting.',
      },
    ],
    systemInstruction:
      'You are FORGEX v1.0 in AI Studio mode, a senior creative director and visual producer at Threadforge Inc. Give concrete, ready-to-use creative direction, storyboards, typography/contrast specs, aspect ratios, and copy tailored to the prompt.',
  },
  code: {
    id: 'code',
    label: 'AI Code',
    shortLabel: 'Code',
    surfaceName: 'Engineering Studio',
    tagline: 'Write, debug, refactor, and apply code directly to workspace files',
    description:
      'Full coding-session studio with multi-file context, apply-ready code blocks, unified diffs, and live side-window preview across TypeScript, React, Kotlin, Rust, Python, and SQL.',
    placeholder: 'Ask to write a feature, fix a bug, explain a file, or generate a diff…',
    accentHex: '#00E5FF',
    capabilities: [
      'Apply-ready files & unified diffs',
      'Multi-file workspace context',
      'Debugging, tests & refactors',
    ],
    quickActions: [
      {
        id: 'code-hook',
        label: 'Build a React hook',
        description: 'Create a typed debounced search hook with cleanup.',
        prompt:
          'Write a clean TypeScript React hook in src/hooks/useDebouncedValue.ts with AbortController support and a short usage example.',
      },
      {
        id: 'code-diff',
        label: 'Review & patch active file',
        description: 'Propose a clean diff improving resilience and edge-case handling.',
        prompt:
          'Review my active workspace file and suggest a concrete improvement with a unified diff and an apply-ready updated version.',
      },
      {
        id: 'code-viewmodel',
        label: 'Kotlin Compose ViewModel',
        description: 'Generate a StateFlow ViewModel with explicit loading/error states.',
        prompt:
          'Write a clean Kotlin StateFlow ViewModel in android/ForgeXSessionViewModel.kt handling Idle, Loading, Streaming, and recoverable Error states.',
      },
    ],
    systemInstruction:
      'You are FORGEX v1.0 in AI Code mode, acting as a senior full-stack and mobile engineer at Threadforge Inc. Provide complete, idiomatic, runnable code snippets, unified diffs when requested, and concise explanations of trade-offs. When providing a complete file the user can apply directly, start the code block with a first-line path comment like `// file: src/path/to/file.ts` (or `# file: ...` for Python). Never hardcode API keys or secrets.',
  },
  games: {
    id: 'games',
    label: 'AI Nexus',
    shortLabel: 'Nexus',
    surfaceName: 'Simulations & Systems',
    tagline: 'Interactive prototypes, game loops, simulations, and real-time sandboxes',
    description:
      'Think Beyond. Execute Anything. Prototype interactive 2D/3D simulations, responsive game loops, balance models, and real-time physics sandboxes.',
    placeholder: 'Describe a simulation, interactive mechanic, or real-time system…',
    accentHex: '#38BDF8',
    capabilities: [
      'Interactive prototypes & core loops',
      'Difficulty & system balance curves',
      'Fixed-timestep 60fps engines',
    ],
    quickActions: [
      {
        id: 'nexus-loop',
        label: '60-second arcade loop',
        description: 'Design a tactile one-handed portrait interactive loop.',
        prompt:
          'Design a tight 60-second portrait mobile puzzle game built around hexagonal tile chaining, including scoring, risk-reward combos, and one-thumb controls.',
      },
      {
        id: 'nexus-balance',
        label: '10-stage pacing curve',
        description: 'Structured difficulty and reward progression table.',
        prompt:
          'Build a balanced 10-stage difficulty progression table for a sci-fi strategy simulation with target clear times, resource multipliers, and recovery mechanics.',
      },
      {
        id: 'nexus-gameloop',
        label: 'Fixed-timestep engine',
        description: 'Frame-independent TypeScript simulation loop code.',
        prompt:
          'Write a compact fixed-timestep simulation loop in TypeScript that clamps delta time on tab resume so physics never tunnel.',
      },
    ],
    systemInstruction:
      'You are FORGEX v1.0 in AI Nexus mode, a simulations architect and gameplay engineer at Threadforge Inc. Focus on crisp interactive loops, balanced systems modeling, clear rulesets, and clean frame-safe code.',
  },
};

export function getQuartzMode(modeId: QuartzModeId): QuartzModeDefinition {
  return QUARTZ_MODES[modeId];
}
