# Fishbelly

AI product customisation: prompt → 2D preview → revisions → approval → 3D model → validation → production file.

Architecture and reasoning: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

## Run it

```bash
pnpm install
pnpm test        # constraint + pipeline tests
pnpm demo        # the whole journey in the terminal
pnpm dev         # http://localhost:3000
```

Everything runs on mock providers by default: no keys, no database, no cost.

| URL | What |
| --- | --- |
| `/studio` | MOTH can keyring: pick a can, add text, add a charm |
| `/studio?product=vase_001` | Prompt-to-3D vase |
| `/embed-demo.html` | A pretend brand page that opens the embed |
| `/embed/demo?product=moth_keyring_001` | The embed itself |
| `/admin/designs` | Every design, step by step (**no auth yet**) |

Local data lives in `apps/web/.data/` (delete it to reset).

## MOTH can keyring

The customer picks one of 5 cans, adds up to 10 characters up the side and one of 10 charms. The
keyring builds up in 3D as they choose, hanging on a ball chain under real gravity. Approving it
produces a four-colour 3MF of the can, a packing list and a set of measured checks in `/admin`.

The can is drawn from scratch in `packages/pipeline/src/providers/keyring/canBody.ts`: body, sealed
lid with ring pull, hanging loop and Fishbelly's own tab lever. It needs no master file. The browser
shows the same solid; run `pnpm keyring:preview` after changing it (a test fails if you forget).

**The lever is a new design and has never been printed.** Its lean, reach and thickness come from
published sizes for standard 202 can lids plus estimates for the tab, so try it on real cans first.
Print upright with supports from the bed only: the underside of the lever tip needs them.

| To change | Edit |
| --- | --- |
| Flavours, wording, stripe colours, charm list | `packages/core/src/keyring/catalogue.ts` |
| Label layout, where the text goes | `packages/core/src/keyring/label.ts` |
| Can, lid and lever shape | `canBody.ts` (above), then the matching sizes in `template.ts` |
| Dimensions, text length, sign-off | `mothKeyring001` in `packages/core/src/template.ts` |
| Charm shapes and their MOTH lettering | `tools/charms/build.py`, then `node tools/charms/thumbnails.cjs` |
| Chain behaviour | `apps/web/lib/keyring/chainSim.ts` |

Every charm has MOTH cut 1.5 mm deep into its front and back, with a contrasting colour at the bottom of
the letters. The build stops if any letter comes out shallower. No charm has been printed yet.

Every order stops at `needs_review` until `lever_print_trial` is set to `true`, which should happen
once a printed keyring has opened real cans. The label font is Liberation Sans (SIL OFL 1.1).

## Layout

| Path | What |
| --- | --- |
| `packages/core` | Product templates, `DesignSpec`, constraint and validation rules. No dependencies. |
| `packages/pipeline` | Pipeline steps, job recording, stores, provider adapters and mocks. |
| `apps/web` | Next.js: studio, embed, admin, API routes, `public/embed.js`. |
| `tools/charms` | Python scripts that model the charms. |
| `services/geometry` | Python service that measures meshes (trimesh). |
| `db/schema.sql` | Postgres schema for the move to Supabase. |

## State of things

**Working and tested** (`pnpm test`, `pnpm demo`): `packages/core`, `packages/pipeline` on mocks, the
MOTH keyring from first click to print file, and `apps/web`, which has now been run.

**Not yet proven:** no keyring has been printed from these files. Charms are first designs.

**Written but not yet run** (no package installs were possible where this was scaffolded):

- `services/geometry` — needs `pip install -r requirements.txt`, then test against known meshes.
- `providers/claude.ts` — set `FISHBELLY_INTERPRETER=claude` and `ANTHROPIC_API_KEY`.

**Not built yet:** Meshy adapter, image model, Inngest, Supabase, Stripe, scale/base-merge/repair,
embed session tokens, auth, rate limits. See the milestones in the architecture doc.

The vase dimensions in `packages/core/src/template.ts` are placeholders.
