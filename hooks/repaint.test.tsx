import { expect, test } from 'claude-code/testing'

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

test('presets and colors paint, and bad input does not', async ($, on) => {
  const painted: unknown[] = []
  on('theme.set', (_, e) => {
    painted.push(e)

    return { value: { isDrawn: true } as never }
  })
  on('store.set', () => ({ value: undefined }))

  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })

  for (const preset of ['midnight', 'forest', 'ember', 'pitch']) {
    await ui.select({ key: 'preset', value: preset })
  }
  for (const mode of ['light', 'system', 'dark']) {
    await ui.select({ key: 'mode', value: mode })
  }
  await ui.select({ key: 'font', value: 'mono' })
  await ui.input({ key: 'background', text: '101020' })
  expect(painted.length).toBe(9)

  await ui.select({ key: 'preset', value: 'claude' })
  expect(JSON.stringify(painted.at(-1))).not.toMatch(/"colors"/)

  await ui.input({ key: 'accent', text: 'blue' })
  expect(painted.length).toBe(10)
  expect(await ui.find({ type: 'Text', text: /six-digit/ })).toBeDefined()
  await ui.unmount()
})

test('words after the command set the theme', async ($, on) => {
  let painted = ''
  on('theme.set', (_, e) => {
    painted = JSON.stringify(e)

    return { value: { isDrawn: true } as never }
  })
  on('store.set', () => ({ value: undefined }))

  const ran = await $.command.run({ command: 'repaint', args: 'pitch dark' } as never)

  expect(JSON.stringify(ran)).toMatch(/Pitch, dark mode/)
  expect(painted).toMatch(/#060606/)
})
