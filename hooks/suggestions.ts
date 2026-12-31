import { SHELL_LANGS } from './launch'
import { splitSections } from './sections'
import type { Suggestion, SuggestionKind } from '../types'

export type { Suggestion, SuggestionKind }
export type Found = { command: string; kind: SuggestionKind; intent: string }
type Message = { role: 'user' | 'assistant'; text: string; toolResults?: unknown[] }

export const CAP = 100
const INTENT_MAX = 100

const SLASH = /^\/[a-z][\w:.-]*(?:\s.*)?$/i
const BANG = /^!\s*\S/
const EXAMPLE = /\b(?:examples?|for instance|looks? like|contains?|excerpt)\b|\be\.g\./i
const FILE_LEAD = /(?:\b(?:in|into|to|from|of)\s+(?:the\s+)?|^here(?:'s| is)\s+)`?[~\w./-]*\.[a-z0-9]{1,8}`?(?:\s+file)?\s*:?\s*$/i

const tidy = (text: string) =>
  text
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/(\*\*|__)(.+?)\1/g, '$2')
    .replace(/(^|[^\w*])[*_]([^*_\s][^*_]*?)[*_](?![\w*])/g, '$1$2')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^\s*(?:[-*•]|\d+[.)]|#+)\s+/, '')
    .replace(/\s+/g, ' ')
    .replace(/[\s:]+$/, '')
    .trim()

function short(text: string): string {
  if (text.length <= INTENT_MAX) return text
  const cut = text.slice(0, INTENT_MAX - 1)
  const space = cut.lastIndexOf(' ')
  return `${(space > INTENT_MAX / 2 ? cut.slice(0, space) : cut).replace(/[\s,;:.]+$/, '')}…`
}

// The last sentence of the prose just before a block: the line that leads into it, its list marker dropped.
function leadIn(text: string): string {
  const line = text.split('\n').filter(l => l.trim()).at(-1) ?? ''
  const sentences = tidy(line).split(/(?<=[.!?])\s+(?=\S)/)
  return sentences.at(-1) ?? ''
}

const keyOf = (command: string) => command.split('\n').map(l => l.trimEnd()).join('\n').trim()

const stripTags = (prompt: string) => prompt.replace(/<system-reminder>[\s\S]*?<\/system-reminder>/g, '').replace(/<\/?pasted_content[^>]*>/g, '')

export function promptLine(prompt: string): string {
  const first = stripTags(prompt).split('\n').find(l => l.trim())?.trim() ?? ''
  return first.startsWith('<') ? '' : first
}

function single(code: string): Found['kind'] | undefined {
  const lines = code.trim().split('\n')
  if (lines.length !== 1) return undefined
  if (BANG.test(lines[0]!)) return 'bang'
  if (SLASH.test(lines[0]!) && !lines[0]!.split(/\s/)[0]!.slice(1).includes('/')) return 'slash'
  return undefined
}

export function suggestionsIn(reply: string, prompt: string): Found[] {
  const fallback = promptLine(prompt)
  return splitSections(reply).flatMap(section =>
    section.parts.flatMap((part, i): Found[] => {
      if (!('code' in part) || !part.code.trim()) return []
      const before = section.parts[i - 1]
      const lead = before && 'text' in before ? leadIn(before.text) : ''
      let kind: Found['kind'] | undefined
      if (SHELL_LANGS.has(part.lang)) {
        if (part.code.trimStart().startsWith('#!') || EXAMPLE.test(lead) || FILE_LEAD.test(lead)) return []
        kind = single(part.code) === 'bang' ? 'bang' : 'shell'
      } else if (part.lang === '' || part.lang === 'text') kind = single(part.code)
      if (!kind) return []
      const intent = short(lead || tidy(section.title ?? '') || fallback)
      return [{ command: keyOf(part.code), kind, intent }]
    }),
  )
}

export function merge(list: Suggestion[], found: Found[], at?: number): Suggestion[] {
  let out = list
  for (const f of found) {
    const command = keyOf(f.command)
    const was = out.find(s => s.command === command)
    const entry: Suggestion = { command, kind: f.kind, intent: f.intent || was?.intent || '', ...(at === undefined ? {} : { at }), count: (was?.count ?? 0) + 1 }
    out = [entry, ...out.filter(s => s !== was)]
  }
  return out.slice(0, CAP)
}

const isPrompt = (m: Message) => m.role === 'user' && !m.toolResults?.length && !!m.text.trim()

// The newest turn: the person's prompt and every text Claude wrote after it, between tool calls too.
export function thisTurn(messages: Message[]): { prompt: string; replies: string[] } {
  const from = messages.findLastIndex(isPrompt)
  const replies = messages.slice(from + 1).flatMap(m => (m.role === 'assistant' && m.text.trim() ? [m.text] : []))
  return { prompt: from < 0 ? '' : promptLine(messages[from]!.text), replies }
}

export function fromMessages(messages: Message[]): Suggestion[] {
  let list: Suggestion[] = []
  let prompt = ''
  for (const m of messages) {
    if (isPrompt(m)) prompt = m.text
    else if (m.role === 'assistant' && m.text.trim()) list = merge(list, suggestionsIn(m.text, prompt))
  }
  return list
}
