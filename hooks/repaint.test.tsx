import { expect, test } from 'claude-code/testing'
import type { On } from 'claude-code'

const PANE = {
  plugin: 'repaint',
  component: 'Pane',
  requestId: 'repaint',
  props: {
    title: 'Repaint',
    isFocused: false,
    bodyColumns: 40,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 30 },
    view: {},
  },
} as const

/** Stands for the engine, and like it refuses a theme that names nothing. */
function engine(on: On, saved?: unknown) {
  const seen = { painted: [] as string[], clears: 0, opens: 0, saved }

  on('theme.set', (_, e) => {
    if (Object.keys(e).filter(key => key !== 'origin').length === 0) {
      throw new Error('theme.set needs at least one attribute')
    }
    seen.painted.push(JSON.stringify(e))

    return { value: { isDrawn: true, requestId: 'theme' } }
  })
  on('theme.clear', () => {
    seen.clears += 1

    return { value: { isDrawn: false, reason: 'the theme was cleared' } }
  })
  on('store.get', () => ({ value: seen.saved as never }))
  on('store.set', (_, e) => {
    seen.saved = e.value

    return { value: undefined }
  })
  on('fs.read', () => ({ value: '{ "version": "9.8.7" }' }))
  on('command.register', () => ({ value: { command: 'repaint' } }))
  on('ui.open', () => {
    seen.opens += 1

    return { value: { isPlaced: true } }
  })
  on('session.start', (_, e) => ({ cwd: e.cwd }))

  return seen
}

const START = { cwd: '/', surface: 'desktop', isInteractive: true } as const

test('the default button drops colors, mode and font on every surface', async ($, on) => {
  const seen = engine(on)

  for (const surface of ['terminal', 'desktop', 'vscode', 'mobile'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })
    const clears = seen.clears

    await ui.press({ key: 'theme-pitch' })
    await ui.select({ key: 'mode', value: 'dark' })
    await ui.select({ key: 'font', value: 'mono' })
    expect(seen.painted.at(-1)).toMatch(/"colors".*"dark".*"mono"/)

    await ui.press({ key: 'default' })
    expect(seen.clears).toBe(clears + 1)
    expect(seen.saved).toMatchObject({ preset: 'claude', mode: 'system', font: 'default' })
    expect(await ui.find({ type: 'Text', text: /^Claude default$/ })).toBeDefined()
    await ui.unmount()
  }
})

test('the Claude theme keeps a chosen mode, and clears without one', async ($, on) => {
  const seen = engine(on)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })

  await ui.press({ key: 'theme-forest' })
  await ui.select({ key: 'mode', value: 'light' })
  await ui.press({ key: 'theme-claude' })
  expect(seen.painted.at(-1)).not.toMatch(/"colors"/)
  expect(seen.painted.at(-1)).toMatch(/"light"/)

  await ui.select({ key: 'mode', value: 'system' })
  expect(seen.clears).toBe(1)
  await ui.unmount()
})

test('every theme and accent paints', async ($, on) => {
  const seen = engine(on)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })

  const themes = ['pitch', 'midnight', 'forest', 'ember']
  const accents = ['claude', 'blue', 'purple', 'pink', 'red', 'orange', 'green']

  for (const theme of themes) {
    await ui.press({ key: `theme-${theme}` })

    for (const accent of accents) {
      await ui.press({ key: `accent-${accent}` })
    }
  }
  expect(seen.painted.length).toBe(themes.length * (accents.length + 1))
  await ui.unmount()
})

test('an accent reaches both modes, a hex color the one being edited', async ($, on) => {
  const seen = engine(on)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })

  await ui.press({ key: 'accent-blue' })
  expect(seen.saved).toMatchObject({
    preset: 'custom',
    light: { accent: '#006efe', background: '#f9f9f7' },
    dark: { accent: '#006efe', background: '#0b0b0b' },
  })

  await ui.press({ key: 'custom' })
  await ui.select({ key: 'side', value: 'light' })
  await ui.input({ key: 'background', text: 'F0F4FF' })
  expect(seen.saved).toMatchObject({
    light: { background: '#f0f4ff' },
    dark: { background: '#0b0b0b' },
  })
  await ui.unmount()
})

