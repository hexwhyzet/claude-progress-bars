<div align="center">

# ▰▰▰▱▱ progress-bars

**Live progress bars for Claude Code — only in the session that started the job.**

Install it and you're done: Claude shows a live bar above your prompt for every long job it runs.<br>
Builds, test suites, training runs, downloads — anything that prints a percentage or a count.

![Claude Code plugin](https://img.shields.io/badge/Claude_Code-plugin-D97757?style=flat-square)
![zero dependencies](https://img.shields.io/badge/dependencies-zero-4EBA65?style=flat-square)
![POSIX sh](https://img.shields.io/badge/CLI-POSIX_sh_%2B_awk-555?style=flat-square)
![macOS · Linux · Windows](https://img.shields.io/badge/macOS_·_Linux_·_Windows-supported-555?style=flat-square)

<br>

<img src="assets/demo.svg" alt="Three progress bars above the Claude Code prompt: Train and Build running, Tests finished" width="820">

</div>

<br>

## ✨ Why

Long jobs are the worst part of working with an agent: Claude starts a build in the background and you're left guessing. **progress-bars** gives every job a live bar right where you're looking.

|  |  |
|---|---|
| 🤖 **Nothing to do** | A short note in Claude's system prompt tells it about the tool, so its long commands get a bar without you asking. |
| 🔌 **Works with everything** | Progress is read straight from the output: `42%`, `17/250`, `3 of 60` — tqdm, curl, rsync, wget, CMake, Ninja, pytest… |
| 🔒 **Per-session jobs** | Separate sessions can use the same job ID without interfering. |
| 🎛 **Stays out of the way** | Collapse it to one line, dismiss one job, or hide it all with `/progress`. |

## 🚀 Install

At a Claude Code prompt:

```
/plugin install progress-bars --marketplace hexwhyzet/claude-progress-bars
```

or from a shell:

```sh
claude plugin install progress-bars --marketplace hexwhyzet/claude-progress-bars
```

That's it — new sessions pick it up. To also use the `progress` command in your own terminals, link it onto your `PATH` (`claude plugin list` shows the plugin's folder):

```sh
ln -s "<plugin folder>/bin/progress" ~/.local/bin/progress
```

The plugin folder includes its version, so re-create the link after `claude plugin update`.

## ⚡ Quick start

Nothing to set up. Ask Claude to run something long — *"train the model"*, *"run the full test suite"* — and it wraps the command itself; the bar appears above your prompt and turns ✔ or ✘ when the job ends.

### For your own scripts

Scripts launched by Claude inherit `CLAUDE_CODE_SESSION_ID`. Without it, jobs are visible only through the standalone CLI, not in Claude windows.

```sh
# Wrap any command — its output is mirrored, percentages drive the bar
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
| `CMD 2>&1 \| progress pipe ID [-l LABEL]` | Same parser on a stream you already have. A pipe hides the exit code, so it ends ✔ only at 100 %, otherwise ✘. |
| `progress set ID 42` | Set a job to 42 %. |
| `progress set ID 17/250 [-l LABEL] [-m MSG]` | Set a job by count, with an optional label and status message. |
| `progress done ID` · `progress fail ID [-m WHY]` | Finish a job — the bar turns green or red. |
| `progress ls [--watch]` | Show jobs for the current session; `--watch` is a live dashboard. |
| `progress clear [ID]` | Remove one job, or all of them. |

**Inside Claude Code**

| Control | Effect |
|---|---|
| `▾` / `▸` | Collapse the block into one line showing the job furthest behind, or expand it. |
| `✕` on a row | Dismiss that job for this session. |
| `✕ hide` | Hide the whole block. |
| `/progress` | Toggle the block. Also `/progress show`, `hide`, `collapse`. |

## 🧩 How it works

```mermaid
flowchart LR
    A["progress run / set<br/>your script · any language"] -->|atomic write| F[("~/.claude/progress/session-#60;session#62;/#60;id#62;.json")]
    F -->|polled every 0.5 s| P1["Claude Code session 1<br/>bars"]
    F --> P3["progress ls --watch<br/>same session"]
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

`state` is `run`, `done` or `fail`; `updated` is Unix seconds.

### Reporting without the CLI (Python)

```python
import json, os, time

def report(job_id, done, total, label=None, msg=None):
    session = os.environ["CLAUDE_CODE_SESSION_ID"]
    path = os.path.expanduser(f"~/.claude/progress/session-{session}/{job_id}.json")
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

## 📝 Notes

- Nothing to install: the CLI is POSIX `sh` + `awk`, present on macOS and Linux, and on Windows in Git Bash, which Claude Code runs commands through. Windows has not been tested on a real machine yet.
- When `perl` is present (macOS, most Linux, Git Bash), `progress run` sees each line the moment it is printed; without it the bar trails the output by one update.
- The CLI also emits OSC 9;4, so Ghostty, iTerm2, WezTerm and Windows Terminal show progress on the tab.
- A job killed with `kill -9` can't report its end: it dims after 30 s and is dropped after 10 min.
- `progress ls` removes job files older than a day in the current scope.
- Progress parsing takes the **last** `NN%` or `N/M` on each line, ignoring values above 100 % and time-like `12:30/14:00`.

<div align="center">
<br>
<sub>Built as a Claude Code mod · ▰▰▰▰▰</sub>
</div>
