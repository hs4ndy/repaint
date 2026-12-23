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
  const seen = { painted: [] as string[], clears: 0, calls: [] as string[], opens: 0, saved }

  on('theme.set', (_, e) => {
    if (Object.keys(e).filter(key => key !== 'origin').length === 0) {
      throw new Error('theme.set needs at least one attribute')
    }
    seen.painted.push(JSON.stringify(e))
    seen.calls.push('set')

    return { value: { isDrawn: true, requestId: 'theme' } }
  })
  on('theme.clear', () => {
    seen.clears += 1
    seen.calls.push('clear')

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

// The app's own dark page and message box, as measured on the desktop.
const CLAUDE = /"gray-800":"#303030".*"gray-850":"#181818"/

// Claude's own look: a palette, so that it replaces the last one, naming no gray.
const OWN = /"colors":\{"v":1,"label":"Claude","inputs":\{"light":\{"role-accent-fill":"#257de0"\},"dark":\{"role-accent-fill":"#257de0"\}\}\}/

const START = { cwd: '/', surface: 'desktop', isInteractive: true } as const

test('the default button drops colors, mode and font on every surface', async ($, on) => {
  const seen = engine(on)

  for (const surface of ['terminal', 'desktop', 'vscode', 'mobile'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })

    await ui.press({ key: 'theme-pitch' })
    await ui.select({ key: 'mode', value: 'dark' })
    await ui.select({ key: 'font', value: 'mono' })
    expect(seen.painted.at(-1)).toMatch(/"colors".*"dark".*"mono"/)

    await ui.press({ key: 'default' })
    expect(seen.painted.at(-1)).toMatch(OWN)
    expect(seen.painted.at(-1)).not.toMatch(/"mono"|overrideColorScheme/)
    expect(seen.saved).toMatchObject({ preset: 'claude', mode: 'system', font: 'default' })
    expect(await ui.find({ type: 'Text', text: /^Claude default$/ })).toBeDefined()
    await ui.unmount()
  }
})

test('the Claude theme keeps a chosen mode', async ($, on) => {
  const seen = engine(on)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })

  await ui.press({ key: 'theme-forest' })
  await ui.select({ key: 'mode', value: 'light' })
  await ui.press({ key: 'theme-claude' })
  expect(seen.painted.at(-1)).toMatch(OWN)
  expect(seen.painted.at(-1)).toMatch(/"overrideColorScheme":"light"/)

  await ui.select({ key: 'mode', value: 'system' })
  expect(seen.painted.at(-1)).not.toMatch(/overrideColorScheme/)
  expect(seen.painted.at(-1)).toMatch(OWN)
  await ui.unmount()
})

test('every theme and accent paints', async ($, on) => {
  const seen = engine(on)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })

  const themes = ['claude', 'pitch', 'midnight', 'forest', 'ember']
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
    dark: { accent: '#006efe', background: '#181818' },
  })

  await ui.press({ key: 'custom' })
  await ui.select({ key: 'side', value: 'light' })
  await ui.input({ key: 'background', text: 'F0F4FF' })
  expect(seen.saved).toMatchObject({
    light: { background: '#f0f4ff' },
    dark: { background: '#181818' },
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

  expect(await run('default')).toMatch(/Now: Claude default/)
  expect(await run('pitch')).toMatch(/Now: Pitch\./)
  expect(await run('reset')).toMatch(/Now: Claude default/)
  expect(await run('claude')).toMatch(/Now: Claude default/)
  expect(seen.painted.at(-1)).toMatch(OWN)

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
    const warning = await ui.find({ type: 'Text', text: /sidebar solid/ })
    expect(warning !== undefined).toBe(surface === 'desktop')
    expect(await ui.find({ key: 'background' })).toBeUndefined()
    await ui.press({ key: 'custom' })
    expect(await ui.find({ key: 'background' })).toBeDefined()
    await ui.press({ key: 'custom' })
    await ui.unmount()
  }
  const ran = await $.command.run({ command: 'repaint', args: '' } as never)
  expect(JSON.stringify(ran)).toMatch(/Repaint 9\.8\.7 panel opened/)
})

test("Claude's own accent on Claude's own grays is the Claude theme", async ($, on) => {
  const seen = engine(on)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })

  await ui.press({ key: 'accent-blue' })
  expect(seen.painted.at(-1)).toMatch(CLAUDE)
  await ui.press({ key: 'accent-claude' })
  expect(seen.saved).toMatchObject({ preset: 'claude' })

  // On another theme it hands the accent back to the app and keeps the grays.
  await ui.press({ key: 'theme-pitch' })
  await ui.press({ key: 'accent-claude' })
  expect(seen.painted.at(-1)).toMatch(/"role-accent-fill":"#257de0"/)
  expect(seen.painted.at(-1)).toMatch(/#060606/)
  await ui.unmount()
})

test('a custom look from an earlier version loses the wrong Claude grays', async ($, on) => {
  const seen = engine(on, {
    mode: 'system',
    preset: 'custom',
    font: 'default',
    light: { accent: '#006efe', background: '#faf9f5', foreground: '#141413' },
    dark: { accent: '#006efe', background: '#262624', foreground: '#faf9f5' },
  })

  await $.session.start(START)
  expect(seen.painted.at(-1)).toMatch(CLAUDE)
  expect(seen.painted.at(-1)).not.toMatch(/#262624/)
})

test('a saved Claude default leaves the app alone at start', async ($, on) => {
  // As 0.3.1 saved it, when it painted a copy.
  const own = { accent: '#257de0', background: '#181818', foreground: '#f0efec' }
  const seen = engine(on, { mode: 'system', preset: 'claude', font: 'default', light: own, dark: own })

  await $.session.start(START)
  expect(seen.calls).toEqual([])
})

test('a reset works again when the look is already the default', async ($, on) => {
  const seen = engine(on)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })

  await ui.press({ key: 'default' })
  expect(seen.calls).toEqual(['set'])
  expect(seen.painted.at(-1)).toMatch(OWN)
  await ui.unmount()
})

test('quick picks end on the last one, with every theme name still shown', async ($, on) => {
  const seen = engine(on)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })

  await Promise.all(
    ['pitch', 'midnight', 'forest', 'ember', 'claude'].map(name =>
      ui.press({ key: `theme-${name}` }),
    ),
  )
  expect(seen.saved).toMatchObject({ preset: 'claude' })
  expect(seen.painted.at(-1)).toMatch(OWN)

  // A theme picked right after a reset stands.
  await Promise.all(['default', 'theme-ember'].map(key => ui.press({ key })))
  expect(seen.saved).toMatchObject({ preset: 'ember' })
  expect(seen.painted.at(-1)).not.toMatch(OWN)

  for (const name of ['Claude', 'Pitch', 'Midnight', 'Forest', 'Ember']) {
    expect(await ui.find({ type: 'Text', text: new RegExp(`^${name}$`) })).toBeDefined()
  }
  await ui.unmount()
})
