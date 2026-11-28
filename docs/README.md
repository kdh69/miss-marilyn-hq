# Where things are written

One question, one place. When something new needs writing down, put it where this table says;
if it fits nowhere, it probably belongs in the Sheet, not a file.

| Question | Where | Kept up by |
|---|---|---|
| **What's outstanding right now?** | `npm run open` (live from the Sheet; nothing to keep up) | itself |
| What is the team doing, task by task? | `npm run bot -- kyle board`, or the panel | the Sheet |
| Where do things stand, and what's next? | [HANDOFF.md](HANDOFF.md): the top section only | the session that ends the day |
| What's the plan, and in what order? | [ROADMAP.md](ROADMAP.md), the build queue in [specs/](specs/README.md) | Kyle and the session building it |
| How does Clara's panel work, and why? | [PANEL-PLAN.md](PANEL-PLAN.md) (section 16 is the current design) | the session that changes the panel |
| How does the team work? | [TEAM.md](TEAM.md), the agents in `.claude/agents/` | Kyle, through lessons and agent files |
| What do the books look and sound like? | [brand/series-bible.md](brand/series-bible.md), [brand/style-guide.md](brand/style-guide.md), the `canon` tab (Miss M's Bible) | Clara (canon), Kyle |
| What do we know about making them well? | [knowledge/](knowledge/README.md), each claim labelled and dated | the critic, after each sweep |
| What did real runs cost, and what went wrong? | [playbook.md](playbook.md) | the sweep's last step |
| Short rules every agent must follow | the `lessons` tab (`npm run lesson`) | the critic, Kyle |
| Accounts, setup, working away | [ACCOUNTS.md](ACCOUNTS.md), [SETUP.md](SETUP.md), [REMOTE.md](REMOTE.md) | Kyle |

Rules:

- Open items live in the Sheet (tasks, requests, mom_queue), never in a file: a list in a file goes
  stale the day it's written. `npm run open` reads them; its **TO TIDY** list is what to clean up.
- HANDOFF.md keeps one dated "Start here" section. When a new one goes on top, fold the old one
  into a line or two under "Earlier", or delete it if the Sheet and the playbook already hold it.
- A decision Kyle makes goes where its rule lives (a lesson, the canon, an agent file, the style
  guide), not only in the handoff.
