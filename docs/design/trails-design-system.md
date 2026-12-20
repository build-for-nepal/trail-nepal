# Trails Nepal design system

Scope: **Plan My Trip first**, using tokens the rest of the public site can adopt
later. The admin panel keeps `.agents/rules/design-system.md` and is out of scope.

Target look: [`plan-my-trip-reference.png`](./plan-my-trip-reference.png) (22
screens). Where this doc and the picture disagree, this doc wins, and the
disagreement is listed below.

Status: **stage 1** (tokens, Button variants, this doc). Existing components are
not restyled yet; see [Stage 2](#stage-2-restyle-plan-my-trip).

---

## 1. Mood and the rules that follow from it

Calm, light, fresh, trustworthy, a roomy dashboard. Peaku is a friendly guide.

Kept: the Trails Nepal logo, brand green `#88B112`, Fraunces (headings), Poppins
(body), 16px button radius, the existing navigation, the existing page
background, Peaku.

1. **One filled green per screen.** It is the primary action. Everything else
   that is clickable is neutral (white or outlined) or quiet (no border).
   _Exception:_ the navbar button is global chrome and does not count.
2. **Selected = light green tint**, never solid green. A selected control also
   gets a check icon and dark ink text, because the tint border alone is too
   faint to carry the state (see section 4).
3. **No black tabs, and no green and black together.** Dark fills are not used
   for controls. (The navbar's `bg-black/40` over hero images is existing chrome
   and unchanged.)
4. **Primary buttons carry a white label on `#88B112`** (decision of 2026-12-20,
   section 4). This replaces the earlier ink-label rule.

---

## 2. Tokens

Defined in `frontend/src/app/globals.css`, in one `@theme static` block that is
additive: no existing token was renamed, merged or removed. Use them as normal
Tailwind utilities (`bg-page`, `text-ink-muted`, `rounded-button`, `shadow-soft`,
`text-h2`).

### Colour

| Token                          | Value                 | Use                                                  |
| ------------------------------ | --------------------- | ---------------------------------------------------- |
| `page`                         | `#EBF0F8`             | Page background. Matches the live pages.             |
| `surface`                      | `#FFFFFF`             | Cards, panels, modals, inputs                        |
| `line`                         | `#DDE3EC`             | Control and card borders                             |
| `line-subtle`                  | `#E3EAF4`             | Dividers inside a card                               |
| `ink`                          | `#272922`             | Body and heading text                                |
| `ink-muted`                    | `#606359`             | Secondary text (6.13:1 on white, 5.36:1 on page)     |
| `action`                       | `#88B112`             | The filled primary button                            |
| `action-hover`                 | `#7A9F10`             | Primary hover                                        |
| `action-ink`                   | `#FFFFFF`             | Label on `action` (white, see section 4)             |
| `green-ink`                    | `#5F7C0D`             | Green text or links on white (4.80:1)                |
| `tint`                         | `#F3F7E7`             | Selected chip, selected row, selected tab segment    |
| `tint-line`                    | `#CCDD99`             | Border of a selected control                         |
| `tint-ink`                     | `#4D6A00`             | Green text on `tint` (5.71:1)                        |
| `warn-surface` / `warn-line`   | `#FFF8E9` / `#F5D78E` | Warning banner                                       |
| `error-surface` / `error-line` | `#FCE8E8` / `#F5ABAC` | Error card and banner                                |

**Provenance.** `page`, `action`, `tint`, `tint-line`, `warn-*` and `error-*`
were sampled from the reference: the most common exact pixel colour in flat
regions at full resolution (2980px wide). `page` and `action` matched exactly
(`#EBF0F8`, `#88B112`). The others: tint `#F3F7E7` (selected chips and rows,
hundreds to thousands of pixels), tint line `#CCDD99`, warning `#FFF8E9` and
`#F5D78E`, error `#FCE8E8` and `#F5ABAC`. The remaining values (`line`,
`line-subtle`, `ink`, `ink-muted`) are the ones the Plan My Trip components
already use.

**`action-hover` was chosen, not sampled.** It is a slightly darker step of the
base green (`#7A9F10`). With the white label, a darker green raises contrast
(white on `#88B112` is 2.52:1; see section 4 for the accepted trade-off).

**Open items: warning and danger icon colours.** The reference's icons and banner
text are tiny and anti-aliased; the best pixel candidates (amber about `#BF9023`,
red about `#CC5959`) come from two or three pixels each and are not reliable.
They are **deliberately not tokens**. Banner text uses `ink`. Decide the icon
colours (and check each at 3:1 on its surface) before building banners.

### Radius, shadow, type, spacing

| Token             | Value                   | Use                           |
| ----------------- | ----------------------- | ----------------------------- |
| `rounded-control` | 12px                    | Inputs, selects, chips        |
| `rounded-button`  | 16px                    | Buttons (kept from the brand) |
| `rounded-panel`   | 20px                    | Cards and panels              |
| `rounded-modal`   | 24px                    | Dialogs and sheets            |
| `rounded-full`    | pill                    | Status badges only            |
| `shadow-soft`     | two-layer, about 6% ink | Cards                         |
| `shadow-overlay`  | larger, about 16% ink   | Modals and popovers only      |

| Type token     | Size / line | Font                        | Use                                          |
| -------------- | ----------- | --------------------------- | -------------------------------------------- |
| `text-display` | 32 / 36     | Fraunces 600                | Welcome and empty-state titles               |
| `text-h1`      | 24 / 30     | Fraunces 600                | Page title                                   |
| `text-h2`      | 20 / 26     | Fraunces 600                | Section and modal title                      |
| `text-h3`      | 16 / 22     | Fraunces 600                | Card and row title                           |
| `text-body`    | 14 / 24     | Poppins 400, 500 for labels | Everything else                              |
| `text-caption` | 12 / 18     | Poppins 400                 | Meta rows. **Nothing is smaller than 12px.** |

**Spacing** has no new tokens. Use Tailwind's 4px scale: gaps of 8, 12, 16, 24
and 32; card padding 20 on mobile and 24 on desktop; 24 between sections.

Existing tokens with similar names are untouched: `--radius-card` (1rem),
`--shadow-card`, `--color-warning`, `--color-danger`, and the shadcn
`--primary`, which stays near-black on purpose (section 5).

---

## 3. Component rules

Status key: **built** = a rule you can apply now. **planned** = the screen exists
only in the reference; this is the intended rule and nothing is built.

### Buttons (built)

New `Button` variants in `frontend/src/components/ui/button.tsx`. Existing
variants and sizes are unchanged, because the admin panel and other pages use
them.

| Role      | Variant             | Look                                                |
| --------- | ------------------- | --------------------------------------------------- |
| Primary   | `variant="brand"`   | `action` fill, white label, `action-hover` on hover |
| Secondary | `variant="neutral"` | White, `line` border, `ink` text                    |
| Ghost     | `variant="quiet"`   | No border, `ink-muted`, `ink` on hover              |

Use `size="md"` (44px tall, 16px radius, 600 weight). The existing `secondary`
(grey fill), `ghost`, `outline` and `destructive` variants are _not_ the design
system's secondary or ghost; do not use them on Plan My Trip.

Never two `brand` buttons on one screen. Dangerous actions are `neutral` with red
ink, never filled.

### Chips and selected state (built)

Unselected: white, `line` border, `ink` text. Selected: `tint` fill,
`tint-line` border, `tint-ink` text **and a check icon**, with `aria-pressed`.
Radius `control`, or `full` for pill chips as in the reference.

### Cards (built)

`surface`, `line-subtle` border, `rounded-panel`, `shadow-soft`. Actions inside a
card are `neutral` or `quiet`. A card may hold the screen's `brand` button only
if it is the single result. Hover lifts; it does not turn the border green.

### Warning banner (built)

Full width inside the content: `warn-surface` fill, `warn-line` border,
`rounded-control`, `ink` text. Its action is `neutral`, never green. Icon colour:
open item (section 2).

### Modal (built)

`surface`, `rounded-modal`, `shadow-overlay`, dim backdrop. Title in `text-h2`.
Footer: `neutral` on the left, one `brand` on the right. At most one Peaku.

### Empty and error states (built)

Centred card: Peaku, a `text-h2` or `text-display` title, one `ink-muted` line,
one `brand` action ("Try again", "Plan my own trip"). Errors use `error-surface`
and `error-line` for the container only; the button is still `brand`, never red.

### Where Peaku appears (built)

Welcome and empty (map pose), loading (binoculars), save success and
link-not-found (save and welcome poses). One per screen. Never in the navbar,
never beside a warning banner. Copy is short and first person. Assets:
`public/images/mascot/` and `src/assets/trivia/`.

### Planned (reference only; build nothing yet)

- **Segmented tabs** (Day / Map / Packing, Peaku / Timeline): white track with a
  `line` border; active segment `tint` with `tint-ink`; inactive `ink-muted`.
  No dark or solid-green fill. Add the shadcn `tabs` primitive then, restyled.
- **Day timeline row:** numbered circle (`tint` current, `line` others), title
  `text-h3`, one `text-caption` meta line in `ink-muted`; selected row `tint`.
- **Day editor:** hero image, a row of four metric tiles, a "Plan for the day"
  card with rows and `quiet` "Add activity / note" actions; the screen's one
  `brand` is Save trip.
- **Chat panel (Peaku):** a left column of filters and messages; Send is
  `neutral` unless it is the screen's only action.
- **Map view, packing list, saved/share states, shared read-only view, link not
  found, phone layouts:** follow the rules above; the phone layouts use one
  `brand` button pinned to the bottom of the screen.

---

## 4. Contrast (WCAG AA: 4.5:1 normal text, 3:1 large text and UI parts)

Decision (2026-12-20): **keep `#88B112`, use a white label on filled brand
buttons.** See the decisions list at the end of this section.

| Pair                                      | Ratio       | Result                                                                                 |
| ----------------------------------------- | ----------- | -------------------------------------------------------------------------------------- |
| White on `#88B112`                        | 2.52        | Fails AA (4.5:1) for small text. **Used for the primary label, accepted knowingly.**   |
| `ink` `#272922` on `#88B112`              | 5.85        | Passes. No longer the primary label; still the body text colour.                       |
| `green-ink` `#5F7C0D` on white            | 4.80        | Passes                                                                                 |
| `green-ink` on `tint`                     | 4.40        | **Fails.** Use `tint-ink` on tint.                                                     |
| `tint-ink` `#4D6A00` on `tint`            | 5.71        | Passes                                                                                 |
| `ink` on `tint`                           | 13.51       | Passes                                                                                 |
| `ink-muted` on white / page               | 6.13 / 5.36 | Passes                                                                                 |
| `tint-line` `#CCDD99` on white            | 1.46        | Decorative only. Selection also needs the tint fill, `tint-ink` text and a check icon. |
| `#88B112` as text or sole border on white | 2.52        | Fails. Never green text; use `green-ink`.                                              |

Also not to be used for text: `#8A8F83` (3.31 on white), and the current
`#719900` / `#75962A` (about 3.4).

### Decisions (2026-12-20)

1. **Brand green filled buttons use a white label on `#88B112`.** This replaces
   the earlier rule of the ink label `#272922` on green. Approved by the product
   designer on 2026-12-20, matching the approved Plan My Trip design. Known
   trade-off: white on `#88B112` is 2.52:1 contrast, below WCAG AA 4.5:1 for
   small text. Accepted knowingly; revisit if accessibility testing requires it.
2. **The "Log In" button in the top navigation is an intentional exception to the
   `brand` button variant:** brighter green (`#8cc63f`), fully rounded, with a
   shadow, and no white border. The navigation is kept as it is.

---

## 5. Shadcn status

`frontend/src/components/ui/` has **17** primitives: badge, button, card, chart
(a stub, not shadcn's), checkbox, command, dialog, dropdown-menu, form, input,
input-group, label, select, separator, sheet, switch, textarea. Missing and
likely needed: tabs, alert, toggle-group, skeleton, tooltip.

`frontend/AGENTS.md` still says "Present today (9)". That count is stale; it was
not edited in stage 1.

`--primary` is shadcn's near-black and is **left alone on purpose**. Anything
that reads `bg-primary` (the `default` Button, a freshly added shadcn `tabs`)
renders black. That is the source of the "black tab" risk, so Plan My Trip uses
the explicit variants above, and any new shadcn primitive must be restyled with
these tokens when added.

---

## 6. Audit: where Plan My Trip departs from this today

Current state at the start of stage 1, for stage 2 to fix:

- **Green budget.** The 3-match results screen has five filled greens: Find My
  Trip, three "See More" buttons, and the navbar button. Each option also has
  green-outlined Save and Share, and green option headings. Empty and error cards
  add a filled green CTA beside Find My Trip. The share modal has a filled Copy
  plus a green-outlined Share.
- **Black tabs.** None exist in the code: the Day / Map / Packing tabs are not
  built. The risk is the shadcn default (section 5).
- **Selected state** is already a tint, but its text is green on tint at low
  contrast (`#8EB125` at about 2.4:1).
- **White on green** labels on the off-brand greens (`#82B300`, `brand-primary`)
  should move to `action` with the white label. White on `#88B112` is now the
  approved primary label (section 4); the navbar `#8CC63F` button is an approved
  exception.
- **Radius** is a mix of `rounded-lg`, `rounded-xl`, `rounded-2xl`, `rounded-full`.
  Cards use `rounded-full` buttons; the form uses 12px.
- **Text below 12px** (9, 10 and 11px) in the match cards.
- **Page background** `#EBF0F8` is hard-coded in each page's `<main>`.

## 7. Follow-up cleanups (not part of stage 1)

Listed, not done. Each is its own change.

- At least 8 greens: `--color-brand-green #88b112`, `--color-brand-primary`
  (declared **twice**: `#8dc63f` then `#8eb125`), `--color-trail #84b829`, plus
  hard-coded `#82B300`, `#8cc63f`, `#719900`, `#75962A`, `#5F7C0D`. Merge onto
  `action`, `green-ink`, `tint-ink`. The navbar Log In button keeps `#8cc63f` on
  purpose (section 4, decision 2), so leave it out of the merge.
- `--color-surface-100` is declared twice.
- `.input` in `globals.css` is broken: it wraps hex tokens in `rgb(var(...))`.
- About eight hard-coded neutrals (`#272922`, `#606359`, `#8a8f83`, `#34392B`,
  ...) to move onto `ink` and `ink-muted`.
- Direct `DropdownMenu` import from `radix-ui` in the month picker; use
  `ui/dropdown-menu`.
- The existing `destructive` Button variant is a red tint, not red ink on white.
- `--color-text-primary` and `--color-text-secondary` overlap `ink` and
  `ink-muted`.
- Dark-mode variables exist and nothing uses them.

## Stage 2: restyle Plan My Trip

Not started. Plan:

1. **Plan My Trip components**
   - `PlanMyTripForm`: chips and difficulty buttons use `tint`, `tint-ink` and a
     check; submit is `brand` `md`; Clear is `quiet`.
   - `PlanMyTripLayout`: replace the `rounded-full` and `#82B300` buttons; error
     and empty cards per section 3.
   - `MatchCards`: "See More", Save and Share become `neutral`.
   - `SharedTripView`, `PlanMyTripWelcome`, `PlanMyTripLoading`: tokens only.
2. **Page backgrounds** in `plan-my-trip`, `shared-trip` and `saved-trips` use
   `bg-page`.
3. **Modals** `common/LoginToSaveModal` and `common/ShareTripModal` use
   `rounded-modal`, `brand` and `neutral`. They are shared with saved-trips, so
   check that page too.
4. **Check:** at most one filled green per screen outside the navbar; small green
   text at 4.5:1 or better; no text under 12px.
5. Cleanups from section 7, as separate commits.
