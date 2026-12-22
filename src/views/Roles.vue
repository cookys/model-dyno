<script setup lang="ts">
/** Every model that took a role exam, by the six roles. A pass always names its setting. */
import { computed, ref, watchEffect } from 'vue'
import { RouterLink } from 'vue-router'
import { ChevronDown } from 'lucide-vue-next'
import RoleCell from '@/components/RoleCell.vue'
import RoleExams from '@/components/RoleExams.vue'
import RoleMarks from '@/components/RoleMarks.vue'
import { ROLES, type Role } from '@/lib/modelIndex'
import { hasPass } from '@/lib/roles'
import { modelIndex, narrow, phone, usePage } from '@/lib/ui'

const { state, s, patch, linkTo, modelLink } = usePage()
const toMethod = computed(() => { const link = linkTo('/method'); return { ...link, query: { ...link.query, at: 'role-exams' } } })
const t = computed(() => s.value.rolesPage)

const all = computed(() => modelIndex.value.roleRows)
const rows = computed(() => {
  const words = state.value.q.toLowerCase().split(/\s+/).filter(Boolean)
  return all.value
    .filter((r) => words.every((w) => `${r.id} ${r.name} ${r.model?.maker ?? ''}`.toLowerCase().includes(w)))
    .filter((r) => state.value.roles.every((role) => r.roles.some((x) => x.role === role && hasPass(x.state))))
})
const absent = computed(() => modelIndex.value.models.filter((m) => m.roles.every((r) => r.state === 'untested')))
const showAbsent = ref(false)

const toggle = (id: string) => patch({ openRow: state.value.openRow === id ? null : id }, true)
const setRole = (v: string) => patch({ roles: v === 'all' ? [...ROLES] : v ? [v as Role] : [] })
const roleValue = computed(() => (state.value.roles.length === ROLES.length ? 'all' : state.value.roles[0] ?? ''))
watchEffect(() => { document.title = `${t.value.title} | ${s.value.site}` })
</script>

<template>
  <div class="page">
    <h1>{{ t.title }}</h1>
    <p class="quiet">{{ t.intro(all.length) }}</p>

    <div class="bar">
      <input type="search" class="ctl search" :placeholder="s.filters.search" :aria-label="s.filters.search" :value="state.q" @input="patch({ q: ($event.target as HTMLInputElement).value }, true)" />
      <select class="ctl" :aria-label="s.filters.role" :value="roleValue" @change="setRole(($event.target as HTMLSelectElement).value)">
        <option value="">{{ s.filters.roleAny }}</option>
        <option v-for="r in ROLES" :key="r" :value="r">{{ s.chip.role(s.roles[r]) }}</option>
        <option value="all">{{ s.filters.roleAll }}</option>
      </select>
      <span class="count num" aria-live="polite">{{ s.modelsLeft(rows.length) }}</span>
    </div>
    <p v-if="!rows.length" class="nobody quiet">{{ t.noMatch }}</p>

    <template v-else-if="narrow">
      <p v-if="phone" class="letters quiet"><span v-for="r in ROLES" :key="r"><b>{{ s.roleLetter[r] }}</b> {{ s.roles[r] }}</span></p>
      <div class="top" aria-hidden="true"><span>{{ s.model }}</span><span class="caps"><span v-for="r in ROLES" :key="r">{{ phone ? s.roleLetter[r] : s.roles[r] }}</span></span></div>
      <ul id="models" class="list" tabindex="-1">
        <li v-for="r in rows" :key="r.id">
          <button type="button" class="head" :aria-expanded="state.openRow === r.id" @click="toggle(r.id)">
            <span class="name">{{ r.name }}</span>
            <span class="six"><RoleMarks :roles="r.roles" /></span>
            <ChevronDown :size="16" class="turn" />
          </button>
          <div v-if="state.openRow === r.id" class="body">
            <RouterLink v-if="r.model" :to="modelLink(r.id)" class="link">{{ s.table.allSetups(r.model.setups.length) }}</RouterLink>
            <span v-else class="quiet">{{ t.noCoding }}</span>
            <RoleExams :roles="r.roles" />
          </div>
        </li>
      </ul>
    </template>

    <table v-else id="models" class="matrix" tabindex="-1">
      <caption class="sr">{{ t.title }}</caption>
      <colgroup><col style="width: 226px" /><col v-for="r in ROLES" :key="r" /></colgroup>
      <thead><tr><th scope="col">{{ s.model }}</th><th v-for="r in ROLES" :key="r" scope="col">{{ s.roles[r] }}</th></tr></thead>
      <tbody>
        <template v-for="r in rows" :key="r.id">
          <tr :class="{ open: state.openRow === r.id }">
            <th scope="row"><div class="who">
              <button type="button" class="turner reach" :aria-expanded="state.openRow === r.id" :aria-label="t.open(r.name)" :title="t.open(r.name)" @click="toggle(r.id)"><ChevronDown :size="15" class="turn" /></button>
              <span><RouterLink v-if="r.model" :to="modelLink(r.id)" class="name">{{ r.name }}</RouterLink><template v-else><span class="name plain">{{ r.name }}</span><span class="quiet sub">{{ t.noCoding }}</span></template></span>
            </div></th>
            <td v-for="x in r.roles" :key="x.role"><RoleCell :standing="x" /></td>
          </tr>
          <tr v-if="state.openRow === r.id" class="detail"><td :colspan="ROLES.length + 1"><RoleExams :roles="r.roles" /></td></tr>
        </template>
      </tbody>
    </table>

    <p class="after quiet">{{ narrow ? t.legendMarks : t.legend }} <RouterLink :to="toMethod" class="link">{{ s.nav.method }}</RouterLink></p>
    <p v-if="absent.length" class="after quiet">
      {{ t.none(absent.length) }}
      <button v-if="!showAbsent" type="button" class="link reach" @click="showAbsent = true">{{ t.showNone }}</button>
      <span v-else class="names"><template v-for="(m, i) in absent" :key="m.id">{{ i ? s.facts.listComma : '' }}<RouterLink :to="modelLink(m.id)" class="link nowrap">{{ m.name }}</RouterLink></template></span>
    </p>
  </div>
