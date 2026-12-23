import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, ThemeSetArgs } from 'claude-code'

import type { Font, Look, Message, Mode, Palette, Side } from '../types'
import { makeColors } from './make-colors.js'

const PANE = 'repaint'

type Preset = { label: string; light: Palette; dark: Palette }

const palette = (accent: string, background: string, foreground: string): Palette => ({
  accent,
  background,
  foreground,
})

const PRESETS: Record<string, Preset> = {
  // The app's own colors: its page and text, and the design system's accent.
  claude: {
    label: 'Claude',
    light: palette('#257de0', '#f9f9f7', '#0b0b0b'),
    dark: palette('#257de0', '#181818', '#f0efec'),
  },
  pitch: {
    label: 'Pitch',
    light: palette('#006efe', '#fafafa', '#171717'),
    dark: palette('#006efe', '#060606', '#ededed'),
  },
  midnight: {
    label: 'Midnight',
    light: palette('#4f5bd5', '#eef0fa', '#161a33'),
    dark: palette('#7c8cff', '#0b0e1a', '#e4e7f7'),
  },
  forest: {
    label: 'Forest',
    light: palette('#2e7d4f', '#eef4ee', '#16261b'),
    dark: palette('#4cc27e', '#0b120d', '#e2eee5'),
  },
  ember: {
    label: 'Ember',
    light: palette('#c2501f', '#faf1eb', '#2b1a12'),
    dark: palette('#ff8a4c', '#130c09', '#f5e8e0'),
  },
}

/** The app's own look, with nothing of this mod's on it. */
const START: Look = {
  mode: 'system',
  preset: 'claude',
  font: 'default',
  light: PRESETS.claude!.light,
  dark: PRESETS.claude!.dark,
}

const MODES: { value: Mode; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
]

const FONTS: { value: Font; label: string }[] = [
  { value: 'default', label: 'App default' },
  { value: 'sans', label: 'Sans' },
  { value: 'serif', label: 'Serif' },
  { value: 'mono', label: 'Mono' },
  { value: 'cursive', label: 'Cursive' },
]

const ACCENTS = [
  { value: '#257de0', label: 'Claude' },
  { value: '#006efe', label: 'Blue' },
  { value: '#8b5cf6', label: 'Purple' },
  { value: '#e5488f', label: 'Pink' },
  { value: '#e5484d', label: 'Red' },
  { value: '#f5832a', label: 'Orange' },
  { value: '#30a46c', label: 'Green' },
]

const SIDES: Side[] = ['light', 'dark']
const QUIET: Message = { text: '', isError: false }

const look = atom({ plugin: 'repaint', key: 'look' } as const, START, { shape: 'look-1' })
const message = atom({ plugin: 'repaint', key: 'message' } as const, QUIET, { shape: 'message-1' })
// Which mode's colors the hex fields edit while the mode is "system".
const side = atom({ plugin: 'repaint', key: 'side' } as const, 'dark')
const isCustomOpen = atom({ plugin: 'repaint', key: 'isCustomOpen' } as const, false)
const version = atom({ plugin: 'repaint', key: 'version' } as const, '')

function mix(from: string, to: string, amount: number): string {
  const channel = (hex: string, i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16)

  return `#${[0, 1, 2]
    .map(i => Math.round(channel(from, i) + (channel(to, i) - channel(from, i)) * amount))
    .map(n => n.toString(16).padStart(2, '0'))
    .join('')}`
}

function gray(p: Palette, isDark: boolean) {
  const { background: bg, foreground: fg } = p
  // Dark surfaces step toward the text; light cards sit lighter than the page.
  const step = (dark: number, light: number) =>
    isDark ? mix(bg, fg, dark) : mix(bg, '#ffffff', light)

  return {
    anchors: {
      'surface-0': bg,
      'surface-1': step(0.03, 0.5),
      'surface-2': step(0.055, 1),
      'surface-3': step(0.08, 1),
      'text-primary': fg,
      'text-secondary': mix(fg, bg, 0.2),
      'text-muted': mix(fg, bg, 0.35),
    },
  }
}

function hasOwnGrays(p: Palette, on: Side): boolean {
  const own = PRESETS.claude![on]

  return p.background === own.background && p.foreground === own.foreground
}

// The dark app as it ships: a #181818 page and a #303030 message box. The
// design system's own dark grays, which an empty half gives, are darker.
const CLAUDE_DARK = {
  anchors: {
    'surface-0': '#121212',
    'surface-1': '#181818',
    'surface-2': '#202020',
    'surface-3': '#303030',
    'text-primary': '#f0efec',
    'text-secondary': '#c3c2b7',
    'text-muted': '#a5a49a',
  },
}

