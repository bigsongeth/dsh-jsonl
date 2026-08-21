# 事件 schema v1

[English](SCHEMA.md) · **简体中文**

每行一个 JSON 对象（NDJSON），默认写到 stderr。

## 信封

每一行都带这四个字段，再加上该事件自己的字段：

| 字段 | 含义 |
|---|---|
| `v` | schema 大版本（`1`） |
| `seq` | dsh 自己的单调序号，本次运行内唯一，可用作排序键 |
| `ts` | 毫秒时间戳；合成事件为 `null` |
| `type` | 事件类型，取自下面的词表 |

发生在某一轮之内的事件另带 `turn`，发生在某一步之内的另带 `step`。

## 词表

| `type` | 字段 | 说明 |
|---|---|---|
| `session.start` | `sessionId`, `cwd`, `schema` | 永远是第一条 |
| `run.config` | `provider`, `model`, `contextWindow` | 本次实际服务的模型 |
| `guard` | `sandbox`, `approval`, `preset` | 本次运行的权限态 |
| `turn.start` | `turn` | |
| `turn.end` | `turn`, `ok`, `error?` | `error` 形如 `{code, message}`，仅在 `ok` 为 false 时出现 |
| `step.start` / `step.end` | `turn`, `step` | 一步 = 一次模型调用加它触发的工具 |
| `text.delta` | `index`, `text` | 逐字输出 |
| `text.end` | `index`, `text` | 该块结束；`text` 是**整块**，不是增量 |
| `reasoning.delta` / `reasoning.end` | `index`, `text` | 同上，对应思考块 |
| `tool.call` | `callId`, `name`, `arguments` | `arguments` 是 JSON **字符串**，模型产出什么就是什么 |
| `tool.result` | `callId`, `ok`, `text`, `diffs` | 工具报错时 `ok` 为 false |
| `usage` | `inputTokens`, `outputTokens`, … | 不同供应商可能带额外字段 |
| `raw` | `event` | 仅当 `DSH_EVENTS_RAW=1`；未加工的 dsh 原始事件 |

## 刻意排除了什么

不是疏漏，是有意为之，只有 `DSH_EVENTS_RAW=1` 才会放出来：

- **`request/header`**——单条约 20KB，内含完整的 system prompt、全部工具定义、以及用户的技能列表。一个「把什么都 dump 出来」的天真实现，会悄悄把这些全写进日志。
- **`finish.replayState`**——体积很大的、供应商相关的回放状态。
- **`session/title*`**、**`agent/inbox/spliced`**——UI 与内部队列的簿记，对脚本没有意义。

## 兼容性约定

这一条才是这套 schema 敢让人依赖的原因：

- **`v` 只在破坏性变更时增加**：删字段、改字段含义、改 `type` 的名字。
- **新增一个 `type`、或新增一个可选字段，不算破坏性变更。** 消费者**必须忽略**自己不认识的类型和字段。如果你用 `switch` 分派 `type`，请给它一个默认分支，把不认识的行丢掉。
- `session.start` 会报出 `schema` 版本，消费者可以据此拒绝运行在自己不理解的大版本上。

dsh 本身尚未 1.0，内部事件形状还在变。那些变动由 `index.js` 里的映射吸收，本 schema 才是对外稳定的那一层。
