export type Job = {
  id: string
  label: string
  pct: number
  done?: number
  total?: number
  msg?: string
  state: 'run' | 'done' | 'fail' | 'stale'
}

export type Mode = 'open' | 'collapsed' | 'hidden'

declare module 'claude-code' {
  interface PluginState {
    'progress-bars': { jobs: Job[]; hiddenIds: string[]; mode: Mode }
  }
}