/** One mode's half of the theme. A part it leaves out is the design system's. */
function half(p: Palette, on: Side) {
  const isOwnAccent = p.accent === PRESETS.claude![on].accent
  const roles = isOwnAccent ? {} : { roles: { accent: p.accent } }

  if (hasOwnGrays(p, on)) {
    return on === 'dark' ? { gray: CLAUDE_DARK, ...roles } : roles
  }

  return { gray: gray(p, on === 'dark'), ...roles }
}

/** The color the conversation sits on, which is a step off the background. */
function page(p: Palette, on: Side): string {
  return hasOwnGrays(p, on) ? p.background : gray(p, on === 'dark').anchors['surface-1']
}

/** Colors that are all Claude's own are the Claude theme. */
function settle(chosen: Look): Look {
  const isOwn = SIDES.every(
    on => hasOwnGrays(chosen[on], on) && chosen[on].accent === PRESETS.claude![on].accent,
  )

  return isOwn ? { ...chosen, preset: 'claude' } : chosen
}

/** What "Claude" stood for up to 0.2.0 and in 0.3.0: a saved look may hold them. */
const OLD_GRAYS = {
  light: ['#faf9f5 #141413'],
  dark: ['#262624 #faf9f5', '#0b0b0b #f0efec'],
}

function upgrade(saved: Look): Look {
  const next = { ...saved }

  for (const on of SIDES) {
    const { background, foreground } = PRESETS.claude![on]

    if (OLD_GRAYS[on].includes(`${saved[on].background} ${saved[on].foreground}`)) {
      next[on] = { ...saved[on], background, foreground }
    }
  }

  return next
}

function brightness(hex: string): number {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16))

  return 0.299 * r! + 0.587 * g! + 0.114 * b!
}

/**
 * The theme a look asks for, or `undefined` where that is the app as it ships.
 * Throws, saying why, on colors that can't be painted.
 *
 * Claude's own look never names colors: a painted copy of them is solid, and
 * takes the see-through sidebar off the Mac app.
 */
export function themeFor(chosen: Look): ThemeSetArgs | undefined {
  const args: ThemeSetArgs = {}

  if (chosen.preset !== 'claude') {
    for (const on of SIDES) {
      const gap = brightness(chosen[on].foreground) - brightness(chosen[on].background)

      if (on === 'dark' ? gap <= 0 : gap >= 0) {
        const wanted = on === 'dark' ? 'lighter' : 'darker'

        throw new Error(`In ${on} mode the text has to be ${wanted} than the background.`)
      }
    }
    const { theme, problems } = makeColors({
      label: 'Repaint',
      light: half(chosen.light, 'light'),
      dark: half(chosen.dark, 'dark'),
    })
    const unpainted = problems.find(line => line.startsWith("Desktop won't paint"))

    if (unpainted !== undefined) {
      throw new Error(
        unpainted.includes('in dark mode')
          ? 'Too little contrast to read in dark mode. Use a darker background or lighter text.'
          : 'Too little contrast to read in light mode. Use a lighter background or darker text.',
      )
    }
    args.colors = theme
  }
  if (chosen.mode !== 'system') {
    args.overrideColorScheme = chosen.mode
  }
  if (chosen.font !== 'default') {
    args.style = {
      Text: { fontFamily: [chosen.font] },
      Heading: { fontFamily: [chosen.font] },
    }
  }

  return Object.keys(args).length === 0 ? undefined : args
}

/** A look in a few words, such as "Pitch, dark mode, mono font". */
function describe(chosen: Look): string {
  if (chosen.preset === 'claude' && chosen.mode === 'system' && chosen.font === 'default') {
    return 'Claude default'
  }

  return [
    PRESETS[chosen.preset]?.label ?? 'Custom',
    ...(chosen.mode === 'system' ? [] : [`${chosen.mode} mode`]),
    ...(chosen.font === 'default' ? [] : [`${chosen.font} font`]),
  ].join(', ')
}

/** This mod's version, from its own manifest, so it can't drift from it. */
async function readVersion($: EngineInterface): Promise<string> {
  try {
    const manifest = await $.fs.read(`${$.plugin.root}/.claude-plugin/plugin.json`)

    return String(JSON.parse(manifest).version ?? '')
  } catch {
    return ''
  }
}

/** Shows a line in the panel. An unchanged one isn't written, which would redraw. */
async function say($: EngineInterface, next: Message) {
  if ((await read($, message)).text !== next.text) {
    await update($, message, () => next)
  }
}

// Counts the picks, so that of several quick ones only the last is painted.
let picks = 0

// A theme that changes nothing: it has no colors, and text isn't italic anyway.
const BLANK: ThemeSetArgs = { style: { Text: { italic: false } } }
// Long enough for the app to fetch the blank theme, which took it 0.2 seconds.
const BLANK_MS = 800

