import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, RenderChildren, ThemeSetArgs } from 'claude-code'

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
  // Paints no colors: these only seed the hex fields and the preview.
  claude: {
    label: 'Claude',
    light: palette('#d97757', '#faf9f5', '#141413'),
    dark: palette('#d97757', '#262624', '#faf9f5'),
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
  { value: '#d97757', label: 'Clay' },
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

/** One mode's half of the theme. Claude's own grays are left to the app. */
function half(p: Palette, on: Side) {
  const own = PRESETS.claude![on]
  const isOwnGray = p.background === own.background && p.foreground === own.foreground

  return { ...(isOwnGray ? {} : { gray: gray(p, on === 'dark') }), roles: { accent: p.accent } }
}

function brightness(hex: string): number {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16))

  return 0.299 * r! + 0.587 * g! + 0.114 * b!
}

/**
 * The theme a look asks for, or `undefined` for the app's own look, which is a
 * clear: the engine refuses a set that names nothing. Throws, saying why, on
 * colors that can't be painted.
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

function describe(chosen: Look): string {
  const theme = chosen.preset === 'claude' ? 'Claude' : (PRESETS[chosen.preset]?.label ?? 'Custom')
  const font = FONTS.find(f => f.value === chosen.font)?.label

  return [
    `${theme} theme`,
    `${chosen.mode} mode`,
    ...(chosen.font === 'default' ? [] : [`${font} font`]),
  ].join(', ')
}

/** Paints, then saves: a look that can't be painted is never kept. */
async function apply($: EngineInterface, change: (old: Look) => Look): Promise<Message> {
  const wanted = change(await read($, look))
  let said: Message

  try {
    const theme = themeFor(wanted)

    if (theme === undefined) {
      await $.theme.clear()
      said = { text: "Back to Claude's own look.", isError: false }
    } else {
      const set = await $.theme.set(theme)
      said = {
        text: set.isDrawn
          ? `Now: ${describe(wanted)}.`
          : `Saved: ${describe(wanted)}. Not drawn yet: ${set.reason}.`,
        isError: false,
      }
    }
    await $.store.set('look', wanted)
    await update($, look, () => wanted)
  } catch (failure) {
    said = { text: failure instanceof Error ? failure.message : String(failure), isError: true }
  }
  await update($, message, () => said)

  return said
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
        : (saved ?? START)
    await update($, look, () => chosen)
    await update($, message, () => QUIET)

    try {
      const theme = themeFor(chosen)

      // Nothing to paint is nothing to do: a clear here would wipe the theme
      // of another mod.
      if (theme !== undefined) {
        await $.theme.set(theme)
      }
    } catch (failure) {
      await update($, message, () => ({ text: String(failure), isError: true }))
    }
    if (saved === undefined) {
      void $.ui.open({ id: PANE, title: 'Repaint' })
    }

    return next(e)
  })

  // Words after the command work where no panel shows: `/repaint pitch dark`.
  on('command.run', { command: 'repaint' }, async ($, e) => {
    const words = e.args.toLowerCase().split(/\s+/).filter(Boolean)
    const choices = `${Object.keys(PRESETS).join(', ')}, light, dark or system. /repaint default goes back to Claude's own look.`

    if (words.length === 0) {
      const opened = await $.ui.open({ id: PANE, title: 'Repaint' })

      return {
        text: opened.isPlaced
          ? `Repaint panel opened. Or type /repaint with ${choices}`
          : `The panel can't show here: ${opened.reason} Type /repaint with ${choices}`,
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
    const { Box, Text, Input, Button } = $.ui.resolve(e)
    const now = await read($, look)
    const said = await read($, message)
    const picked = await read($, side)
    // A forced mode is the one on show, so it's the one to edit.
    const editing = now.mode === 'system' ? picked : now.mode
    const shown = now.mode === 'system' ? SIDES : [now.mode]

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

        return next
      })
    }

    const section = (title: string, body: RenderChildren) => (
      <Box flexDirection="column" gap="xs">
        <Text weight="semibold">{title}</Text>
        {body}
      </Box>
    )

    // A row of buttons with the current one marked, in words as well as color.
    const choice = (key: string, label: string, isOn: boolean, pick: () => unknown, dot?: string) => (
      <Button
        key={key}
        variant={isOn ? 'primary' : 'secondary'}
        onPress={async () => {
          await pick()
        }}
      >
        {isOn ? '✓ ' : ''}
        {!isOn && dot !== undefined && <Text color={dot}>● </Text>}
        {label}
      </Button>
    )

    const field = (part: keyof Palette, label: string) => (
      <Box flexDirection="row" gap="sm" alignItems="center">
        <Box width={2} height={1} flexShrink={0} backgroundColor={now[editing][part]} />
        <Input
          key={part}
          label={label}
          value={now[editing][part].toUpperCase()}
          submitLabel="apply"
          onSubmit={value => void recolor(part, [editing], value)}
        />
      </Box>
    )

    return (
      <Box flexDirection="column" gap={1}>
        <Box flexDirection="row" flexWrap="wrap" gap="sm" justifyContent="space-between" alignItems="center">
          <Text dimColor>{describe(now)}</Text>
          <Button key="default" onPress={() => apply($, () => START)}>
            Back to Claude default
          </Button>
        </Box>

        {section(
          'Theme',
          <Box flexDirection="row" flexWrap="wrap" gap="sm">
            {Object.entries(PRESETS).map(([name, preset]) => {
              const isOn = now.preset === name

              return (
                <Button
                  key={`theme-${name}`}
                  label={isOn ? `✓ ${preset.label}` : preset.label}
                  plain
                  onPress={() =>
                    apply($, old => ({ ...old, preset: name, light: preset.light, dark: preset.dark }))
                  }
                >
                  <Box
                    flexDirection="column"
                    width={16}
                    borderStyle="round"
                    borderColor={isOn ? 'claude' : 'promptBorder'}
                  >
                    <Box flexDirection="row">
                      {shown.map(one => (
                        <Box flexGrow={1} paddingX={1} backgroundColor={preset[one].background}>
                          <Text color={preset[one].foreground}>Aa </Text>
                          <Text color={preset[one].accent}>●</Text>
                        </Box>
                      ))}
                    </Box>
                    <Box paddingX={1}>
                      <Text weight={isOn ? 'semibold' : 'regular'}>
                        {isOn ? `✓ ${preset.label}` : preset.label}
                      </Text>
                    </Box>
                  </Box>
                </Button>
              )
            })}
          </Box>,
        )}

        {section(
          'Mode',
          <Box flexDirection="row" flexWrap="wrap" gap="xs">
            {MODES.map(({ value, label }) =>
              choice(`mode-${value}`, label, now.mode === value, () =>
                apply($, old => ({ ...old, mode: value })),
              ),
            )}
          </Box>,
        )}

        {section(
          'Accent',
          <Box flexDirection="row" flexWrap="wrap" gap="xs">
            {ACCENTS.map(({ value, label }) =>
              choice(
                `accent-${label.toLowerCase()}`,
                label,
                shown.every(one => now[one].accent === value),
                () => recolor('accent', SIDES, value),
                value,
              ),
            )}
          </Box>,
        )}

        {section(
          now.mode === 'system' ? 'Custom colors' : `Custom colors, ${now.mode} mode`,
          <Box flexDirection="column" gap="xs">
            {now.mode === 'system' && (
              <Box flexDirection="row" gap="xs">
                {SIDES.map(one =>
                  choice(`side-${one}`, `Edit ${one}`, editing === one, () =>
                    update($, side, () => one),
                  ),
                )}
              </Box>
            )}
            {field('background', 'Background')}
            {field('foreground', 'Text')}
            {field('accent', 'Accent')}
            {said.isError && <Text color="error">{said.text}</Text>}
          </Box>,
        )}

        {section(
          'Message font',
          <Box flexDirection="row" flexWrap="wrap" gap="xs">
            {FONTS.map(({ value, label }) =>
              choice(`font-${value}`, label, now.font === value, () =>
                apply($, old => ({ ...old, font: value })),
              ),
            )}
          </Box>,
        )}
        {!said.isError && said.text !== '' && <Text dimColor>{said.text}</Text>}
      </Box>
    )
  })
}
