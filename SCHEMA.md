# Event schema v1

**English** · [简体中文](SCHEMA.zh.md)

One JSON object per line (NDJSON), written to stderr by default.

## Envelope

Every line carries these four fields, plus the event's own fields:

| field | meaning |
|---|---|
| `v` | schema major version (`1`) |
| `seq` | dsh's own monotonic sequence number for the run — a unique ordering key |
| `ts` | epoch milliseconds, or `null` for synthesized events |
| `type` | event type, from the vocabulary below |

Events that happen inside a turn also carry `turn`, and those inside a step also
carry `step`.

## Vocabulary

| `type` | fields | notes |
|---|---|---|
| `session.start` | `sessionId`, `cwd`, `schema` | always first |
| `run.config` | `provider`, `model`, `contextWindow` | which model actually served the run |
| `guard` | `sandbox`, `approval`, `preset` | this run's permission posture |
| `turn.start` | `turn` | |
| `turn.end` | `turn`, `ok`, `error?` | `error` is `{code, message}`, present only when `ok` is false |
| `step.start` / `step.end` | `turn`, `step` | one step = one model call plus its tools |
| `text.delta` | `index`, `text` | streaming assistant text |
| `text.end` | `index`, `text` | the finished block; `text` is the whole block, not a delta |
| `reasoning.delta` / `reasoning.end` | `index`, `text` | same shape, for reasoning blocks |
| `tool.call` | `callId`, `name`, `arguments` | `arguments` is a JSON **string**, as the model produced it |
| `tool.result` | `callId`, `ok`, `text`, `diffs` | `ok` is false when the tool reported an error |
| `usage` | `inputTokens`, `outputTokens`, … | provider-dependent extra fields may appear |
| `raw` | `event` | only when `DSH_EVENTS_RAW=1`; the untouched dsh event |

## What is deliberately left out

Not an oversight — these are excluded on purpose, and only `DSH_EVENTS_RAW=1`
brings them back:

- **`request/header`** — roughly 20 KB per run, containing the full system
  prompt, every tool definition, and the user's skill list. A "just dump
  everything" tool would quietly write all of that into logs.
- **`finish.replayState`** — large provider-specific replay state.
- **`session/title*`**, **`agent/inbox/spliced`** — UI and internal queue
  bookkeeping, of no use to a script.

## Compatibility contract

This is what makes the schema safe to build on:

- **`v` increases only on a breaking change**: removing a field, changing what a
  field means, or renaming a `type`.
- **Adding a new `type`, or a new optional field, is not breaking.** Consumers
  **must ignore** types and fields they do not recognise. If you switch on
  `type`, give it a default branch that drops the line.
- `session.start` reports the `schema` version, so a consumer can refuse to run
  against a major version it does not understand.

dsh itself is pre-1.0 and its internal event shapes still move. That churn is
absorbed by the mapping in `index.js`; this schema is the stable surface.
