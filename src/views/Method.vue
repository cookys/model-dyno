<script setup lang="ts">
/** What a number means, what it cannot say, and what changed in the exam over time. */
import { computed, watchEffect } from 'vue'
import { RouterLink } from 'vue-router'
import JumpList from '@/components/JumpList.vue'
import { domainLabel } from '@/lib/domains'
import { findModel, taskLines } from '@/lib/modelIndex'
import type { ReleaseKind } from '@/lib/store'
import { modelIndex, usePage } from '@/lib/ui'

const { lang, s, linkTo } = usePage()
const m = computed(() => s.value.method)
const exams = computed(() => modelIndex.value.exams)
const current = computed(() => modelIndex.value.current)

const lines = computed(() => taskLines(modelIndex.value))
const judges = computed(() => Math.max(0, ...lines.value.map((l) => l.of)))
const kinds = computed(() => [...new Set(lines.value.map((l) => l.kind))].map((kind) => ({
  kind: domainLabel(kind)[lang.value],
  tasks: lines.value.filter((l) => l.kind === kind),
})))
/** Only the sources this data uses. */
const sources = computed(() => {
  const n = (k: ReleaseKind) => modelIndex.value.models.filter((x) => x.releasedKind === k).length
  return (['vendor', 'news', 'hf_created_at', 'repo_note'] as const).map((k) => ({ k, n: n(k) })).filter((x) => x.n)
})

// These parts appear when the data carries them.
const unchecked = computed(() => modelIndex.value.models.flatMap((x) => x.setups).filter((x) => x.shown.logCheck === 'not_checked').length)
const editedRule = computed(() => modelIndex.value.editedTestsRule?.[lang.value] ?? null)
const judged = computed(() => modelIndex.value.handJudged.map((j) => ({ ...j, model: j.model && (findModel(modelIndex.value, j.model)?.name ?? j.model) })))
const checks = computed(() => unchecked.value > 0 || editedRule.value !== null)

const sections = computed(() => [
  { id: 'exam', label: m.value.examTitle, on: current.value },
  { id: 'tasks', label: m.value.tasksTitle, on: lines.value.length },
  { id: 'versions', label: m.value.versionsTitle, on: exams.value.length },
  { id: 'checks', label: m.value.checksTitle, on: checks.value },
  { id: 'judged', label: m.value.handTitle, on: judged.value.length },
  { id: 'dates', label: m.value.datesTitle, on: true },
  { id: 'role-exams', label: m.value.rolesTitle, on: true },
  { id: 'adopt', label: m.value.adoptTitle, on: true },
].filter((x) => x.on))
watchEffect(() => { document.title = `${m.value.title} | ${s.value.site}` })
</script>

