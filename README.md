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

**Before it can make print files**, copy the approved prototype
(`MOTH_Margarita_Recessed_Lever_1.3mf`) to `private/moth-can-master.3mf`, or point
`KEYRING_MASTER_3MF` at it. It is not in this repository on purpose: the repository is public and
the lever is adapted from azgarci's "Décapsuleur pour canettes", shared under the Standard
Digital File License. **Get permission for commercial use, or redraw the lever, before selling.**
Without the file everything works except the print file, which fails with a message in `/admin`.

| To change | Edit |
| --- | --- |
| Flavours, wording, stripe colours, charm list | `packages/core/src/keyring/catalogue.ts` |
| Label layout, where the text goes | `packages/core/src/keyring/label.ts` |
| Dimensions, text length, sign-off | `mothKeyring001` in `packages/core/src/template.ts` |
| Charm shapes | `tools/charms/build.py`, then `node tools/charms/thumbnails.cjs` |
| Chain behaviour | `apps/web/lib/keyring/chainSim.ts` |

Every order stops at `needs_review` until `lever_print_trial` is set to `true`, which should happen
once a printed keyring has opened real cans. The label font is Liberation Sans (SIL OFL 1.1).

## Layout

| Path | What |
| --- | --- |
| `packages/core` | Product templates, `DesignSpec`, constraint and validation rules. No dependencies. |
| `packages/pipeline` | Pipeline steps, job recording, stores, provider adapters and mocks. |
| `apps/web` | Next.js: studio, embed, admin, API routes, `public/embed.js`. |
| `tools/charms` | Python scripts that model the charms and the preview can. |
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
