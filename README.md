<div align="center">

# ▰▰▰▱▱ progress-bars

**Live progress bars for Claude Code — from any process, in every session.**

A build, a training run, a download, a `for` loop in bash: if it can write a file or print a percentage,<br>
it shows up as a bar above your prompt. Claude knows about it too, and wraps its own long commands.

![Claude Code plugin](https://img.shields.io/badge/Claude_Code-plugin-D97757?style=flat-square)
![zero dependencies](https://img.shields.io/badge/dependencies-zero-4EBA65?style=flat-square)
![python 3.8+](https://img.shields.io/badge/python-3.8%2B-3776AB?style=flat-square&logo=python&logoColor=white)
![any language](https://img.shields.io/badge/reports_from-any_language-555?style=flat-square)

<br>

<img src="assets/demo.svg" alt="Three progress bars above the Claude Code prompt: Train and Build running, Tests finished" width="820">

</div>

<br>

## ✨ Why

Long jobs are the worst part of working with an agent: Claude starts a build in the background and you're left guessing. **progress-bars** gives every job a live bar right where you're looking, and a toast the moment it's done.

|  |  |
|---|---|
| 🔌 **Works with everything** | `progress run -- <cmd>` reads `42%` and `17/250` straight from the output of tqdm, pip, curl, rsync, wget, CMake, Ninja, pytest… |
| 🌍 **Every session at once** | Jobs live in one shared folder, so a script in any terminal shows up in every Claude Code window. |
| 🤖 **Claude uses it itself** | The plugin tells Claude about the tool, so its own long commands get a bar without you asking. |
| 🪶 **Zero dependencies** | One stdlib-only Python file. The protocol is a JSON file — report from Go, Rust, Node or plain `echo`. |
| 🎛 **Stays out of the way** | Collapse it to one line, dismiss one job, or hide it all with `/progress`. |
| 🖥 **Terminal tabs too** | Emits OSC 9;4, so Ghostty, iTerm2, WezTerm and Windows Terminal show progress on the tab. |

## 🚀 Install

At a Claude Code prompt:

```
/plugin install progress-bars --marketplace hexwhyzet/claude-progress-bars
```

or from a shell:

```sh
claude plugin install progress-bars --marketplace hexwhyzet/claude-progress-bars
```

That's it — new sessions pick it up. To use the `progress` command in your own terminals, link it onto your `PATH` (`claude plugin list` shows the plugin's folder):

```sh
ln -s "<plugin folder>/bin/progress" ~/.local/bin/progress
```

## ⚡ Quick start

```sh
# Wrap any command — output passes through unchanged, percentages drive the bar
progress run -l "Train" -- python train.py

# Or report by hand from a script
for i in $(seq 1 50); do
  progress set deploy "$i/50" -l "Deploy" -m "host-$i"
  deploy_host "$i"
done
progress done deploy
```

## 📖 Commands

| Command | What it does |
|---|---|
| `progress run [-l LABEL] -- CMD …` | Run `CMD`, mirror its output, parse `NN%` / `N/M` / `N of M` into the bar. Marks ✔ or ✘ from the exit code. |
| `CMD 2>&1 \| progress pipe ID [-l LABEL]` | Same parser on a stream you already have. |
| `progress set ID 42` | Set a job to 42 %. |
| `progress set ID 17/250 [-l LABEL] [-m MSG]` | Set a job by count, with an optional label and status message. |
| `progress done ID` · `progress fail ID [-m WHY]` | Finish a job — the bar turns green or red and a toast pops up. |
| `progress ls [--watch] [--line] [--json]` | Show jobs in any terminal; `--watch` is a live dashboard. |
| `progress clear [ID]` | Remove one job, or all of them. |

**Inside Claude Code**

| Control | Effect |
|---|---|
| `▾` / `▸` | Collapse the block into one summary line, or expand it. |
| `✕` on a row | Dismiss that job for this session. |
| `✕ hide` | Hide the whole block. |
| `/progress` | Toggle the block. Also `/progress show`, `hide`, `collapse`. |

## 🧩 How it works

```mermaid
flowchart LR
    A["progress run / set<br/>your script · any language"] -->|atomic write| F[("~/.claude/progress/#60;id#62;.json")]
    F -->|polled every 0.5 s| P1["Claude Code session 1<br/>bars + toasts"]
    F --> P2["Claude Code session 2"]
    F --> P3["progress ls --watch<br/>any terminal"]
    A -.->|OSC 9;4| T["terminal tab"]
```

Each job is one JSON file. Writers replace it atomically, so readers never see half a file:

```json
{
  "id": "build",
  "label": "Build",
  "pct": 46.8,
  "done": 117,
  "total": 250,
  "msg": "linking",
  "state": "run",
  "updated": 1765800000.5
}
```

| Field | Meaning |
|---|---|
| `pct` | 0–100. Required. |
| `done`, `total` | Optional counts, shown as `117/250`. |
| `state` | `run`, `done` or `fail`. |
| `updated` | Unix time in seconds. A running job silent for 30 s is drawn dim; after 10 min it disappears. |

### Reporting without the CLI

<details>
<summary><b>Python</b></summary>

```python
import json, os, time

def report(job_id, done, total, label=None, msg=None):
    path = os.path.expanduser(f"~/.claude/progress/{job_id}.json")
    os.makedirs(os.path.dirname(path), exist_ok=True)
    job = {"id": job_id, "label": label or job_id, "pct": 100 * done / total,
           "done": done, "total": total, "msg": msg,
           "state": "run" if done < total else "done", "updated": time.time()}
    with open(path + ".tmp", "w") as f:
        json.dump(job, f)
    os.replace(path + ".tmp", path)  # atomic

for i in range(1, 101):
    report("etl", i, 100, label="ETL", msg=f"batch {i}")
```

</details>

<details>
<summary><b>Node.js</b></summary>

```js
const fs = require('fs'), os = require('os'), path = require('path')

function report(id, done, total, label = id) {
  const dir = path.join(os.homedir(), '.claude', 'progress')
  fs.mkdirSync(dir, { recursive: true })
  const file = path.join(dir, `${id}.json`)
  fs.writeFileSync(file + '.tmp', JSON.stringify({
    id, label, pct: (100 * done) / total, done, total,
    state: done < total ? 'run' : 'done', updated: Date.now() / 1000,
  }))
  fs.renameSync(file + '.tmp', file) // atomic
}
```

</details>

<details>
<summary><b>Make / CI</b></summary>

```make
build:
	progress run -l "Build" -- $(MAKE) -j8 all
test:
	progress run -l "Tests" -- pytest -q
```

</details>

## 🤖 Teaching Claude

The plugin adds a few lines to Claude's system prompt in every session: wrap commands that may run longer than ~30 s in `progress run`, and report multi-step work with `progress set` / `done` / `fail`. No setup, no `CLAUDE.md` edits — install the plugin and Claude starts using it.

## 📝 Notes

- Requires `python3` on the machine for the CLI. The Claude Code side needs nothing else.
- A job killed with `kill -9` can't report its end: it dims after 30 s and is dropped after 10 min.
- Progress parsing takes the **last** `NN%` or `N/M` on each line, ignoring values above 100 % and time-like `12:30/14:00`.

<div align="center">
<br>
<sub>Built as a Claude Code mod · ▰▰▰▰▰</sub>
</div>
