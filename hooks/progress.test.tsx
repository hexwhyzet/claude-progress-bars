import { expect, mock, test } from 'claude-code/testing'
import type { On } from 'claude-code'

const HOME = '/home/u'
const DIR = `${HOME}/.claude/progress/session-a`

const BAND = {
  plugin: 'progress-bars',
  component: 'AbovePrompt',
  props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 10 },
} as const

// The job folder in memory at `dir`: file name -> text. Every file looks freshly written.
const world = (
  on: On,
  files: Record<string, string>,
  now: () => number,
  env: Record<string, string> = { HOME },
  dir = DIR,
  sysname = 'Darwin',
) => {
  mock.env(on, env)
  on('session.id', () => ({ value: 'a' }))
  on('session.machine', () => ({ value: { sysname, release: '1', machine: 'arm64', packageManagers: [] } }))
  on('command.register', () => ({ value: { command: 'progress' } }))
  // a POSIX host resolves `C:/...` against the cwd, so match on the tail
  const isDir = (path: string) => path === dir || path.endsWith(`/${dir}`)
  on('fs.exists', (_, e) => ({ value: isDir(e.path) }))
  on('fs.list', (_, e) => ({
    value: !isDir(e.path) ? [] : Object.keys(files).map(name => ({ name, kind: 'file' as const, size: 1, mtimeMs: now() })),
  }))
  on('fs.read', (_, e) => ({ value: files[e.path.split('/').pop() ?? ''] }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
}

const job = (state: string, updatedSec: number) =>
  JSON.stringify({ id: 'build', label: 'Build', pct: state === 'done' ? 100 : 40, state, updated: updatedSec })

test('a file that is valid JSON but not an object does not stop the bars', async ($, on) => {
  const clock = mock.clock(on, { now: 0 })
  world(on, { 'bad.json': 'null', 'build.json': job('run', 0) }, clock.now)

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await clock.advance(500)

  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({ ...BAND, surface })
    expect((await ui.find({ type: 'Text', text: /Build/ }))?.text).toContain('Build')
    await ui.unmount()
  }
})

test('a job dims after 30 s quiet and drops after 10 min; a finished one lingers 8 s', async ($, on) => {
  const clock = mock.clock(on, { now: 0 })
  const files: Record<string, string> = { 'build.json': job('run', 0) }
  world(on, files, clock.now)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })

  const icon = async () => {
    const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
    const found = (await ui.find({ type: 'Text', text: /^[●○✔✘] $/ }))?.text
    await ui.unmount()
    return found
  }

  await clock.advance(500)
  expect(await icon()).toBe('● ')
  await clock.set(31_000)
  expect(await icon()).toBe('○ ')
  await clock.set(601_000)
  expect(await icon()).toBeUndefined()

  files['build.json'] = job('done', 601)
  await clock.advance(500)
  expect(await icon()).toBe('✔ ')
  await clock.advance(8_500)
  expect(await icon()).toBeUndefined()
})

test('on Windows the folder comes from USERPROFILE, not Git Bash HOME', async ($, on) => {
  const clock = mock.clock(on, { now: 0 })
  const env = { USERPROFILE: 'C:\\Users\\u', HOME: '/c/Users/u' }
  world(on, { 'build.json': job('run', 0) }, clock.now, env, 'C:/Users/u/.claude/progress/session-a', 'Windows_NT')
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await clock.advance(500)

  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect((await ui.find({ type: 'Text', text: /Build/ }))?.text).toContain('Build')
  await ui.unmount()
})

test('the collapsed bar never drops when a job finishes and goes away', async ($, on) => {
  const clock = mock.clock(on, { now: 0 })
  const at = (id: string, pct: number, state = 'run', updated = 0) =>
    JSON.stringify({ id, label: id, pct, state, updated })
  const files: Record<string, string> = { 'a.json': at('a', 90), 'b.json': at('b', 30) }
  world(on, files, clock.now)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await clock.advance(500)
  const band = await $.ui.mount({ ...BAND, surface: 'terminal' })
  await band.press({ key: 'toggle' }) // ▾ -> ▸ collapsed
  await band.unmount()

  const pct = async () => {
    const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
    const found = (await ui.find({ type: 'Text', text: /^ \d+%$/ }))?.text
    await ui.unmount()
    return found
  }

  await clock.advance(500)
  expect(await pct()).toBe(' 30%')
  files['a.json'] = at('a', 100, 'done', 1)
  await clock.advance(500)
  expect(await pct()).toBe(' 30%')
  delete files['a.json'] // gone after the linger
  await clock.advance(500)
  expect(await pct()).toBe(' 30%')
})

test('rows are sorted by id and a job without a label shows its id', async ($, on) => {
  const clock = mock.clock(on, { now: 0 })
  const raw = (id: string, label: string) => JSON.stringify({ id, label, pct: 10, state: 'run', updated: 0 })
  world(on, { 'zeta.json': raw('zeta', 'Zeta'), 'alpha.json': raw('alpha', '') }, clock.now)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await clock.advance(500)

  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
  const all = (await ui.find({ type: 'Box' }))?.text ?? '' // the whole band, in document order
  expect(all.indexOf('alpha ')).toBeGreaterThan(-1)
  expect(all.indexOf('alpha ')).toBeLessThan(all.indexOf('Zeta '))
  await ui.unmount()
})

test('a Linux session ignores USERPROFILE (WSL may share it)', async ($, on) => {
  const clock = mock.clock(on, { now: 0 })
  world(on, { 'build.json': job('run', 0) }, clock.now, { HOME, USERPROFILE: '/mnt/c/Users/u' }, DIR, 'Linux')
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await clock.advance(500)

  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect((await ui.find({ type: 'Text', text: /Build/ }))?.text).toContain('Build')
  await ui.unmount()
})
