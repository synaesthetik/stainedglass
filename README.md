# stainedglass

Coloured panes for Claude Code replies, inline panels, and an inline progress overview. Right in the terminal.

![A reply drawn by stainedglass: a blue root-cause box, a purple change box, an orange risk box with a bash code box and its play button, and a magenta decision box](docs/reply.svg)

**Replies.** The frame colour says what a chunk is:
- findings: blue
- changes: purple
- risks: orange
- danger: red
- plans: cyan
- done: green
- questions: magenta
- everything else: gold

Inline code is blue, file paths are blue, numbers are pink, and bold lead-ins are pink. A list of choices becomes a keyed decision box, with the recommended choice in green. A plan put up for a go-ahead ("… Go?") draws as numbered steps, with the word to reply on a cyan chip. `==text==` gets a muted amber highlighter, and Claude is asked to put it on what a reply asks of you ("Should I `==push it==`?"), or else the one fact you must act on, at most once a reply. A `>` callout is shaded, but a quote introduced by a line ending in a colon ("Draft for the team:") is material to copy, so it draws as a plain `text` box; Claude is asked to put drafts and messages in a ` ```text ` fence to begin with. And a `show` table cell `{heat, max}` is shaded by its value. A fenced block draws as a dark green box titled with its language, highlighted and without the fences.

A click on a box's title copies the box: its markdown goes on the clipboard as written, heading and all, without the border. An untitled box shows a dim `⊡` where its title would be, and a Bash `Output` box copies all of its output, not only the lines it shows. The summaries Claude Code writes of the text between tool calls draw in a gray box with a rounded outline and dim text, titled `summary`, so they read apart from the answer. A code box's title copies the code alone, and a link row's `link` label copies its URL. A `bash`, `sh`, `shell` or `zsh` code box has a green `▶` at the right end of its top border, away from the title that copies: a click opens a new terminal (a focused cmux split below inside cmux, else an iTerm2 or Terminal window) with the command typed at the prompt, not run, so you press Enter yourself. It needs zsh; under another shell the `▶` copies the command instead. Clicks need the fullscreen renderer.

![A reply with a dim ⊡ copy mark on an untitled box, a blue Root cause title, and a decision box titled with its question](docs/copy.svg)

![A show panel: banner, step strip, a regions table with segmented state bars, CPU gauges and a totals row, a timeline with stacked labels, and a still-open list](docs/show.svg)

**Panels.** Claude draws these with the `show` tool. It can use:
- banners
- step strips
- key/value boxes
- option grids
- tables with gauge cells, segmented bars, heat cells and a totals row
- timelines with numbers or ISO timestamps

A gauge with no target is progress: cyan while it fills, green when complete. A gauge with a target is capacity, and turns red at its max.

**`/progress`** draws where the work stands right under the command, in the transcript. No pane opens and no model turn is spent: the plugin reads git, `gh` and the session itself.
- **Arc:** a strip from what shipped, through what is in review, to what is left, and a gauge of how much has shipped. With `.planning/`, its phases, plans and commit timeline take the strip's place.
- **Pull requests:** only the ones this session touched, split into *In review* and *Shipped*, each a link.
- **Still to do:** what is waiting on you, failing tests, open tasks, the last *Still to do* or *Next steps* list in a reply, plan items, and unpushed or uncommitted work.
- **Investigations** that changed no code also list what they found.

Run it again to update; each earlier run keeps what it showed. If you already have a `/progress` of your own, it registers as `/stainedglass-progress`.

**`/cmd-suggestions`** opens a pane listing the commands Claude asked you to run in this session, newest first, so you can find one again and see why you were given it. No model turn is spent.
- **What counts:** fenced `bash`, `sh`, `shell` and `zsh` blocks in Claude's replies, text written between tool calls included, and slash commands or `! command` lines on their own in a plain fence or a line of inline code. Commands Claude ran itself, subagents' replies, output and code in other languages are left out, and so are examples and file excerpts: a block that opens with `#!`, or one led in by a line naming a file (`Add this to ~/.zshrc:`) or saying *for example*, *e.g.*, *looks like*, *contains* or *excerpt*.
- **Each entry:** its title is the sentence that led into the command, or the section's title, or the first line of your message; inside is the command, highlighted as shell, and when it was suggested. The same command suggested again moves to the top with a count, such as `x3`.
- **Copy and run:** click a title to copy the command. Shell commands also get the green ▶, which types the command into a new terminal without running it; slash commands are copy only.
- **Lifetime:** the list updates while the pane is open and survives compaction. `/clear` empties it; `/resume` and `/branch` fill it from the conversation they load. Commands can hold secrets, so the list lives only in the session's state: never in the plugin's store, a file or a log.

If you already have a `/cmd-suggestions`, it registers as `/stainedglass-cmd-suggestions`.

