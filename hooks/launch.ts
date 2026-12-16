export type Terminal = { name: 'cmux' | 'iTerm2' | 'Terminal'; bin: string }

export const SHELL_LANGS = new Set(['bash', 'sh', 'shell', 'zsh'])

export function terminalOf(env: { cmux?: string; termProgram?: string }): Terminal {
  if (env.cmux) return { name: 'cmux', bin: env.cmux }
  if (env.termProgram === 'iTerm.app') return { name: 'iTerm2', bin: 'osascript' }
  return { name: 'Terminal', bin: 'osascript' }
}

const shellQuote = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`
const appleQuote = (s: string) => `"${s.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`

// The new shell runs this line itself once it is up, so nothing races its startup: zsh's `print -z` puts the
// command on the next prompt's line, unrun, and `clear` takes the loading line off the screen. The leading
// space keeps it out of history where HIST_IGNORE_SPACE is set.
const preload = (code: string) => ` print -z -- ${shellQuote(code.replace(/\n+$/, ''))}; clear`

export function launchArgv(terminal: Terminal, code: string): string[] {
  const line = preload(code)
  if (terminal.name === 'cmux') return [terminal.bin, 'new-split', 'down', '--focus', 'true', '--command', line]
  if (terminal.name === 'iTerm2')
    return ['osascript', '-e', 'tell application "iTerm2"', '-e', 'activate', '-e', 'create window with default profile', '-e', `tell current session of current window to write text ${appleQuote(line)}`, '-e', 'end tell']
  return ['osascript', '-e', 'tell application "Terminal"', '-e', 'activate', '-e', `do script ${appleQuote(line)}`, '-e', 'end tell']
}
