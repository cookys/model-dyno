/** Names: one model, one id, one spelling. */

const SAME_MODEL: Record<string, string> = {
  'qwen36-27b-nvfp4-unsloth': 'qwen3.6-27b',
  'beam-free': 'beam-1.0',
  'inkling2-mini': 'inkling-2-mini',
  'glimmer-1.5': 'muse-glimmer-1.5',
  'k3.1-pro': 'kimi-k3.1-pro',
  'code-k3': 'kimi-k3',
  'muse-spark-1.3-contributor': 'muse-spark-1.3',
}

/** Splits a feed name into the model and the reasoning effort some feeds bake into it. */
export function modelIdentity(raw: string): { id: string; effort: string | null } {
  let id = raw.trim().toLowerCase().replace(/^(opencode-go|kimi-code|openrouter)\//, '')
  id = id.replace(/^claude-/, '').replace(/^kimi-(code-k\d)/, '$1')
  let effort: string | null = null
  const tail = id.match(/^(.*\d.*)-(low|medium|high|xhigh)$/)
  if (tail) {
    id = tail[1]
    effort = tail[2]
  }
  id = id.replace(/^(opus|sonnet|haiku|fable)-(\d+)-(\d+)$/, '$1-$2.$3')
  return { id: SAME_MODEL[id] ?? id, effort }
}

const WORDS: Record<string, string> = {
  gpt: 'GPT', glm: 'GLM', oss: 'OSS', xs: 'XS', jc: 'JC', deepseek: 'DeepSeek', minimax: 'MiniMax',
  mimo: 'MiMo', longcat: 'LongCat', vibethinker: 'VibeThinker', thinkingcap: 'ThinkingCap', daisyrose: 'DaisyRose',
}
const CLAUDE = new Set(['opus', 'sonnet', 'haiku', 'fable'])
/** Models made from another model's weights: how they are written, and which model that was. */
const MADE_FROM: Record<string, { name: string; base: string }> = {
  'huihui-3.6-27b': { name: 'Huihui Qwen3.6 27B', base: 'qwen3.6-27b' },
  'huihui-3.8-27b': { name: 'Huihui Qwen3.8 27B', base: 'qwen3.8-27b' },
  'jc-3.8-27b': { name: 'JC Qwen3.8 27B', base: 'qwen3.8-27b' },
  'qwopus-3.6-27b': { name: 'Qwopus3.6 27B', base: 'qwen3.6-27b' },
  'thinkingcap-qwen3.6-27b': { name: 'ThinkingCap Qwen3.6 27B', base: 'qwen3.6-27b' },
  'gemma4-coder': { name: 'Gemma 4 12B Coder', base: 'gemma-4-12b' },
}
/** The model whose weights this one was made from; null when the name does not say. */
export const baseOf = (id: string): string | null => MADE_FROM[id]?.base ?? null

/** Spells a model id the way its maker does. Formatting only: no word is added or lost. */
export function modelName(id: string): string {
  if (MADE_FROM[id]) return MADE_FROM[id].name
  const parts = id.split('-').map((w) => {
    if (WORDS[w]) return WORDS[w]
    if (/^[vkmnah]\d/.test(w) || /^\d+(\.\d+)?b$/.test(w) || /^a\d+b$/.test(w) || /^\d+k$/.test(w)) return w.toUpperCase()
    return w.charAt(0).toUpperCase() + w.slice(1)
  })
  if (CLAUDE.has(id.split('-')[0])) parts.unshift('Claude')
  const text = parts.join(' ')
  return text.replace(/^(GPT|GLM) (?=[\dO])/, '$1-')
}
