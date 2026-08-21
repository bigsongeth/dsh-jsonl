// The mapping is pure data massaging, so it is tested against captured dsh
// events rather than a live run. Shapes here were recorded from dsh 0.1.0-rc.6.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { apply, SCHEMA_VERSION } from '../index.js'

/** Drive the plugin with a list of dsh events and collect the emitted lines. */
function run(events, env = {}) {
  const lines = []
  const realWrite = process.stderr.write.bind(process.stderr)
  const saved = { ...process.env }
  Object.assign(process.env, env)
  process.stderr.write = chunk => { lines.push(String(chunk).trim()); return true }
  try {
    let handler
    apply({ on: (name, fn) => { if (name === 'session/event') handler = fn } })
    for (const e of events) handler({ id: 'session-test' }, e)
  } finally {
    process.stderr.write = realWrite
    for (const k of Object.keys(env)) delete process.env[k]
    Object.assign(process.env, saved)
  }
  return lines.filter(Boolean).map(l => JSON.parse(l))
}

const TURN_START = { seq: 4, time: 1, type: 'turn/start', data: { turn: 1 } }

test('every line carries the envelope', () => {
  const out = run([TURN_START])
  for (const e of out) {
    assert.equal(e.v, SCHEMA_VERSION)
    assert.ok(typeof e.seq === 'number')
    assert.ok('ts' in e && 'type' in e)
  }
})

test('session.start comes first and reports the session id', () => {
  const [first] = run([TURN_START])
  assert.equal(first.type, 'session.start')
  assert.equal(first.sessionId, 'session-test')
  assert.equal(first.schema, SCHEMA_VERSION)
})

test('the three permission events collapse into one guard event', () => {
  const out = run([
    { seq: 0, type: 'permission/preset', data: { preset: 'workspace-write' } },
    { seq: 1, type: 'sandbox/mode', data: { mode: 'workspace-write' } },
    { seq: 2, type: 'approval/policy', data: { policy: 'ask' } },
    TURN_START,
  ])
  const guard = out.filter(e => e.type === 'guard')
  assert.equal(guard.length, 1)
  assert.deepEqual(
    { sandbox: guard[0].sandbox, approval: guard[0].approval, preset: guard[0].preset },
    { sandbox: 'workspace-write', approval: 'ask', preset: 'workspace-write' },
  )
  // seq must stay a unique ordering key — guard reports where it came from,
  // not the seq of whatever flushed it.
  assert.equal(guard[0].seq, 2)
  assert.equal(new Set(out.map(e => e.seq)).size, out.length)
})

test('streaming text and tool calls map through', () => {
  const out = run([
    TURN_START,
    { seq: 5, type: 'assistant/chunk', data: { turn: 1, step: 1, chunk: { type: 'text-delta', index: 0, text: 'hi' } } },
    { seq: 6, type: 'tool/call', data: { turn: 1, step: 1, callId: 'c1', name: 'write', arguments: '{"a":1}' } },
  ])
  const text = out.find(e => e.type === 'text.delta')
  assert.deepEqual([text.text, text.index, text.step], ['hi', 0, 1])
  const call = out.find(e => e.type === 'tool.call')
  assert.deepEqual([call.callId, call.name, call.arguments], ['c1', 'write', '{"a":1}'])
})

test('tool.result flattens the nested content and reports isError', () => {
  const out = run([TURN_START, {
    seq: 7, type: 'tool/result',
    data: {
      turn: 1, step: 1, meta: { diffs: [] },
      message: {
        source: { kind: 'tool', callId: 'c1' },
        content: [{ type: 'tool-result', toolCallId: 'c1', isError: true, content: [{ type: 'text', text: 'boom' }] }],
      },
    },
  }])
  const r = out.find(e => e.type === 'tool.result')
  assert.deepEqual([r.callId, r.ok, r.text], ['c1', false, 'boom'])
})

test('turn.end carries the error only when it failed', () => {
  const ok = run([{ seq: 9, type: 'turn/end', data: { turn: 1, reason: { kind: 'completed' } } }])
  assert.equal(ok.find(e => e.type === 'turn.end').ok, true)
  assert.equal('error' in ok.find(e => e.type === 'turn.end'), false)
  const bad = run([{ seq: 9, type: 'turn/end', data: { turn: 1, reason: { kind: 'error', error: { code: 'PI_AI_ERROR', message: '上游超时' } } } }])
  const e = bad.find(x => x.type === 'turn.end')
  assert.equal(e.ok, false)
  assert.deepEqual(e.error, { code: 'PI_AI_ERROR', message: '上游超时' })
})

test('the noisy events stay out unless raw is on', () => {
  const header = { seq: 11, type: 'request/header', data: { header: { system: 'x'.repeat(20000) } } }
  assert.equal(run([TURN_START, header]).some(e => e.type === 'raw'), false)
  assert.equal(run([TURN_START, header], { DSH_EVENTS_RAW: '1' }).some(e => e.type === 'raw'), true)
})

test('malformed events never throw', () => {
  assert.doesNotThrow(() => run([null, {}, { type: 'tool/call' }, { type: 'assistant/chunk', data: {} }]))
})
