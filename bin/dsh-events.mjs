#!/usr/bin/env node
// One-shot wrapper: run a dsh headless task and stream its events as NDJSON,
// without touching the user's profile configuration.
//
//   dsh-events "run the tests"
//   dsh-events --profile headless --out events.ndjson "run the tests"
//
// It writes a throwaway patch overlay to a temp dir, points `dsh --patch` at it,
// and removes it afterwards. For a permanent install that needs no wrapper, see
// README ("Persistent install").
import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const PLUGIN = join(dirname(fileURLToPath(import.meta.url)), '..', 'index.js')

const argv = process.argv.slice(2)
let profile = 'headless'
let out = null
const rest = []
for (let i = 0; i < argv.length; i++) {
  if (argv[i] === '--profile') profile = argv[++i]
  else if (argv[i] === '--out') out = argv[++i]
  else if (argv[i] === '-h' || argv[i] === '--help') {
    console.log('Usage: dsh-events [--profile <name>] [--out <file>] <task...>')
    process.exit(0)
  } else rest.push(argv[i])
}
const task = rest.join(' ')
if (task.trim() === '') {
  console.error('dsh-events: a task is required, e.g. dsh-events "run the tests"')
  process.exit(2)
}

const dir = mkdtempSync(join(tmpdir(), 'dsh-events-'))
const patch = join(dir, 'dsh-events.patch.yml')
// The task goes through the patch file, not argv. dsh's launcher does not honour
// `--` as an end-of-options marker, so a task starting with `-` would be parsed
// as a launcher flag (`dsh --profile headless "--version"` really does print the
// version). JSON.stringify gives a valid double-quoted YAML scalar, so quotes,
// newlines and backslashes all survive.
writeFileSync(patch, [
  '- insert:',
  '    - id: dsh-events',
  `      name: ${JSON.stringify(PLUGIN)}`,
  '- id: headless-runner',
  '  config:',
  `    task: ${JSON.stringify(task)}`,
  '',
].join('\n'))

const env = { ...process.env }
if (out) env.DSH_EVENTS_OUT = out

const child = spawn('dsh', ['--profile', profile, '--patch', patch, 'dsh-events-task'], {
  stdio: 'inherit',
  env,
})
const cleanup = () => { try { rmSync(dir, { recursive: true, force: true }) } catch {} }
child.on('exit', code => { cleanup(); process.exit(code ?? 1) })
child.on('error', err => {
  cleanup()
  console.error(`dsh-events: could not run dsh — ${err.message}`)
  process.exit(127)
})
