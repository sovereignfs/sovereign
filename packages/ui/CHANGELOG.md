# Changelog: @sovereignfs/ui

What changed in each version of the Sovereign design system, newest first, in the form of [Keep a Changelog](https://keepachangelog.com/en/1.1.0/);
versions follow [semver](https://semver.org/). A version's section is written in the change that sets the version, dated that day,
and becomes the release notes when the version is published. This file starts at 0.96.0; earlier versions are in the repository's
history and tags.

## [0.114.0] - 2026-12-22

Components drawn from shadcn/ui's source, on Base UI (RFC 0013). Names and props are the same. `docs/upgrade.md` says what an app that
reaches into a component's markup should look at.

### Added

- `Skeleton`, `Separator`, `InputGroup`, `InputOTP`, `ToggleButton` and `ToggleButtonGroup`: what apps wrote by hand. The guide says which to use when.
- The arrow keys, Home, End and an item's first letters move through a `Menu`. Opened from the keyboard, it starts on its first item.
- `Menu` stays inside the window: where it would not fit under its trigger it opens above it, and it is no longer cut off by a
  container that scrolls.
- `OverlayHeader` has a `variant` for the header of a dialog.
- `SegmentedControl` answers the keyboard as native radios do: one stop for Tab, and the arrow keys, Home and End choose.
- The same keys in every other menu: `ContextMenu`, `UserMenu` and `Menubar`, whose menus the left and right arrows go between.
- `Tabs` is one stop for Tab: the arrow keys, Home and End move between the tabs, and Enter or Space chooses.
- `NavigationMenu`: the arrow keys reach its links too, and the down arrow goes into a panel. `renderLink` is also given the link's class.
- `Combobox` opens on what is chosen, and with the arrow keys; in it, `Command` and `SuggestionInput` the marked option is scrolled into view.
- `DatePicker` and `DateRangePicker` open with focus on the chosen day, or today, and give it back to the field. `Calendar` has
  `focusOnMount` for one that an app opens itself.
- A toast may have an `action`, such as `Undo`, and its time stands still while the pointer or focus is on it.

### Changed

- In the dark theme the backgrounds of `Alert`, `Badge`, `StatusBadge`, `SystemBanner` and what else is an error, a warning, a success or
  news are quiet, dark tints, not strong blocks of colour. The primitives `--sv-red-950`, `--sv-amber-950`, `--sv-green-950` and
  `--sv-blue-950` are new.
- A `Card` with `padding="lg"` has 20px inside on a phone, not 32px, and the button of an `EmptyState` stands clear of its text.
- The sign-in forms' labels look and sit as `FormField`'s do, and the box for the terms is a `Checkbox`'s. The account panels' text is 14px, as other text
  under a heading is, and the open sessions are a `List`.
- The code of the second step of signing in is an `InputOTP`: its boxes are joined, the arrow keys go between them, and it takes a code that a phone
  fills in whole.
- `Button`, `ButtonLink`, `Input`, `FormField`, `Menu`, `Dialog`: rebuilt. A field with `aria-invalid` has a red border, and a label
  stands 6px from its field, not 4.
- Rebuilt too: `Textarea`, `Label`, `Select`, `Checkbox`, `RadioGroup`, `Toggle`, `SegmentedControl`, `Slider`, `ButtonGroup`, `Alert`,
  `Badge`, `Avatar`, `Card`, `EmptyState`, `Item`, `Kbd`, `Progress`, `Spinner`, `Table`, `Pagination`, `Breadcrumb`, `Typography`,
  `AspectRatio`. A chosen radio is filled, as a ticked checkbox is, and the icon of an `EmptyState` stands on a tile.
- Rebuilt on the same ground as `Dialog`: `ConfirmDialog`, `FormDialog`, `Drawer`, `Sheet` and `PhotoViewer`; and `Popover`, `HoverCard`,
  `Tooltip`, `Toast` and `OverlayHeader`. A `ConfirmDialog` starts on Cancel. A `Tooltip` is dark on light, waits a moment, keeps
  inside the window and wraps when it is long. A panel under a `Popover`'s trigger is 4px from it, not 8.
- Rebuilt on the same ground as `Menu`: `ContextMenu`, `Menubar` and `UserMenu`; and `Tabs`, `NavTabs`, `NavigationMenu`, `Combobox`, `Command`
  and `SuggestionInput`. All tabs have one weight, so that choosing one moves none. `Command` is a panel near the top of the window, on a
  phone too, and no longer a dialog with a header. The list of a narrow `Combobox` or `SuggestionInput` is at least 224px wide.
- Rebuilt too: `Accordion`, `Collapsible`, `Calendar`, `DatePicker`, `DateRangePicker`, `DataTable`, `Resizable`, `ScrollArea`, `Message`,
  `MessageScroller` and `Marker`. The line between two `Resizable` panels is 1px, with a grip on it, and no longer 12px; what can be
  pressed is 13px.
- The panel of a `UserMenu` is a `menu` with the person's name as its description, and no longer a `dialog`. A `Menubar` is a `menubar` of
  `menuitem`s, and no longer a `navigation` of buttons.
- A `ConfirmDialog` is no longer the browser's `<dialog>`: a test finds it by `role="dialog"`.
- A floating `Menu` is a `menu` and no longer a `dialog` with a `menu` in it, for a screen reader and for a test that looks for it.
- The package has two dependencies, `@base-ui/react` and `class-variance-authority`, which install with it.

### Fixed

- A `Table` wider than a phone made the whole page that wide when a cell held something placed by its position, such as a heading only a
  screen reader reads.
- The code of a `RecoveryKit` ran out of its box in a narrow card, and the white behind a `QrCode` was as wide as the form it was in.
- In the dark theme the track of a `Progress`, the icon's tile in an `EmptyState`, and the empty profile picture and the backup codes of
  the account panels could not be told from the card they are on.
- A long word or address in an `Alert` ran out of it.
- Closing an overlay whose own content took focus first did not end, in Safari above all.
- On a phone, a row of `Tabs` or `NavTabs` that scrolls starts with the chosen tab in view.
- `Command` went through its items in the order given and not as grouped, so that the arrow keys jumped about.
- Enter that ends a word of an input method (Japanese, Chinese) chose an option in `Combobox`, `Command` and `SuggestionInput`.
- What the browser draws itself, such as a scrollbar or a native checkbox, was light in the dark theme of an app that did not set `color-scheme`: the
  tokens set it now.
- The titles of the groups in a `NavList`'s phone list touched the edge of their card.
- A `Calendar` could not be reached with Tab when today was outside `minDate` and `maxDate`, or after a button had turned the month, and
  the arrow keys lost focus at a day that cannot be chosen.
- What is in a `Collapsible` had the focus rings of its fields cut off at the sides.
- The panels of a `Resizable` were wider together than what they are in, by the lines between them.
- A `Popover` was cut off by a container that scrolls, and closed when something opened from it was pressed.
- Focus left in a `Popover` that closed was lost, and now goes back to its trigger.
- A `Tooltip`'s words were tied to a wrapper and not to the control, so a screen reader did not read them.
- One press of Escape could close two overlays, one over the other.
- Under a finger, the part of a `Checkbox` that can be pressed stood beside the box and not over it: pressing the box itself did nothing.
  It is now a full touch target, centred on the box, and a `RadioGroup`'s is too.
- Two `Checkbox`es with the same label on a page: pressing the second's label ticked the first. Each has an `id` of its own now.

## [0.113.0] - 2026-12-22

The ground for components taken from shadcn/ui (RFC 0013). Nothing looks or behaves differently, and an app changes nothing.

### Changed

- The package is published file by file, in place of one bundle. A page loads the components it uses and no others: a page with one
  `Button` carried 29 KB of script (gzipped) from the package, and now carries almost none; its styles went from 4.0 KB to 0.9 KB.
- A component that needs no browser is no longer marked `'use client'`, so it stays on the server when a Server Component uses it.

### Added

- `tokens.css` also brings the stylesheet the components from shadcn/ui will be drawn with. It is compiled here: an app needs no
  Tailwind, and its classes all begin `ui:`, which are internal.
- shadcn/ui's licence, in `NOTICE`.

## [0.112.0] - 2026-12-22

### Added

- Layout components, so that a page needs no spacing of its own: `Stack` (one under the other), `Row` (side by side, wrapping),
  `Grid` (equal columns, one on a phone, or as many as fit), `Section` (a titled part of a page, named by its heading),
  `FormLayout` (a form's fields, its buttons, then what came of it) and `List` with `ListRow` (a framed list, each row with its
  actions). The gaps are six names, `xs` to `2xl` (`LayoutGap`), over the spacing tokens. The guide has a settings page
  and a list written whole with them.
- `Wordmark`: an app's name as its mark and its link home, for the `brand` of `AppFrame` and `Header`. It is the block each app kept a copy
  of, so an app can delete its own.
- `AppFrame` takes a second column of navigation (`secondary`), beside the sidebar on a wide screen and in the drawer on a phone.
- `AppSidebar`: a row may have a `dot` of a colour in place of an icon.
- `MobileFooter`, and so `AppFrame`'s `footer`: `renderLink`, for a router's own link. Without it a footer link loads the whole page.
- `PageHeader`: `onClose` (and `closeLabel`), a cross on a wide screen and the back button on a phone.
- `HeaderFooterLayout`: `headerHeight` and `footerHeight` may be `'auto'`, the height of what is in them.
- `--sv-control-height-sm`, `-md` and `-lg` (32, 36 and 40px, all 44px where the pointer is a finger): the one height of everything pressed or
  typed in, for an app's own controls too.
- `Button` and `ButtonLink`: `iconOnly`, a square for one icon.
- `FormDialog`: a small dialog to fill in and send (_New list_, _Rename_): a title on every screen, the fields, and Cancel beside the main button.
  It starts in the first field and is the same card on a phone. `MarkdownEditor`'s link and image dialogs are made of it.
- `Dialog`: `phone="card"`, the same box on a phone in place of the whole screen.
- `AppFrame`: `sidebarCookie`, the value of the cookie `sv.sidebar.<appId>` that the sidebar's choice is now also kept in. With it the server
  draws the sidebar as it was left, and a page load does not show it change.
- `Textarea`: `bare`, with no box of its own, for a page that is one text to write.

### Changed

- `AppSidebar` tells `onNavigate` of its _+ New …_ row also when it calls `onClick`, so `AppFrame`'s drawer closes on it. An app that gave the
  row a false address to have that can take it away.
- A `PageHeader` that is a part of a `Stack` has the stack's gap under it, and not its own margin as well.
- **Controls in a row are level.** Buttons, fields, pickers, `SegmentedControl`, `QuantityStepper`, `TagInput` and the header's buttons take
  the shared heights. Under a finger the fields are now 44px, as the buttons already were. `SegmentedControl` and `QuantityStepper` have the
  corners of a button and not a pill's, so an instance's corner setting reaches them.
- **Rows of menus and navigation are 36px with a mouse** (`Menu`, `Combobox`, `Command`, `NavList`, `SettingsDialog`, `Item`, `Calendar`'s
  days), as `AppSidebar`'s were, and 44px under a finger. `NavList` and `SettingsDialog` write theirs in the sidebar's colour and weight.
- `Card`'s `md` padding is 16px and not 20px: the inset of `ListRow` and `Alert`, so that what is in them starts on one line.
- `PageHeader`'s title on a phone is 20px and not 16px, which was smaller than the sections' titles under it; on every screen it is level with its action.
- **`AppFrame` and `useAppSidebar` keep one sidebar choice for the app**, not one for each kind of page, so only the two sidebar buttons change it.
  `pageKind` is not used any more and can be left out. A choice made before is forgotten once: the sidebar opens full.
- **`Dialog`, `ConfirmDialog` and `FormDialog` have a new look**: a 14px radius, 16px of room, a 16px title in medium weight, the buttons in a tinted
  footer under a line, no shadow, and the page behind lightly dimmed and out of focus (`Drawer` too). A `header` on a wide screen has no line under
  it. An app that sets its own padding inside a `Dialog` to match the old 24px should check it.
- `--sv-color-scrim` is lighter, for use with the new `--sv-overlay-blur`; `--sv-shadow-dialog` is new, and `none` unless a theme preset sets it.
- `AppSidebar` on the rail has a line between its blocks, and its icons are centred.
- `Tabs` and `NavTabs` look the same, and every control answers a pointer at one speed (`--sv-motion-duration-fast`).

### Fixed

- `Table`: the end of the last column was always faded, also when the whole table fitted. The fade, there and in `NavTabs`, is drawn only
  while there is more to scroll to.
- `DataTable`: a sortable heading over a column set to the end stands over its figures.
- In the dark theme a ticked `Checkbox` and `CheckableListRow` showed no tick, a `Toggle` that was on no knob, and `NotificationsPanel`'s count
  could not be read.
- `Button` with an icon, or `loading`, was 2px higher than one without.
- `Header` and `MobileHeader`: the avatar stands as far from the bell as the bell from the launcher. `NotificationsPanel`'s bell is the size of
  the launcher's icon, and its count sits on the bell and not in the corner of its button.
- `Calendar`'s days, `Pagination`'s numbers, `StepStrip`'s steps, `CardTile`'s _New_ tile and `UserMenu`'s initials were in the browser's own
  typeface. `tokens.css` now gives every `button`, `input`, `select` and `textarea` the design system's, an app's own too, unless a rule names another.
- `Textarea` and `CodeTextarea` no longer make iOS zoom the page.
- Small text in `Calendar`, `SuggestionInput`, `QuantityStepper`, `IconPicker` and `NotificationsPanel` has a contrast of 4.5:1.
- `Dialog`, `Drawer` and `Sheet`: one that closes as it opens another no longer takes focus back out of the one that opened, and the second
  gives focus back to what opened the first when its own opener is gone.

## [0.111.2] - 2026-12-16

### Changed

- 27 icons are drawn as Lucide 1.88 draws them (among them `apple`, `credit-card`, `database`, `eye-off`, `inbox`, `link`, `send`,
  `smartphone`, `undo-2` and `redo-2`): small changes to their paths, the same names and sizes.

## [0.111.1] - 2026-12-15

### Fixed

- `AppFrame` draws a phone's frame from the first paint. The server cannot know the screen's width, and the frame drew the wide
  screen's header and sidebar until the page's script had read it, so on a phone the sidebar covered most of the screen until then
  (over two seconds on a full load). Until the width is known it now sends both the wide screen's chrome and the phone's header
  and footer, and a media query at the same 768px breakpoint hides the one that does not fit; once it is known only that one is
  drawn, as before. A header or footer that is hidden this way no longer publishes its height (`--sv-shell-header-height`,
  `--sv-shell-footer-height`) or takes back the one the drawn one published.

## [0.111.0] - 2026-12-10

This version carries 0.110.1 and 0.110.2, which were set on `develop` and never published.

### Added

- `DeviceVaultSetup`, `DeviceVaultUnlock`, `DeviceVaultOffer` and `DeviceVaultControl`: the screens of an app's device vault (setup with a
  passphrase and an optional passkey, "{app} is locked" with Unlock and Use your passphrase, an offer of a passkey once the passphrase has
  opened a vault that has none, and a control for passkeys, the passphrase, locking now and erasing). They take props and call callbacks, and know nothing of WebAuthn; the vault is `@sovereignfs/pwa`'s
  (`useDeviceVault`, `DeviceVaultGate`).

## [0.110.2] - 2026-12-07

This version carries 0.110.1, which was set on `develop` and never published.

### Fixed

- `Textarea` with `autoGrow` fits its height to its text again when its width changes, not only when its text does. A page
  first laid out at another width kept the height measured there: a one-line title measured in a sliver of its width, as on a
  phone drawn as a desktop until its viewport is known, stayed many lines tall once the sidebar folded away. Where there is no
  `ResizeObserver` it is fitted only when its text changes, as before.

## [0.110.1] - 2026-12-07

### Fixed

- `Header` (and so `AppFrame` on a wide screen) leaves more room between the launcher, the bell and the avatar: they sat
  close enough to read as one control. They are now spaced as `MobileHeader` spaces its bell and avatar.

## [0.110.0] - 2026-11-30

This version carries 0.108.0 to 0.109.1, which were set on `develop` and never published.

### Added

- `MarkdownEditor`, from the entry `@sovereignfs/ui/markdown-editor`: a rich view and a Markdown view of one text, switched at
  any time, with a toolbar, keys, Markdown typed as formatting, lists with boxes to tick, tables, links and images. The text is
  written only when a person changes it, and what they did not change keeps its bytes. A text the rich view would change is
  shown there read only, with the reason. Nothing of a text runs or is fetched: raw HTML is shown as text, a link is not
  followed, and an image shows only the address the app's `imageSrc` gives for it. It adds no `<style>` element.
- Icons `strikethrough`, `text-quote`, `image`, `undo-2` and `redo-2`.
- `@sovereignfs/ui/markdown`, an entry with no React and no `'use client'`: `checkMarkdownRoundTrip(text)` says whether the
  rich Markdown editor can hold a text without changing a byte of it, and if not, why, naming lines (raw HTML, footnotes,
  reference-style links, mixed line breaks, formatting that would be rewritten). `describeMarkdownIssue` puts a reason in words.
- Its optional peers, needed only by it and the editor: `mdast-util-from-markdown`, `mdast-util-gfm`,
  `mdast-util-to-markdown`, `micromark-extension-gfm` and ProseMirror's libraries (see the guide).

## [0.109.1] - 2026-11-29

This version carries 0.108.0 and 0.109.0, which were set on `develop` and never published.

### Fixed

- `SourceEditor`, in a text taller than its box: the keys that move the caret by a page (Page Up and Page Down on Windows and
  Linux; with Option or Shift on a Mac) move it by what the box shows, where it had stayed put or the browser would have taken it
  to the end; and the box follows the caret after many lines are put in at once.

## [0.109.0] - 2026-11-29

### Added

- `CompareView`: two texts side by side with the changed lines and words marked, one under the other on a phone, unchanged
  stretches folded away until asked for.
- `MergeView`: a three-way merge of text for a person to resolve. Changes one side made are applied and marked; each conflict
  waits for a choice (one side, both, or a text written), and the app is given the merged text once none is open.
- `@sovereignfs/ui/text`, an entry with no React and no `'use client'`: `diffLines`, `diffWords`, `splitLines`, `joinLines`,
  `mergeText` and `resolveMerge`, for a server or a job as well as a page. Lines keep their line breaks, byte for byte.

## [0.108.0] - 2026-11-29

### Added

- `SourceEditor`: plain text with Markdown or MDX colours, a `textarea` over a coloured copy, so that editing is the
  browser's own. Every line keeps its own line break, and a byte order mark and a missing final line break stay. Tab leaves
  the field; Ctrl or Cmd with `]` and `[` indents and outdents; Enter goes on with a list or a quote. It writes no style
  element or attribute.
- The tokens `--sv-color-syntax-marker`, `-heading`, `-link`, `-code` and `-keyword`, for its colours.

## [0.107.4] - 2026-11-26

### Security

- A password could end up in the address. A form pressed before its script had run, on a slow connection for example,
  was sent by the browser itself: a GET with every named box in the address, which the history and a reverse proxy’s
  access log can keep. The submit button of `AuthButton`, and the buttons of `ChangePasswordForm` and
  `LinkSovereignPanel`, are now off until the page is running, which also stops the Enter key. An app’s own forms that
  use `AuthButton` are covered with it. A form meant to work without a script (`action={serverAction}`) uses `Button`.
- A script that sends a form itself, past its button, now sends it by POST, with nothing in the address: `AuthForm`,
  `ChangePasswordForm`, `LinkSovereignPanel` and the password step of `TwoFactorPanel`. `AuthForm` is `method="post"`
  only when it is given neither a `method` nor an `action`; an app that counted on the browser’s GET gives it
  `method="get"`.

### Fixed

- `SignInForm` sends what is in its boxes. A password manager can fill them without telling the page (AutoFill on iOS, until a box
  is focused), and the form then sent what it had last heard, usually nothing: "The email or password is incorrect" for a password
  that was right. Its boxes are no longer held in React state, so drawing the form again cannot empty what was filled either.
- `SignUpForm`, `ResetPasswordForm`, `ChangePasswordForm`, `LinkSovereignPanel` and the password step of `TwoFactorPanel` had the
  same fault and are fixed the same way: what is in their boxes is what is sent. What each hands to `onSubmit` is unchanged.
- `ExportPanel` reads its password box when it needs it. Its button is no longer greyed out while the box is empty, since a box filled
  without a word to the page looked empty to it and left the button dead. Pressed with an empty box, the browser asks for it.

## [0.107.3] - 2026-11-25

This version carries 0.107.1 and 0.107.2, which were set on `develop` and never published.

### Fixed

- `IconPicker`'s panel is no longer cut off when the picker is at the left of a page. It opened leftwards from its trigger always, which
  a scrolling page beside a sidebar clips; it now opens on the side with room, rightwards from a trigger at the left. `Popover`'s `align`
  takes `auto` for this (`right`, its default side, where the panel fits, else `left`, counting as room only what is visible: the
  viewport less what a scrolling ancestor would clip), and `IconPicker` has an `align` that defaults to `auto`. An explicit `left` or
  `right` is unchanged, and so is every `Popover` that has one.

### Changed

- `AppFrame`: the header's menu button draws its icon at 24px with a heavier stroke, in place of the 20px icon at the default weight, so it
  stands beside an app's wordmark and reads as a button. Nothing else changes.
- `SettingsDialog`'s title row is compact: 49px on a desktop in place of 69, with the title at 18px in place of 20 and a 2rem close button (the × is where it was). A phone keeps the 44px
  touch target and is 61px in place of 69. Only this dialog's header changes: `Dialog`, `Drawer` and `Sheet` have the shared one as before.

## [0.107.0] - 2026-11-23

### Added

- `SettingsDialog`: settings as one dialog with a side navigation, the same in core and every app. Sections in groups with a divider
  between them, each with an icon; an optional search; the section scrolling in a frame that never changes size; on a phone, the
  sections, then one with a back arrow. Controlled (`active`, `onSelect`), so that an app gives each section an address.
- `Dialog`'s `flush`: a body with no padding and no scrolling of its own, for content that scrolls its own regions.
- Twenty icons for lists, categories and cards beyond groceries: `square-pen`, `shopping-cart`, `store`, `hammer`, `wrench`, `plug`,
  `laptop`, `headphones`, `shirt`, `gift`, `sprout`, `flower-2`, `briefcase`, `paperclip`, `pill`, `baby`, `dog`, `sofa`,
  `wallet-cards` and `scan-barcode`.
- `MobileFooter`'s `launcherLabel`: the centered button's name, "Apps" by default, for an app whose middle button opens its own
  drawer.
- `Header`'s `brand`: an app's own wordmark in place of the badge, which stays core's default.
- `AppSidebar` and `useAppSidebar`: the sidebar every app has, full, a rail of icons or hidden, kept on the device per app and per
  kind of page; blocks of rows with an optional heading, an icon in a colour, a count and a trailing _+ New …_ row. The rules are
  exported (`sidebarStateFor`, `toggleSidebarHidden`, `toggleSidebarRail`, `parseSidebarStored`).
- `AppFrame`: the frame of an app's signed-in page, wired once. `Header`, `AppSidebar`, the content and a right column on a wide
  screen; `MobileHeader`, `MobileFooter` and a `Drawer` with the same blocks on a phone; the shell root, publishing the header's and
  the footer's heights for overlays. `AppSidebar`'s `placement="drawer"` fills a phone's drawer.
- `appsLauncherItems`: the apps the Core API's `listMyApps` answers, as `AppsLauncher`'s items, each with its icon or its first letter,
  leaving out the app the launcher is in.
- `Barcode` and `encodeBarcode`: EAN-13, EAN-8, UPC-A, Code 128 and Code 39 as an SVG, black on white in every theme, with no
  dependency; check digits added or checked.

## [0.106.0] - 2026-11-22

### Added

- `LinkSovereignPanel`: linking an account of an app's own to the person's Sovereign account, after their password, and what came back
  (`LinkOutcome`: `done`, `taken`, `address`).

## [0.105.0] - 2026-11-21

### Added

- `SessionsPanel` takes `timeZone`, the person's own, for the times it writes.

### Fixed

- `SessionsPanel` wrote "Signed in" and "Last active" in the runtime's own language and zone, which differ between the server and the
  browser, so React threw the server's page away and logged error #418. It now writes them the same way everywhere: in `timeZone`,
  or in UTC without one.

## [0.104.0] - 2026-11-20

### Added

- `PushControl`: "Notifications on this device", for an app's settings
  ([RFC 0009](https://github.com/sovereignfs/sovereign/blob/main/docs/rfcs/0009-web-push.md) §3). It says why a device can't have
  notifications (a browser without them, a page off https, an iPhone where the app must be added to the Home Screen first, a blocked
  permission) or offers one `Toggle`, busy while working and with the reason beside it when it fails; nothing while checking or when
  the app sends none. The state and actions come from `usePush` in `@sovereignfs/pwa/client`. `IOS_INSTALL_STEPS` is the one sentence
  it shares with `InstallPrompt`.

## [0.103.0] - 2026-11-20

### Added

- `ExportPanel` (experimental): taking an export after the password and downloading it once, for an operator's export or a person's,
  in core or in an app with no core. The consumer gives `onStart`, `downloadAction` and `onRefresh`; it knows no framework.

## [0.102.0] - 2026-11-19

### Added

- The sign-in forms of core and every app ([RFC 0007](https://github.com/sovereignfs/sovereign/blob/main/docs/rfcs/0007-one-sign-in.md)):
  `SignInForm`, `SignUpForm`, `ForgotPasswordForm`, `ResetPasswordForm` and `TwoFactorForm`, and on the account pages `SessionsPanel`
  and `ChangePasswordForm`, with `ActionResult` for what a panel's server action answers and `AuthLinkRenderer` for the consumer's
  links. Each draws and collects, and sends nothing itself. Experimental.
- `SignInForm` takes `otherWays` ("Continue with Sovereign") and needs no reset link where an app cannot send one.

## [0.101.0] - 2026-11-18

### Added

- `AppTile` takes `onClick`, called before the browser follows the link, so the consumer can decide how it opens (a new window when the
  page runs as an installed app, for example) and call `preventDefault()` when it opens it itself. Without it, nothing changes.

## [0.100.0] - 2026-11-18

### Added

- `InstallPrompt`: offers to install the site as an app where the device allows it, and renders nothing anywhere else. Where the
  browser fires `beforeinstallprompt` it shows **Install**, which opens the browser's own prompt; on an iPhone or iPad it says how
  (Share, then Add to Home Screen). Nothing shows in an installed window, and **Not now** is remembered on the device. With it,
  `InstallHint` (what it shows), `useInstallPrompt` and `isInstalledDisplay`.
- `UpdateNotice`: a quiet notice, fixed at the bottom of the window, that a new version of the app is ready, with **Reload** and,
  optionally, **Later**. The consumer shows it while a service worker waits and decides what Reload does.

## [0.99.0] - 2026-11-17

### Added

- `AppTile` takes `external`: with `href`, the tile opens the address in a new tab with `rel="noopener noreferrer"`, and shows a
  small external-link mark beside the name and says "(opens in a new tab)" to assistive tech. Off by default.
- `AppTile` takes `monochrome`: the picture is drawn in shades of grey, so icons that come from elsewhere look like one set. Off by
  default.

## [0.98.0] - 2026-11-17

### Added

- `RecoveryKit` takes `ownerCanRecover`: when the instance's owner turned on recovery, the kit, and the file it saves, say it is the
  person's own way back and that the owner can also recover their data, instead of saying nobody else can. Off by default, which keeps
  today's words.

## [0.97.0] - 2026-11-16

### Added

- `LockedState`, experimental: what an encrypted app shows where this browser cannot open something, `locked` (with the app's own
  Unlock link) or `removed` (sharing stopped). Built on `EmptyState`.
- `RecoveryKit`, experimental: the recovery kit shown once at set-up, in fourteen groups, with Print (which prints the kit alone)
  and Save as a file, and Continue held off until the person says they kept it.

## [0.96.1] - 2026-11-12

### Fixed

- Published again: 0.96.0's release did not reach npm. Nothing else changed.

## [0.96.0] - 2026-11-12

### Added

- `DateRangePicker`: two dates in one field.
- `AppTile`, with the launcher's tiles and Console tile in the established style, an "Add an app" ghost tile, and a 32px mark.
