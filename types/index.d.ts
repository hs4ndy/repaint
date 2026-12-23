export type Mode = 'system' | 'light' | 'dark'
export type Side = 'light' | 'dark'
export type Font = 'default' | 'sans' | 'serif' | 'mono' | 'cursive'
export type Palette = { accent: string; background: string; foreground: string }
export type Look = {
  mode: Mode
  preset: string
  font: Font
  light: Palette
  dark: Palette
}
export type Message = { text: string; isError: boolean }

declare module 'claude-code' {
  interface PluginState {
    repaint: {
      look: Shaped<Look>
      message: Shaped<Message>
      side: Side
      isCustomOpen: boolean
      version: string
    }
  }
}
