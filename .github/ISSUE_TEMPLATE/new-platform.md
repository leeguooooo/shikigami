---
name: New platform
about: Propose or track an adapter for another chat or task service
title: "platform: <name>"
labels: platform
---

**Service and CLI.** Which service, and which command-line tool signs in as the user? Link its docs.

**What it would support.** Tasks, message wake, or both? Fill in the capability list from `src/platforms/types.ts` (tasks, groups, attachments, commentImages, wake, threads, reactions, party).

**Ids.** What do user, chat, message and thread ids look like? Use made-up examples.

**Gaps.** Idempotency keys for sends and task creation, message order (sequence or time), how a login error shows up.

Guide: [docs/platforms.md](../../docs/platforms.md#adding-a-platform). Keep real messages, tokens and account ids out of this issue.
