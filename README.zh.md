# dsh-jsonl

[English](README.md) · **简体中文**

给 [dsh](https://github.com/deepseek-ai/deepseek-harness)（DeepSeek Harness）的
无人值守模式补上结构化事件输出——也就是 dsh 目前还没有的那个 `--json`。

`dsh --profile headless "<任务>"` 只打印一行：最终回复。中间发生的一切——读了哪些文件、
跑了什么命令、逐字输出、token 用量——全部丢掉。

这不是 dsh 缺数据：它内部的会话事件总线上什么都有，只是 headless 汇总完就扔了。这个插件
订阅那条总线，把其中一个有文档、有版本的子集镜像成 NDJSON：

```
{"v":1,"seq":20,"ts":1755690001456,"type":"tool.call","turn":1,"step":1,"name":"write","arguments":"{\"file_path\":\"note.txt\"}"}
{"v":1,"seq":36,"ts":1755690002012,"type":"text.delta","turn":1,"step":3,"index":0,"text":"hello"}
{"v":1,"seq":42,"ts":1755690002345,"type":"turn.end","turn":1,"ok":true}
```

**stdout 原样不动**——最终回复那一行还在那儿，现有用法一个都不会坏。事件走 stderr（或写文件）。

别家早就有了：Claude Code 有 `--output-format stream-json`，Codex 有 `--json`，
OpenCode 有 `--format json`。只要你想把 dsh 放进 GUI、编辑器插件、CI 或者做个进度显示，
就会需要同样的东西。

## 安装

**持久安装**——装一次，之后每次无人值守运行都带事件流：

```bash
dsh plugin --profile headless add dsh-jsonl
```

然后往 `~/.dsh/profiles/headless/cordis.patch.yml` 里追加：

```yaml
- insert:
    - id: jsonl
      name: 'dsh-jsonl'
```

**一次性**——不动 profile 配置：

```bash
npm i -g dsh-jsonl
dsh-jsonl "跑一下测试"                        # 事件到 stderr
dsh-jsonl --out events.ndjson "跑一下测试"    # 事件写文件
```

## 配置

| 环境变量 | 作用 |
|---|---|
| `DSH_JSONL_OUT` | `stderr`（默认）/ `stdout` / 文件路径 |
| `DSH_JSONL_RAW=1` | 额外把未加工的 dsh 事件作为 `raw` 发出——开之前请先看 [SCHEMA.zh.md](SCHEMA.zh.md) 里的警告 |

## Schema

完整词表和兼容性约定见 [SCHEMA.zh.md](SCHEMA.zh.md)。一句话版本：`v` 只在破坏性变更时增加，
消费者**必须忽略**自己不认识的事件类型和字段。

## 与 OpenLess 的关系

这个插件是为 [OpenLess](https://github.com/Open-Less/openless) 的语音 Agent 功能写的：
它需要在 dsh 干活时实时显示进度，而无人值守模式只在最后打印一行。

OpenLess 在生产环境中使用它——同一个文件，按版本锁定。它被列为 OpenLess 附属项目。

由 [@bigsongeth](https://github.com/bigsongeth) 独立维护。有问题请在本仓库提 issue，
不要提到 OpenLess 或 dsh 的仓库。

## 免责声明

独立的第三方插件，与 DeepSeek 无从属关系，未获其背书。

## License

MIT
