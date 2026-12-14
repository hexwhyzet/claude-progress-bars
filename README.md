# progress-bars

Live progress bars for Claude Code. Any process — a shell script, a Python job, a build, a download — reports progress, and every Claude Code session shows it as bars above the prompt, with a toast when a job finishes or fails. Claude itself is told about the tool, so it wraps its own long-running commands in it.

## Install

At a Claude Code prompt:

    /plugin install progress-bars --marketplace hexwhyzet/claude-progress-bars

From a shell:

    claude plugin install progress-bars --marketplace hexwhyzet/claude-progress-bars

Optional, to call the CLI from any terminal (adjust to where the plugin was installed — `claude plugin list` shows it):

    ln -s <plugin folder>/bin/progress ~/.local/bin/progress

## Usage

    progress set build 42                        # 42%
    progress set upload 17/250 -l "Upload" -m "file.bin"
    progress done build      # or: progress fail build -m "why"
    progress run -l "Train" -- python train.py   # parses NN% and N/M from the output (tqdm, pip, curl, rsync…)
    some-cmd 2>&1 | progress pipe myjob
    progress ls --watch                          # dashboard in any terminal

In Claude Code: `▾/▸` collapses the block, `✕` hides one job or the whole block, `/progress [show|hide|collapse]` toggles it.

## Protocol

Each job is one JSON file in `~/.claude/progress/<id>.json`, so any language can report without the CLI:

    {"id": "build", "label": "Build", "pct": 42, "done": 21, "total": 50, "msg": "linking", "state": "run", "updated": 1765800000}

`state` is `run`, `done` or `fail`; `updated` is Unix seconds. A running job silent for 30 s is drawn dim, for 10 min it is dropped.

Requires `python3` for the CLI.
