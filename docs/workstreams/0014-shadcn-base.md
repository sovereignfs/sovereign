# Workstream 0014 — shadcn/ui as the base

**Status:** ⏳ In Progress (leg 1 done)\
**Date:** December 2026\
**Author:** Claude Code\
**Goal owner:** kasunben\
**Governs:** [RFC 0013](../rfcs/0013-shadcn-as-the-base.md), [epic 23](../epics/shadcn-base.md) (23.1 to 23.15)\
**Research:** [0019](../research/0019-adopting-shadcn.md)

---

## Goal

The common components of `@sovereignfs/ui` stand on shadcn/ui and a behaviour library others maintain, look like Sovereign, and are used by core and
every app without their pages being rewritten.

## Definition of done

- [ ] The 54 components of RFC 0013 are rebuilt, or removed with the owner's word; the five new ones exist
- [ ] A page downloads only what it uses, within the RFC's weight limits
- [ ] The rules, the guide, the upgrade note and the template say what is true
- [ ] A screen reader and a real phone were used on the main screens
- [ ] Core and the eight apps run on the release; epic 23 is ✅

## Decisions locked

| Decision          | Choice                                                                                                             | Rejected alternative and why                                                                        |
| ----------------- | ------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------- |
| How far           | All 54 components with a counterpart (the owner, 2026-12-22)                                                       | New components only: two generations for good                                                       |
| What apps see     | The same names and props                                                                                           | shadcn's own: about 2,600 uses rewritten                                                            |
| Tailwind          | Compiled inside `packages/ui`                                                                                      | In every app: eight setups to keep                                                                  |
| Behaviour library | Base UI (the owner, 2026-12-22)                                                                                    | Radix: about 25 to 40 KB lighter, but no longer shadcn's default, and each app must pass it a nonce |
| Identity          | Hanken Grotesk, our colours, heights and focus outline                                                             | shadcn's defaults: Sovereign would look like any other                                              |
| Release           | Minors of `0.x`, prereleases between legs 2 and 4                                                                  | One `1.0.0`: apps wait for everything                                                               |
| Branches and PRs  | Legs 2 to 6 on one branch, `feat/shadcn-base`, and one pull request, a commit at each step (the owner, 2026-12-22) | One pull request for each leg                                                                       |
| The first step    | Splitting the package                                                                                              | Last: every page would carry the new library until then                                             |

## Prerequisites

- RFC 0013 accepted by the owner (done, 2026-12-22).
- `feat/shared-ui-and-playground` merged and `ui` 0.113.0 published (with leg 1, which changes no look): the last version on the old base, and what apps stay on meanwhile.

## Legs

| Leg | Name            | Epic tasks             | Gate?                                                        | Done when                                             |
| --- | --------------- | ---------------------- | ------------------------------------------------------------ | ----------------------------------------------------- |
| 1   | Ground          | 23.1, 23.2, 23.3, 23.4 | No                                                           | The package is split and can be written with Tailwind |
| 2   | The pilot       | 23.5                   | **Yes: the owner accepts the look and the weight, or stops** | Five components on a real core page                   |
| 3   | Controls        | 23.6, 23.7             | Review in the playground                                     | Everything filled in or shown is on the new base      |
| 4   | Overlays, menus | 23.8, 23.9             | **Yes: the owner tries it in the playground**                | One overlay system; a prerelease tried in Tally       |
| 5   | The rest        | 23.10, 23.11, 23.12    | Review in the playground                                     | Nothing common is on the old base                     |
| 6   | Release         | 23.13                  | **Owner releases**                                           | `ui` and `create` published                           |
| 7   | The apps        | 23.14, 23.15           | **Yes: the owner reviews Tally before the others**           | Core and eight apps on the release                    |

## Leg detail

### Leg 1 — Ground

**Why here:** nothing visible changes, and it holds what can go wrong technically. 23.2 can be released alone, and makes every app lighter at once.

**Do not proceed if:** the split package does not build in the app template, or the stylesheet cannot stay out of apps' way without a layer.

### Leg 2 — The pilot

**Why here:** `Button`, `Input` and `FormField` are most of what apps use; `Menu` and `Dialog` are the hardest and heaviest.

**Technical notes:** core's Settings page was photographed and measured for research 0017, so it can be compared. Old and new overlays share
`overlay-shell.ts`'s Escape order until leg 4.

**Do not proceed if:** a limit of the RFC is passed. The look is the owner's to change at any time: they review it in the playground while the
work goes on (2026-12-22).

### Leg 3 — Controls

**Why here:** each is small, and forms are where a mixed look shows first.

**Technical notes:** core is not promoted to `main` between here and the end of leg 4, unless the owner accepts a mixed look; an urgent repair to `ui`
goes on a branch from `ui-v0.113.0`.

### Leg 4 — Overlays and menus

**Do not proceed if:** old and new overlays would both be left in a published version.

### Leg 5 — The rest

**Technical notes:** shadcn's calendar brings `react-day-picker`. Ours stays, in the new look, unless the comparison says otherwise.

### Leg 6 — Release

**Technical notes:** the changelog says what changes by itself for an app: the look, the weight, the arrow keys.

### Leg 7 — The apps

**Technical notes:** an app's own CSS for something `ui` now does is removed in the same commit. Fjord and Waymark first catch up with the versions
they missed (`docs/upgrade.md`).

## Risks

RFC 0013, "Risks". The largest is weight, and it is decided in leg 2, when five components are at stake and not 54.

## Kill criteria

If the pilot is not accepted, the workstream stops there. The split package, Tailwind's setup and `pnpm ui:upstream` stay useful for building new
components from shadcn's source, which is research 0019's option B; the five go back to what they were.

## Changelog

| Version | Date       | Change                                                                                                                                                     |
| ------- | ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0.1     | 2026-12-22 | Initial draft; accepted with Base UI                                                                                                                       |
| 0.2     | 2026-12-22 | Leg 1 done                                                                                                                                                 |
| 0.3     | 2026-12-22 | Legs 2 to 5 done; leg 6 checked as far as it can be without a phone, a screen reader and a release. The prerelease in Tally waits for the owner to publish |
