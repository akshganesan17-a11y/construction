# Site Money design system

The single source of truth for how the app looks, moves and speaks. Values live in `app/tokens.css`, styles in `app/globals.css`, components in `app/ui/`. `npm test` checks the parts a machine can check (`tests/design.test.ts`).

**The idea: one thing at a time.** The owner is on a phone between two sites. Each screen shows one important number or question, one main button, and plain rows below. Details open in a sheet and never push the page around.

## Colour
One blue for actions. Everything else is a warm neutral. Green, amber and red only carry meaning, and always come with words.

| Token | Light | Dark | Use |
|---|---|---|---|
| `--primary` / `--on-primary` | `#2447c8` / `#ffffff` | `#a9bbff` / `#101a45` | Main button, links, selected choice, current tab |
| `--primary-press` | `#1b389f` | `#c3d0ff` | Main button on hover |
| `--tint` | `#ebeffd` | `#232b49` | Quiet blue behind information and "Yes, same" |
| `--bg` | `#ffffff` | `#161412` | Page and sheets |
| `--surface` | `#f5f4f2` | `#211e1b` | Second buttons, side menu, tab track |
| `--raised` | `#ffffff` | `#2c2824` | The selected tab on its track |
| `--ink` / `--soft` | `#1d1b18` / `#66615a` | `#f6f3ef` / `#b0a99f` | Text / supporting text |
| `--line` / `--border` | `#e7e4df` / `#857f76` | `#37322d` / `#8a8278` | Row dividers / edges of inputs and choices |
| `--success`, `-bg` | `#0f7047`, `#e2f4ea` | `#6fd3a3`, `#16352a` | Money in, saved, margin |
| `--warning`, `-bg` | `#8a5200`, `#fff1d6` | `#f3bd63`, `#3d2f16` | Waiting, near the budget, check this |
| `--error`, `-bg` | `#b3261e`, `#fcebe9` | `#ff9d94`, `#43211e` | Late, over budget, failed, removing |

Dark mode follows the phone or laptop setting. Text is at least 4.5:1 and input edges at least 3:1 in both.

## Type
One family: **Anek Tamil** (Latin and Tamil). Weights: 400 text, 600 (`--medium`) labels and row titles, 700 (`--bold`) page titles and key figures.

| Token | Size / line | Use |
|---|---|---|
| `--text-1` | 13 / 16 | Pills, tab labels |
| `--text-2` | 15 / 20 | Supporting text |
| `--text-3` | 17 / 24 | Everything by default |
| `--text-4` | 20 / 24 | Section titles |
| `--text-5` | 28 / 32 | Page and sheet titles |
| `--text-6` | 40 / 44 | The one number on a screen |

## Space, shape, depth
- Space: `--s-1` 4, `--s-2` 8, `--s-3` 12, `--s-4` 16, `--s-5` 20, `--s-6` 24, `--s-8` 32, `--s-10` 40, `--s-12` 48, `--s-16` 64. Nothing in between.
- Corners: `--r-1` 8 rows and tabs, `--r-2` 12 buttons, inputs and notices, `--r-3` 24 sheets, `--r-full` pills and round buttons.
- Shadows: `--shadow-1` for the selected tab, `--shadow-2` for sheets and toasts. Nothing else floats.
- Touch: at least `--tap` 44. Main buttons and inputs `--tap-big` 52.
- Icons: `app/ui/icons.tsx` only. 24 grid, 1.75 line, round ends, no fill. No emoji.

## Motion
`--fast` 150ms presses and colour, `--normal` 200ms content and leaving, `--slow` 300ms sheets arriving. Easing `--ease`. Motion explains where something came from or went. With reduced motion on, all three are 0. The spinner and skeleton are the only things that loop.

## Components
| Component | Use | Rules |
|---|---|---|
| `Button`, `ButtonLink` | `primary`, `secondary`, `text`, `danger` | One `primary` in view on a page or in a sheet. While busy it says what is happening. When disabled its label says what is missing ("Choose a site") |
| `Field`, `Chips`, `FileField` | Inputs | Always a visible label. Chips for up to about 8 choices, a select beyond that |
| `Form` | Anything that saves | Keeps entries after an error. On success it clears, closes its sheet and shows a toast. `keep` leaves the message on the page |
| `Row`, `SheetRow`, `Rows` | Every list | Title, one line of detail, amount, at most one pill. An arrow means it opens |
| `Sheet`, `SheetButton` | Details, forms, confirming | Slides up on a phone, centred on a laptop. Closes with ×, Esc or a tap outside, and keeps what was typed |
| `Hero` | The one number of a screen | At most one per page |
| `Tabs` | 2 or 3 views of the same thing | Not for moving between pages |
| `Facts` | Label and value pairs | Money on the right |
| `Notice` | Needs reading before acting | Not for success, unless it must be kept |
| `useToast` | Confirms a finished action | Top of the screen, so it never covers a button. 4 seconds, 8 for errors |
| `Empty` | Nothing to show | Says why, and offers the next step |
| `Skeleton` | Loading a page | Shown at once through `loading.tsx` |
| `Notifications` | Turning phone notifications on or off | Only in My account. Asks the phone for permission only after a tap |
| `Meter` | Share of a budget or cash | Always with the figure in words. Amber from 80%, red over 100% |

**Cards are not part of this system.** Use a section title, rows and space. Removing something always asks first, in a sheet, with a `danger` button that names the action.

## Words
Short, friendly, action first. "Save and next", not "Submit". Buttons say what happens. Errors say what to do next and that nothing was lost. Money is `₹3,74,167`. Dates are `8 Dec`. No "please", no exclamation marks, no blame.

## Notifications
One question the person can answer now, with the amount and name first: "₹18,000 paid to Murugan. What was it for?" A newer one replaces the older one. Quiet from 10 at night to 7 in the morning, and one reminder in the evening only if something is waiting. Never for news or offers.

## Every screen, before it is finished
1. One primary action, and the most important information first.
2. Loading, empty, error, success and disabled states exist.
3. Works at 320px, on a phone and on a laptop, in light and dark.
4. Data that arrives by itself appears within 20 seconds, and never while a sheet is open.
5. Every control is at least 44px, labelled, and reachable by keyboard with a visible focus.
6. Every tap reacts at once. A lost connection keeps what was entered.
7. `npm test` passes.

## Adding to this file
Get approval before adding a new pattern, component or token. Then record it here in the same change.

## Printed sheets and tick lists
- **Table:** only for a sheet people print and sign, such as the wage sheet. Use `.scroll.sheet-table`, so a phone scrolls it sideways. Printing hides the menus and anything in `.screen-only`, and prints on landscape paper. Everywhere else, use rows.
- **Tick list:** `label.tick` with a checkbox, only where several can be chosen at once. For one choice, use a select or chips.

## Two languages
- Shared components pass their text through `Label`, which looks it up in `ui/locale.tsx`. Add the Tamil words there. A sentence with figures uses `Say` with both languages.
- Names, notes and amounts are never translated. `LanguageButton` switches, and the phone remembers the choice.
