# Resume capsule — skill-install-reverse-video-style-short

**Status:** `active`  
**Title:** Install and set up reverse-video + style-short skills  
**Style:** `skill-setup`  
**Checkpoint sequence:** 0  
**Last checkpoint:** none

## Goal

Install both free skills into .claude/skills, set them up from their READMEs, prove the measuring and rendering paths work, then build a Short in a new empty folder in the style of three user-supplied videos

## Acceptance criteria

- [ ] doctor.py Ready; Remotion kit renders a still; user supplies 3 links + idea; Short built and looped

## Exact next action

Ask the user for three video links and a one-line film idea

## Running processes

- None recorded.

## Recovery command

```bash
python3 tools/continuity.py resume
```

## Durable evidence

- Active state: `workflows/current/ACTIVE_TASK.json`
- Hash-chained action journal: `workflows/current/JOURNAL.jsonl`
- Visible user/assistant transcript: `workflows/current/CHAT_TRANSCRIPT.jsonl`
- Active payload only: `workflows/current/payload/`
- Latest checkpoint package: `none`

Never restart this task from the beginning when these records exist. Verify the journal, inspect the latest checkpoint, then execute **Exact next action**.
