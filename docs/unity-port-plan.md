# Unity Port: Research and Epic Plan

Plan of record for EPIC-19 (#882). Written Nov 29, 2026 from six research audits; a mirror lives in the claude.ai project. This repo copy is canonical and goes with the history into `SnowboardAnywhere_Unity`.

**Filed so far (Nov 29):** #882 (EPIC-19, the epic); T-01 #883 (FEAT-398, merged in #885); #886 (FEAT-407, `card_id.py` reads the Unity repo). The Unity repo is `drewkeriazes-personal/SnowboardAnywhere_Unity` (private, underscore; history copied in on Nov 29) and holds U-01 SnowboardAnywhere_Unity#1 (FEAT-399), U-02 SnowboardAnywhere_Unity#2 (FEAT-400), U-03 SnowboardAnywhere_Unity#3 (FEAT-401), U-10 SnowboardAnywhere_Unity#4 (FEAT-402), U-11 SnowboardAnywhere_Unity#5 (FEAT-403), U-12 SnowboardAnywhere_Unity#6 (FEAT-404), U-13 SnowboardAnywhere_Unity#7 (FEAT-405), U-14 SnowboardAnywhere_Unity#8 (FEAT-406). Blocked by: U-02, U-03 and U-10 wait on U-01 (its mirror push deletes branches); U-11, U-12 and U-13 on U-10; U-14 on U-11, U-12 and U-13; every Phase 2 to 7 card is filed after the gate and blocked by U-14. Ids still shown as U-, M- or T- below are placeholders until filed.

Port SnowboardAnywhere to Unity 6.3 LTS (URP, C#, Windows and Apple Silicon) in a new repo, keep one MapPacker serving both games, and start with a 1 to 2 day spike that decides go or no-go from fps and load time at the same views.

## Decisions

Eight choices shape every story below. Each row is a recommendation for Drew to confirm before cards are filed.

| # | Decision | Recommendation | Why |
| --- | --- | --- | --- |
| D1 | Game repo | **Decided (Drew, Nov 29):** a standalone copy with full history, `drewkeriazes-personal/SnowboardAnywhere-Unity`, made by a bare clone and mirror push. Not a fork | GitHub won't fork a repo into its own account, and a true fork brings PRs aimed at the TS repo, Actions and schedules switched off, and no shared code to justify it |
| D2 | MapPacker | Keep one MapPacker, Python, serving both games. No fork | About 50 engine-neutral pipeline modules, raw caches and releases. The engine-specific part is small: contract constants, menu stills, ride and spots |
| D3 | Engine | Unity 6.3 LTS (Dec 2025, 2 years support), URP, Mono backend, Windows + Apple Silicon. Pin a patch that has a GameCI image | URP is Unity's recommended pipeline for 2026; HDRP is in maintenance |
| D4 | Terrain | Custom chunked LOD mesh terrain fed straight from pack tiles, not Unity Terrain | Unity Terrain caps at 4097 per tile, stores 16-bit heights, sets heights on the main thread, and can't cover the 262 km far ring |
| D5 | Trees | `Graphics.RenderMeshIndirect` with compute culling, streamed per 1 km cell, impostors far | Terrain trees and GPU Resident Drawer don't fit 1.2 M instances |
| D6 | Physics | A UnityEngine-free C# assembly in double precision, `System.Math`, its own 1/120 s accumulator | Nothing in `sim/` imports three.js; JS numbers are 64-bit, and float32 at 3,400 m loses walking and creeping moves |
| D7 | CI | Pure C# tests (`dotnet test`, no Unity license) on free runners; Unity builds and GPU checks on Drew's PC | Unity Personal on CI runners is a grey area in the license terms; matches the existing "build on the PC, upload by hand" rule |
| D8 | The TS game | Stays live and playable until parity. Keeps per-pixel GPU work, fixes and the trace recorder; big new features wait or land in Unity first | Drew wants the shader optimization work kept; one feature set built twice is the main cost risk |

## Repos and what the copy touches

The game gets a standalone copy with history; MapPacker stays one repo with two consumers. A copy carries git data only, so everything below has to be set up again or deliberately left off.

**Copy steps (GitHub's duplicating-a-repository method)**

1. Create an empty public repo `drewkeriazes-personal/SnowboardAnywhere-Unity` (no README, so the push lands clean).
2. `git clone --bare https://github.com/drewkeriazes-personal/SnowboardAnywhere.git`, then `git push --mirror` to the new repo. This copies every branch, tag and commit. The local-only `spotify-private` branch is not on GitHub, so it never travels (keep it that way: Spotify can't carry to Unity anyway).
3. In the copy, on a first branch: delete `game/`, keep `docs/` and the history, and add the Unity project folder. Switch off the TS workflows until each is rewritten (Actions > disable, or remove the files in that PR).
4. `gh repo set-default drewkeriazes-personal/SnowboardAnywhere-Unity` in every clone and session, so PRs never open on the TS repo.

**What does not come with the copy, and what to do**

| Item | In the TS repo today | Unity repo action |
| --- | --- | --- |
| Issues, PRs, releases, labels, milestones | On the TS repo | Not copied. Epic and cards stay on the board; copy the label set (`status:*`, `type:*`) by API |
| Board auto-add | MapPacker's `add-to-project.yml` with `ADD_TO_PROJECT_PAT` | The TS repo uses the project's one free Auto-add workflow, so the Unity repo needs MapPacker's route: `add-to-project.yml` plus a PAT secret (board layout is being researched separately) |
| Branch ruleset | Blocks direct pushes to `main` | Recreate (branch rulesets don't travel) |
| Claude reviewer | `pr-review.yml`, `pr-feedback.yml`, secret `CLAUDE_CODE_OAUTH_TOKEN` | Copy the workflows with Unity-aware prompts; add the secret |
| `checks.yml` | Typecheck, build, physics and synth-pack browser checks, render budgets | Replace with `dotnet test` jobs (sim, PackReader) on ubuntu; render budgets move to Drew's PC |
| `release.yml`, `readme-update.yml` | Manual release from 0.0.1; README sync | Leave off until rewritten; Unity release numbering is Drew's call |
| Firebase vars | `VITE_FIREBASE_*` repo variables | Reuse the same Firebase project via the REST API; store the key as a variable again |
| Pre-push hook | `.githooks/pre-push` runs render budgets | TS only; replace with a Unity GPU budget hook later |
| Skills | `lean`, `perf-check`, `render-check`, `render-compare`, `ghost-lines`, `pr-feedback`, `pr-shepherd`, `webapp-testing` | Keep `lean`, `pr-feedback`, `pr-shepherd`; rewrite render and perf skills for Unity; drop `webapp-testing`; add Unity's official Claude Code plugin |
| CLAUDE.md | TS stack notes | Rewrite: Unity 6.3, double-precision sim, pack contract, same git and doc rules |
| Git LFS | Not used by the game | Unity textures and models in LFS; 10 GiB storage and bandwidth free, and CI checkouts with LFS spend it |
| Unity license in CI | None | Personal activation in CI is a grey area; plan builds on Drew's PC, CI runs only license-free `dotnet test` |

**MapPacker side (one repo, second consumer)**

| Coupling today | Change |
| --- | --- |
| `contract.py` regex-reads `format.ts`, `species.ts`, `treeline.ts`, `widths.ts` from the game's main; game-marked pytest reads `Lifts.ts` and `Courses.ts` | Move the values into `contract/pack-contract.json` in MapPacker; both games vendor it; `contract.py` checks each consumer |
| Exact `PACK_FORMAT == FORMAT_VERSION` | Each game declares a readable range; MapPacker bumps only when every blocking consumer reads the new one; Unity starts advisory |
| `attract` stage runs the TS game's `auto_attract.mjs` | Camera poses and ghost takes stay engine-neutral; stills become per engine under the pack's `attract/` |
| `spots` writes into the TS repo's `docs/compare/` | Move `spot.json` files into MapPacker `resorts/<slug>/compare/`; each game shoots its own stills |
| `--ride` runs the TS game's `shoot.mjs` | An `--engine` option (ts or unity), one `ride.json` per engine |
| `build_on: pc` checks out the TS game's main | Add a Unity checkout and batchmode player when Unity owns attract |
| Build it and build progress read job and step names (`queue`, `probe`, `build`; resolve to publish) | Pin those names and the `search --json` schema in contract tests so neither game breaks silently |
| `publish-merge.yml` uses `workflow_run` and a 15 minute schedule | Unchanged (no fork, so no disabled schedule). `pull_request_target`, blocked by default from Dec 2, is not used by either repo |

## Roadmap

```
Phase 0 Setup (1 hour) -> Phase 1 Spike (1 to 2 days) -> GATE: go or no-go (fps, load time, memory)
                                                           |
            +----------------------------------------------+
            | in parallel sessions:
            |   Phase 2 Physics port (1 day)
            |   Phase 3 MapPacker (half a day)
            |   Phase 4 World rendering (4 to 6 days, the long pole)
            |   Phase 5 Game shell (1 to 2 days)
            |   Phase 6 Tooling (half a day)
            v
          Phase 7 Completion (1 day)
```

Setup and the spike come first; nothing past the gate is built until U-14's numbers say go. Phases 2 to 6 can run in parallel sessions, with Phase 4 the long pole.

## Epic and stories

**EPIC: SnowboardAnywhere Unity port.** Goal: a refined, accurate Unity port that keeps the original goal (1:1 real resorts from public data, ridden with the same physics and rules) without JS/TS. 73 stories. IDs below are placeholders (U for the Unity repo, M for MapPacker, T for the TS repo); real ids come from the issue list at filing.

**How the sizes work (revised Nov 29).** Sized for Drew's actual pace: about 490 PRs merged across both repos in the last 30 days (16 a day), median 2 hours from PR open to merge, 5 agents in parallel, a typical card done in about 20 minutes.

- **S**: one agent session, about 20 minutes.
- **M**: 1 to 3 sessions, or one review round on Drew's GPU (compare stills, a ride). About an hour.
- **L**: several rounds of look or feel tuning that need Drew's eyes, GPU or a playtest. Half a day to a day.

The limits are not agent time. They are Drew's review and merge, checks that only run on his GPU, the laptop test, and feel tuning (the TS fall-line work took four ride rounds). Estimated total: about 2 to 3 weeks of active working days.

### Phase 0: Setup

| ID | Story | Size | Done when |
| --- | --- | --- | --- |
| U-01 | Copy the repo with history and set it up (steps in Repos) | S + 30 min of Drew's GitHub settings | Repo exists; ruleset, labels, board auto-add, Claude reviewer and `gh repo set-default` in place; TS workflows off |
| U-02 | Unity project skeleton: 6.3 LTS pinned patch, URP Forward+, Force Text, Unity.gitignore, LFS attributes, Smart Merge notes, VS 2026 setup, Unity Claude Code plugin, CLAUDE.md rewrite | S | Project opens in Visual Studio; an empty scene builds on Drew's PC; CLAUDE.md merged |
| U-03 | License-free CI: `dotnet test` workflow on ubuntu for the plain C# assemblies | S | A PR runs the tests in under 5 minutes with no Unity license |
| T-01 | (TS repo) Physics trace recorder: seed, each frame's dt and input, rider state after every 1/120 s step | M | Five golden traces committed (carve, brake, jump, moguls, crash) on planes and synth, all tiles preloaded, colliders frozen |

### Phase 1: Spike (priority, 1 to 2 days, ends in the go/no-go gate)

| ID | Story | Size | Done when |
| --- | --- | --- | --- |
| U-10 | C# PackReader (plain C#): Terrarium decode from raw bytes, height fallback chain fine to far, masks, tree and rock `.bin`, features | S | 10,000 synth height samples equal the TS values exactly; tree and feature counts equal |
| U-11 | Spike terrain: chunked LOD over all four height sets, a plain snow and rock shader | L | Vail streams out to the far ring; from the `china-bowl-north-rim` spot.json camera the ridgelines match the TS still |
| U-12 | Spike trees: `RenderMeshIndirect` with compute culling, 1.2 M instances, a basic impostor | L | `mid-vail-wildwood` forest density reads like the TS still |
| U-13 | Spike physics: sim core plus riding (subset of U-20, U-24), driven from Unity | M | Ported `carvecheck` and `brakecheck` pass; Born Free rideable with keyboard and pad |
| U-14 | Measure and decide | M (needs the laptop) | Table of GPU frame time at the Vail start, Born Free, The Slot corner and the aerial, time to first ride and memory, on the RTX 2070 SUPER and a non-gaming laptop, TS beside Unity; Drew calls go or no-go |

U-10 and U-13's code are keepers; U-11 and U-12 may be rebuilt in Phase 4.

### Phase 2: Simulation port (keeps the physics and rules)

| ID | Story | Size | Done when |
| --- | --- | --- | --- |
| U-20 | Sim core scaffold: no UnityEngine, double, `System.Math`, mulberry32 RNG, JS-style imul and floor | S | RNG and hash sequences equal TS test vectors exactly |
| U-21 | PackReader complete: MaskSet, CoverSet data, CanopyGrid, treeLines data (extends U-10) | S | Masks and normals match TS within 1e-12 on synth |
| U-22 | Terrain fields: Moguls, treeLines worn lines, exposure, rockCover (float where TS uses `Math.fround`) | M | Golden vectors match; rockCover bit for bit |
| U-23 | Collider: spatial hash of cylinders, walls, decks, brush, rock domes; float storage, same cell order | S | TS query vectors match; a `collidercheck` port passes |
| U-24 | Rider riding: Rider, tuning, Ride, EdgeModel, Brake, Press, SnowConditions, Snowpack | M | Ported fall, carve, hard carve, brake, press, mogul and conditions checks pass |
| U-25 | Rider air, crash, on foot: Jumps, Tricks, Crash, OnFoot, Collision | M | Ported jump, lip, fakie, skate, climb, rock, shrub, well and boundary checks pass |
| U-26 | Golden trace harness: NUnit replay of T-01 traces | M | One-step error under 1e-9 on planes and synth; 30 s envelope test passes |
| U-27 | Gameplay sims: lift line and ride, Outrun, out of bounds and boundary, courses and time trial, run stats, replay | M | Course ids match TS; Outrun traces match with a fixed seed; frame-rate quirk in TimeTrial kept or fixed by Drew's call |
| U-28 | Saves: ghost and best JSON with the legacy migration, attract take loader; plus a TS export button (T-02) | S | A browser export loads in Unity and every attract take plays |
| U-29 | Unity driver: own accumulator in `Update`, render interpolation, Input System mapping, colliders fed from streamed trees, rocks, shrubs, buildings, decks, lift walls and wells | M | Synth ride matches a recorded input trace |

### Phase 3: MapPacker serves two games (cards in the MapPacker repo)

| ID | Story | Size | Done when |
| --- | --- | --- | --- |
| M-1 | Shared contract JSON (`contract/pack-contract.json` + schema): format, species, clamp, WIDTH\_STEP, treeline, course rule, lift towers, BIG\_LODGE\_M2, SHADOW\_H | M | No duplicated literal left in Python; the Contract table in `pack-format.md` points at it |
| T-03 | (TS repo) Game reads the shared contract (vendored copy plus a sync script) | S | `contract.py` compares the TS copy; the regex parsers are deleted; a stale copy fails CI |
| M-2 | Consumers registry and per-game format check | S | An advisory consumer's mismatch warns, a blocking one's fails |
| M-3 | Format range policy: each game declares the formats it reads | M | `contract.py` fails when FORMAT\_VERSION leaves a blocking consumer's range; synth published for every format in use |
| M-4 | C# PackReader conformance job against Python golden samples (needs U-10) | S | Matches within 1/256 m with equal counts, on ubuntu, no Unity license |
| M-5 | Engine-namespaced attract stills (optional layer, no format bump) | M | TS packs unchanged; `build_on: pc` renders per available engine |
| M-6 | Compare spots move into MapPacker `resorts/<slug>/compare/` | S | `pack_report` needs no game checkout; both games shoot from the same spot.json |
| M-7 | Pluggable ride (`--engine ts` or `unity`) | M | A ride is recorded per engine and build; a missing engine is skipped with a reason |
| M-8 | Build-pack and search interface tests (run name, job and step names, publish PR head, `search --json` schema) | S | Renaming a job fails a MapPacker test |

### Phase 4: World rendering (compare spots are the yardstick)

Every "matches" means a Unity still from the same `spot.json` camera, judged beside the TS still on Drew's GPU.

| ID | Story | Size | Done when |
| --- | --- | --- | --- |
| U-40 | Coordinate frame (pack x east, y north, z up to Unity y up), pack streaming, eye camera from spot.json, still capture from the command line | M | `vail/back-bowls-campbells` capture puts the camera at the spot's x, y, h, pitch and fov at the TS still's size |
| U-41 | Production terrain: quadtree LOD chunks, skirts, streaming off the main thread | L | No seams or holes on the 700 m aerial; no hitch over 33 ms while riding the start |
| U-42 | Terrain snow, rock, scree and groomed shader in URP HLSL, keeping FEAT-236's per-pixel cuts | L | `prima-browns-face` and `mongolia-bowl` read like the TS stills; GPU time at the start no worse than TS on the same GPU |
| U-43 | Moguls in geometry and shader | M | `nomoguls` toggle and `debug=moguls` tint match TS |
| U-44 | Tree generator port, 10 species | M | Same seeds give the same stem positions as TS |
| U-45 | Tree instancing, LOD and impostors (production) | L | `mid-vail-wildwood` and `bigsky/top-of-dakota-3` match density |
| U-46 | Far clumps, cover share, canopy darkness | M | Far forest edges at `blue-sky-the-divide` match |
| U-47 | Snow on trees and brush drop | M | Puff on brush, full shake on a trunk hit, regrowth over minutes |
| U-48 | Tree wells | S | Board drops in near a spruce in midwinter, none on groomers |
| U-49 | Snow deformation render target and track ribbon | L | Powder trench no wider than the board; groomer grooves about 5 cm |
| U-50 | Spray, falling snow, puffs (VFX Graph and Shuriken) | M | Light wisps on groomers, hanging clouds in powder, landing burst |
| U-51 | Bootprints and board set-down | S | Footprints on foot, board mark when strapping out |
| U-52 | Lifts: towers, cables, chairs, gondolas, mazes, boarding ring | L | `blue-sky-petes-express`, `bigsky/top-of-lone-peak-tram` line up |
| U-53 | Buildings and station shelters | M | `eagles-nest-deck` and base spots match |
| U-54 | Roads, bridges, piste overlay | M | `sleepy-time-road` matches; bridges under 20 draw calls |
| U-55 | SLOW signs, boundary rope, landmarks, trial gates | M | Back Bowls arch at `back-bowls-sign` matches |
| U-56 | Sky scattering and sun from the real date and time | M | Same sun position as TS for a given time and resort |
| U-57 | Clouds and the weather presets | L | Each preset renders at a fixed spot beside its TS still |
| U-58 | Goggle lens pass | S | Every lens tint matches; helmet cam untinted |
| U-59 | Cameras with Cinemachine: chase, close, far, cinematic, first person, helmet, free; look behind; speed FOV | M | Every camera mode and key from the README controls table works |
| U-60 | See-through trees and first person body pass | S | A tree hiding the rider turns see-through; one about to be hit stays solid |
| U-61 | Rider rig, IK and pose port (two stories: base riding, then carve, press, switch) | L | Tuck and carve stills (for example `bug-038-tuck-waist`) do not regress |
| U-62 | Ragdoll and crash blend | M | Crash slide lengths match TS on steep, flat, ice and powder |
| U-63 | Static people and the Outrun monster | M | People placed by the same seeded plan; Outrun playable end to end |

### Phase 5: Game shell

| ID | Story | Size | Done when |
| --- | --- | --- | --- |
| U-70 | 2D map and 3D mountain view with drop zones | M | Every map key and drop zone in the README works |
| U-71 | UI Toolkit theme (from `theme.css`), main menu, attract ghosts | M | Menu over the live resort with ghosts; RIDE starts each mode |
| U-72 | Settings and pause menus, pad navigation, search, Apply/Discard graphics | M | Every setting in the README exists and persists |
| U-73 | HUD, run card, toasts, time trial HUD, input display | M | Run card fields and snow condition lines match TS |
| U-74 | Resort picker, downloads from the MapPacker catalog, release toast, favorites | M | Download, update and "needs rebuild" states behave as in TS |
| U-75 | Build it companion service and build watch (replaces the Vite dev routes) | M | A maintainer starts a build from Unity and sees Queued to Published |
| U-76 | Synthesized audio port (WebAudio to C# DSP and Audio Mixer) | L | Wind, carve and lift sounds match by ear on the same run |
| U-77 | Jukebox and file playlists | S | Playlists and N for next song work; no Spotify |
| U-78 | Accounts over the Firebase Auth REST API: email, verify, reset, GitHub via loopback with PKCE | M | Existing accounts sign in; maintainer claims read |
| U-79 | Native DualSense: Windows HID port of `DualSense.ts`, macOS GameController (adaptive triggers there) | L | Rumble, lightbar, adaptive triggers and gyro over USB and Bluetooth on Windows |
| U-80 | Command-line options (port of `params.ts`) and a dev console | S | `--pack`, spot and debug options replace the URL parameters |

### Phase 6: Tooling and checks

| ID | Story | Size | Done when |
| --- | --- | --- | --- |
| U-90 | Unity PlayMode tests on Drew's PC; GameCI build workflow kept manual, with the license choice written down | S | `-runTests` passes locally; the doc states whether CI may activate Personal |
| U-91 | Capture, stills and compare tooling from spot.json (replaces `shoot.mjs`, `compare.mjs`, `shoot_spots.mjs`) | M | One command shoots every spot of a resort |
| U-92 | Perf budgets tool and a Unity perf-check skill: GPU time per spot, draw calls, triangles, memory | M | Numbers comparable to `gpu_ab.mjs` and `playperf.mjs` |
| U-93 | Packaging: Windows zip and Apple Silicon app, unsigned, manual release workflow | M | A rider on another PC plays without dev tools |
| U-94 | LAN pack source setting (replaces `npm run host`) | S | A second PC plays packs served from Drew's PC |

### Phase 7: Completion

| ID | Story | Size | Done when |
| --- | --- | --- | --- |
| U-98 | Parity audit: README feature list, every ported check, every compare spot | L (Drew's sign-off) | A table of every feature marked done, changed or dropped, with Drew's sign-off |
| M-9 | Make Unity a blocking consumer in MapPacker; Unity renders attract stills | S | A format bump now needs both games |
| U-99 | First Unity release, PLAY.md for the native build | S | Release published by hand from the Actions tab |
| T-04 | (TS repo) Decide the TS game's future: maintained or archived | S | Decision recorded; if archived, README points to Unity, releases stay downloadable, Build it lives in the companion service |
| U-100 | Handoff: HANDOFF.md, BOARD.md, CLAUDE.md in both games, project docs | S | A new session can pick up any open card from the docs alone |

**Estimated calendar at 5 agents in parallel** (active working days; Drew's review, GPU checks and playtests set the pace):

| Phase | Stories (S / M / L) | Estimate | What sets the pace |
| --- | --- | --- | --- |
| 0 Setup | 3 / 1 / 0 | About 1 hour | Drew's GitHub settings (secrets, ruleset, token) |
| 1 Spike | 1 / 2 / 2 | 1 to 2 days | Terrain and tree look rounds; the laptop test |
| 2 Physics | 4 / 6 / 0 | About 1 day | The dependency chain (core, reader, fields, collider, rider, harness) |
| 3 MapPacker | 5 / 4 / 0 | Half a day | Merges in the right order across repos |
| 4 World | 4 / 13 / 7 | 4 to 6 days | Compare-spot rounds on Drew's GPU; rider rig feel |
| 5 Game shell | 2 / 7 / 2 | 1 to 2 days | Audio by ear; DualSense on real hardware |
| 6 Tooling | 2 / 3 / 0 | Half a day | Runs on Drew's PC |
| 7 Completion | 4 / 0 / 1 | About 1 day | Drew's parity sign-off |

Total: about 2 to 3 weeks of active working days, with Phases 2, 3, 5 and 6 overlapping Phase 4.

## Running the port with agents

One lead session plus up to 5 worker sessions, one card each.

- **Lead session (one, stays open):** files cards from this plan (next ids via `tools/card_id.py`, labels, Ready, done-when copied from here, linked to EPIC-19 as sub-issues), sets blocked-by links, keeps the board current, and keeps PRs mergeable (`pr-shepherd`). It writes no game code.
- **Workers:** one card each, in its own worktree on `issue-<n>-<slug>`, finishing with a PR (`Fixes #N`). Start a fresh session for the next card. Make worktrees by hand: `claude --worktree` names branches `worktree-<name>`, which breaks the convention.
- **Claim by pushing the branch first.** Every session is Drew on GitHub, so an assignee locks nothing; a second push of the same branch fails.
- **One owner per Unity scene or prefab** at a time; build scenes from code where possible.
- **Batch Drew's GPU checks:** let 3 or 4 PRs stack up, then one round of compare stills and rides.
- **Unity CLI from agent shells:** use the native `unity` CLI. Unity Hub's command line reportedly fails from Claude Code shells unless `ELECTRON_RUN_AS_NODE` is cleared (community report, not official). Commit before big asks to Unity's Claude Code plugin; it edits scenes and assets in the open Editor.

**Waves for Phase 0 and Phase 1**

| Wave | Cards | Parallel | Who |
| --- | --- | --- | --- |
| 0 | U-01 | 1 | Drew plus the lead (secrets, ruleset, token, Claude GitHub app are Drew's) |
| 1 | U-02, U-03, U-10, T-01 (#883) | 4 | Workers; U-10 is plain C# and doesn't wait for Unity |
| 2 | U-11, U-12, U-13 | 3 | Workers, after U-10 merges |
| 3 | U-14 | 1 | Drew, on the PC and the laptop |

Phase 2 to 7 cards are filed only after the gate.

**Lead prompt**

```
You are the lead for the Unity port epic (EPIC-19, #882). Read CLAUDE.md, docs/BOARD.md and docs/unity-port-plan.md.
1. File the Phase 0 and Phase 1 stories as cards (next ids via the id script, labels, Ready, done-when
   copied from the plan, each card a sub-issue of #882).
2. Mark U-11, U-12 and U-13 as blocked by U-10, and every later card as blocked by U-14.
3. Don't write game code. Tell me which cards are ready to start in parallel.
```

**Worker prompt**

```
Build <card id> (#<n>). Read CLAUDE.md, the card, and the matching section of docs/unity-port-plan.md.
Claim it by pushing branch issue-<n>-<slug> first; stop if that push fails.
Work only in your own worktree, finish when the card's "Done when" is met, and open a PR with Fixes #<n>.
Say in the PR what you ran and what needs Drew's GPU.
```

## Port scope by area

The first-pass table, refined by the code audits. About 40,000 lines of game TS and 19,000 lines of check tooling; MapPacker's Python is unchanged except the Phase 3 cards.

| Area | Lines | What it takes | Stories | Sizes |
| --- | --- | --- | --- | --- |
| Physics, modes, rules (`sim/`, `modes/`) | 5,600 + 470 | Translate line for line to plain C# in double precision; no three.js in `sim/`. Input files (`Controls`, `Pad`, `DualSense`, `PadFeedback`) are rewritten on the Input System | U-13, U-20, U-23 to U-29 | 3 S, 6 M |
| Pack loading (`pack/`) | 2,300 | Translate; the format is fine for C# (stored zip, PNG, little-endian float `.bin`, JSON). Decode PNGs with a managed decoder off the main thread, raw bytes, no colour conversion | U-10, U-21 | 2 S |
| Terrain and shaders (`terrain/` + 30 shader hooks) | 2,800 | Rewrite as a custom LOD mesh and URP HLSL; physics-side files (Moguls, exposure, rockCover) translate instead | U-11, U-22, U-41 to U-43 | 2 M, 3 L |
| World: trees, lifts, snow, camera, rig (`world/`) | 17,700 | Rewrite on Unity systems: indirect instancing, VFX Graph, Cinemachine, Animation Rigging. Render modules also feed colliders, so U-29 wires them | U-12, U-40, U-44 to U-63 | 4 S, 12 M, 6 L |
| Menus and UI (`ui/`) | 6,300 | Rewrite in UI Toolkit; `theme.css` maps closely to USS | U-70 to U-75 | 6 M |
| Audio, accounts, core, states | 4,100 | Audio is synthesized WebAudio, so C# DSP; accounts via Firebase REST; core becomes a bootstrap and state machine | U-76 to U-80 | 2 S, 1 M, 2 L |
| Test and check tooling (`game/tools/`) | 19,000 | Physics checks become NUnit tests run by `dotnet test` (inside U-24 to U-26); render, compare and perf tools become Unity batchmode captures on Drew's PC | U-03, T-01, U-90 to U-92 | 2 S, 3 M |
| Repo, MapPacker, spike gate, release, completion | n/a | Copy and setup, contract and consumers, go/no-go, packaging, parity audit | U-01, U-02, U-14, M-1 to M-9, T-03, T-04, U-93, U-94, U-98 to U-100 | 12 S, 6 M, 1 L |

What does not carry over: Spotify (browser-only SDK, and Spotify's policy bans games), `npm run host` LAN play in a browser (replaced by U-94), browser storage (save files, plus U-28's import), URL parameters (U-80), the exe launcher and browser picker (the game is the exe), touch controls (out of scope for desktop).

## Research findings

### Why Unity, and why not WebGPU in three.js

- The TS frame is GPU-bound: game logic under 2 ms, GPU time 7 to 12 ms per frame on the RTX 2070 SUPER at 1080p High after FEAT-236 (`perf-pass-2026-11.md`, `perf-log.md`). The lows were on non-gaming PCs.
- three.js WebGPURenderer was still about 2x the CPU per frame of WebGLRenderer on many-mesh scenes in May 2026 (r183), and every `ShaderMaterial` and `onBeforeCompile` (about 30 here) must be rewritten in TSL. Not worth it for a fragment-bound frame.
- Unity gives native D3D12/Vulkan/Metal, threads, compute-driven culling and no browser memory limits. Unity 6.6 also ships WebGPU web builds (opt-in) if a web version is wanted later.

### Terrain and trees

- Unity Terrain heightmaps are 2^n+1 up to 4097 per tile and 16-bit (about 1.7 cm steps over Vail's 1,100 m relief), set from a managed array on the main thread. That would mean resampling every 512 px tile and still building the far rings by hand, so the plan uses a custom chunked LOD mesh (D4).
- No maintained open-source Unity CDLOD terrain was found; this is real engineering (seams, shadows on iGPUs, decode hitches).
- GPU Resident Drawer handles MeshRenderers only, not terrain trees, and 1.2 M GameObjects is impractical. `Graphics.RenderMeshIndirect` with compute culling is closest to today's renderer; about 20 to 40 MB of instance buffer for 1.2 M trees.
- Amplify Impostors (v1.2.0, Nov 2026) lists only Unity 2022.3; check 6.3 support before buying, or port the existing impostor atlases.
- Float32 holds about 1 to 2 mm at 8 to 16 km. With the origin at the pack centre the rider stays within about 8 km; Unity has no built-in floating origin and URP has no camera-relative rendering.

### Physics

- Nothing in `sim/` (5,576 lines, 31 files) imports three.js. `LiftRide` imports one helper from `world/Buildings.ts`; `Outrun`, `TimeTrial` and `RunStats` use localStorage.
- Keep double: at Vail's 3,428 m a float32 step is 2.4e-4 m, about one 1/120 s step of a rider at 0.03 m/s. Heights are exact in float (multiples of 1/256), and `rockCover` uses `Math.fround` on purpose.
- Bit-exact parity is not realistic (V8 and .NET trig can differ in the last bit; long runs are chaotic), so U-26 uses one-step tolerance plus an envelope test.
- Randomness: 10 call sites; Outrun and OutOfBounds fall back to `Math.random` unless seeded, so every seed gets exposed.
- The physics reads `Pack.groundHeight` (bilinear, fine to far fallback, plus trench, moguls, wells, decks), `groundNormal` (central difference), masks, `Collider` (trees as cylinders `r = max(0.15, 0.02h)`), lifts and buildings. Render modules (Vegetation, Rocks, Shrubs, Buildings, Bridges, LiftLines, SlowSigns, Landmarks, TreeWells) register colliders, so U-29 has to wire them.
- Saves: time trial ghosts are localStorage `ghost:<slug>:<courseId>:<real|arcade>` with 10 Hz samples; menu ghosts are `AttractTake` v1 JSON (54 files for Vail, 36 for Breckenridge).

### MapPacker

- Keep one MapPacker. The engine-specific surface is the contract constants, attract stills, compare spots and the ride check. Couplings with no check today: `BIG_LODGE_M2`, `SHADOW_H`, `SPECIES_NAMES`, crown widths, Terrarium decode, coarse, canopy, traffic; M-1 closes them.
- A 16-bit raw export for Unity is not needed and would be lossy (about 6 cm over 4 km against Terrarium's 4 mm).
- Small doc bug found: the game's `checks.yml` comment says the synth release is `synth-v<N>`; the code uses `synth/v<N>`.

### CI, licensing and tools

- GameCI activates Personal with `UNITY_LICENSE`, `UNITY_EMAIL`, `UNITY_PASSWORD`. Unity's terms allow Personal on a primary and secondary computer for one person and forbid Unity Build Server with Personal; Personal on ephemeral CI runners is not explicitly endorsed. Hence D7.
- If CI builds are ever wanted: Mono players for Windows and macOS build from ubuntu-latest (GameCI images about 5.7 GB); IL2CPP for macOS needs a macOS runner; free runners have 14 GB disk (ubuntu reclaimable to about 22 GB+).
- `-nographics` tests run without a GPU; compute shaders should be assumed not to run there. Stills, shader checks and perf stay on Drew's PC.
- Unity's official Claude Code plugin (Sep 2026) ships 29 skills through the Unity CLI (1.0 on Nov 17, 2026), no MCP server; the CLI and its MCP mode are free. Unity AI Assistant MCP needs a subscription.
- Visual Studio 2026 works with Unity 6.3 through the Visual Studio Editor package 2.0.29; one open report of VS 2026 using 20 GB+ RAM on a 6.3 project. VS Code with the Unity extension is the fallback.
- Personal license: $200k threshold, Runtime Fee cancelled (Sep 2024), splash screen optional in Unity 6, credits must say "made with Unity" if the game has credits.

### Input, accounts, audio

- Unity's Input System supports DualSense over USB HID with rumble and lightbar only; no gyro, touch position or adaptive triggers, and over Bluetooth not even rumble or lightbar. U-79 ports the existing `DualSense.ts` to a native HID plugin on Windows and uses Apple's GameController (`GCDualSenseAdaptiveTrigger`) on macOS. UniSense was archived in June 2025.
- Firebase's Unity SDK on desktop is beta, for development only. U-78 uses the Firebase Auth REST API (same project, uids and claims); GitHub sign-in by loopback redirect with PKCE or the device flow.
- Spotify Web Playback SDK is browser-only, and Spotify's Developer Policy says "Do not create a game". The private branch does not carry over.

### GitHub copy mechanics

- GitHub won't fork into the owning account; a public fork stays public; forks start with Actions off and public forks have scheduled workflows off; secrets, variables, environments, App installs, webhooks and branch rulesets are per repo.
- A copy (bare clone + `git push --mirror`) has no fork network: its own settings, visibility and contribution graph. Git LFS usage of a fork counts against the parent; a copy has its own 10 GiB.
- `pull_request_target` is blocked by default in public repos from Dec 2, 2026. Neither repo uses it (checked).

## Risks and open questions

| Risk | Effect | Mitigation |
| --- | --- | --- |
| Tree instancing and custom terrain on integrated GPUs is unproven | The spike could show no gain on the laptops that motivated the port | U-11, U-12 and U-14 measure exactly that before anything else |
| Two games in parallel | Every new feature built twice; TS keeps moving under the port | D8: TS takes fixes, per-pixel GPU work and the recorder; big features wait or go to Unity first |
| Physics drift between TS and C# | Rides feel different, ghosts stop lining up | Double precision, golden traces, the 16 ported checks as tests |
| Unity Personal in CI | License terms don't clearly allow it | CI runs only license-free `dotnet test`; Unity builds on Drew's PC |
| Custom terrain engineering | Seams, shadows, hitches | Port the TS chunk and seam logic; shoot every compare spot |
| Unity YAML merges between parallel sessions | Scene and prefab conflicts | Build scenes from code where possible, Smart Merge, one scene owner per card |
| LFS quota (10 GiB storage and bandwidth) | CI checkouts and clones spend it | Keep packs out of git (releases), keep LFS assets small, no LFS in CI checkouts |

**Open questions for Drew**

- [ ] Repo name: `SnowboardAnywhere-Unity`, or another?
- [ ] Unity release numbering: restart at 0.1.0, or continue from the TS 0.0.x line?
- [ ] Is a non-gaming laptop available for U-14's measurement (your brother's or your wife's)?
- [ ] TimeTrial's sample timer is frame-rate dependent in TS: keep it, or fix it in the port?
- [ ] Budget for Amplify Impostors, or port the existing impostors?
- [ ] File all about 75 cards now, or only Phases 0 and 1 until the go/no-go?

## Sources

Repo audits (read-only, Nov 29): SnowboardAnywhere at d8cacbc and MapPacker-SnowboardAnywhere at 12e0ae1, including `docs/research/perf-pass-2026-11.md`, `perf-log.md`, `docs/pack-format.md`, `pipeline/contract.py`, `build_resort.py`, the workflows and `game/src`.

**Engine and rendering**

- [three.js forum: WebGPURenderer 2x slower CPU, r183](https://discourse.threejs.org/t/webgpurenderer-2x-slower-cpu-and-5-10x-slower-first-frame-than-webglrenderer-on-many-mesh-scenes-r183-same-on-both-backends/91904)
- [WebGPU + three.js migration guide (2026)](https://www.utsubo.com/blog/webgpu-threejs-migration-guide)
- [Unity 6.3 LTS is now available](https://unity.com/blog/unity-6-3-lts-is-now-available)
- [Unity render pipelines strategy for 2026](https://unity.com/topics/render-pipelines-strategy-for-2026)
- [Unity 6.6 WebGPU limitations](https://docs.unity.com/en-us/engine/6000.6/manual/platform-specific/webgl/develop/graphics/web-gpu/limitations)
- [TerrainData (Unity 6.3)](https://docs.unity.com/en-us/engine/6000.3/script-reference/unityengine/terraindata)
- [Terrain Shader Graph (Unity 6.3)](https://docs.unity.com/en-us/engine/6000.3/manual/creating-environments/script-terrain/terrain-shader-graph)
- [GPU Resident Drawer (Unity 6.3)](https://docs.unity.com/en-us/engine/6000.3/manual/analysis/graphics-performance-profiling/in-urp/reduce-draw-calls-urp/reduce-rendering-work-on-cpu/gpu-resident-drawer)
- [Graphics.RenderMeshIndirect (Unity 6.3)](https://docs.unity.com/en-us/engine/6000.3/script-reference/unityengine/graphics/rendermeshindirect)
- [GPU-driven quadtree terrain (Far Cry 5 style)](https://80.lv/articles/gpu-driven-quadtree-terrain-mesh-rendering-inspired-by-far-cry-5)
- [Unity discussion: floating origin](https://discussions.unity.com/t/floating-origin/902429)
- [Amplify Impostors](https://assetstore.unity.com/packages/tools/utilities/amplify-impostors-119877)

**CI, licensing and tools**

- [GameCI activation](https://game.ci/docs/github/activation) and [test runner](https://game.ci/docs/github/test-runner)
- [GitHub-hosted runners](https://docs.github.com/en/actions/reference/runners/github-hosted-runners)
- [IL2CPP introduction (cross-compilation)](https://docs.unity.com/en-us/engine/6000.6/manual/programming-environment/scripting-backends/il2cpp/il2cpp-introduction)
- [Unity Editor software terms](https://unity.com/legal/editor-terms-of-service/software)
- [Unity pricing updates](https://unity.com/products/pricing-updates)
- [Unity plugin for Claude Code](https://unity.com/blog/unity-plugin-for-claude-code)
- [Unity CLI 1.0](https://unity.com/the-unity-cli-1.0-is-here)
- [Visual Studio Editor package changelog](https://docs.unity3d.com/Packages/com.unity.ide.visualstudio@2.0/changelog/CHANGELOG.html)
- [Unity Smart Merge](https://docs.unity.com/en-us/engine/6000.3/manual/get-started/project-configuration/version-control/smart-merge)
- [Unity.gitignore](https://github.com/github/gitignore/blob/main/Unity.gitignore)
- [Git LFS billing](https://docs.github.com/en/billing/concepts/product-billing/git-lfs)

**Input, accounts, audio**

- [Unity Input System supported devices](https://docs.unity.cn/Packages/com.unity.inputsystem%401.19/manual/SupportedDevices.html)
- [DualSenseGamepadHID API](https://docs.unity3d.com/Packages/com.unity.inputsystem@1.9/api/UnityEngine.InputSystem.DualShock.DualSenseGamepadHID.html)
- [Apple GCDualSenseAdaptiveTrigger](https://developer.apple.com/documentation/gamecontroller/gcdualsenseadaptivetrigger)
- [Firebase Unity setup (desktop beta)](https://firebase.google.com/docs/unity/setup)
- [Firebase Auth REST API](https://firebase.google.com/docs/reference/rest/auth)
- [GitHub OAuth apps (loopback, PKCE, device flow)](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps)
- [Spotify Developer Policy](https://developer.spotify.com/policy/)

**GitHub copy and fork mechanics**

- [About permissions and visibility of forks](https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/working-with-forks/about-permissions-and-visibility-of-forks)
- [Duplicating a repository](https://docs.github.com/en/repositories/creating-and-managing-repositories/duplicating-a-repository)
- [Detaching a fork](https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/working-with-forks/detaching-a-fork)
- [Disable and enable workflows](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/disable-and-enable-workflows)
- [About rulesets](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/about-rulesets)
- [pull\_request\_target blocked by default Dec 2](https://github.blog/changelog/2026-11-02-pull_request_target-blocked-by-default-december-2)
- [Community: you can't fork your own repos](https://github.com/orgs/community/discussions/174504)