test('colors that cannot be painted say why and are not saved', async ($, on) => {
  const seen = engine(on)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })

  await ui.press({ key: 'custom' })
  await ui.input({ key: 'accent', text: 'blue' })
  expect(await ui.find({ type: 'Text', text: /six-digit/ })).toBeDefined()

  await ui.input({ key: 'background', text: '#ffffff' })
  expect(await ui.find({ type: 'Text', text: /has to be lighter than/ })).toBeDefined()

  await ui.input({ key: 'background', text: '#606060' })
  expect(await ui.find({ type: 'Text', text: /Too little contrast/ })).toBeDefined()

  expect(seen.painted.length).toBe(0)
  expect(seen.saved).toBeUndefined()
  await ui.unmount()
})

test('words after the command set the theme and take it off', async ($, on) => {
  const seen = engine(on)
  const run = async (args: string) =>
    JSON.stringify(await $.command.run({ command: 'repaint', args } as never))

  expect(await run('pitch dark')).toMatch(/Pitch, dark mode/)
  expect(seen.painted.at(-1)).toMatch(/#060606/)

  expect(await run('default')).toMatch(/Back to Claude's default look/)
  expect(await run('pitch')).toMatch(/Now: Pitch\./)
  expect(await run('reset')).toMatch(/Back to Claude's default look/)
  expect(await run('claude')).toMatch(/Back to Claude's default look/)
  expect(seen.clears).toBe(3)

  expect(await run('constructor')).toMatch(/Unknown choice/)
})

test('a first start opens the panel with no error and paints nothing', async ($, on) => {
  const seen = engine(on)

  await $.session.start(START)
  expect(seen.opens).toBe(1)
  expect(seen.painted.length).toBe(0)
  // Clearing at start would wipe another mod's theme.
  expect(seen.clears).toBe(0)

  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(await ui.find({ type: 'Text', text: /needs at least/ })).toBeUndefined()
  await ui.unmount()
})

test('a look saved by 0.1.0 paints at start', async ($, on) => {
  const old = { accent: '#000000', background: '#111111', foreground: '#eeeeee' }
  const seen = engine(on, { mode: 'dark', preset: 'pitch', font: 'serif', light: old, dark: old })

  await $.session.start(START)
  expect(seen.opens).toBe(0)
  expect(seen.painted.at(-1)).toMatch(/#060606/)
})

test('the panel and the command show the version, the hex fields stay folded', async ($, on) => {
  engine(on)
  await $.session.start(START)

  for (const surface of ['terminal', 'desktop', 'vscode', 'mobile'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })

    expect(await ui.find({ type: 'Text', text: /^Repaint 9\.8\.7$/ })).toBeDefined()
    expect(await ui.find({ key: 'background' })).toBeUndefined()
    await ui.press({ key: 'custom' })
    expect(await ui.find({ key: 'background' })).toBeDefined()
    await ui.press({ key: 'custom' })
    await ui.unmount()
  }
  const ran = await $.command.run({ command: 'repaint', args: '' } as never)
  expect(JSON.stringify(ran)).toMatch(/Repaint 9\.8\.7 panel opened/)
})

test("Claude's own accent on Claude's own grays is the untouched app", async ($, on) => {
  const seen = engine(on)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })

  await ui.press({ key: 'accent-blue' })
  // The app's own grays, not a lookalike: #181817 is its dark page.
  expect(seen.painted.at(-1)).toMatch(/"gray-840":"#181817"/)
  await ui.press({ key: 'accent-claude' })
  expect(seen.clears).toBe(1)
  expect(seen.saved).toMatchObject({ preset: 'claude' })

  // On another theme it hands the accent back to the app and keeps the grays.
  await ui.press({ key: 'theme-pitch' })
  await ui.press({ key: 'accent-claude' })
  expect(seen.painted.at(-1)).toMatch(/"role-accent-fill":"#257de0"/)
  expect(seen.painted.at(-1)).toMatch(/#060606/)
  await ui.unmount()
})

test('a custom look from 0.2.0 loses the wrong Claude grays', async ($, on) => {
  const seen = engine(on, {
    mode: 'system',
    preset: 'custom',
    font: 'default',
    light: { accent: '#006efe', background: '#faf9f5', foreground: '#141413' },
    dark: { accent: '#006efe', background: '#262624', foreground: '#faf9f5' },
  })

  await $.session.start(START)
  expect(seen.painted.at(-1)).toMatch(/"gray-840":"#181817"/)
  expect(seen.painted.at(-1)).not.toMatch(/#262624/)
})
