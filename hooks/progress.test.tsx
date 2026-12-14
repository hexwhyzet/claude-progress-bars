import { expect, mock, test } from 'claude-code/testing'
import type { On } from 'claude-code'

const HOME = '/home/u'
const DIR = `${HOME}/.claude/progress`

const BAND = {
  plugin: 'progress-bars',
  component: 'AbovePrompt',
  props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 10 },
} as const

// The job folder in memory: file name -> text. Every file looks freshly written.
const world = (on: On, files: Record<string, string>, now: () => number) => {
  const toasts: string[] = []
  on('process.run', () => ({
    value: { exitCode: 0, stdout: `${HOME}\n`, stderr: '', isStdoutTruncated: false, isStderrTruncated: false },
  }))
  on('command.register', () => ({ value: { command: 'progress' } }))
  on('fs.exists', () => ({ value: true }))
  on('fs.list', () => ({
    value: Object.keys(files).map(name => ({ name, kind: 'file' as const, size: 1, mtimeMs: now() })),
  }))
  on('fs.read', (_, e) => ({ value: files[e.path.slice(DIR.length + 1)] }))
  on('ui.toast', (_, e) => {
    toasts.push(e.text)
    return { value: undefined }
  })
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  return toasts
}

const job = (state: string, updatedSec: number) =>
  JSON.stringify({ id: 'build', label: 'Build', pct: state === 'done' ? 100 : 40, state, updated: updatedSec })

test('a job that went quiet still toasts when it finishes', async ($, on) => {
  const clock = mock.clock(on, { now: 0 })
  const files: Record<string, string> = { 'build.json': job('run', 0) }
  const toasts = world(on, files, clock.now)

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await clock.advance(40_000) // silent past QUIET_MS: drawn as stale
  files['build.json'] = job('done', 40)
  await clock.advance(500)

  expect(toasts).toEqual(['✔ Build'])
})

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
