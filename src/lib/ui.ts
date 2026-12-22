/** Shared page state, and the words for a setup or a role exam. */
import { computed, effectScope, reactive, ref, watch } from 'vue'
import { useMediaQuery } from '@vueuse/core'
import { useRoute, useRouter } from 'vue-router'
import { feed, qualificationFeed } from './store'
import { buildModelIndex, type ModelRow, type RoleStanding, type Setup } from './modelIndex'
import { outcomesOf, type RoleOutcome } from './roles'
import {
  parseState, pickedFor, pickedText, rowOfPicked, stateToQuery, togglePicked,
  type Lang, type PageState, type Picked,
} from './pageState'
import { STRINGS } from './strings'

export { formatMeasure, formatMonth, formatTick } from './format'

/** The language to use when a link does not name one. A browser that blocks storage gets the default. */
const LOCALE_KEY = 'dash.locale'
export const locale = ref<Lang>(storedLocale())
function storedLocale(): Lang {
  try {
    return localStorage.getItem(LOCALE_KEY) === 'zh' ? 'zh' : 'en'
  } catch {
    return 'en'
  }
}
watch(locale, (l) => {
  try {
    localStorage.setItem(LOCALE_KEY, l)
  } catch { /* the address still carries the language */ }
})

export const modelIndex = computed(() => buildModelIndex({
  cells: feed.value?.cells ?? [],
  meta: feed.value?.meta ?? null,
  registry: feed.value?.modelRegistry,
  machines: feed.value?.machines,
  runConfigs: feed.value?.runConfigs,
  taskDomains: feed.value?.taskDomains,
  qualification: qualificationFeed.value,
  generatedAt: feed.value?.generatedAt,
}))

/** The model under the pointer, shared by the chart and the table. */
export const hoveredId = ref<string | null>(null)

/** Phone: the filter sheet, opened from the bottom bar, or for searching from the list. */
export const filtersOpen = ref<boolean | 'search'>(false)

/** What the reader opened or closed on a long page. Kept, so that going back finds the page as it was. */
export const folds = reactive(new Map<string, boolean>())

/** The widths of style.css, for the places where another component is shown, not only another style. */
const under = (name: string) =>
  useMediaQuery(`(width < ${getComputedStyle(document.documentElement).getPropertyValue(`--breakpoint-${name}`)})`)
export const phone = under('phone')
export const narrow = under('narrow')

/** The pass-rate scale in the lists starts here: few full runs fall below it. */
export const TABLE_SCALE_FROM = 0.4

/** One page state for the whole app: every row reads it, so it is built once. */
let page: ReturnType<typeof createPage> | null = null
export const usePage = () => (page ??= effectScope(true).run(createPage)!)

function createPage() {
  const route = useRoute()
  const router = useRouter()

  const state = computed(() => parseState(route.query as Record<string, unknown>))
  const lang = computed<Lang>(() => state.value.lang ?? locale.value)
  const s = computed(() => STRINGS[lang.value])

  /** `quiet` replaces the history entry: for typing and picking, where not every touch is a step back. */
  function patch(change: Partial<PageState>, quiet = false) {
    const query = stateToQuery({ ...state.value, lang: lang.value, ...change })
    return quiet ? router.replace({ query }) : router.push({ query })
  }
  /** Links keep the whole state, so filters and picks survive a change of page. */
  const linkTo = (path: string, change: Partial<PageState> = {}) =>
    ({ path, query: stateToQuery({ ...state.value, lang: lang.value, ...change }) })
  const modelLink = (id: string) => linkTo(`/model/${encodeURIComponent(id)}`)

  const picks = computed(() => state.value.sel.map((p, slot) => {
    const row = p && rowOfPicked(modelIndex.value, p)
    return row ? { slot, picked: p as Picked, row } : null
  }))
  const chosen = computed(() => picks.value.filter((p) => p !== null))
  const slotOfModel = computed(() => new Map([...chosen.value].reverse().map((p) => [p.row.model.id, p.slot])))
  const slotOfPick = computed(() => new Map(chosen.value.map((p) => [pickedText(p.picked), p.slot])))

  const pickOf = (row: Pick<ModelRow, 'model' | 'setup'>) => pickedFor(row.model, row.setup)
  const slotOf = (row: Pick<ModelRow, 'model' | 'setup'>): number | null =>
    slotOfPick.value.get(pickedText(pickOf(row))) ?? null
  const isFull = computed(() => chosen.value.length >= 5)
  function toggle(row: Pick<ModelRow, 'model' | 'setup'>) {
    void patch({ sel: togglePicked(state.value.sel, pickOf(row)) }, true)
  }
  function dropSlot(slot: number) {
    const p = state.value.sel[slot]
    if (p) void patch({ sel: togglePicked(state.value.sel, p) })
  }

  return { route, router, state, lang, s, patch, linkTo, modelLink, picks, chosen, slotOfModel, slotOf, isFull, toggle, dropSlot }
}

