# Repaint

A Claude Code mod that changes the app's colors and message font.

## Install

Type this in a terminal Claude Code session:

    /plugin install repaint --marketplace hs4ndy/repaint

Answer `y` to add the marketplace, then pick a scope.

## Use

- `/repaint` opens the panel: color mode, theme, accent, background, foreground and font.
- `/repaint pitch dark` sets a theme without the panel.

Themes: `claude` (the app's own colors), `pitch`, `midnight`, `forest`, `ember`.
Modes: `light`, `dark`, `system`.

## Limits

- Colors draw in the Claude desktop and mobile apps, not in the terminal.
- Permission prompts keep the app's own look.
- Fonts are generic styles only (sans, serif, mono, cursive).
- This is an unofficial mod, not made or endorsed by Anthropic.

## License

MIT, except `hooks/make-colors.js` and `hooks/make-colors.d.ts`. Those come from
Claude Code's mod-authoring toolkit and are not covered by this license.
