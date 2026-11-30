# SnowboardAnywhere board

The kanban lives in GitHub Projects: https://github.com/users/drewkeriazes/projects/2
(also under the repo's Projects tab). One issue per card. The board pulls issues from **three repos** (EPIC-15, #516; the Unity repo since EPIC-19, FEAT-407):
- https://github.com/drewkeriazes-personal/SnowboardAnywhere/issues: the game (client, `npm run get`, the resort picker), its CI and docs.
- https://github.com/drewkeriazes-personal/MapPacker-SnowboardAnywhere/issues: the pipeline (since EPIC-16), resort configs, `catalog.json`, published packs and reports.
- https://github.com/drewkeriazes-personal/SnowboardAnywhere_Unity/issues: the Unity port (EPIC-19, FEAT-399 on). Its issues reach the board through its own `.github/workflows/add-to-project.yml`, MapPacker's route. Write `SnowboardAnywhere_Unity#<n>` for its cards here.

A card goes in the repo whose PR closes it. A PR here that finishes a MapPacker card says `Fixes drewkeriazes-personal/MapPacker-SnowboardAnywhere#<n>`. Card ids (`FEAT-222`) are one sequence across every repo, so the issue number alone is ambiguous: write `MapPacker-SnowboardAnywhere#<n>` for the other repo.

## TS cards and Unity cards (FEAT-516)

The Unity port (SnowboardAnywhere_Unity) builds the game's new features from here on (D8), and this repo stays playable so the TS game can move forward again. Each idea gets a card in each game that will build it:
- **A new general idea** (a feature, content or a design a player would see in either game) goes in the Unity repo. Add a card here only if the TS game will build it too.
- **A TS-only idea** (browser, three.js, WebGPU, Vite, `npm run get`, the launcher, a hosted page, TS tooling) goes here with the label `ts-only`.
- **A feature or bug wanted in both** is two cards with their own ids, linked both ways. Each holds only its own game's implementation; the story, constants and sources are on both.
- **The open cards on Nov 30, 2026** were sorted once in the Unity repo's `docs/ts-backlog-split.md`. A card here with a Unity card has the label `ported: unity` and a comment linking it; its body is left as it was, so it still describes the TS work. The Unity cards sit under Unity twins of this repo's area epics (EPIC-20 on).

## How it works

- Card ids stay in the issue title (`FEAT-013: Roads drawn as draped ribbons`). Tell Claude "build FEAT-013" or "work on #8"; either works.
- Two numbers per card: the card id (`FEAT-067`) counts per type (FEAT / BUG / DATA), while the GitHub issue number (`#101`) is one shared sequence for every issue in the repo, so they never line up. Both point at the same card.
- Columns: **Backlog** (idea) -> **Ready** (specced, data available) -> **In Progress** -> **Done**.
- Labels: `type: feature | bug | data`, `milestone`. `status: ready` / `status: backlog` mirror the column for issue-list filtering.
- `type: data` cards are pipeline or raw-data work that runs on Drew's PC, so they go in MapPacker; they are Done only when the pack is rebuilt.
- Ids never get reused. There is no stored "next id". Run `python tools/card_id.py` right before creating a card: it reads every issue (all pages, open and closed, pull requests skipped) and prints the next FEAT / BUG / DATA id plus any id two different cards share (twin cards, the same title copied into another repo, are one card and not reported). Run it again after creating the card, because a parallel session may have taken the same id; on a clash the newer issue gets a new id. Do not commit a counter to this file; every bump conflicted with open PRs.
- Pull requests carry the card id in their title too (`FEAT-097 to FEAT-101: Outrun mode`). That is not a duplicate card; the checker ignores PRs.

## What Claude does with a card

1. New ask from Drew -> create the issue with the next id and the right labels, put it in Ready (or Backlog if it needs data first).
2. "Build X" -> branch `issue-<number>-<slug>` from `main`, build, commit with the id in the message, update `README.md` and `docs/developer-guide.md` if the change is user-facing (see CLAUDE.md, Docs travel with the change), open a PR with `Fixes #<number>` and notes on what changed and how it was checked. If the PR's first push is docs only (pushed first so CI's `render-budgets` can skip), open it as a **draft** and mark it ready once the code is pushed (BUG-089): the reviewer skips drafts and reviews on ready, so it never sees the docs alone and flags the code as missing. Cloud sessions can't use `gh pr ready` (GraphQL is blocked there); use `gh api -X POST repos/drewkeriazes-personal/SnowboardAnywhere/pulls/<n>/ccr/ready_for_review`, and open the draft with `gh api repos/drewkeriazes-personal/SnowboardAnywhere/pulls -F draft=true ...`. The `ccr/` route is not public GitHub REST: the cloud session's GitHub proxy provides it (its GraphQL 403 names it), and it was tested on #555 (`ccr/convert_to_draft` then `ccr/ready_for_review`, `draft` flipped both ways). If it fails, do not leave the PR a draft: ask Drew to click Ready for review, or run `gh pr ready <n>` on his PC. Before the first push of a PR that changes code, run the `lean` skill on the branch (FEAT-352: cut what need not exist, reuse what the repo has, apply the cuts, `tsc`) and end the PR description with its "Not checked:" line. Before pushing, run only the fast typecheck for what changed; CI (`.github/workflows/checks.yml`) runs the full set of checks on the PR, and the PR notes list only what was run locally because CI can't (real-pack stills, `perf-check`, GPU-only checks). The reviewer bot comments on the PR once the checks finish, and treats a failed check as blocking; Drew marks the ones he wants (thumbs up, or a reply) and the session applies them with the `pr-feedback` skill. Drew reviews and merges; merging closes the issue (Done). The PR's link moves the card to In Progress. Do not push to `main` directly.
3. Found a problem while working (a failing check, a bug in a tool, something broken on `main`) that is not the card in hand -> file it on the board, without asking first, and not as a silent fix (FEAT-173):
   - Search first: `gh issue list --state all --search "<keywords>"` with the symptom, the file or tool name and any error text; read the close matches, open and closed.
   - The same problem is already on a card: comment on it with what was seen (where, which build or commit, the output) instead of opening a new one. A closed card whose problem is back: reopen it, or open a new BUG card that links it.
   - A related card but a different problem: open a new card and link the two both ways (a line in the new card, a comment on the old one).
   - Nothing on the board: open a new card the usual way (`python tools/card_id.py` before and after, labels, the column; usually a BUG in Ready).
   - Name the cards opened or commented on in the reply to Drew and in the PR notes.

