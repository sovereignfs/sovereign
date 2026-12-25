# @sovereignfs/look

The look the apps share: the Minimal theme, light and dark, square and rounded, and the parts drawn with it.

- **No word inside.** Every word a part shows, the hidden ones for a screen reader too, comes from the app, so that each app has its own words in each language.
- **One place with colours:** `theme.css`. Everything else asks it for a token (`var(--k-…)`), and a test checks that it has them all.
- **The look is put on the page** with `showLook` from `./look`: `data-mode` (auto, light, dark) and `data-corners` (square, rounded) on the `html` element.

| Import        | What                                                             |
| ------------- | ---------------------------------------------------------------- |
| `./theme.css` | The tokens, and the font (Hanken Grotesk, SIL Open Font License) |
| `./kit.css`   | The parts                                                        |
| `./look`      | Mode and corners, and putting them on the page                   |
| `./icon`      | Icons from Lucide (ISC), by what they mean                       |
| `./parts`     | Buttons, fields, rows, choices, a sheet, a notice                |
| `./sentence`  | The sentence with blanks                                         |
| `./bars`      | Bars, with the numbers beside them                               |
| `./cash-line` | The cash line, solid and dotted                                  |

It is not `@sovereignfs/ui`, core's design system: an app uses one or the other.
