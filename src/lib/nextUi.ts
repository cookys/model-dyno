/** Shared page state and setup words for the /next pages. */
import { computed, effectScope, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  fleetMachines, generatedAt, modelRegistry, publicBundleSweCells, publicBundleSweMeta,
  qualificationFeed, runConfigs, taskDomains,
} from './store'
import { useI18n } from './i18n'
import { buildModelIndex, type ModelRow, type Setup } from './modelIndex'
import {
  parseState, pickedFor, pickedText, rowOfPicked, stateToQuery, togglePicked,
  type Lang, type PageState, type Picked,
} from './nextState'
import { STRINGS } from './nextStrings'

export { formatMeasure, formatMonth, formatTick } from './format'

/** The stored language: used when a link does not name one. */
export const { locale } = useI18n()

export const modelIndex = computed(() => buildModelIndex({
  cells: publicBundleSweCells.value,
  meta: publicBundleSweMeta.value,
  registry: modelRegistry.value,
  machines: fleetMachines.value,
  runConfigs: runConfigs.value,
  taskDomains: taskDomains.value,
  qualification: qualificationFeed.value,
  generatedAt: generatedAt.value,
}))

/** The model under the pointer, shared by the chart and the table. */
export const hoveredId = ref<string | null>(null)

/** Phone: the filter sheet, opened from the bottom bar. */
export const filtersOpen = ref(false)

/** The pass-rate scale in the lists starts here: few full runs fall below it. */
export const TABLE_SCALE_FROM = 0.4

/** One page state for the whole app: every row reads it, so it is built once. */
let page: ReturnType<typeof createPage> | null = null
export const usePage = () => (page ??= effectScope(true).run(createPage)!)

function createPage() {
  const route = useRoute()
  const router = useRouter()

  const state = computed(() => parseState(route.query as Record<string, unknown>))
  const lang = computed<Lang>(() => state.value.lang ?? (locale.value === 'zh' ? 'zh' : 'en'))
  const s = computed(() => STRINGS[lang.value])

  /** `quiet` replaces the history entry: for typing, where every letter is not a step back. */
  function patch(change: Partial<PageState>, quiet = false) {
    const query = stateToQuery({ ...state.value, lang: lang.value, ...change })
    return quiet ? router.replace({ query }) : router.push({ query })
  }
  /** Links keep the whole state, so filters and picks survive a change of page. */
  const linkTo = (path: string, change: Partial<PageState> = {}) =>
    ({ path, query: stateToQuery({ ...state.value, lang: lang.value, ...change }) })
  const modelLink = (id: string) => linkTo(`/next/model/${encodeURIComponent(id)}`)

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
    void patch({ sel: togglePicked(state.value.sel, pickOf(row)) })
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