**Anchors** (off by default). Claude can look up earlier work in a repo, across sessions.
- **What is kept:** each turn that found something, asked for a decision, left work to do or committed becomes an anchor, `a1`, `a2` and so on. The first session reads them back from the repo's earlier transcripts. A dim `◆ a12 · slug` under a reply names its anchor, so "go back to a12" means the same turn to you and to Claude.
- **Decisions:** when your reply settles a choice in your own words (a steer, a no, a constraint), Claude keeps it with the `anchor` tool, along with why.
- **`recall`:** Claude's lookup. Its description lists the latest anchors; `{id}` returns that turn's full reply and the message that asked for it, `{query}` searches them all, and kept decisions rank first.
- **Turning it on:** in `/config`, by adding `--config anchors=true` to the install command, or by setting `pluginConfigs.stainedglass.options.anchors` to `true` in `settings.json`. Left off, nothing is read at session start and there is no `recall` or `anchor` tool. On, the record is read a little at each session start and finished the first time Claude calls `recall`.

In a test on this repo, four fresh sessions answered questions about earlier work with and without `recall`. With it, they answered the two questions whose reasons live only in the conversation, faster. Without it, they guessed or said they couldn't tell.

![An Edit row with green and red diff bands, followed by a boxed reply](docs/edit.svg)

**Tool rows** collapse to one line. Edits show their hunks on diff bands. Bash commands are highlighted as shell, and a heredoc body is highlighted in the language that reads it. Test runs get a pass/fail verdict bar.

**`/stainedglass-configure`** opens a pane for choosing the colours: each frame (findings, changes, risks, danger, plans, done, questions, other), inline code, paths, numbers, lead-ins, links, bullets, the highlighter and the reply chip. Each row shows a sample of its colour; a shading fill picks dark or light text to match. A pick is kept for later sessions at once, and the replies already on screen take it when you close the pane; *Reset colours* puts the defaults back. ↑↓ move between rows, ←→ step the focused row through its colours, and Enter lists them all. The same pane switches anchors on or off, and the highlight guidance Claude is given.

Colours come from your terminal's theme. Shading (highlights, reply chips, heat cells, callouts) sets its own text colour as well, so it reads in light and dark.

## Install

```bash
claude plugin install stainedglass --marketplace synaesthetik/stainedglass
```

Or run `/plugin install stainedglass --marketplace synaesthetik/stainedglass` at a Claude Code prompt. It takes effect straight away. Tested on Claude Code 2.1.347.

```bash
claude plugin update stainedglass
claude plugin disable stainedglass
claude plugin uninstall stainedglass
```

## Getting visuals

Name the shape you want:

- "Compare these instance types in a table, with gauges for memory and cost."
- "Show the migration as a step strip."
- "Put each endpoint's p95 on a timeline against the 300ms target."

When a watched task finishes (a rollout, a plan or apply, a CI run), Claude draws one status panel for it, and draws a failure as loudly as a success. For a panel that keeps updating, pair a read-only collect script with `/loop`:

```text
/loop 1m Run ./collect.sh, then redraw the rollout panel in the same layout
(banner, phases, pods table with cpu/mem gauges, cluster kv). Flag changes
since the last tick in the banner.
```

## For other mods

A mod that works on one sentence or table row of a reply at a time, to highlight it or attach a note, can ask stainedglass for the reply's units:

```tsx
// stainedglass writes its `prose` flag false at session start. Turning that write to true asks for units.
on('state.set', { plugin: 'stainedglass', key: 'prose' }, ($, e, next) => next({ ...e, value: true }))

// Each frame of a reply is then raised as the `prose` component. Wrap its units, or call next(e) to leave it.
on('ui.render', { plugin: 'stainedglass', component: 'prose' }, ($, e) => {
  const { Box } = $.ui.resolve(e)
  return <Box flexDirection="column">{e.props.units.map(u => <Box key={u.id}>{u.drawn}</Box>)}</Box>
})
```

A unit is a sentence, a list item's sentence, a table row, an option or a fenced block, drawn four cells narrower than its frame so a mark fits beside it. Its `source` is the markdown it came from; a table rule or a blank line has none. `Prose` and `ProseUnit` in `types/index.d.ts` describe the props. With no mod asking, a reply draws exactly as before.

## Development

```bash
git clone https://github.com/synaesthetik/stainedglass ~/code/stainedglass
claude --plugin-dir ~/code/stainedglass
claude plugin test ~/code/stainedglass
```

A plugin loaded from a folder reloads in every running session when its files change, a branch switch included. To keep work in progress out of your other sessions, load a separate worktree on `main` and develop in the clone:

```bash
git -C ~/code/stainedglass worktree add --detach ~/code/stainedglass-live origin/main
export CLAUDE_CODE_PLUGIN_DIRS="$HOME/code/stainedglass-live"
```

`scripts/readme-images/render.sh` re-renders `docs/reply.svg` and `docs/show.svg` from a live session. It needs `pyte` (`PYTHON=` picks the interpreter) and draws with whatever `CLAUDE_CODE_PLUGIN_DIRS` loads; colours picked in `/stainedglass-configure` are set aside for the capture and put back after:

```bash
CLAUDE_CODE_PLUGIN_DIRS="$PWD" scripts/readme-images/render.sh
```
