/** Names of the kinds of task in the exam. */

const DOMAIN_LABELS: Record<string, { en: string; zh: string }> = {
  'backend': { en: 'Backend services', zh: '後端服務' },
  'frontend-web': { en: 'Frontend / Web UI', zh: '前端與網頁介面' },
  'cli-tool': { en: 'CLI tools', zh: 'CLI 工具' },
  'tui-display': { en: 'TUI / terminal display', zh: 'TUI 終端介面' },
  'app-logic': { en: 'Application logic', zh: '應用邏輯' },
  'data-pipeline': { en: 'Data pipelines', zh: '資料管線' },
  'devtools': { en: 'Developer tooling', zh: '開發者工具' },
  'infra-scripts': { en: 'Infra scripts', zh: '基礎設施腳本' },
}

export function domainLabel(domainId: string): { en: string; zh: string } {
  return DOMAIN_LABELS[domainId] ?? { en: domainId, zh: domainId }
}
