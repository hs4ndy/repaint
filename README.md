# Repaint

A Claude Code mod that changes the app's colors and message font.

## Install

Type this in a terminal Claude Code session:

    /plugin install repaint --marketplace hs4ndy/repaint

Answer `y` to add the marketplace, then pick a scope.

## Update

Claude Code doesn't update this mod by itself unless you ask it to. Type these
in a terminal, in this order:

    claude plugin marketplace update repaint
    claude plugin update repaint@repaint

Then restart Claude Code, or type `/reload-plugins` in an open session. Without
the first command, the second says you have the latest version even when you
don't.

To get updates automatically, type `/plugin` in Claude Code, open the
**Marketplaces** tab, select `repaint` and turn on auto-update.

If you turned the mod on in your claude.ai account instead, new sessions get
the version your account holds; a session that is already open keeps its own. To
fetch the latest, open <https://claude.ai/customize/plugins> and select **Check
for updates**, or turn on **Sync automatically**.

## Use

- `/repaint` opens the panel. It shows the version at the bottom.
- `/repaint pitch dark` sets a theme without the panel.
- `/repaint default` goes back to Claude's default look: colors, mode and font.
  The panel's **Back to Claude default** button does the same.

Themes: `claude` (the app's own colors, keeping your mode and font), `pitch`,
`midnight`, `forest`, `ember`. Modes: `light`, `dark`, `system`.

An accent swatch applies to light and dark; the first one, Claude, is the app's
own. **Custom colors** opens the hex fields, which change light or dark. A color
you pick after going back to the default is a custom look again.

## Limits

- Colors draw in the Claude desktop and mobile apps, not in the terminal.
- The message font draws in the desktop app only.
- Permission prompts keep the app's own look.
- Fonts are generic styles only (sans, serif, mono, cursive).
- This is an unofficial mod, not made or endorsed by Anthropic.

## License

MIT, except `hooks/make-colors.js` and `hooks/make-colors.d.ts`. Those come from
Claude Code's mod-authoring toolkit and are not covered by this license.