## Parallel sessions (FEAT-089)

Several sessions run at once, so each one keeps its hands off the others' files:
- **One worktree per card**, never the shared checkout: `git worktree add ../wt<number> -b issue-<number>-<slug> origin/main`. Build, typecheck and commit there; remove it once the PR is open with `node tools/rm_worktree.mjs ../wt<number>` from the main checkout (BUG-093; add `--force` for untracked or changed files, `--dry-run` to list what it would do), never a bare `git worktree remove`: on Windows git follows a junction inside the worktree and empties the folder it points at, such as the main checkout's `node_modules` or a pack. The tool unlinks every junction and symlink in the worktree first (only the links, never what they point at), checks they are gone, then runs `git worktree remove`; it refuses the main checkout and a current folder inside the worktree. `game/node_modules` can be a junction to the main checkout's (`mklink /J game\node_modules <main>\game\node_modules` on Windows, which needs no admin rights; `ln -s` elsewhere), or a real `npm ci` in the worktree; delete the link before `git add -A`. Never link a folder into `packs/`. A worktree gets its packs with `npm run get <slug>` (the published release, which updates itself); `npm run get -- --from <MapPacker>/packs/<slug>` only for a build that is not published yet. Copying the main checkout's `packs/<slug>` in rides whatever local build is there, which can be older than the release (BUG-175: Steep and Deep rode a Nov 17 Vail with no baked tree lines; the game now says so with a toast and a mark in the picker). By hand, `rmdir game\node_modules` in `cmd` removes only the link.
- **Dev servers on demand (FEAT-174).** No Vite server until a check needs one or the card is ready for Drew to play. Then one per worktree: check `netstat -ano` for a free port, start `npx vite --port <n> --strictPort` in the worktree's `game/`, and hand Drew the URL. Stop it (the process, not the port's other owners) when Drew is done testing or the PR merges, and before removing the worktree. Never stop another session's server. The headless check tools serve their own build and need none.
- **No stash round-trips.** To set work aside, commit it on the card's branch (a WIP commit is fine; the PR is squashed or reviewed as a whole).
- **Land through a PR**, rebased on `origin/main` if it falls behind. Never force-push someone else's branch.
- **Two cards that change the same lines**: base the second PR on the first card's branch instead of `main` and say so at the top of the PR ("stacked on #N, merge that first"). GitHub retargets it to `main` when the first merges. Until then the second card is not linked (links need a PR to `main`), so comment the PR on its issue.
- **Card ids**: `python tools/card_id.py` before and after creating a card (see above).

New issues reach the board on their own, by a different route per repo (FEAT-226):
- **SnowboardAnywhere**: the project's **Auto-add to project** workflow (project menu > Workflows, filter `is:issue,pr is:open`, repo drewkeriazes-personal/SnowboardAnywhere). The Free plan allows one Auto-add workflow, and this repo has it.
- **MapPacker**: the Action `.github/workflows/add-to-project.yml` in MapPacker-SnowboardAnywhere (`actions/add-to-project`) adds each issue when it is opened, reopened or transferred in. It signs in with the repo secret `ADD_TO_PROJECT_PAT`, a classic token named `mappacker-add-to-project` with only the `project` scope, made 2026-11-11, **expires 2027-11-11**. A dead token shows as MapPacker issues no longer reaching the board and the Action run failing with 401: make a new token the same way and replace the secret.
- **Fallback** for either repo: make the issue a sub-issue of an epic that is on the board, or add it by hand with **+ Add item** and `<repo>#<number>`.

Closed cards carry no `status:` label.

From the cloud sandbox, issues and labels work through `gh api repos/drewkeriazes/<repo>/issues` (REST), for each repo the session has attached. The project board itself is GraphQL only, which the sandbox cannot reach, so column moves beyond open/close happen in the browser or by Drew; closing an issue is what moves it to Done.
