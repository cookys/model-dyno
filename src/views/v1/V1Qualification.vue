<script setup lang="ts">
/**
 * V1 Qualification matrix — every seat against every role, at a glance.
 *
 * The feed records administrations; this page is the grid: one row per seat
 * (engine × runner × effort), one column per role, plus a passed count. Colour is
 * never the only signal — each cell also carries 合格 / 不合格 / 未考 and the score.
 */
import { computed, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { useI18n } from '@/lib/i18n'
import { loading, qualificationFeed, qualificationFeedError } from '@/lib/store'
import {
  ROLES,
  buildQualificationMatrix,
  scoreText,
  sortRows,
  type CellState,
  type MatrixRow,
  type MatrixSortBy,
} from '@/lib/qualificationMatrix'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'

const { t } = useI18n()

const feed = computed(() => qualificationFeed.value)

const rows = computed<MatrixRow[]>(() => {
  const f = feed.value
  if (!f) return []
  return buildQualificationMatrix(f.defaults, f.strikes)
})

const sortBy = ref<MatrixSortBy>('passed')
const roleFilter = ref<string>('')
const hideFewTested = ref(false)

const visibleRows = computed<MatrixRow[]>(() => {
  let list = rows.value
  if (roleFilter.value) {
    list = list.filter((r) => r.cells[roleFilter.value as (typeof ROLES)[number]]?.entry != null)
  }
  if (hideFewTested.value) {
    list = list.filter((r) => r.tested >= 2)
  }
  return sortRows(list, sortBy.value)
})

function stateLabel(state: CellState): string {
  if (state === 'qualified') return t('qualification.state.qualified')
  if (state === 'failed') return t('qualification.state.failed')
  return t('qualification.state.untested')
}

function cellClass(state: CellState): string {
  if (state === 'qualified') return 'bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 border-emerald-500/30'
  if (state === 'failed') return 'bg-rose-500/10 text-rose-800 dark:text-rose-300 border-rose-500/30'
  return 'bg-muted/40 text-muted-foreground border-border/50'
}

function cellTitle(row: MatrixRow, role: string): string {
  const cell = row.cells[role as (typeof ROLES)[number]]
  const parts: string[] = [t('qualification.cell.title').replace('{role}', role).replace('{state}', stateLabel(cell.state))]
  if (cell.entry) {
    const a = cell.entry.administration
    if (a.date) parts.push(`${t('qualification.cell.date')}: ${a.date}`)
    if (a.corpus_version) parts.push(`${t('qualification.cell.corpus')}: ${a.corpus_version}`)
    if (a.runner_version) parts.push(`${t('qualification.cell.runner')}: ${a.runner_version}`)
    if (cell.attempts > 1) parts.push(t('qualification.cell.attempts').replace('{n}', String(cell.attempts)))
  }
  // item 5: a legacy record or a strike keeps the verdict colour but is never
  // presented as a plain pass — say it in the tooltip and mark the cell.
  // A strike names an EXACT role, so only that role's cell says so.
  if (cell.entry?.feed.legacy) parts.push(t('qualification.cell.legacy'))
  if (cell.entry && row.struckRoles.includes(role as (typeof ROLES)[number])) {
    parts.push(t('qualification.cell.struck'))
  }
  // the feed carries no expiry date — say so rather than stay silent
  parts.push(t('qualification.cell.noExpiry'))
  return parts.join('\n')
}

/** Item 5 marker for one cell: legacy wins when both apply; a strike marks only its
 * own role. null when the cell is a plain pass — colour then carries the whole story. */
function cellMark(row: MatrixRow, role: (typeof ROLES)[number]): { text: string; title: string } | null {
  const cell = row.cells[role]
  if (cell.state !== 'qualified' || !cell.entry) return null
  if (cell.entry.feed.legacy) return { text: '舊', title: t('qualification.cell.legacy') }
  if (row.struckRoles.includes(role)) return { text: '違', title: t('qualification.cell.struck') }
  return null
}

/** Item 3: the passed column says how many roles were TAKEN as well as how many
 * passed, so 1/6 with one role taken is not read as five failures. */
function passedTitle(row: MatrixRow): string {
  return t('qualification.passedTitle')
    .replace('{tested}', String(row.tested))
    .replace('{total}', String(ROLES.length))
    .replace('{passed}', String(row.passed))
}

function effortLabel(row: MatrixRow): string {
  return row.effort ?? t('qualification.effortDefault')
}

function cellScoreText(row: MatrixRow, role: string): string {
  const cell = row.cells[role as (typeof ROLES)[number]]
  return cell.entry ? scoreText(cell.entry) : ''
}
</script>

<template>
  <div class="space-y-6">
    <Card class="border-border bg-card shadow-lg">
      <CardHeader>
        <CardTitle class="text-lg font-semibold tracking-tight text-foreground flex items-center gap-2">
          <span class="w-1.5 h-4.5 bg-primary rounded-full"></span>
          {{ t('qualification.title') }}
        </CardTitle>
        <p class="text-sm text-muted-foreground">{{ t('qualification.subtitle') }}</p>
        <p class="text-xs text-muted-foreground">{{ t('qualification.caveat') }}</p>
      </CardHeader>
      <CardContent class="space-y-4">
        <p v-if="loading" class="text-sm text-muted-foreground">{{ t('state.rendering') }}</p>

        <template v-else-if="!feed">
          <p class="text-sm text-muted-foreground">{{ t('qualification.notPublished') }}</p>
          <p v-if="qualificationFeedError" class="text-xs text-destructive">{{ qualificationFeedError }}</p>
        </template>

        <template v-else>
          <!-- Sort + filter controls -->
          <div class="flex flex-wrap items-center gap-2">
            <span class="text-[11px] text-muted-foreground font-semibold">{{ t('qualification.sort.passed') }}</span>
            <button
              v-for="opt in (['passed', ...ROLES] as const)"
              :key="opt"
              type="button"
              class="rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors"
              :class="sortBy === opt
                ? 'border-brand bg-brand/10 text-brand'
                : 'border-border text-muted-foreground hover:text-foreground'"
              @click="sortBy = opt"
            >{{ opt === 'passed' ? t('qualification.col.passed') : opt }}</button>
          </div>

          <div class="flex flex-wrap items-center gap-3">
            <label class="flex items-center gap-1.5 text-[11px] text-muted-foreground">
              <span class="font-semibold">{{ t('qualification.filter.role') }}</span>
              <select
                v-model="roleFilter"
                class="h-7 rounded-md border border-input bg-background text-[11px] px-2"
              >
                <option value="">{{ t('qualification.filter.all') }}</option>
                <option v-for="role in ROLES" :key="role" :value="role">{{ role }}</option>
              </select>
            </label>
            <label class="flex items-center gap-1.5 text-[11px] text-muted-foreground cursor-pointer">
              <input v-model="hideFewTested" type="checkbox" class="h-3.5 w-3.5" />
              {{ t('qualification.checkbox.few') }}
            </label>
          </div>

          <div class="overflow-x-auto rounded-md border border-border">
            <table role="table" class="w-full text-xs min-w-[720px]">
              <thead class="bg-muted/40 text-muted-foreground">
                <tr>
                  <th class="text-left px-2 py-1.5 sticky left-0 bg-muted/40 min-w-[180px] z-10">
                    {{ t('qualification.col.seat') }}
                  </th>
                  <th v-for="role in ROLES" :key="role" class="text-center px-2 py-1.5 min-w-[92px]">
                    {{ role }}
                  </th>
                  <th class="text-center px-2 py-1.5 min-w-[64px]">{{ t('qualification.col.passed') }}</th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="row in visibleRows"
                  :key="`${row.engine}|${row.runner}|${row.effort ?? ''}`"
                  class="border-t border-border align-top"
                >
                  <td class="px-2 py-1.5 sticky left-0 bg-card z-10 min-w-[180px]">
                    <div class="font-medium text-foreground">{{ row.engine }}</div>
                    <div class="text-[10px] text-muted-foreground font-mono">{{ row.runner }} · {{ effortLabel(row) }}</div>
                  </td>
                  <td
                    v-for="role in ROLES"
                    :key="role"
                    class="px-2 py-1.5 text-center"
                    :title="cellTitle(row, role)"
                  >
                    <span
                      class="relative inline-flex flex-col items-center gap-0.5 rounded border px-1.5 py-1 w-full"
                      :class="cellClass(row.cells[role].state)"
                    >
                      <span class="font-semibold leading-none">{{ stateLabel(row.cells[role].state) }}</span>
                      <span v-if="cellScoreText(row, role)" class="text-[10px] font-mono leading-none">
                        {{ cellScoreText(row, role) }}
                      </span>
                      <!-- item 5: legacy / strike marker on a qualified cell — colour stays,
                           the mark says this pass is not a plain one -->
                      <span
                        v-if="cellMark(row, role)"
                        class="absolute -top-1 -right-1 inline-flex h-3 w-3 items-center justify-center rounded-full border border-amber-500/50 bg-amber-500/15 text-[8px] leading-none text-amber-700 dark:text-amber-400"
                        :title="cellMark(row, role)!.title"
                      >{{ cellMark(row, role)!.text }}</span>
                    </span>
                  </td>
                  <td class="px-2 py-1.5 text-center font-mono font-semibold" :title="passedTitle(row)">
                    {{ row.passed }}/{{ ROLES.length }}
                  </td>
                </tr>
                <tr v-if="!visibleRows.length">
                  <td :colspan="ROLES.length + 2" class="px-2 py-6 text-center text-muted-foreground">
                    {{ t('qualification.empty') }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <p class="text-xs text-muted-foreground">
            <RouterLink to="/v1/licences" class="text-brand hover:underline">
              {{ t('qualification.crosslink.licences') }}
            </RouterLink>
          </p>
        </template>
      </CardContent>
    </Card>
  </div>
</template>