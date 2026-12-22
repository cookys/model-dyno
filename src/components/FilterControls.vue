<script setup lang="ts">
/** The filters themselves. One line on a desk, a stack inside the phone's sheet. */
import { computed, onMounted, ref, watch } from 'vue'
import { useDebounceFn } from '@vueuse/core'
import { ROLES, type Role } from '@/lib/modelIndex'
import { filtersOpen, usePage } from '@/lib/ui'

defineProps<{ stacked?: boolean }>()
const { state, s, patch } = usePage()

const SIZES = [8, 12, 16, 24, 32, 48, 64, 96, 128, 192, 384]
const RATES = [50, 60, 70, 80, 90]
const PLACES = [null, 'local', 'cloud'] as const

const typed = ref(state.value.q)
const send = useDebounceFn(() => { if (typed.value !== state.value.q) void patch({ q: typed.value }, true) }, 120)
watch(() => state.value.q, (q) => { if (q !== typed.value.trim()) typed.value = q })

const field = ref<HTMLInputElement | null>(null)
onMounted(() => { if (filtersOpen.value === 'search') field.value?.focus() })

const more = ref(state.value.open || !!state.value.releasedSince || !!state.value.testedSince)
const roleValue = computed(() => (state.value.roles.length === ROLES.length ? 'all' : state.value.roles[0] ?? ''))
const value = (e: Event) => (e.target as HTMLSelectElement).value
const setRole = (v: string) => patch({ roles: v === 'all' ? [...ROLES] : v ? [v as Role] : [] })
// A size or rate that came in through a link stays selectable.
const withCurrent = (list: number[], now: number | null) => (now && !list.includes(now) ? [...list, now].sort((a, b) => a - b) : list)
</script>

<template>
  <div class="filters" :class="{ stacked }">
    <label class="f search">
      <span class="lab">{{ s.filters.search }}</span>
      <input ref="field" v-model="typed" type="search" class="ctl" :placeholder="s.filters.search" :aria-label="s.filters.search" @input="send" />
    </label>
    <div class="f">
      <span class="lab" aria-hidden="true">{{ s.filters.place }}</span>
      <div class="seg" role="group" :aria-label="s.filters.place">
        <button v-for="p in PLACES" :key="p ?? 'any'" type="button" :aria-pressed="state.place === p" @click="patch({ place: p })">{{ p ? s.place[p] : s.anyPlace }}</button>
      </div>
    </div>
    <label class="f">
      <span class="lab">{{ s.filters.fit }}</span>
      <select class="ctl" :class="{ on: state.fitGb }" :aria-label="s.filters.fit" :value="state.fitGb ?? ''" @change="patch({ fitGb: Number(value($event)) || null })">
        <option value="">{{ s.filters.fitAny }}</option>
        <option v-for="n in withCurrent(SIZES, state.fitGb)" :key="n" :value="n">{{ s.chip.fit(n) }}</option>
      </select>
    </label>
    <label class="f">
      <span class="lab">{{ s.filters.min }}</span>
      <select class="ctl" :class="{ on: state.minPass }" :aria-label="s.filters.min" :value="state.minPass ?? ''" @change="patch({ minPass: Number(value($event)) || null })">
        <option value="">{{ s.filters.minAny }}</option>
        <option v-for="n in withCurrent(RATES, state.minPass)" :key="n" :value="n">{{ s.filters.minOf(n) }}</option>
      </select>
    </label>
    <label class="f">
      <span class="lab">{{ s.filters.role }}</span>
      <select class="ctl" :class="{ on: state.roles.length }" :aria-label="s.filters.role" :value="roleValue" @change="setRole(value($event))">
        <option value="">{{ s.filters.roleAny }}</option>
        <option value="all">{{ s.filters.roleAll }}</option>
        <option v-for="r in ROLES" :key="r" :value="r">{{ s.chip.role(s.roles[r]) }}</option>
      </select>
    </label>
    <button v-if="!stacked" type="button" class="ctl plain" :aria-expanded="more" @click="more = !more">{{ more ? s.filters.less : s.filters.more }}</button>
    <template v-if="stacked || more">
      <label class="f check" :title="s.filters.openHelp">
        <input type="checkbox" :checked="state.open" @change="patch({ open: !state.open })" />{{ s.filters.open }}
      </label>
      <label class="f inline">
        <span class="lab always">{{ s.filters.tested }}</span>
        <input type="month" class="ctl" :value="state.testedSince ?? ''" @change="patch({ testedSince: value($event) || null })" />
      </label>
      <label class="f inline">
        <span class="lab always">{{ s.filters.released }}</span>
        <input type="month" class="ctl" :value="state.releasedSince ?? ''" @change="patch({ releasedSince: value($event) || null })" />
      </label>
    </template>
  </div>
</template>

<style scoped>
@reference '../style.css';
.filters { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.lab { display: none; }
.lab.always { display: inline; color: var(--ink-2); font-size: 13.5px; }
.search { flex: 0 1 270px; }
.search .ctl { width: 100%; }
.inline, .check { display: inline-flex; align-items: center; gap: 8px; }
.check { margin-left: 4px; }
.inline, .check { margin-right: 12px; }
.check input { width: 16px; height: 16px; accent-color: var(--ink); }

.stacked { display: grid; gap: 14px; }
.stacked .lab { display: block; margin-bottom: 5px; color: var(--ink-2); font-size: 13.5px; }
.stacked .f.search { flex: none; }
.stacked .search .lab { display: none; }
.stacked .ctl, .stacked .seg { width: 100%; }
.stacked .inline { display: block; margin: 0; }
.stacked .check { margin: 0; }
@media (width < theme(--breakpoint-phone)), (pointer: coarse) {
  .check { min-height: 44px; font-size: 15px; }
  .check input { width: 20px; height: 20px; }
}
</style>
