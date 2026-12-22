<script setup lang="ts">
/** The /next pages bring their own frame; every other route keeps the current one. */
import { computed, defineAsyncComponent } from 'vue'
import { useRoute } from 'vue-router'
import App from './App.vue'

const NextShell = defineAsyncComponent(() => import('./views/next/NextShell.vue'))
const route = useRoute()
const ready = computed(() => route.matched.length > 0)
const isNext = computed(() => route.path === '/next' || route.path.startsWith('/next/'))
</script>

<template>
  <template v-if="ready">
    <NextShell v-if="isNext" />
    <App v-else />
  </template>
</template>
