/**
 * Exact-hardware machine-identity matching across anonymized GPU descriptions
 * and legacy machine profile names.
 *
 * Why exact canonical-key equality instead of "any shared token":
 * Public hardware labels like `1×RTX A5000`, `1×RTX 4090 (Ada, sm_89)`,
 * `1×Apple M4 Max GPU`, and `RTX Pro 6000 Blackwell #1 + ... -linux` share
 * generic tokens (`1`, `rtx`, `apple`, `gpu`, `blackwell`, `tesla`). Any-token
 * overlap falsely equated completely different GPUs — collapsing `benchOnlyBoards`
 * to empty (hiding `1×RTX A5000` and 5 other bench-only machines) and joining
 * bench tg128 numbers across unrelated cards.
 *
 * Stripping only owner/OS qualifier suffixes (`cookys`, `linux`, `windows`,
 * `macos`, `mac`, `cachyos`) and comparing the remaining ordered hardware
 * token sequence matches OS variants of the same physical machine (e.g.
 * `RTX Pro 6000 Blackwell #1 + RTX Pro 6000 Blackwell #2` ↔ `... -linux`,
 * `cookys-cuda` ↔ `cookys-cuda-linux`) while never conflating distinct GPUs.
 */

export const MACHINE_QUALIFIER_TOKENS = new Set([
  'cookys',
  'linux',
  'windows',
  'macos',
  'mac',
  'cachyos',
])

export function machineTokens(s: string | null | undefined): string[] {
  return (s ?? '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t && !MACHINE_QUALIFIER_TOKENS.has(t))
}

export function canonicalMachineKey(s: string | null | undefined): string {
  return machineTokens(s).join('|')
}

export function sameMachine(
  a: string | null | undefined,
  b: string | null | undefined,
): boolean {
  const ka = canonicalMachineKey(a)
  const kb = canonicalMachineKey(b)
  return Boolean(ka && kb && ka === kb)
}