<template>
  <article class="method">
    <h1>{{ m.title }}</h1>
    <p class="quiet">{{ m.intro }}</p>
    <JumpList :items="sections" :label="m.title" />

    <section v-if="current" id="exam" tabindex="-1">
      <h2>{{ m.examTitle }}</h2>
      <p>{{ m.exam(current.tasks ?? 0, current.label) }}</p>
      <h2>{{ m.rulesTitle }}</h2>
      <ul><li v-for="r in m.rules" :key="r">{{ r }}</li></ul>
      <h2>{{ m.tieTitle }}</h2>
      <p>{{ m.tie }}</p>
      <h2>{{ m.speedTitle }}</h2>
      <p>{{ m.speed }}</p>
      <h2>{{ m.costTitle }}</h2>
      <p>{{ m.cost }}</p>
    </section>

    <section v-if="lines.length" id="tasks" tabindex="-1">
      <h2>{{ m.tasksTitle }}</h2>
      <p>{{ m.tasksHelp(judges) }}</p>
      <div class="kinds">
        <div v-for="k in kinds" :key="k.kind" class="kind">
          <h3>{{ k.kind }}</h3>
          <span class="bars">
            <span v-for="t in k.tasks" :key="t.task" class="bar" role="img" :aria-label="m.taskShare(t.solved, t.of)" :title="`${t.task}: ${m.taskShare(t.solved, t.of)}`"><span :style="{ height: `${(t.solved / t.of) * 100}%` }" /></span>
          </span>
        </div>
      </div>
    </section>

    <section v-if="exams.length" id="versions" tabindex="-1">
      <h2>{{ m.versionsTitle }}</h2>
      <p>{{ m.versionsText }}</p>
      <table class="num">
        <thead><tr><th scope="col">{{ m.version }}</th><th scope="col">{{ m.vDate }}</th><th scope="col">{{ m.vTasks }}</th><th scope="col">{{ m.vResults }}</th><th scope="col">{{ m.vRelation }}</th></tr></thead>
        <tbody>
          <template v-for="e in exams" :key="e.version">
            <tr :class="{ has: m.history[e.label] }">
              <th scope="row">{{ e.label }}</th>
              <td class="nowrap">{{ e.date ?? s.notRecorded }}</td>
              <td>{{ e.tasks ?? s.notRecorded }}</td>
              <td>{{ e.results }}</td>
              <td>{{ m.relation[e.relation] }}</td>
            </tr>
            <tr v-if="m.history[e.label]" class="what"><td /><td colspan="4">{{ m.history[e.label] }}</td></tr>
          </template>
        </tbody>
      </table>
    </section>

    <section v-if="checks" id="checks" tabindex="-1">
      <h2>{{ m.checksTitle }}</h2>
      <p v-if="editedRule">{{ editedRule }}</p>
      <p v-if="unchecked">{{ m.copyCheck(unchecked) }}</p>
    </section>

    <section v-if="judged.length" id="judged" tabindex="-1">
      <h2>{{ m.handTitle }}</h2>
      <p>{{ m.handHelp }}</p>
      <div class="scroll">
        <table>
          <thead><tr><th scope="col">{{ m.handWho }}</th><th scope="col">{{ m.handTask }}</th><th scope="col">{{ m.handVerdict }}</th><th scope="col">{{ m.handReason }}</th><th scope="col">{{ m.vDate }}</th></tr></thead>
          <tbody>
            <tr v-for="(j, i) in judged" :key="i">
              <th scope="row">{{ j.model ?? s.notRecorded }}</th>
              <td><code v-if="j.task">{{ j.task }}</code><template v-else>{{ s.notRecorded }}</template></td>
              <td class="nowrap">{{ j.verdict ? m.verdict[j.verdict] : s.notRecorded }}</td>
              <td>{{ (lang === 'zh' ? j.reason_zh ?? j.reason_en : j.reason_en ?? j.reason_zh) ?? s.notRecorded }}</td>
              <td class="num nowrap">{{ j.date?.slice(0, 10) ?? s.notRecorded }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <section id="dates" tabindex="-1">
      <h2>{{ m.datesTitle }}</h2>
      <p>{{ m.dates }}</p>
      <ul><li v-for="x in sources" :key="x.k" class="num">{{ s.releasedKind[x.k] }}{{ s.facts.colon }}{{ s.modelsLeft(x.n) }}</li></ul>
      <p>{{ m.datesNone }}</p>
    </section>

    <section id="role-exams" tabindex="-1">
      <h2>{{ m.rolesTitle }}</h2>
      <p>{{ m.rolesText }} <RouterLink :to="linkTo('/roles')" class="link">{{ s.nav.roles }}</RouterLink></p>
    </section>

    <section id="adopt" tabindex="-1">
      <h2>{{ m.adoptTitle }}</h2>
      <p>{{ m.adopt }} <a class="link" href="https://github.com/cookys/autopilot" target="_blank" rel="noreferrer">autopilot</a></p>
      <p>{{ m.adoptNote }}</p>
    </section>
  </article>
</template>

<style scoped>
@reference '../style.css';
.method { max-width: 760px; margin: 0 auto; padding: 24px var(--gutter) 80px; font-size: 15.5px; line-height: 1.6; }
h1 { margin-bottom: 4px; }
section { scroll-margin-top: calc(var(--stick) - 16px); }
section:focus { outline: none; }
h2 { margin: 30px 0 6px; }
p + p { margin-top: 8px; }
ul { padding-left: 18px; list-style: square; }
li { margin: 5px 0; }
table { width: 100%; margin-top: 10px; border-collapse: collapse; font-size: 14.5px; }
th, td { padding: 7px 14px 7px 0; border-bottom: 1px solid var(--line-2); text-align: left; font-weight: 400; vertical-align: top; }
thead th { border-bottom-color: var(--ink); color: var(--ink-2); font-size: 13px; line-height: 1.3; vertical-align: bottom; }
tbody th { font-weight: 600; white-space: nowrap; }
.has > * { border-bottom: 0; padding-bottom: 0; }
.what td { padding-top: 0; color: var(--ink-2); }
.scroll { overflow-x: auto; }
code { font-size: 12.5px; white-space: nowrap; }
.kinds { display: grid; grid-template-columns: repeat(auto-fill, minmax(168px, 1fr)); gap: 18px 24px; margin-top: 14px; }
.kind { display: flex; flex-direction: column; justify-content: space-between; gap: 6px; }
.kind h3 { font-weight: 500; line-height: 1.3; color: var(--ink-2); }
.bars { display: flex; align-items: flex-end; gap: 4px; height: 64px; border-bottom: 1px solid var(--mark); }
.bar { flex: 0 0 14px; height: 100%; display: flex; align-items: flex-end; background: var(--sunk); }
.bar span { width: 100%; background: var(--ink-2); }
.bar:hover span { background: var(--ink); }
@media (width < theme(--breakpoint-phone)) {
  .method { padding-top: 18px; }
  .kinds { grid-template-columns: 1fr 1fr; gap: 16px; }
  .bar { flex-basis: 12px; }
}
</style>
