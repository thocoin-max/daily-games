# Session Subagent Cost

**Session:** `d92cb7d9-f6d4-4f80-8c81-096510b960f0`  
**Updated:** 20261202_115008

Subagent spawns this session: **1**

| Agent | Spawns |
|-------|--------|
| code-reviewer | 1 |

Each spawn is a fresh context window that re-reads its own inputs.
To reduce this: lower `modes.review_mode` (`/project-settings modes.review_mode=solo`)
or `modes.rigor` (`/project-settings modes.rigor=minimal`).
