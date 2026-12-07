import { atom, read, update } from 'claude-code'
import type { Register, ThemeSetArgs } from 'claude-code'

import type { Font, Look, Mode, Palette } from '../types'
import { makeColors } from './make-colors.js'

const PANE = 'repaint'

type Preset = { label: string; light: Palette; dark: Palette }

const palette = (accent: string, background: string, foreground: string): Palette => ({
  accent,
  background,
  foreground,
})

const PRESETS: Record<string, Preset> = {
  // Paints no colors: these only seed the hex fields.
  claude: {
    label: 'Claude default',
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

const START: Look = {
  mode: 'system',
  preset: 'claude',
  font: 'default',
  light: PRESETS.claude!.light,
  dark: PRESETS.claude!.dark,
}

const ACCENTS = [
  { value: '#006efe', label: 'Blue' },
  { value: '#8b5cf6', label: 'Purple' },
  { value: '#e5488f', label: 'Pink' },
  { value: '#e5484d', label: 'Red' },
  { value: '#f5832a', label: 'Orange' },
  { value: '#30a46c', label: 'Green' },
]

const look = atom({ plugin: 'repaint', key: 'look' } as const, START, { shape: 'look-1' })
const error = atom({ plugin: 'repaint', key: 'error' } as const, '')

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

/** The theme a look asks for. Throws, saying why, on colors that can't be painted. */
export function themeFor(chosen: Look): ThemeSetArgs {
  const args: ThemeSetArgs = {}

  if (chosen.preset !== 'claude') {
    const { theme, problems } = makeColors({
      label: 'Repaint',
      light: { gray: gray(chosen.light, false), roles: { accent: chosen.light.accent } },
      dark: { gray: gray(chosen.dark, true), roles: { accent: chosen.dark.accent } },
    })
    const unpainted = problems.find(line => line.startsWith("Desktop won't paint"))

    if (unpainted !== undefined) {
      throw new Error(unpainted)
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

  return args
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({ name: 'repaint', description: 'Change the colors and font' })
    const saved = (await $.store.get('look')) as Look | undefined
    // A saved preset takes its current colors.
    const preset = saved ? PRESETS[saved.preset] : undefined
    const chosen: Look =
      saved && preset
        ? { ...saved, light: preset.light, dark: preset.dark }
        : (saved ?? START)
    await update($, look, () => chosen)

    try {
      const set = await $.theme.set(themeFor(chosen))

      if (!set.isDrawn) {
        $.ui.status(set.reason)
      }
    } catch (failure) {
      await update($, error, () => String(failure))
    }
    if (saved === undefined) {
      void $.ui.open({ id: PANE, title: 'Repaint' })
    }

    return next(e)
  })

  // Words after the command work where no panel shows: `/repaint pitch dark`.
  on('command.run', { command: 'repaint' }, async ($, e) => {
    const words = e.args.toLowerCase().split(/\s+/).filter(Boolean)

    if (words.length === 0) {
      const opened = await $.ui.open({ id: PANE, title: 'Repaint' })
      const how = `Or type /repaint with ${Object.keys(PRESETS).join(', ')}, light, dark or system.`

      return {
        text: opened.isPlaced
          ? `Repaint panel opened. ${how}`
          : `The panel can't show here: ${opened.reason} ${how}`,
      }
    }
    let wanted = await read($, look)

    for (const word of words) {
      const preset = PRESETS[word]

      if (preset) {
        wanted = { ...wanted, preset: word, light: preset.light, dark: preset.dark }
      } else if (word === 'light' || word === 'dark' || word === 'system') {
        wanted = { ...wanted, mode: word }
      } else {
        return { text: `Unknown choice: ${word}` }
      }
    }
    const set = await $.theme.set(themeFor(wanted))
    await update($, look, () => wanted)
    await $.store.set('look', wanted)
    const name = PRESETS[wanted.preset]?.label ?? 'Custom'

    return {
      text: set.isDrawn
        ? `Theme: ${name}, ${wanted.mode} mode.`
        : `Saved ${name}, but it can't be drawn here: ${set.reason}`,
    }
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Text, Select, Input, Button } = $.ui.resolve(e)
    const now = await read($, look)
    const message = await read($, error)
    // Color edits go to the mode on show; "system" edits the dark colors.
    const side = now.mode === 'light' ? 'light' : 'dark'

    // Paint first, so colors that can't be painted are never saved.
    const apply = async (change: (old: Look) => Look) => {
      const wanted = change(await read($, look))

      try {
        await $.theme.set(themeFor(wanted))
      } catch (failure) {
        await update($, error, () => String(failure))

        return
      }
      await update($, error, () => '')
      await update($, look, () => wanted)
      await $.store.set('look', wanted)
    }

    const recolor = (part: keyof Palette, value: string) => {
      const hex = `#${value.trim().replace(/^#/, '').toLowerCase()}`

      if (!/^#[0-9a-f]{6}$/.test(hex)) {
        return void update($, error, () => 'Use a six-digit hex color, such as #006EFE.')
      }

      return void apply(old => ({
        ...old,
        preset: 'custom',
        [side]: { ...old[side], [part]: hex },
      }))
    }

    const field = (part: keyof Palette, label: string) => (
      <Input
        key={part}
        label={label}
        value={now[side][part].toUpperCase()}
        submitLabel="apply"
        onSubmit={value => recolor(part, value)}
      />
    )

    return (
      <Box flexDirection="column" gap={1}>
        <Text bold>Repaint</Text>
        <Select
          key="mode"
          label="Color mode"
          value={now.mode}
          options={[
            { value: 'system', label: 'System' },
            { value: 'light', label: 'Light' },
            { value: 'dark', label: 'Dark' },
          ]}
          onSelect={value => void apply(old => ({ ...old, mode: value as Mode }))}
        />
        <Select
          key="preset"
          label="Theme"
          value={now.preset}
          options={[
            ...Object.entries(PRESETS).map(([value, p]) => ({ value, label: p.label })),
            { value: 'custom', label: 'Custom' },
          ]}
          onSelect={value => {
            const preset = PRESETS[value]

            if (preset) {
              void apply(old => ({ ...old, preset: value, light: preset.light, dark: preset.dark }))
            }
          }}
        />
        <Select
          key="swatch"
          label="Accent"
          value={ACCENTS.some(a => a.value === now[side].accent) ? now[side].accent : 'custom'}
          options={[...ACCENTS, { value: 'custom', label: 'Custom' }]}
          onSelect={value => {
            if (value !== 'custom') {
              recolor('accent', value)
            }
          }}
        />
        {field('accent', 'Accent hex')}
        {field('background', 'Background')}
        {field('foreground', 'Foreground')}
        <Select
          key="font"
          label="Font"
          value={now.font}
          options={[
            { value: 'default', label: 'App default' },
            { value: 'sans', label: 'Sans' },
            { value: 'serif', label: 'Serif' },
            { value: 'mono', label: 'Mono' },
            { value: 'cursive', label: 'Cursive' },
          ]}
          onSelect={value => void apply(old => ({ ...old, font: value as Font }))}
        />
        <Button key="reset" label="Reset" onPress={() => void apply(() => START)} />
        {message !== '' && <Text color="error">{message}</Text>}
      </Box>
    )
  })
}
