# Fishbelly — working notes for Claude Code

Read `docs/ARCHITECTURE.md` first. `README.md` says what is tested and what has never been run.

## Commands

- `pnpm test` — must stay green
- `pnpm typecheck` — core + pipeline + web
- `pnpm demo` — full journey on mocks in the terminal
- `pnpm dev` — web app on :3000

## Rules that must not be broken

1. **Constraints are enforced in code, never by prompting.** Anything an AI returns goes
   through `enforceConstraints()` before generation, and every mesh goes through
   `evaluateMeasurements()` before release. Both live in `packages/core`.
2. **Unknown is not a pass.** A check that couldn't run means `needs_review`.
3. **Every provider call goes through `runStep()`** in `packages/pipeline/src/pipeline.ts`
   so it is recorded as a generation job.
4. **Providers sit behind the interfaces in `providers/types.ts`**, each with a mock. No
   provider names outside `packages/pipeline/src/providers`.
5. **Approved designs are immutable.**
6. **Product specifics live in the template**, not in pipeline code.
7. **One core, two front doors.** `/studio` and `/embed` both render `components/Studio.tsx`.
8. **Generated products: a prompt box and a preview.** Assembled products (`making: "assembled"`,
   such as the MOTH keyring): a few choices and a live 3D preview you can turn. Neither gets
   sliders, a 3D editor or technical settings.
9. `packages/core` stays dependency-free and browser-safe (no Node imports).

10. **This repository is public.** Client files stay in `private/` (git-ignored). Never commit the
    MOTH 3MFs or anything derived from the lever in them: it is adapted from a third party's model.
    Our own lever is `LEVER` in `keyring/canBody.ts`; don't copy shapes from theirs into it.
11. **`labelLayout()` in core is the only source of label artwork.** The 3D preview paints it and
    the print file cuts it, so they cannot drift apart.

## Next up

1. MOTH keyring: print a can, try the new lever on real cans, then set `lever_print_trial` in `template.ts`.
2. Map the Weavy flow's nodes onto pipeline steps; note the models and settings it uses.
3. Turn on the Claude interpreter; pick and add the image model behind `PreviewGenerator`.
4. Meshy adapter from Meshy's current API docs + Inngest for the production workflow.
5. Supabase: apply `db/schema.sql`, write `PostgresStore` and a storage-backed `AssetStorage`.
