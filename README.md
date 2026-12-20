# NightMedic

[Watch or download the 2:45 demo](https://raw.githubusercontent.com/aarvi2611/Night-Shift-Sharan-Tech-/main/demo/NightMedic.mp4) · [English captions](demo/NightMedic.srt) · [Six-hour log](evidence/night-shift.jsonl) · [Quality gate](https://sonarcloud.io/dashboard?id=aarvi2611_Night-Shift-Sharan-Tech-&branch=main)

NightMedic watches the Git index for broken relative links in Markdown. A maintainer can review small diffs in the morning without giving a model write access to the repository.

## Run locally

Use Node 24 or 26, Git and Ollama. Install Git at C:/Program Files/Git/cmd/git.exe on Windows or /usr/bin/git on Linux and macOS. The runner uses a fixed path to avoid executing an unintended program. Install the Omega CLI with `npm install -g @future-agi/omega@1.5.0` for the optional validate command. Run these commands from the repository root with Ollama running.

```sh
ollama pull qwen2.5-coder:7b
npm ci
npm test
npm run typecheck
npm run validate
npm run probe
npm start
```

The sample in examples/handbook.md deliberately links to an old onboarding path. The correct file lives in docs/. A checkout includes tracked files in the Git index. Stage any changes you want checked. Untracked files and unstaged changes are excluded.

## What happens during a shift

1. The host enumerates regular text files in the index. It scans simple inline relative file links in Markdown files up to 512 KB. It skips unsupported paths, external URLs and images. This is a conservative subset of Markdown. It does not verify heading anchors.
2. A matching basename gives a candidate only if it is unique. Two Omega agents use local Qwen. Triage proposes FIX or HOLD. Review receives that decision and evaluates the candidate. Only FIX followed by PASS can yield a patch.
3. The host rechecks the document and writes a separate diff per finding to runs/. It never pushes, commits or edits the source automatically. Inspect the diffs manually. Rerun after applying any changes.
4. SQLite stores immutable step results in runs/state.sqlite, independent of Omega chat memory. Start one runner per checkout. Restart with the same database to reuse completed steps. A model call interrupted before its result is committed may be retried.

Run `npm run night` for at least six hours of scheduled scans, five minutes apart. Keep the machine awake. Each scan checks the index again. Previously completed findings are cached. A quiet index produces monitoring records, not new repairs. Use a separate checkout for crash demonstrations. Create runs/STOP for a graceful stop at the next scan boundary.

Inspect runs/morning.md and runs/events.jsonl. The report covers the database history. Use start and end timestamps for each individual run. Check for error events and review logs for sensitive paths before sharing. Never combine interrupted shifts as proof of an uninterrupted run.

## Recovery demo

On a fresh checkout, run npm start and terminate the process after the triage line appears, before review finishes. Restart npm start. The same job should start at review. Inspect the timestamps in the event log. The unit test simulates an interruption with deterministic decisions. The separate recovery harness terminates a real child process. The narrated video replays those logged events.

## Development and limits

Tirion with local Qwen generated the initial repair engine. Codex assisted with setup, integration, tests and review. Omega coordinates model calls through the core runtime. The host handles scheduling and checkpoints. No model has shell tools. GitHub Actions runs the tests and waits for the SonarQube Cloud quality gate on pushes to main. The local runner never merges changes. Review the public project on [SonarQube Cloud](https://sonarcloud.io/dashboard?id=aarvi2611_Night-Shift-Sharan-Tech-).
Scheduled runs use runs/night/ for a separate database, report, patches and event log. To validate an individual patch without applying it, use `git apply --check --unidiff-zero path/to/file.diff`.

## Night Shift evidence

[SonarQube Cloud](https://sonarcloud.io/dashboard?id=aarvi2611_Night-Shift-Sharan-Tech-) · [CI checks](https://github.com/aarvi2611/Night-Shift-Sharan-Tech-/actions/workflows/quality.yml)

On December 18, 2026, the [unattended run](evidence/night-shift.jsonl) went from 12:26:06 to 18:26:07 UTC. The host scanned the Git index 73 times. One new finding triggered the two agents. Unchanged findings reused the saved result. Review the [morning report](evidence/morning.md) and [proposed patch](evidence/b64a50903825891f.diff).

The [separate recovery log](evidence/recovery.jsonl) shows one triage, two starts and one review. In a fresh checkout after npm ci, run `node scripts/recovery-demo.mjs` to terminate a child process after triage, restart it and assert the exact event sequence. The six-hour run and recovery demo used commit 54f3302.
