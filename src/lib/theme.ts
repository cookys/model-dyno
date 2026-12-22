import { useColorMode } from '@vueuse/core'

/** Light, dark or as the system: kept in the browser, applied to <html>. */
export const mode = useColorMode<'dark' | 'light' | 'auto'>({
  selector: 'html',
  attribute: 'class',
  storageKey: 'dash.theme',
  initialValue: 'auto',
  modes: {
    dark: 'dark',
    light: 'light',
  }
})
