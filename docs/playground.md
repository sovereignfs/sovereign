# The playground

Whole app screens on the frame every app shares, with sample data, for reviewing and adjusting the suite's layout before it is
released in `@sovereignfs/ui`. Storybook answers "is this component right?"; the playground answers "is this screen right?".

```bash
pnpm playground     # http://localhost:6007
```

It has no sign-in, no database and no core, and it is never published or put in the image. It reads `packages/ui` from its source, so
an edit there shows as it is saved.

## Using it

The toolbar chooses the screen, its state, the width and the theme. All but the theme are in the address
(`/list?state=long&width=phone`), so a view can be reloaded or given to someone else. The screen is in a frame of its own with a real
width, so a phone's layout is the one a phone draws. **Open alone** shows the screen without the toolbar (`/screens/list?state=long`).

| Screen                | What it stands for                                                                |
| --------------------- | --------------------------------------------------------------------------------- |
| Base                  | An app's home: a title with one action, what is next, the ways into the rest      |
| List                  | One list, narrowed and opened in the right column                                 |
| Settings              | The settings dialog over a page: a form, switches, a dangerous action             |
| Lists beside the page | A column of lists between the sidebar and the page, as Tusk's Desk has            |
| Full area             | A page that is one area to the edges: a map (Waymark), an editor (Fjord), a board |

## Adjusting and releasing

1. Look at a screen in every state, on a phone and in both themes.
2. Change the component in `packages/ui`, never the screen's look.
3. Release `ui` as usual ([releasing](releasing.md)); each app takes it when it updates.

## Rules

- **One frame for every app** (decided 2026-12-22): `AppFrame`. Apps differ in what is in the sidebar and the page. A page that needs the
  whole area has it inside the frame.
- **A screen is made only of `@sovereignfs/ui`.** No stylesheet, `style` or `className`; a test fails when there is one. A screen that
  needs CSS has found something the design system lacks.
- **A screen is here when at least two apps need its shape**, or, as _Lists beside the page_ is for Tusk, to show that an app can
  move to the frame. It shows every state in the toolbar.
- **Nothing in it works.** A button may open and close what is on the screen; it keeps nothing.

To add one: a component in `apps/playground/src/screens/`, its row in `src/catalogue.ts` and in `src/screens/index.ts`. The tests then
draw it in every state.

## What the screens found

Building them, and reading the frames of Shopper, Plainwrite, Tusk and Waymark, showed what the frame could not do. All of it is closed in
`@sovereignfs/ui` 0.112.0:

| What was missing                                               | Who needed it             | Now                                             |
| -------------------------------------------------------------- | ------------------------- | ----------------------------------------------- |
| A second column of navigation, reachable on a phone            | Tusk                      | `AppFrame`'s `secondary`                        |
| A coloured dot before a sidebar row                            | Waymark                   | `AppSidebarItem`'s `dot`                        |
| The phone's drawer closing when _New …_ opens a dialog         | Shopper, Plainwrite, Tusk | It closes on every row                          |
| Footer links that do not load the page again                   | Every app with a footer   | `MobileFooter`'s `renderLink`                   |
| A way to close the right column at every width                 | Every app with a detail   | `PageHeader`'s `onClose`                        |
| The same space under a title as between the page's other parts | Every page                | A `PageHeader` in a `Stack` has the stack's gap |
| A full-area page's title on two lines                          | Full-area pages           | `HeaderFooterLayout`'s `headerHeight="auto"`    |
| The wordmark, which each app kept a copy of                    | Every app                 | `Wordmark`                                      |

The frames of Fjord, Wallet, Ledger and Tally have not been read yet. A gap found from here on is a row in a list under this one until it
is closed.
