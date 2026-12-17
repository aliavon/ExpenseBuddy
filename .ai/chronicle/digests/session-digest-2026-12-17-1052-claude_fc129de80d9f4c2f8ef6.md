---
type: "knowledge"
node_id: "digest-claude_fc129de80d9f4c2f8ef6"
source_channel: "chronicle"
level: null
title: "Chronicle — 2026-12-17"
aliases: ["digest-claude_fc129de80d9f4c2f8ef6", "claude_fc129de80d9f4c2f8ef6"]
is_a: ["digest", "knowledge"]
priority: 240
size_chars: 6604
tags: ["chronicle", "decision", "open-question", "problem"]
source: "chronicle"
session_id: "claude_fc129de80d9f4c2f8ef6"
superseded: false
started: "2026-12-17T10:52:51.747Z"
updated: "2026-12-17T11:03:19.020Z"
---

## Decisions
- [2026-12-17 10:52–10:56 UTC] **English-only rule instead of a skill** — The user asked for a skill that makes everything committed be in English. The assistant recommended a always-loaded rule at `.claude/rules/english-only.md`, because a skill has to be invoked manually. The user approved ("да, создай правило"). The rule covers code, identifiers, comments, commit messages, test text and docs. The assistant proposed an exception for user-facing strings that must be in another language, such as the Polish and French receipt parsers for Biedronka, Lidl and Auchan. The session doesn't show whether the user confirmed that exception.
- [2026-12-17 10:52–10:56 UTC] **Commit-prefix rule from history** — The user asked the assistant to analyze their last 100 commits and add a rule about the commit prefix. The assistant would derive the rule from the actual commit history. The resulting rule text isn't in the session.
- [2026-12-17 10:52–10:56 UTC] **Fix the conflict** — The user told the assistant to fix a conflict ("да, исправь это конфликт"). The conflict isn't described in the visible events. It probably involves the new rules, such as the English-only rule against the Comment Policy or the commit-prefix rule against existing rules.
- [2026-12-17 10:56–11:01 UTC] **Project Overrides section in CLAUDE.md/AGENTS.md** — The conflict is fixed with a "Project Overrides" section placed after "About" and before the first `ai-kit:start` marker. It sits outside the blocks that `ai-kit upgrade` overwrites. It says the `[scope] lowercase imperative phrase` subject format replaces the ai-kit `<verb>(scope): <text>` style. It also says everything committed is in English. This resolves the earlier "Fix the conflict" decision.
- [2026-12-17 10:56–11:01 UTC] **commit-format.md updated** — `.claude/rules/commit-format.md` now points to "Project Overrides". The scope values are `server`, `client`, `backup` and `global`.

## Problems Found
- [2026-12-17 10:52–10:56 UTC] **No English-only rule existed** (medium, being resolved) — `CLAUDE.md` only requires comments in English, under Comment Policy. It says nothing about identifiers, strings, commits or docs. `.claude/rules/` only holds `ai-kit-comments.md`.
- [2026-12-17 10:52–10:56 UTC] **CLAUDE.md has TODO placeholders** (low, unresolved) — The "About" and "Tech Stack" sections are still stubs.
- [2026-12-17 10:52–10:56 UTC] **Task board and KV knowledge base are empty** (low, unresolved) — The project already has code, but nothing is recorded about it.
- [2026-12-17 10:52–10:56 UTC] **Many uncommitted changes** (medium, unresolved) — They touch the client, backup, docker-compose and `.env.example`.
- [2026-12-17 10:52–10:56 UTC] **Rule conflict** (unknown severity, the user asked for a fix) — The conflict isn't described in the visible events.
- [2026-12-17 10:56–11:01 UTC] **Hook blocks edits in the root tree** — A hook refuses code edits in the root tree because 146 files are modified. It suggests `git worktree add .work/fc129de8`. The assistant did not bypass it.
- [2026-12-17 10:56–11:01 UTC] **CLAUDE.md and AGENTS.md are untracked** — Neither file is in HEAD. A worktree would not contain them, and merging would collide with the untracked copies in the root. This is why the assistant did not make the edit itself.
- [2026-12-17 10:56–11:01 UTC] **Double blank line in the inserted section** — Lines 9 and 10 before the new heading are both blank. This is cosmetic and has no functional effect.

## Open Questions
- [2026-12-17 10:52–10:56 UTC] **Exception for user-facing strings in other languages** — The assistant proposed it, but the session shows no explicit answer. It isn't blocking.
- [2026-12-17 10:52–10:56 UTC] **What to commit from the uncommitted changes** — Not discussed yet.
- [2026-12-17 10:52–10:56 UTC] **Content of the "About" and "Tech Stack" sections** — The assistant offered to draft them. The user hasn't replied.
- [2026-12-17 10:56–11:01 UTC] **Track the ai-kit instruction files in git?** — The assistant offered a separate commit `[global] track ai-kit instructions and project rules` covering `CLAUDE.md`, `AGENTS.md` and `.claude/rules/`. The user hasn't answered. They pasted the block in manually instead.

## Answered Questions
- [2026-12-17 10:52–10:56 UTC] **Does an English-only rule already exist?** — No. Only the English comments requirement exists.
- [2026-12-17 10:52–10:56 UTC] **Rule or skill?** — The user accepted a rule.
- [2026-12-17 10:56–11:01 UTC] **How to apply the conflict fix?** — The user chose option 1 and pasted the block into both `CLAUDE.md` and `AGENTS.md` themselves.
- [2026-12-17 10:56–11:01 UTC] **Was the paste correct?** — Yes. It is in both files, outside the ai-kit marker blocks, and the text matches the proposal.
- [2026-12-17 10:56–11:01 UTC] **Rule conflict details** — The conflict was between the project commit-prefix rule `[scope] ...` and ai-kit's "Commit Format — Canonical Letopis" `<verb>(scope): <text>` style. This fills in the earlier unknown. Project Overrides now takes precedence.

## Dependencies
- [2026-12-17 10:52–10:56 UTC] The commit-prefix rule depends on analyzing the last 100 commits.
- [2026-12-17 10:52–10:56 UTC] The English-only rule's wording depends on the decision about the user-facing text exception.
- [2026-12-17 10:52–10:56 UTC] Fixing the conflict depends on knowing which rules clash, probably the new rules against the existing Comment Policy or each other.
- [2026-12-17 10:52–10:56 UTC] `/scan-docs` and `/scan-code` should come before `/plan`, so the task board starts from real project knowledge.
- [2026-12-17 10:56–11:01 UTC] **Worktree edits depend on tracked files** — Editing `CLAUDE.md` or `AGENTS.md` through a worktree only works after they are committed to HEAD. The hook enforces worktrees while the root tree has many changes.

## Next Context
- [2026-12-17 10:52–10:56 UTC] Check that `.claude/rules/english-only.md` and the commit-prefix rule exist and don't contradict each other or the Comment Policy in `CLAUDE.md`.
- [2026-12-17 10:52–10:56 UTC] Next, fill in the "About" and "Tech Stack" sections of `CLAUDE.md`.
- [2026-12-17 10:52–10:56 UTC] Then run `/scan-docs` and `/scan-code` to fill the knowledge base.
- [2026-12-17 10:52–10:56 UTC] Then sort out the uncommitted changes and create tasks with `/plan`.
- [2026-12-17 10:56–11:01 UTC] Optionally remove the extra blank line before "Project Overrides" in `CLAUDE.md` and `AGENTS.md`.
- [2026-12-17 10:56–11:01 UTC] Decide whether to commit `CLAUDE.md`, `AGENTS.md` and `.claude/rules/` so they are tracked.