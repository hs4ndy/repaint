# Repaint

A Claude Code mod that changes the app's colors and message font.

## Install

Type this in a terminal Claude Code session:

    /plugin install repaint --marketplace hs4ndy/repaint

Answer `y` to add the marketplace, then pick a scope.

## Use

- `/repaint` opens the panel: theme, mode, accent, custom colors and message font.
- `/repaint pitch dark` sets a theme without the panel.
- `/repaint default` goes back to Claude's own look: colors, mode and font.
  The panel's **Back to Claude default** button does the same.

Themes: `claude` (the app's own colors, keeping your mode and font), `pitch`,
`midnight`, `forest`, `ember`. Modes: `light`, `dark`, `system`.

An accent from the row of swatches applies to light and dark. The hex fields
change one of them at a time; in `system` mode, choose which with **Edit light**
and **Edit dark**. Press Enter to apply a color.

## Limits

- Colors draw in the Claude desktop and mobile apps, not in the terminal.
- The message font draws in the desktop app only.
- Permission prompts keep the app's own look.
- Fonts are generic styles only (sans, serif, mono, cursive).
- This is an unofficial mod, not made or endorsed by Anthropic.

## License

MIT, except `hooks/make-colors.js` and `hooks/make-colors.d.ts`. Those come from
Claude Code's mod-authoring toolkit and are not covered by this license.