export const SLOT_LETTERS = ['A', 'B', 'C', 'D', 'E'] as const

// ---------------------------------------------------------------------------
// Words for a setup
// ---------------------------------------------------------------------------

/** Where a speed was measured: the machine, or the service behind the API. */
export function placeWords(setup: Setup, s: typeof STRINGS['en']): string {
  if (setup.place === 'cloud') return setup.servedBy ? s.servedBy(setup.servedBy) : s.cloudUnknown
  if (!setup.machine) return setup.machineNote === 'viaGateway' ? s.viaGateway : s.machineUnknown
  return setup.machine.replace(/\((\d+) replicas\)/, (_, n: string) => s.replicas(n))
}

/** The same, for a table cell: every RTX PRO 6000 here is a Blackwell, so the word adds nothing. */
export const placeShort = (setup: Setup, s: typeof STRINGS['en']): string =>
  setup.machineNote === 'viaGateway' ? s.machineUnknown : placeWords(setup, s).replace(' Blackwell', '')

/** The machine with what the feed leaves open about it. */
export const placeNoted = (setup: Setup, s: typeof STRINGS['en']): string =>
  setup.machine && setup.machineNote === 'gpuCountUnknown' ? s.noted(placeShort(setup, s), s.gpuCountUnknown) : placeWords(setup, s)

/** What a pass rate rests on: the count, and the exam or why it does not rank. */
export const basisWords = ({ result, standing }: ModelRow, s: typeof STRINGS['en']): string =>
  `${result.passed}/${result.graded}, ${standing === 'ranked' || standing === 'otherExam' ? result.exam.label : s.standing[standing]}`

export function clientWords(setup: Setup, s: typeof STRINGS['en']): string | null {
  if (!setup.client) return null
  return setup.client === 'own' ? `${s.ownClient} v${setup.clientVersion}` : setup.client
}

/**
 * The setup in a few words. `short` names what was run, `main` adds how, `full` also adds
 * what tells it apart from its siblings: only a list of siblings needs that.
 */
export function setupWords(setup: Setup, s: typeof STRINGS['en'], detail: 'short' | 'main' | 'full' = 'short'): string[] {
  const words: Array<string | null> = setup.place === 'cloud'
    ? [setup.effort && s.effort(setup.effort), setup.thinking && !setup.effort ? s.thinking[setup.thinking] ?? null : null, clientWords(setup, s)]
    : [
        setup.quant,
        setup.engine,
        detail !== 'short' && setup.draft && setup.draft !== 'none' ? setup.draft : null,
        setup.thinking && (detail !== 'short' || setup.thinking === 'off') ? s.thinking[setup.thinking] ?? setup.thinking : null,
        setup.effort && s.effort(setup.effort),
      ]
  if (detail === 'full') {
    words.push(...setup.apart)
    if (setup.repeat) words.push(s.repeat(setup.repeat.n, setup.repeat.of))
  }
  return words.filter((w): w is string => !!w)
}

// ---------------------------------------------------------------------------
// Words for a role exam
// ---------------------------------------------------------------------------

/** "low, high", with the client in front when the exams of this role used more than one. */
export function waysWords(o: RoleOutcome, s: typeof STRINGS['en']): string {
  return o.ways.map((w) => (o.nameClient && w.client ? `${w.client} ${s.effortWord(w.effort)}` : s.effortWord(w.effort))).join(s.facts.listComma)
}

/** "passed at low, high; failed at default effort" */
export function standingWords(r: RoleStanding, s: typeof STRINGS['en']): string {
  const parts = outcomesOf(r).map((o) => s.roleAt(o.passed ? s.roleState.passed : s.roleState.failed, waysWords(o, s)))
  return parts.length ? parts.join(s.facts.semicolon) : s.roleState.untested
}