/**
 * Takes the theme off. The desktop app was seen to go on showing a theme that
 * was only cleared, so a blank one replaces it first.
 */
async function reset($: EngineInterface, pick: number) {
  await $.theme.set(BLANK)
  await $.clock.sleep(BLANK_MS)

  // A theme picked during the wait stays.
  if (pick === picks) {
    await $.theme.clear()
  }
}

/** Shows the pick at once, then paints and saves it. One that can't be painted is dropped. */
async function apply($: EngineInterface, change: (old: Look) => Look): Promise<Message> {
  const pick = ++picks
  const old = await read($, look)
  const wanted = change(old)

  try {
    const theme = themeFor(wanted)
    await update($, look, () => wanted)

    if (pick !== picks) {
      return QUIET
    }
    if (theme === undefined) {
      await $.store.set('look', wanted)
      await reset($, pick)
      await say($, QUIET)

      return { text: "Back to Claude's default look.", isError: false }
    }
    const set = await $.theme.set(theme)

    if (pick === picks) {
      await $.store.set('look', wanted)
    }
    const said: Message = {
      text: set.isDrawn
        ? `Now: ${describe(wanted)}.`
        : `Saved: ${describe(wanted)}. It shows in the Claude desktop and mobile apps, not here.`,
      isError: false,
    }
    // The panel shows the look itself, so it only repeats what it can't show.
    await say($, set.isDrawn ? QUIET : said)

    return said
  } catch (failure) {
    const said = { text: failure instanceof Error ? failure.message : String(failure), isError: true }

    if (pick === picks) {
      await update($, look, () => old)
    }
    await say($, said)

    return said
  }
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'repaint',
      description: 'Change the colors and font, or go back with /repaint default',
    })
    const saved = (await $.store.get('look')) as Look | undefined
    // A saved preset takes its current colors.
    const preset = saved ? PRESETS[saved.preset] : undefined
    const chosen: Look =
      saved && preset
        ? { ...saved, light: preset.light, dark: preset.dark }
        : saved
          ? upgrade(saved)
          : START
    await update($, look, () => chosen)
    await update($, message, () => QUIET)
    const current = await readVersion($)
    await update($, version, () => current)

    if (saved !== undefined) {
      try {
        const theme = themeFor(chosen)

        // The default needs no call: a clear here would wipe another mod's theme.
        if (theme !== undefined) {
          await $.theme.set(theme)
        }
      } catch (failure) {
        await update($, message, () => ({ text: String(failure), isError: true }))
      }
    } else {
      // Nothing was picked yet, so the app and any other mod's theme stay as they are.
      void $.ui.open({ id: PANE, title: 'Repaint' })
    }

    return next(e)
  })

  // Words after the command work where no panel shows: `/repaint pitch dark`.
  on('command.run', { command: 'repaint' }, async ($, e) => {
    const words = e.args.toLowerCase().split(/\s+/).filter(Boolean)
    const choices = `${Object.keys(PRESETS).join(', ')}, light, dark or system. /repaint default goes back to Claude's default look.`
    const name = `Repaint ${await read($, version)}`.trim()

    if (words.length === 0) {
      const opened = await $.ui.open({ id: PANE, title: 'Repaint' })

      return {
        text: opened.isPlaced
          ? `${name} panel opened. Or type /repaint with ${choices}`
          : `${name}: the panel can't show here: ${opened.reason} Type /repaint with ${choices}`,
      }
    }
    const steps: ((old: Look) => Look)[] = []

    for (const word of words) {
      const preset = Object.hasOwn(PRESETS, word) ? PRESETS[word] : undefined

      if (word === 'default' || word === 'reset') {
        steps.push(() => START)
      } else if (preset) {
        steps.push(old => ({ ...old, preset: word, light: preset.light, dark: preset.dark }))
      } else if (word === 'light' || word === 'dark' || word === 'system') {
        steps.push(old => ({ ...old, mode: word }))
      } else {
        return { text: `Unknown choice: ${word}. Try ${choices}` }
      }
    }

    return { text: (await apply($, old => steps.reduce((now, step) => step(now), old))).text }
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Text, Select, Input, Button } = $.ui.resolve(e)
    const now = await read($, look)
    const said = await read($, message)
    const picked = await read($, side)
    const isOpen = await read($, isCustomOpen)
    const current = await read($, version)
    // A forced mode is the one on show, so it's the one to edit.
    const editing = now.mode === 'system' ? picked : now.mode
    const shown = now.mode === 'system' ? SIDES : [now.mode]
    // Elsewhere a card is drawn as its label, which is the name already.
    const isCard = e.surface === 'desktop' || e.surface === 'terminal'
    const accent = ACCENTS.find(({ value }) => shown.every(one => now[one].accent === value))

    const recolor = (part: keyof Palette, sides: Side[], value: string) => {
      const hex = `#${value.trim().replace(/^#/, '').toLowerCase()}`

      if (!/^#[0-9a-f]{6}$/.test(hex)) {
        return update($, message, () => ({
          text: 'Use a six-digit hex color, such as #006EFE.',
          isError: true,
        }))
      }

      return apply($, old => {
        const next: Look = { ...old, preset: 'custom' }

        for (const one of sides) {
          next[one] = { ...old[one], [part]: hex }
        }

        return settle(next)
      })
    }

    const field = (part: keyof Palette, label: string) => (
      <Input
        key={part}
        label={label}
        value={now[editing][part].toUpperCase()}
        submitLabel="Apply"
        onSubmit={value => void recolor(part, [editing], value)}
      />
    )

    return (
      <Box flexDirection="column" gap={1}>
        <Box flexDirection="row" flexWrap="wrap" gap="md" alignItems="center">
          <Text weight="semibold">{describe(now)}</Text>
          <Button key="default" onPress={() => apply($, () => START)}>
            Back to Claude default
          </Button>
        </Box>

        <Box flexDirection="column" gap="xs">
          <Text dimColor>Theme: {PRESETS[now.preset]?.label ?? 'Custom'}</Text>
          <Box flexDirection="row" flexWrap="wrap" gap="sm">
            {Object.entries(PRESETS).map(([name, preset]) => (
              <Box flexDirection="column" alignItems="center">
                <Button
                  key={`theme-${name}`}
                  label={now.preset === name ? `${preset.label}, selected` : preset.label}
                  plain
                  onPress={() =>
                    apply($, old => ({
                      ...old,
                      preset: name,
                      light: preset.light,
                      dark: preset.dark,
                    }))
                  }
                >
                  <Box
                    flexDirection="row"
                    borderStyle="round"
                    borderColor={now.preset === name ? 'text' : 'promptBorder'}
                  >
                    {shown.map(one => (
                      <Box
                        width={8 / shown.length}
                        height={1}
                        backgroundColor={page(preset[one], one)}
                      />
                    ))}
                    <Box width={2} height={1} backgroundColor={preset[editing].accent} />
                  </Box>
                </Button>
                {/* Outside the button: the desktop app blanks text in a card as it redraws. */}
                {isCard && <Text dimColor={now.preset !== name}>{preset.label}</Text>}
              </Box>
            ))}
          </Box>
        </Box>

        <Box flexDirection="column" gap="xs">
          <Text dimColor>Accent: {accent?.label ?? now[editing].accent.toUpperCase()}</Text>
          <Box flexDirection="row" flexWrap="wrap" gap="xs">
            {ACCENTS.map(({ value, label }) => (
              <Button
                key={`accent-${label.toLowerCase()}`}
                label={value === accent?.value ? `${label}, selected` : label}
                plain
                onPress={() => recolor('accent', SIDES, value)}
              >
                <Box
                  borderStyle="round"
                  borderColor={value === accent?.value ? 'text' : 'promptBorder'}
                >
                  <Box width={3} height={1} backgroundColor={value} />
                </Box>
              </Button>
            ))}
          </Box>
        </Box>

        <Box flexDirection="row" flexWrap="wrap" gap="md">
          <Select
            key="mode"
            label="Mode"
            value={now.mode}
            options={MODES}
            onSelect={value => void apply($, old => ({ ...old, mode: value as Mode }))}
          />
          <Select
            key="font"
            label="Font"
            value={now.font}
            options={FONTS}
            onSelect={value => void apply($, old => ({ ...old, font: value as Font }))}
          />
        </Box>

        <Box flexDirection="row">
          <Button key="custom" dimColor onPress={() => update($, isCustomOpen, was => !was)}>
            {isOpen ? 'Hide custom colors' : 'Custom colors'}
          </Button>
        </Box>
        {isOpen && (
          // Shrunk to the widest row and flush right, so the fields line up.
          <Box flexDirection="column" gap="xs" alignSelf="flex-start" alignItems="flex-end">
            {now.mode === 'system' && (
              <Select
                key="side"
                label="Edit"
                value={editing}
                options={[
                  { value: 'light', label: 'Light colors' },
                  { value: 'dark', label: 'Dark colors' },
                ]}
                onSelect={value => void update($, side, () => value as Side)}
              />
            )}
            {field('background', 'Background')}
            {field('foreground', 'Text')}
            {field('accent', 'Accent')}
          </Box>
        )}

        {said.text !== '' && (
          <Text color={said.isError ? 'error' : undefined} dimColor={!said.isError}>
            {said.text}
          </Text>
        )}
        {current !== '' && (
          <Text size="caption" dimColor>
            Repaint {current}
          </Text>
        )}
      </Box>
    )
  })
}
