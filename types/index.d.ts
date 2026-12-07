export type Mode = 'system' | 'light' | 'dark'
export type Font = 'default' | 'sans' | 'serif' | 'mono' | 'cursive'
export type Palette = { accent: string; background: string; foreground: string }
export type Look = {
  mode: Mode
  preset: string
  font: Font
  light: Palette
  dark: Palette
}

declare module 'claude-code' {
  interface PluginState {
    repaint: { look: Shaped<Look>; error: string }
  }
}
