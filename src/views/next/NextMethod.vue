<script setup lang="ts">
/** The short method page: what a number means and what it cannot say. */
import { computed, watchEffect } from 'vue'
import { RouterLink } from 'vue-router'
import { modelIndex, usePage } from '@/lib/nextUi'

const { s } = usePage()
const m = computed(() => s.value.method)
const exams = computed(() => modelIndex.value.exams)
const current = computed(() => modelIndex.value.current)
watchEffect(() => { document.title = `${m.value.title} | ${s.value.site}` })
</script>

<template>
  <article class="method">
    <h1>{{ m.title }}</h1>
    <p class="quiet">{{ m.intro }}</p>

    <template v-if="current">
      <h2>{{ m.examTitle }}</h2>
      <p>{{ m.exam(current.tasks ?? 0, current.label) }}</p>
    </template>
    <h2>{{ m.rulesTitle }}</h2>
    <ul><li v-for="r in m.rules" :key="r">{{ r }}</li></ul>
    <h2>{{ m.tieTitle }}</h2>
    <p>{{ m.tie }}</p>
    <h2>{{ m.speedTitle }}</h2>
    <p>{{ m.speed }}</p>
    <h2>{{ m.costTitle }}</h2>
    <p>{{ m.cost }}</p>
    <h2>{{ m.rolesTitle }}</h2>
    <p>{{ m.rolesText }}</p>

    <h2>{{ m.versionsTitle }}</h2>
    <table class="num">
      <thead><tr><th scope="col">{{ m.version }}</th><th scope="col">{{ m.vDate }}</th><th scope="col">{{ m.vTasks }}</th><th scope="col">{{ m.vRelation }}</th></tr></thead>
      <tbody>
        <tr v-for="e in exams" :key="e.version">
          <th scope="row">{{ e.label }}</th>
          <td class="nowrap">{{ e.date ?? s.notRecorded }}</td>
          <td>{{ e.tasks ?? s.notRecorded }}</td>
          <td>{{ m.relation[e.relation] }}</td>
        </tr>
      </tbody>
    </table>
    <p class="more">{{ m.more }} <RouterLink to="/swe/exam-history" class="link">{{ m.moreLink }}</RouterLink></p>
  </article>
</template>

<style scoped>
.method { max-width: 720px; margin: 0 auto; padding: 24px 24px 80px; font-size: 15.5px; line-height: 1.6; }
h1 { margin-bottom: 4px; }
h2 { margin: 30px 0 6px; }
ul { padding-left: 18px; list-style: square; }
li { margin: 5px 0; }
table { width: 100%; margin-top: 8px; border-collapse: collapse; font-size: 14.5px; }
th, td { padding: 7px 10px 7px 0; border-bottom: 1px solid var(--line-2); text-align: left; font-weight: 400; vertical-align: top; }
thead th { border-bottom-color: var(--ink); color: var(--ink-2); font-size: 13px; }
tbody th { font-weight: 600; }
.more { margin-top: 28px; }
@media (max-width: 719px) { .method { padding: 18px 16px 64px; } }
</style>