</template>

<style scoped>
@reference '../style.css';
.page { max-width: 1440px; margin: 0 auto; padding: 18px var(--gutter) 48px; }
.bar { display: flex; align-items: center; gap: 10px; margin: 14px 0 10px; }
.search { width: 280px; }
.count { margin-left: 6px; font-weight: 600; }
.matrix { width: 100%; table-layout: fixed; border-collapse: separate; border-spacing: 0; }
.matrix:focus, .list:focus { outline: none; }
.matrix > thead th { position: sticky; top: 0; z-index: 2; padding: 8px 12px 6px 0; background: var(--page); border-bottom: 1px solid var(--ink); color: var(--ink-2); font-size: 13px; font-weight: 500; text-align: left; }
.matrix > thead th:first-child { padding-left: 24px; }
.matrix > tbody > tr > * { padding: 7px 14px 7px 0; border-bottom: 1px solid var(--line-2); text-align: left; vertical-align: top; font-weight: 400; font-size: 13.5px; }
.matrix > tbody > tr:not(.detail):hover > * { background: var(--hover); }
.who { display: flex; gap: 4px; }
.matrix > tbody > .open > * { border-bottom-color: transparent; }
.turner { flex: none; width: 20px; height: 20px; display: inline-flex; align-items: center; justify-content: center; color: var(--ink-3); }
.turner:hover { color: var(--ink); }
.turn { transition: transform .12s; flex: none; }
[aria-expanded='true'] .turn { transform: rotate(180deg); }
.name { font-size: 14.5px; font-weight: 600; overflow-wrap: anywhere; }
a.name:hover { text-decoration: underline; text-underline-offset: 3px; }
.plain { font-weight: 500; }
.sub { display: block; font-size: 12px; line-height: 15px; }
.matrix > tbody > .detail > td { padding: 4px 0 20px 24px; }
.nobody { padding: 60px 0; text-align: center; }
.after { margin-top: 12px; font-size: 13.5px; }
@media (pointer: coarse) {
  .matrix > tbody > tr:not(.detail) > * { height: 45px; padding-top: 12px; }
  .turner { width: 44px; height: 44px; margin: -13px 0; }
  .matrix > thead th:first-child { padding-left: 48px; }
  .matrix .name { position: relative; display: inline-block; }
  .matrix a.name::after { content: ''; position: absolute; inset: -13px 0; }
}
@media (width < theme(--breakpoint-narrow)) {
  .page { --cell: 80px; }
  .bar { flex-wrap: wrap; }
  .top, .head { display: grid; grid-template-columns: minmax(0, 1fr) calc(6 * var(--cell)) 18px; align-items: center; gap: 10px; width: 100%; text-align: left; }
  /* The names of the columns stay in sight, once for all rows. */
  .top { position: sticky; top: 0; z-index: 2; padding: 8px 0 6px; background: var(--page); border-bottom: 1px solid var(--ink); color: var(--ink-2); font-size: 13px; }
  .caps { display: grid; grid-template-columns: repeat(6, var(--cell)); }
  .head { min-height: 48px; padding: 4px 0; }
  .head .turn { color: var(--ink-3); }
  .six { --mark-gap: calc(var(--cell) - 14px); }
  .list li { border-bottom: 1px solid var(--line-2); }
  .body { padding: 2px 0 14px; }
  .body > .link, .body > .quiet { display: inline-block; padding: 11px 0; font-size: 14px; }
}
@media (width < theme(--breakpoint-phone)) {
  .page { --cell: 20px; padding-top: 16px; }
  .search { width: 100%; }
  .letters { display: flex; flex-wrap: wrap; gap: 2px 14px; font-size: 13px; }
  .caps span { width: 14px; text-align: center; }
}
</style>
