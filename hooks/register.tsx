import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'

import type { Job, Mode } from '../types'

const jobsAtom = atom({ plugin: 'progress-bars', key: 'jobs' } as const, [] as Job[])
const hiddenAtom = atom({ plugin: 'progress-bars', key: 'hiddenIds' } as const, [] as string[])
const modeAtom = atom({ plugin: 'progress-bars', key: 'mode' } as const, 'open' as Mode)

const STALE_MS = 600_000 // same as the CLI: silent running job is dropped
const QUIET_MS = 30_000 // silent this long -> drawn dim
const LINGER_MS = 8_000 // finished jobs stay visible
const WIDTH = 24
const BLOCKS = ' ▏▎▍▌▋▊▉'

export const bar = (pct: number, width = WIDTH): string => {
  const cells = (Math.max(0, Math.min(100, pct)) / 100) * width
  const full = Math.floor(cells)
  const eighth = Math.floor((cells - full) * 8)
  const part = full < width && eighth ? BLOCKS[eighth] : ''
  return ('█'.repeat(full) + part).padEnd(width, '·')
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    // the folder Claude Code itself uses: USERPROFILE on Windows (Git Bash's HOME may differ), HOME elsewhere
    const isWindows = (await $.session.machine()).sysname === 'Windows_NT'
    const home = (isWindows ? await $.env.get('USERPROFILE') : await $.env.get('HOME')) ?? ''
    const dir = `${home.replace(/\\/g, '/')}/.claude/progress/session-${await $.session.id()}`
    let lastJson = '[]'
    await update($, jobsAtom, () => [])

    await $.command.register({
      name: 'progress',
      description: 'Progress bars: toggle | show | hide | collapse',
    })

    $.clock.every(500, async () => {
      const exists = await $.fs.exists(dir)
      if (!exists && lastJson === '[]') return
      const now = await $.clock.now()
      const jobs: Job[] = []

      for (const f of exists ? await $.fs.list(dir) : []) {
        if (f.kind !== 'file' || !f.name.endsWith('.json')) continue
        if (now - f.mtimeMs > STALE_MS) continue // old jobs pile up; don't read them every tick
        let j: Record<string, unknown>
        try {
          j = JSON.parse(await $.fs.read(`${dir}/${f.name}`))
        } catch {
          continue // half-written or removed between list and read
        }
        if (!j || typeof j !== 'object' || Array.isArray(j)) continue // any process may write here
        const age = now - Number(j.updated ?? 0) * 1000
        let state = (j.state as Job['state']) ?? 'run'
        if (state === 'run' && age > QUIET_MS) state = 'stale'
        if (state === 'run' || (state === 'stale' && age < STALE_MS) || age < LINGER_MS) {
          jobs.push({
            id: String(j.id ?? f.name),
            label: String(j.label || j.id || f.name),
            pct: Number(j.pct ?? 0),
            done: j.total ? Number(j.done ?? 0) : undefined,
            total: j.total ? Number(j.total) : undefined,
            msg: j.msg ? String(j.msg) : undefined,
            state,
          })
        }
      }

      jobs.sort((a, b) => a.id.localeCompare(b.id)) // directory order varies by file system; rows must not jump
      const json = JSON.stringify(jobs)
      if (json !== lastJson) {
        lastJson = json
        await update($, jobsAtom, () => jobs)
      }
    })

    return next(e)
  })

  // Tell every session's model the tool exists; the path points inside this plugin.
  on('prompt.compose', async ($, e, next) => {
    const r = await next(e)
    // forward slashes and quotes: the path must survive Git Bash on Windows
    const cli = `"${$.plugin.root.replace(/\\/g, '/')}/bin/progress"`
    const text = [
      '# Progress bars',
      `The user sees live progress bars above the prompt for jobs reported through \`${cli}\`. Call it by that full path: it may not be on PATH.`,
      `For a command likely to run longer than ~30 s (builds, test suites, downloads, training, batch scripts), run it as \`${cli} run -l "<short label>" -- <cmd>\`: its output (stderr merged into stdout) is mirrored, and NN% / N/M in it drives the bar.`,
      `For multi-step work you drive yourself, report with \`${cli} set <id> <done>/<total> -l "<label>" -m "<step>"\` and finish with \`${cli} done <id>\` or \`${cli} fail <id>\`.`,
    ].join('\n')
    return { ...r, sections: [...r.sections, { id: 'progress-bars', text, scope: 'session' as const }] }
  })

  on('command.run', { command: 'progress' }, async ($, e) => {
    const arg = e.args.trim()
    const mode = await read($, modeAtom)
    const nextMode: Mode =
      arg === 'show' ? 'open' : arg === 'hide' ? 'hidden' : arg === 'collapse' ? 'collapsed' : mode === 'hidden' ? 'open' : 'hidden'
    await update($, modeAtom, () => nextMode)
    if (arg === 'show') await update($, hiddenAtom, () => [])
    return { text: `Progress bars: ${nextMode}` }
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const mode = await read($, modeAtom)
    const hidden = await read($, hiddenAtom)
    const jobs = (await read($, jobsAtom)).filter(j => !hidden.includes(j.id))
    if (e.props.hasSurvey || mode === 'hidden' || jobs.length === 0) return next(e)

    const { Box, Text, Button } = $.ui.resolve(e)
    const color = { run: 'claude', done: 'success', fail: 'error', stale: 'inactive' } as const
    const icon = { run: '●', done: '✔', fail: '✘', stale: '○' } as const
    const running = jobs.filter(j => j.state === 'run').length
    // collapsed bar = the job furthest behind: finishing jobs never pull it back, unlike an average
    const active = jobs.filter(j => j.state === 'run' || j.state === 'stale')
    const slowest = active.length ? Math.min(...active.map(j => j.pct)) : 100
    const isOpen = mode === 'open'

    const header = (
      <Box key="header">
        <Button key="toggle" plain label={isOpen ? '▾' : '▸'} onPress={() => update($, modeAtom, () => (isOpen ? 'collapsed' : 'open'))} />
        <Text bold> Progress </Text>
        <Text dimColor>
          {running}/{jobs.length} running
        </Text>
        {!isOpen && <Text color="claude">  {bar(slowest, 12)}</Text>}
        {!isOpen && <Text> {Math.round(slowest)}%</Text>}
        <Text>  </Text>
        <Button key="hide" plain dimColor label="✕ hide" onPress={() => update($, modeAtom, () => 'hidden')} />
      </Box>
    )

    return (
      <Box flexDirection="column">
        {header}
        {isOpen &&
          jobs.map(j => (
            <Box key={j.id}>
              <Text>  </Text>
              <Text color={color[j.state]}>{icon[j.state]} </Text>
              <Text bold>{j.label.slice(0, 28)} </Text>
              <Text color={color[j.state]}>{bar(j.pct)}</Text>
              <Text> {Math.round(j.pct).toString().padStart(3)}%</Text>
              {j.total !== undefined && <Text dimColor> {j.done}/{j.total}</Text>}
              {j.msg && <Text dimColor>  {j.msg.slice(0, 50)}</Text>}
              <Text> </Text>
              <Button key={`x-${j.id}`} plain dimColor label="✕" onPress={() => update($, hiddenAtom, ids => [...ids, j.id])} />
            </Box>
          ))}
      </Box>
    )
  })
}
