# here-play design tokens

`tokens.json` is the master copy of here-play's colors, type, spacing and sizes. The look is a shelf of game boxes: one bold color per game, black and white on top, heavy type.

After you edit `tokens.json`, run `node design/build.mjs`. It writes two files that you should not edit by hand:

| File | Used by |
|---|---|
| `web/src/tokens.css` | Android host, Android guest and the laptop preview |
| `ios/Hereplay/Design.swift` | iPhone guest |

The web tests fail if either file is out of date or if a color pair is too faint to read.

`tokens.json` is also the `project/tokens.json` file of the [browsable design system](https://claude.ai/artifact/41rAGQwbD1aThENATb9PXy), which holds the component rules and previews. Copy it there after a change.

## Fonts

Archivo and Archivo Black ship inside the apps because play works offline. The web files are in `web/src/fonts` and the iPhone files are in `ios/Hereplay/Fonts`. Both cover Western European languages. They are under the SIL Open Font License, in the `OFL.txt` beside the font files.

The iPhone files are converted from the web files. The medium and bold weights have corrected internal names, because iOS finds a font by its internal name and both weights came with the same one.

## Where the tokens are used

- **Web:** `web/src/main.ts` and `web/preview/client.ts` import `tokens.css`. The rules in `web/src/style.css` use its values.
- **iPhone:** `Styles.swift` and `ScreenView.swift` use `Design.swift`. The fonts are listed under `UIAppFonts` in `Info.plist`.

Player screens carry no color yet, so every game is yellow. A color per game needs a new screen format and new host and guest builds.
