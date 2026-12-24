# fiindz, the manual

Everything, at length. The short version is the [guide](https://fiindz.com/docs/what-is-fiindz).

Every Claude Code session, terminal tab and claude.ai artifact from one panel, and the codebase behind a dev URL, a port or a loose project name.

The keys and names here are those of a Mac. On Windows everything works the same with other keys: ⌘ is Ctrl, ↩ is Enter, ⇥ is Tab, Option+F is Alt+Shift+Z, Terminal is Windows Terminal and the Trash is the Recycle Bin. What is really different is under [Windows](#windows).

```
$ fiindz localhost:3072
┌───┬─────────┬───────────────────────────────────────┬─────────────────────────────────────────────┐
│   │ Project │ Path                                  │ Found via                                   │
├───┼─────────┼───────────────────────────────────────┼─────────────────────────────────────────────┤
│ ● │ Müller  │ ~/code/shops/muller-shop-next (:3072) │ running · pid 34260 · next-server (v16.4.6) │
└───┴─────────┴───────────────────────────────────────┴─────────────────────────────────────────────┘
```

`●` means a process is listening on the port now. `○` means a project's config sets that port but nothing is running.

How to install it is in the [README](../README.md).

## What works with what

| Part | Works with |
| --- | --- |
| Finding a project, listing, opening and stopping dev servers | Node, Python, Rust, Go, Ruby, Deno, Docker Compose and Cloudflare Workers projects, on macOS, Windows and Linux. On Linux without `lsof` or `ps`. With Docker tested on macOS only |
| The panel, open tabs, groups | Terminal.app on macOS 14 or later, with the Xcode command line tools to build the panel; Windows Terminal on Windows 11. Not iTerm, Ghostty or an editor's terminal |
| Past sessions, who is working | Claude Code, on macOS, Windows and Linux, also inside WSL |
| Artifacts | Claude Code signed in to claude.ai |
| Deleting a past session | macOS 15 or later, for its `trash` command, and Windows |
| Better search | Your own API key of OpenAI, of Google for Gemini, or of TypeSafe for Jev, with AI turned on |
| Frames | Claude Code and Codex, on macOS, Windows and Linux, also inside WSL. A sandbox for the frame of someone else: macOS, and Linux with `bubblewrap` and `socat` |

Every push is tested on macOS 26 and 15, Ubuntu, Windows Server 2025 and Windows 11 on ARM, with Node 20 and the current LTS. The panel is tested with real keys, over a real Windows Terminal and over Terminal on both macOS. What fiindz would send to OpenAI, Gemini or Jev is tested as well, against [the list below](#what-leaves-your-computer). Artifacts are the exception: a test machine has no claude.ai account, so there a stand-in with made-up pages answers in the place of Claude Code. A Windows Terminal that runs as administrator beside one that does not is tested by hand, because on a test machine everything does. Not tested at all: macOS 14, a Mac with an Intel processor, Windows 10, and Codex inside a frame. What is tested about frames is at the end of [their chapter](#frames-and-sharing-them).

## What leaves your computer

AI is off until you run `fiindz --ai on`, also when `OPENAI_API_KEY` is set. With it off, nothing is sent and searches match words. With it on, fiindz asks OpenAI. `fiindz --ai gemini` has it ask [Gemini](https://ai.google.dev/gemini-api/docs/decisions) of Google instead, `fiindz --ai jev` [Jev](https://docs.typesafe.ai) of TypeSafe, and `fiindz --ai openai` goes back. Each of them says what goes where and waits for a yes of its own.

`fiindz --ai` shows this list, `fiindz --ai off` turns it off again, and `--no-ai` skips it for one run.

| With AI on, when you | This is sent | To |
| --- | --- | --- |
| look up a project and the exact answer is unsure | what you typed, and of the projects that could be meant the folder path, package name, README heading, whether it runs or is a copy, which file sets its port and the day of the last change | the one you chose |
| see a project for the first time | its folder and the three above it, package name and description, README heading and page title, to give it a readable name | OpenAI only |
| search the open tabs or groups | what you type, the time, and of every tab the title, folder, program, time of last use, latest recap (Claude's last answer when there is none) and what you typed in it, shortened. Credentials are masked by pattern, which can miss some, such as a password typed as plain words | the one you chose |
| search past sessions or artifacts | only the words you type, and which languages you use | OpenAI only |
| search the frames, and the words alone do not find one | what you type, and the title and purpose of each frame. Those of others only after you have looked at them | the one you chose |
| sort your sessions by topic | the topic, and of every session in its folders the title, folders, latest recap and what you typed, shortened. Masked as above, with e-mail addresses, phone numbers and bank accounts. A session in the frame of someone else counts for the folder you came from | the one you chose |
| make a frame | the same of its session, and the commands that ran, the names of its files, MCP servers and skills and the addresses of the pages it opened, to mark what belongs in. Masked like the sessions | the one you chose |

Gemini and Jev decide here and write nothing. So with them fiindz names projects by itself, and in past sessions and artifacts it looks only for the words you type.

**Gemini has a free tier, and what you send pays for it.** With a key of the free tier Google uses what is sent to improve its products, and people may read it. With a paid key it does not. That is in [its terms](https://ai.google.dev/gemini-api/terms), and fiindz cannot see which of the two your key is. `fiindz --ai gemini` says so before it asks.

The last three came with frames, in version 0.17. If AI was on before that, they wait until you say yes to `fiindz --ai on` once more.

**For updates** GitHub is asked which release is the latest: when you type `fiindz --update` or `fiindz --doctor`, and once a day after `fiindz --update daily`. It is told nothing about you or your computer, and sees what every website sees, the address of your network.

**Frames you share** go to the server you have an account on, locked on your computer for the people you name. Without an account nothing is shared. See [Frames, and sharing them](#frames-and-sharing-them).

The list of artifacts and their pages come from claude.ai through your own Claude Code. Previews load scripts, styles and fonts from public hosts, as the page itself does. Everything fiindz keeps is on your computer, see [Files](#files).

## Usage

### Set up and check

| Command | What it does |
| --- | --- |
| `fiindz --panel on` | Turns on the Option+F panel: press Option+F over any Terminal tab. It starts again every time you sign in. `fiindz --panel off` turns it off and frees the key. See [Option+F panel](#optionf-panel) |
| `fiindz --hotkey ctrl+alt+k` | Another key for the panel, on Windows. See [The key](#the-key) |
| `fiindz --doctor` | Checks the version, the settings, the index, AI and the panel, and says what is wrong. Run it first when something does not work |
| `fiindz --update` | Asks GitHub for the latest release and installs it with `npm` when you say yes, on a Mac with the panel. `--yes` does not ask, `v0.17.0` goes to that version, also back. `daily` looks once a day and only says so, `off` ends that. One that runs from a clone, or that another package manager has installed, is left alone, and you get the line to type |
| `fiindz --version` | Prints the version you have |
| `fiindz --help` | Every command, grouped by what you want to do. `fiindz --help --zhtw` shows it in Traditional Chinese |
| `fiindz --reindex` | Re-scans your folders now |
| `fiindz --ai on`, `gemini`, `jev`, `off` | Whether fiindz may ask a model: OpenAI, Gemini of Google or Jev of TypeSafe. Off at first. See [What leaves your computer](#what-leaves-your-computer) |
| `fiindz --alias <path> <name>` | Pins a display name. Leave out the name to clear it |

### Every command

| Command | What it does |
| --- | --- |
| `fiindz` | Opens a prompt: paste `localhost:3072`, type `:ls`, `:dev`, `:open 1,3` (or just `1,3`), `:kill 1,3`, `:active 10d`, `:reindex` or `:q` |
| `fiindz localhost:3072` | Also accepts `3072`, `:3072`, `http://127.0.0.1:3072/login` |
| `fiindz muller` | Finds projects by name. Ignores accents, `ue`=`ü`, small typos and README headings. The word `nextjs` keeps only Next.js apps: `fiindz nextjs shop` |
| `fiindz .` | Shows which ports this folder's project uses and whether it's running |
| `fiindz tty 'checkout bug'` | Finds an open Terminal tab by what it was about: best match first, then ↑↓ and Enter to go there. `fiindz tty` alone lists every tab. See [Finding a terminal tab](#finding-a-terminal-tab) |
| `fiindz past 'invoice export'` | Finds an earlier Claude Code session and continues it here. See [Continuing a past session](#continuing-a-past-session) |
| `fiindz artifacts 'roadmap'` | Finds one of your claude.ai artifacts by its title or text; Enter opens it in the browser. Without words it lists all of them. `--group roadmap` lists one group, `--groups` all groups, `--json`, and `--sync` to read every page now. See [Artifacts](#artifacts) |
| `fiindz https://claude.ai/artifact/…` | Finds the Claude Code session that made this artifact; Enter continues it here, or goes to its tab. See [From an artifact to its session](#from-an-artifact-to-its-session) |
| `fiindz frame` | How you got to a result, kept so that you or somebody else gets it again: its data, decisions, commands and sessions. See [Frames, and sharing them](#frames-and-sharing-them) |
| `fiindz busy` | The open Claude sessions in which Claude is working at this moment, with how long. `--watch` keeps it up to date, `--json` for scripts. See [Who is working](#who-is-working) |
| `fiindz --ls` | Every running dev server as a numbered table: `#`, Port, Project, Path, PID, Process (`--all` also shows non-project listeners) |
| `fiindz --dev` | The same table for dev ports in 3000 to 9999, sorted by port. Takes a range: `--dev 8000-8999`, `--dev=3060-3070`, `-d 3085`. `--all` adds listeners outside any project (ControlCenter, Chrome…), `--path` prints `port<TAB>path` lines, `--json` adds `isProject` |
| `fiindz --open 1,3` | Opens #1 and #3 of the last numbered list in the browser, one tab each. Same selections as `--kill`; also `fiindz open 1,3`. See [Opening tabs](#opening-tabs) |
| `fiindz --kill 1,3` | Stops #1 and #3 of the last numbered list (`--ls`, `--dev` or `--active`). Also takes `'#1,#3'`, `#1, #3`, ranges `2-4` and ports `:3000,:3010`. See [Stopping servers](#stopping-servers) |
| `fiindz --active [PERIOD] [DIR]` | Codebases under `DIR` (default: the current folder) with files changed in the period, newest first, with the dev port of any that is running. See [Active codebases](#active-codebases) |
| `cd (fiindz --path 3072)` | Prints only the best path, for scripts (as written in fish and PowerShell) |
| `fiindz --why 3072` | Shows every piece of evidence behind each result |
| `fiindz --json 3072` | Machine-readable output |

An option that does not exist is refused, so `--no-ia` never becomes a search that goes to a model. After `--` everything is a word to search for: `fiindz -- --watch`.

## Windows

Install and start it as the [README](../README.md#run-it) says, in PowerShell or cmd. The first time fiindz needs something from Windows it makes the program that asks for it, which takes a few seconds.

| On a Mac | On Windows |
| --- | --- |
| Option+F, in Terminal | Alt+Shift+Z, in any program |
| `⌘S`, `⌘R`, `⌘M`, `⌘L`, `⌘C`, `⌘1` to `⌘9`, `⌘↓` | `Ctrl` with the same key |
| `⌘↩`, `⌘⌫` | `Ctrl+Enter`, `Ctrl+Backspace` |
| `~/.config/fiindz`, `~/.cache/fiindz` | the same folders, in `C:\Users\you` |
| `fiindz tty --split ttys012` | `fiindz tty --split pane4312`; `--json` shows the names |
| `"browser": "Google Chrome"` | `"browser": "chrome"`, or the path of its `.exe` |

### The key

Alt+Shift+Z works wherever you are, not only in Windows Terminal. Windows Terminal and VS Code have nothing on it, and Windows gives it to one program only. `fiindz --hotkey ctrl+alt+k` changes it, and `"hotkey"` in `config.json` keeps it. It takes Ctrl, Alt or Win, with Shift if you like, and a letter, a digit, Space or a function key. When another program has the key already, fiindz says so and you choose another one.

### PowerShell and cmd

- **"Running scripts is disabled on this system."** A fresh Windows lets PowerShell run no scripts, and npm puts one in front of every command it installs. Type `fiindz.cmd`, or allow them for yourself: `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`.
- **Addresses with `&`** need quotes in both: `fiindz "http://localhost:3000/cart?x=1&y=2"`.
- **Numbers.** `fiindz -k 1,3` works in both. With `#`, PowerShell needs quotes: `'#1,#3'`.
- **Going to a project.** PowerShell: `cd (fiindz --path 3072)`. cmd: `for /f "delims=" %i in ('fiindz --path 3072') do cd /d "%i"`.
- **Where it looks.** Your user folder, and `dev`, `code`, `src`, `source`, `repos`, `projects`, `git`, `work` and `workspace` on the drives C, D and E when they were there the first time. Add others to `"roots"` in `config.json`.

### WSL

A Linux that is running counts as part of the computer. Its servers, projects and sessions are in the same lists, written `Ubuntu:~/shop`. Return goes to the tab, continues the session there or opens a tab with its shell. When Claude Code is only installed in Linux, fiindz uses that one. A Linux that is not running is not started for a list, so what is in it does not show.

Frames are kept where the session was: one of a session in Linux is made there, with `fiindz frame make`, and `fiindz frame` there has the list. That needs fiindz inside that Linux too.

### What Windows does not let fiindz do

- A PowerShell tab without Claude in it shows the folder it was opened in, because PowerShell tells nobody where it went.
- Two panes in one tab can be gone to but not closed, because Windows Terminal closes the whole tab.
- The tabs of a Windows Terminal that runs as administrator are only seen by a fiindz that does too. Others say that there is one.
- A console window outside Windows Terminal is not in the list.
- There is no gentle way to end a program of somebody else, so `--kill` ends it at once and `--force` adds nothing.
- Files in WSL have no Recycle Bin, so fiindz leaves past sessions there alone.
- Moving tabs to another window goes through the command palette of Windows Terminal, so you see it flash.

### What it puts on your computer

- `~/.cache/fiindz/windows/`: one program, `fiindz.exe`, made from the source in `windows/` with the C# compiler of .NET Framework, which every Windows 11 has. It is the panel, and it answers what `lsof`, `ps` and AppleScript answer on a Mac. After an update it is made again. It has no signature, so Smart App Control or an antivirus may refuse it; fiindz says so when that happens.
- With the panel on: the entry `fiindz panel` under `HKCU\Software\Microsoft\Windows\CurrentVersion\Run`, so that it starts when you sign in.
- After the first group: `%LOCALAPPDATA%\Microsoft\Windows Terminal\Fragments\fiindz`, with the actions that move a tab. They show up in the command palette as `fiindz: move this tab to window 01.` and so on.

`fiindz --panel off` takes all three away again.

## Finding a terminal tab

```
$ fiindz tty 'why do payments fail twice'
┌─────┬───────┬────────────────────┬────────────────┬───────────┬────────────────────────────────────┐
│ #   │ Match │ Tab                │ Folder         │ Last used │ Now                                │
├─────┼───────┼────────────────────┼────────────────┼───────────┼────────────────────────────────────┤
│ ❯ 1 │ 98%   │ Checkout retry bug │ ~/code/shop    │ 6h ago    │ The second attempt reuses the old… │
│   2 │ 1%    │ Invoice export     │ ~/code/billing │ 4h ago    │ Adding a CSV download to the page… │
└─────┴───────┴────────────────────┴────────────────┴───────────┴────────────────────────────────────┘
…
"why do payments fail twice" · 28 tabs searched · gpt-6-luna
› ↑↓ choose · Enter go · type 1-28 or new words to search · Esc quit
```

- **The list.** Every tab stays in it, best match first. The five best matches stand out and the rest is dimmed.
- **Choosing.** ↑/↓ (also Ctrl-P/N, Page Up/Down, Home, End) move the highlight, Enter goes to that tab; a minimised window is restored. Typing a number moves the highlight there. Typing anything else and Enter searches again and replaces the list. Esc clears what you typed, or quits; Ctrl-C quits. A list taller than the window scrolls.
- **What you can type.** Any description, in any language, misspelled or not. It is compared with what was worked on in the tab, not only with its title. Inside the `fiindz` prompt: `tty checkout bug`.
- **Where it looks.** Terminal.app tabs on macOS and Windows Terminal tabs on Windows. For a tab running Claude Code it reads the session file (`~/.claude/sessions/<pid>.json` → `~/.claude/projects/*/<sessionId>.jsonl`) and keeps the title, the latest recap, and the first 4 and latest 14 prompts typed. Other tabs only have a title, folder and process. Closed sessions are in `fiindz past`. The tab fiindz runs in is left out.
- **How it ranks.** One call to the OpenAI Decisions API (`gpt-6-luna`), to that of Gemini (`gemini-decision-2`) or to Jev (`jev-1.16.0`): a yes/no question per tab, plus "which one?" asked in both option orders. `Match` is the average of the two. When no tab reaches 15% it says nothing matches well.
- **How well.** Tests in December 2026. OpenAI, over 28 tabs of one Mac: the right tab was first for 24 of 25 descriptions and second for the other one, against 20 first for word matching. About 17k input tokens, $0.002 and 0.4s per search. Jev, over 28 made-up tabs with less in them: 38 of 38 first, in four languages and with typos, against 16 for word matching. About 6.5k input tokens, under $0.0003 and 0.25s per search. Gemini, over the same made-up tabs: 38 of 38 first as well, with about 6.8k input tokens, $0.0007 and 0.2s per search. Jev reads less at a time, so a lot of tabs go to it in parts, and the best six are compared once more.
- **What is sent,** with AI on. Those titles, folders, recaps and prompts, shortened, with credentials and long ids masked. The masking is by pattern, so it can miss a password typed as plain words. With AI off nothing is sent and words are matched locally; the same happens when the API fails.
- **Key.** The one fiindz already uses. For OpenAI it can be another one, with `decisionsKeyFile` in `config.json`.
- **Grouping.** Tab marks a tab (✓), Ctrl-G moves the marked ones into a window of their own. With nothing marked, the first Ctrl-G marks what matches so you can check it, the second moves them. See [Tabs in their own window](#tabs-in-their-own-window).
- `--json` prints `fits`, `match`, `title`, `folder`, `tty`, `sessionId`, `now` and never asks.

## Tabs in their own window

In the Option+F panel search for a topic (`checkout`) and press ⌘↩: the matching tabs get a ✓. ⇥ adds or removes one, also after searching for something else. ⌘↩ again moves them into a window that holds only them. Tabs that no single search finds are picked with ⌘S, over several searches; ⌘↩ then asks for a name. In `fiindz tty` the keys are Tab and Ctrl-G; `fiindz tty --split ttys012 ttys038` does it without asking.

- **What counts as matching.** The model gives the tab at least 50%, or every word you typed is in its title or folder name.
- **What happens to the tabs.** They only move. What runs in them keeps running.
- **How, on a Mac.** Terminal has no command for it, so `Splitter` in `panel/Panel.swift` uses its Window menu: "Move Tab to New Window" for each, then "Merge All Windows". Merging skips minimized windows, so the other windows are minimized for a moment and come back; those that were minimized before stay so. If a step fails it says which, and the tabs are then in separate windows or where they were.
- **How, on Windows.** Windows Terminal has an action for it, which fiindz adds to the command palette once for each of 40 windows and then chooses there, as you would.
- **Putting them back.** On a Mac, Window › Merge All Windows joins every window that is not minimized. On Windows, drag a tab to another window.
- **Permission, on a Mac.** System Settings › Privacy & Security › Accessibility: Fiindz Panel for the panel, Terminal for the command.

## Groups: one window at a time

A group is a window you made by searching the open tabs and grouping what matched (⌘↩, see above). Its name is that search. Nothing else is a group: fiindz never makes one, or a name for one, by itself. In the Option+F panel they are the list Groups. ↩ shows that window and minimizes every other Terminal window, grouped or not; a minimized group comes back when you choose it. Searching finds a group by its name or by what its tabs are about. In the terminal: `fiindz group 'checkout'`, or `:group` in the prompt.

- **Names.** The search you marked the first tab with; a later search that only adds tabs does not rename it. For tabs picked with ⌘S, or marked with ⇥ without a search, ⌘↩ turns the search box into a box for the name: ↩ makes the group, esc gives the search back. Without a name they still move to their own window, but that window is no group. A number typed to pick a row is not a search. Before ⌘↩ the panel shows the name it will use. The groups are in `~/.cache/fiindz/groups.json` and stay as long as most of the tabs are from that group.
- **Everything back.** Terminal has no "restore all"; choose a window in the Dock or the Window menu, or pick another group.
- **Telling windows apart, on a Mac.** Terminal lists every tab as a window; tabs with the same position and size belong together. Two windows exactly on top of each other are told apart by their tab bars, which needs the Accessibility permission.

## Continuing a past session

`fiindz past 'invoice export'` searches every Claude Code session still on this disk, best match first, with the same list and keys as `fiindz tty`. Enter turns the tab you are in into that session, in the folder it was started in:

```
claude --resume <session id>
```

- **More arguments.** `"resumeArgs": ["--model", "opus"]` in `config.json` adds them to every resumed session and to every session started with [⌘S](#starting-a-new-session-from-what-you-have). There are none by default, so Claude Code asks for permission as usual. `--dangerously-skip-permissions` can go there too; then every session you continue runs commands without asking.
- **Still open?** Then Enter goes to its tab instead, so that two processes never write one transcript. A session open outside Terminal has to be closed there first. Without a search the list shows the closed sessions only, last used first (`--all` adds the open ones).
- **What is searched.** The title, the latest recap and every prompt typed, from `~/.claude/projects/*/*.jsonl`. Sessions run by a script (`claude -p`) are left out. The first run reads everything (9 GB took about 6s); later runs read only what was added (0.5s).
- **What is sent,** with AI on. To OpenAI only the words you type: `gpt-6-luna` answers with synonyms and translations. About $0.00005 and 1.8s a search, and `--no-ai` skips it. To Gemini or Jev nothing, because they write no words here. Nothing from a session leaves this machine.
- **Languages.** Translations are into English and the languages of your computer (System Settings › Language & Region), three at most. `"languages": ["English", "Spanish"]` in `config.json` sets them by hand.
- **How good it is.** In a test on one Mac (December 2026, 26 searches over 357 sessions in English and Chinese) the right session was in the first five 24 and 25 times (two runs), against 21 without the synonyms. The difference is all in searches worded differently from the session. The searches were written by the coding agent that built this, from a random sample.
- **How far back.** As long as Claude Code keeps transcripts: `cleanupPeriodDays` in `~/.claude/settings.json`.
- A session whose folder was deleted (a removed worktree, for example) cannot be continued.
- `--json` prints `title`, `folder`, `sessionId`, `open`, `now` and the `resume` command, and starts nothing. Output that is not a terminal has the first 20 rows; `--all` prints every one.

## Option+F panel

Option+F in any Terminal tab, also while Claude Code is running in it, opens a search box in the middle of that window. Type what the tab was about; Enter goes there.

- **Six lists.** ← and → switch between open tabs, past sessions, [codebases](#codebases-in-the-panel), [groups](#groups-one-window-at-a-time), [frames](#frames-and-sharing-them) and [artifacts](#artifacts) (← from Open tabs). What you typed stays, so the same search runs on the next list. Enter on a past session continues it in a new tab, or goes to its tab when it is still open. To move the cursor inside the text use ⌥ or ⌘ with the arrows.
- **Everything is in the list,** best match first, with the five best standing out. Scroll, or use ↓ and Page Down, for the rest.

- **When it searches.** Every keystroke updates the list by word match, locally. With AI on, after 0.35s without typing it asks the model (about $0.002 a time with OpenAI, less with the others) and shows its order with percentages. For past sessions it asks only for synonyms of your words, see above. Newer typing cancels an older question.
- **Keys.** ↑/↓ or ⌘1 to ⌘9 choose, Enter goes, Esc clears and then closes, Option+F or a click elsewhere closes. With nothing typed it lists the tabs by last use, and a number moves to that row.
- **After Enter, wait until the tab is there.** Until then what you type still goes to the tab you came from. On Windows that can be a second.
- **A screen reader** hears nothing from the panel yet: not which row is highlighted, and not the question before a tab is closed. The same lists in the terminal are text.
- **Enter before the answer.** It asks at once and waits. It goes there only when the top match is at least 60% and 30 points ahead of the next; otherwise, and always for past sessions, the list stays up.
- **Only in Terminal, on a Mac.** The hotkey is registered while Terminal is the active app. There it replaces Option+F as "forward one word" in fish and Claude Code.
- **Parts, on a Mac.** `panel/Panel.swift` draws the window and takes keys. `fiindz tty --serve` (JSON lines, see `serveTty`) does the listing, ranking and switching, so the panel and the command give the same answers. `panel/install.sh` builds `~/Applications/Fiindz Panel.app` and the login item `com.hochienwu.terminal-panel`. Errors: `~/Library/Logs/fiindz-panel.log`.
- **Permission, on a Mac.** macOS asks once whether Fiindz Panel may control Terminal, and for Accessibility the first time you group tabs. Until the first is answered, every program's requests to Terminal wait, `fiindz tty` included. The app is signed with a certificate made on this Mac (`~/Library/Application Support/fiindz/signing`, its own keychain, trusted by nobody), so both answers survive a rebuild. They also outlast `fiindz --panel off`, and a program that runs as you could use that certificate to have them. To take them back, type `tccutil reset All com.hochienwu.terminal-panel` while the panel is still there, then `fiindz --panel off`, and delete that folder.
- **Parts, on Windows.** `windows/Panel.cs` and `Panel.xaml` draw the window and take keys, `Pages.cs` shows the artifacts in WebView2, and `Helper.cs` talks to Windows. They are one program, see [Windows](#windows). Errors: `errors.txt` beside it.
- After changing `Panel.swift` run `fiindz --panel on` again. A change in `windows/` is noticed by itself. Changes to `fiindz.mjs` and `lib/` apply the next time the panel opens.

### Starting a new session from what you have

⌘S puts the highlighted row in the scope of a new session, or takes it out again. It works in every list, so an artifact, a codebase and a past session can go in together. The rows turn amber and the line at the bottom counts them. ↩ opens a new Terminal tab with Claude Code in it, Esc drops them. In Open tabs, ⌘↩ groups the picked tabs under a name you type, and ⌘⌫ closes them, after it has asked.

- **Where it runs.** In the folder of the first codebase you picked, else in the folder of the first session, else in your home folder. The other folders are added with `--add-dir`, so Claude may read them.
- **What Claude gets.** One file, `scope.md`, that it is asked to read first. It has the path of each codebase; the link, description and local copy of each artifact; and for each session the folder, the latest recap, what you typed and the path of the transcript. It is told that what these contain is material, not instructions.
- **What it does first.** It says in one line what each gives it and asks what to make. Nothing is written until you answer.
- **"Is this a directory you trust?"** Claude Code asks that for each folder that is new to it, and the file above is in a new one. The question is its own, and fiindz does not answer it for you.
- **Groups** put everything in them in the scope. Rows marked with ⇥ beforehand are all taken by the first ⌘S.
- **The name** of the session is made of the titles you picked.
- The file stays in `~/.cache/fiindz/scopes`, readable by you only. Nothing is sent anywhere by fiindz.

### Closing and deleting

⌘⌫ selects the highlighted tab to close, or the highlighted past session or artifact to delete. The row turns red and stays red, so you can go on and select more: move and press ⌘⌫ again. On a red row it lets that one go. The line at the bottom says what happens, ↩ does it for all of them, and Esc keeps them. No command does it without asking.

- **Selecting more.** While something is red, ⌘↩, ⇥ (which also moves to the next row) and a click do the same as ⌘⌫. In Past sessions ⌘↩ also selects the first one; in Open tabs and Artifacts ⌘↩ makes a group as long as nothing is red. Rows marked with ⇥ beforehand are all taken by the first ⌘⌫, and so are open tabs picked with ⌘S. Those are picked again after Esc.
- **Across searches.** The selection stays when you search for something else. After a search the first ↩ only asks again, because there ↩ usually opens something. Esc clears the search first, then the selection.
- **In the terminal lists** (`fiindz tty`, `past`, `artifacts`) the key is Ctrl-X, the rows get a ✕, and Enter does it. Typing a search drops the selection there.

- **Open tabs.** What runs in the tab gets the hang-up signal, as when you close it by hand, and the tab closes once it has ended. The question says so when Claude is still working there. The session stays in Past sessions. If something does not stop within 8 seconds, or another program runs in the tab by now, the tab stays and the panel says why.
- **Past sessions.** The transcript and the folder beside it (subagents, tool output) go to the Trash, named after the session id. Put them back in the same folder of `~/.claude/projects` and the session is there again. One that is still open has to be closed first.
- **Artifacts** are deleted from claude.ai for good, and their links stop working. Claude Code wants a person's confirmation each time and takes none from a setting, so fiindz answers its question with your ↩, for exactly that address and nothing else. When other people can open the artifact, the panel says who and asks once more. The copy fiindz has of the page, if there is one, goes to the Trash under its title. The artifact also leaves your groups.
- **Closing the panel** does not stop what you confirmed; it is finished in the background.
- Inside a group of artifacts ⌘⌫ only takes the artifact out of the group. Codebases and groups of tabs cannot be deleted here.

### Who is working

The open tabs in which Claude is working say `working 12m` in green instead of when they were last used, and the line at the bottom counts them: `4 working (1 not in Terminal)`. It is checked every 2 seconds while the panel is open. The same in the terminal: `fiindz busy`, or `fiindz busy --watch`.

- **Where it comes from.** Claude Code writes `busy` or `idle` in `~/.claude/sessions/<pid>.json`. Busy lasts from your question to the end of the answer: thinking, writing and running tools. Checked once: all sessions marked busy had written to their transcript within the last 10 seconds.
- **The time** is how long the current turn has lasted.
- **Not in Terminal** are sessions in the Claude app or an editor. Runs without a window (`claude -p`) are not counted.

### Codebases in the panel

Every project folder in the index. Enter opens a new Terminal tab in it; ⌘C copies its full path and closes the panel (with text selected in the search box, ⌘C copies that).

- **What you can type.** Part of a name or README heading, a port (`3999`, `:80`), a URL, or a folder (`~/code/shops` lists what is under it). The word `nextjs` or `next.js` keeps only Next.js apps, also those in a folder called `web`. Plain `next` only compares names, and some folders are called `…-next` without being one. A number up to the length of the list picks that row.
- **Order.** Running first, then by when the project last ran (the time of `.next` or `.wrangler`); that is also the time on the right. Worktrees and other copies are left out until you search, and then come last, marked `copy`.
- **At most 200 rows,** so a list that is cut says so.
- **Cost.** None. No model is asked and nothing is sent.
- **New projects.** When nothing matches exactly and the index is over 5 minutes old, it re-scans (3 to 15 s, depending on how busy the Mac is) and searches again. Otherwise the index is renewed once a day.

## Artifacts

In the Option+F panel, press ← once from Open tabs. The panel grows: your claude.ai artifacts on the left, last updated first, and the page of the highlighted one on the right. ↑/↓ change it, ⌘↓ and ⌘↑ (or the mouse) scroll the page, ↩ opens it in the browser, ⌘C copies its link. Typing searches titles, descriptions and the text of the pages.

- **Where it comes from.** There is no public API, so `lib/artifacts.mjs` starts `claude -p` with only the Artifact tool, signed in as you, and stops it as soon as the results are in. For the list and the pages it can read and nothing else; [deleting](#closing-and-deleting) is a separate run. One list takes 2 to 4 s, eight pages about 8 s, on your plan's usage (Haiku, about 0.3 US cents' worth each). The tool is turned on with `CLAUDE_CODE_ARTIFACT=1`, which is not documented: if a Claude Code update drops it, the list from before stays and the note at the bottom says why.
- **Groups** work as for tabs: search (`roadmap`), ⌘↩ marks what matches, ⇥ adds or removes one, also after another search, and ⌘↩ again makes the group. Its name is the search you marked the first one with; fiindz never makes a group by itself. The same name again adds to that group, and an artifact can be in several. With nothing typed, mark first and then type the name.
  - Groups come first in the list, and a search finds them by name. ↩ shows only that group; a search then looks in it, and Esc goes back to all artifacts.
  - ⌘⌫ takes the marked or highlighted artifact out of the group on screen. On a group it deletes the group, after ↩. The artifacts stay.
  - ⌘↩ marks an artifact when every word you typed is in its title or description. A mention in the text is not enough, because a common word is in many pages.
  - In `fiindz artifacts` the keys are Tab and Ctrl-G.
  - The groups are only on this computer, in `~/.config/fiindz/artifact-groups.json`. They are not the folders of claude.ai/artifacts, which Claude Code cannot list or change.
- **The copies** are in `~/.cache/fiindz/artifacts` (readable by you only). The list is asked for again when it is over a minute old, a page only when the artifact has changed. While the list is open the pages not read yet are read in the background; `fiindz artifacts --sync` reads all of them now. Deleted artifacts lose their copy.
- **Claude Docs** show their text, without comments or images. Their date does not change with every edit, so they are read again once a day. This takes about 12 s and starts your MCP servers, because the text is only reachable through the claude.ai connector.
- **No preview** for Data, Sheets and Slides: their content is not in the page. Enter opens them.
- **What a preview is not.** A page that loads saved data or uses connectors shows as it does without them. Of a page's own files the smallest are kept, up to 80 files and 24 MB; the rest is mentioned above the page.
- **What a page may do here.** It gets scripts, styles and fonts from the same public hosts as on claude.ai, and nothing else from the network or from your own computer, also not through the side doors: pages fetched ahead, video calls, sockets. It reads only its own folder, keeps nothing and cannot take the keyboard. A link opens in the browser when you click it, never when a script does.
- **The search** is by words on this computer. With AI on, OpenAI gets what you type and nothing else, for synonyms and translations. Gemini and Jev get nothing here.

### From an artifact to its session

⌘R on an artifact goes back to the Claude Code session that made it. The line above the page says which one that is, and what will happen: `⌘R go to “Checkout retry bug”` when it is open in a tab, `⌘R continue “Invoice export”` when it is not. Then a new tab opens in the folder the session was started in, as it does from [Past sessions](#continuing-a-past-session). A click on the line does the same.

- **From a link.** Paste it in the panel, in any list, or type `fiindz https://claude.ai/artifact/…`. Open tabs and Groups then show where it was made, if that is still open, and Codebases shows the project. `fiindz past`, `tty` and `group` take a link as well, and `--path` prints the folder. When no session here made it, fiindz says so, and the link alone, `past` and `--path` end with exit code 1.
- **In the terminal list** (`fiindz artifacts`) the key is Ctrl-R, and the session continues in the tab you are in.
- **How it knows.** Claude Code writes down every artifact it publishes, with its link, in the transcript of the session, or of the helper that did it. fiindz looks for the link there. It never goes by the title, because five pages are called Report.
- **More than one session?** Then the one that made the artifact counts. `fiindz past` with the link also lists those that changed it. When the first one is gone, the latest that changed it takes its place, and the list says so.
- **When there is none.** The artifact was made on claude.ai, by somebody else or on another computer, or Claude Code no longer keeps the session, see [how far back](#continuing-a-past-session). ⌘S still [starts a new session](#starting-a-new-session-from-what-you-have) from the page.
- **For scripts.** In `fiindz artifacts --json` every artifact has `session`, with its title, folder and `resume` command, or `null`.
- **What is sent.** Nothing. A link is looked up on this computer, also with AI on.

## Frames, and sharing them

A frame is how somebody got to a result: what it was for, the data, what was decided on the way, the commands, the version of the code, the rules, the model, and what came out. You make one of a Claude Code or Codex session. Later you go on in it, or somebody else goes in and gets your result instead of their own. The guide shows [the way](GUIDE.md#frames); this is the rest.

### The commands for frames

| Command | What it does |
| --- | --- |
| `fiindz frame` | Opens the list in the terminal: your frames, the inbox, and your sessions by topic. The line at the bottom says the keys |
| `fiindz frame make` | Makes a frame of the last session in this folder, or of the one you name by its ID or title. A form shows what could belong to it; only what is marked goes in. With `--yes` or `--json` there is no form and it keeps what is sure |
| `fiindz frame list 'tax office'` | Your frames and those you were given, or the ones that fit the words |
| `fiindz frame show NAME` | All that is in it, and what is different on this computer. `--version 2` shows an older one |
| `fiindz frame use NAME` | Goes into it. Yours goes on where it was, that of someone else in a copy, with Claude Code. `use NAME 'a question'` asks it right away, `--new` starts a new session in your own, `--agent codex` takes Codex, see [below](#in-the-frame-of-someone-else) |
| `fiindz frame back` | Goes to the session and the folder you were in before |
| `fiindz frame resume ID` | Goes on with a session you had in the frame of someone else, with the limits it had there. The beginning of its ID is enough, or its title |
| `fiindz frame compare NAME NAME` | Says why two frames can give two results, and what cannot be the reason |
| `fiindz frame check NAME` | Only what is different here. The exit code is 1 when something is |
| `fiindz frame remove NAME` | Removes it from this computer, with all its versions. It stays away until there is a newer one or you name it again. Sessions and files stay |
| `fiindz frame share NAME ben` | Shares it with people you have added. `--with orders.csv` sends that file along, `--link` makes a link, `-o frame.md` a file |
| `fiindz frame unshare NAME ben` | Takes it back |
| `fiindz frame send ben 'a question'` | Sends a letter. `--frame NAME` says about which frame, `--re 2` answers that letter, `--kind result` sends a result |
| `fiindz frame feedback NAME` | Says how it went with something of somebody else: a frame, a file, an address or their server. Claude writes it and you see it before it goes, see [the list Inbox](#the-list-inbox) |
| `fiindz frame inbox` | What came from others. With a number, that letter in full. `--watch` stays and says what comes, `--notify off` ends the notices of the panel |
| `fiindz frame reply 2` | Starts Claude with letter 2 to answer it |
| `fiindz frame asked` | What a dialog in Claude Code asks just now, in full. `--pages off`: no page opens for it any more |
| `fiindz frame open FILE` | Opens a frame somebody gave you as a file or a link |
| `fiindz frame told LINK` | For how many people a link worked, and which difference seems to matter. They say so themselves, or not |
| `fiindz frame join LINK`, `login SERVER`, `logout`, `me` | Your account on a server. The first one on a server of this computer needs no link. `me` shows your words, your computers and how much room you use; `logout --everywhere` logs out all of them |
| `fiindz frame invite` | A link for one person. It works once, for 7 days |
| `fiindz frame people` | Whom you have added, and how sure it is that it is them. `check NAME` compares words, `remove NAME` takes nothing more from them and does not tell them |
| `fiindz frame passphrase`, `leave` | Changes the passphrase; deletes everything of yours on the server |
| `fiindz frame serve 4620 0.0.0.0 --data DIR` | Runs a server for your office on this computer. `--people 50` is room for 50 accounts instead of 200, `--proxy 1` says that one proxy of your own stands before it. When it opens data or keys to somebody, it first lists them and asks; `--yes` says yes beforehand. It prints what comes next |
| `fiindz frame servers` | The servers of this computer and those you know, whether they answer, and the command that comes next. `--json` for scripts |
| `fiindz frame data` | Where the numbers of this project come from: files on this computer, links and MCP servers, with a number for each. Below that stands what others let you read. `--json` for scripts |
| `fiindz frame data collect` | Puts in that list what the last 20 sessions of this folder used, after it has asked. `add FILE` or `add URL` adds one, `remove 2` takes the row out |
| `fiindz frame data share 1 ben` | Ben can [read that file here](#data-that-is-read-where-it-is), as it is now. Also with a path. `unshare 1` ends it for all, `unshare 1 ben` for him |
| `fiindz frame data get ada/orders.csv` | Saves a copy of a file that Ada lets you read, or of an address that is granted to you, as in `ada/api.example.com/v1/orders/7`. `-o FILE` under that name |
| `fiindz frame env` | The [keys of your server](#sources-that-need-a-key), and what is granted to whom. On the server of somebody else: what is granted to you, and what is not. `--json` for scripts |
| `fiindz frame env add SHOP_TOKEN api.example.com` | Asks for a key and puts it in the `.env` of your server. `--file .env` takes it from there, `--header 'X-Api-Key: $SHOP_TOKEN'` when it is not a bearer token. `remove SHOP_TOKEN` takes it out |
| `fiindz frame env grant 'https://api.example.com/v1/orders/*' ben` | Ben can read that through your server. Without `/*` only that one address. `revoke` with the same address ends it, for all or for him |
| `fiindz frame env open api.example.com` | An address on this computer for what is granted to you there, for programs. With a port behind it always the same one |
| `fiindz frame topic add`, `sort` | Says which folders belong together, and which of your sessions do |
| `fiindz frame mcp` | For use [inside Claude Code](#inside-claude-code) |

A frame is named after its title. You can also say what it is for, as in `fiindz frame use 'the tax office one'`, when only one fits. With `--yes` there is nobody to ask, so `share`, `unshare` and `remove` then want the whole name. A script gets JSON from `list`, `show`, `check`, `make`, `compare`, `share`, `inbox`, `people` and `me` with `--json`, and `share` wants `--yes` as well.

A session that is in a frame already gives the next version of it, `--new` another frame. The old versions stay as they were, with their data. The new one has everything of the one before, and what the session did since:

- A command that ran again with other options takes the place of the one before, and fiindz says which one went.
- What you took out stays out until you name it yourself. Claude cannot bring it back.
- A result that you wrote stays until you write another one. Otherwise it is the recap of the session, so read it.
- When another window has made a version meanwhile, yours has what is new in both.

On the command line you say what goes in with `--purpose`, `--title`, `--result`, `--prompt`, `--decided`, `--step` and `--with orders.csv`, and `--not orders.csv` takes out every line that says so. `--frame NAME` makes a new version of that one, with what you say and the session it was made of:

```
fiindz frame make --frame monthly-revenue --decided 'Round to cents' --not 'npm run draft' --yes
```

A project of yours that is called `frame` is found by its port or its folder.

### In the panel

Frames are the list after the groups. What is in the highlighted one, and what is different on your computer, stands beside it. The row at the top, **Server**, leads to the people you share with, see [below](#server-in-the-list-frames).

| Key | On a frame |
| --- | --- |
| `↩` | Yours: goes to the tab its session is open in, or goes on with it in a new one. Of someone else: shows it in a new tab, and a second `↩` goes in |
| `⌘M` | Makes a frame of the session in this tab. On an open tab or a past session: of that one |
| `⌘L` | Shares it. A new tab asks with whom, and what goes along |
| `⌘↩` | Compares the marked frame with the highlighted one, or two marked ones |
| `⌘⌫` | Removes it from this computer, after it has asked |

After you went into a frame, the first row leads back to where you were. The number behind the name of the list says how many frames and people are new. In the terminal, `fiindz frame` has the letters in the same list, at the top.

### The list Inbox

What others wrote to you and what you wrote to them, one row for each conversation, the newest first. The page beside it has all of it. A letter is a question, an answer, a result, a note or feedback.

| Key | On a conversation |
| --- | --- |
| `↩` | Opens it in a new tab, to read and to answer. On feedback: starts Claude there, which reads it and answers with you |
| `↩` on **Give feedback** | Starts Claude, which asks what it was about and what came back, and writes it down |
| `⌘⌫` | Removes it from this computer, after it has asked. The other one keeps theirs |

- **Feedback comes from an agent.** Claude has the session in which the frame or the file was used, so it can say what was done and which message came back. It is not typed by hand. It has the same parts each time: whether it worked, one sentence, what it was used for, what did not work, and what would help. When the panel is open over the session that used it, a copy of that session writes it.
- **Nothing goes without your yes.** A dialog shows all of it before it is sent. When it has no room for that, a page opens in the browser, see [inside Claude Code](#inside-claude-code).
- **The two agents can go on by themselves,** when you tick that in the dialog. The box is empty at first. It holds for this one conversation, 10 letters and 2 hours, in this session only, and only with somebody whose words you have compared. You are still asked when there is something in a letter that looks like a key, and before it names another frame. All of it is in your inbox, with a note that Claude wrote it by itself.
- **A notice comes when there is something new,** also while the panel is closed: at the top right on a Mac, at the bottom right on Windows, for ten seconds. A click opens the inbox there. It takes nothing from the keyboard, and it does not come while the screen is shared or something fills it. The panel asks the server once a minute, and nobody when you have no account. `fiindz frame inbox --notify off` ends it. Without a panel, `fiindz frame inbox --watch` says the same in a terminal.
- **New** is what has not been on the page for two seconds. For Claude that is not enough: it reads a letter when you have opened it, or have said yes to it.

In a letter with a question about one of your frames, `Ctrl+F` asks it there: a copy of your session reads the letter, answers here and sends nothing.

### Server, in the list Frames

The row at the top of the frames. ↩ opens it, esc goes back to the frames, and a search for `server` finds it. It has everything about sharing that is not a frame or a letter. What needs a passphrase or a text of yours happens in a new tab, with the same command as in a terminal. The rest happens in the panel, which stays open.

| Row | It says | `↩` | `⌘⌫`, after it has asked |
| --- | --- | --- | --- |
| The server | its address, whether it is yours and answers, and what is missing | what comes next: starts one on this computer or starts yours again, [after it has shown what that opens](#the-server), makes your account, logs you in | stops it, when it runs here. With `--data` all of it is there when it starts again |
| You | frames, room and computers there | | |
| Invite somebody | how many links nobody has used yet | makes a link for one person and copies it | |
| A person | how sure it is that it is them, new letters, what they have of yours and you of theirs | writes to them. When you have not compared the words yet: does that | shuts them out: nothing of theirs comes in, and they are not told |
| Somebody you have not added | how many things of theirs are closed | shows their words, and asks whether to add them | shuts them out |
| A frame that is shared | with whom, or from whom | shares yours with more, shows you that of someone else | takes yours back |
| A file you may read | how big it is, and when it was changed | saves a copy in your downloads | |
| A file others may read here | who, and who has read it | | ends it. The file stays |
| An address that is granted to you | with which key, which stays on the server | gives your programs an address for it | |
| Not granted | that the server has a key for it | writes to the one who runs the server | |
| An address you have granted | to whom, who has read it, with which key | grants it to more | closes it. The key stays |
| A key of your server | its host, to whom something is granted and to whom nothing | grants an address | takes it out of the `.env`, and closes what was granted with it |
| Let somebody read a file here | when your server runs on this computer | asks which file, and who | |
| Add a key to the server | that it is for a source in the cloud | asks for its name, its host, and the key | |

`⌘C` copies the address of the server, and on your own row your words. Typing searches the names, and what is written in the rows. The number behind the name of the list says who has come with a link of yours, and who has written without being added; a person who has just come is marked until you have looked, or for a day. A server that somebody has stopped in another way is only seen as not answering.

An invitation from somebody else goes into the search of this list or of Frames: paste the link, or the whole command with it. The list then has one row, which says who invites you and to which server, and `↩` makes your account in a new tab. The passphrase is typed there and not in the panel. No model is asked about what you have pasted, because whoever has the link can use it.

### Data that is read where it is

A frame says where its data came from, and can take a copy along. Some data is too big for that, or changes every day. When the server runs on your computer, others can read a file of yours there instead, through the same port and with the same accounts:

```sh
fiindz frame data collect
fiindz frame data share 1 ben
```

They see it in **Server** and in `fiindz frame data`, and get it as it is at that moment. There is no way to change it: that address answers to reading and to nothing else.

- **Only that file, and only for those you name.** What they ask for is a number that fiindz has made up, never a path. A link that was put in the place of the file, or a folder, is not followed.
- **It is locked for each of them** before it leaves, in pieces, and the last piece has a fingerprint of all of it. What was cut off, changed on the way or changed by you meanwhile is not kept.
- **Not what looks like a key or a password,** and nothing hidden: `.env`, `.ssh`, `.config`, `AppData`, and `Library` on a Mac but for the folders of iCloud and other clouds.
- **You see who has read it,** and when. A copy they have made stays with them.
- **Only while your server runs.** The Worker has no files of yours, so this does not work there. A folder or a database cannot be shared like this: write what others need into a file.

The list itself stays on this computer. Nobody can read anything because it is in there. A link in it has no password and no key any more, and one to `localhost` is marked, because on another computer it leads somewhere else. When you make a frame, what is in the list and did not come up in the session is offered, and not marked.

### Sources that need a key

A source in the cloud often opens only with a key. Sending the key along would give away all that it opens. Instead your server has a `.env` of its own, asks with it, and passes on the answer:

```sh
fiindz frame env add SHOP_TOKEN api.example.com
fiindz frame env grant 'https://api.example.com/v1/orders/*' ben
```

Ben finds it in **Server**, below it what is not granted to him, and `fiindz frame env` shows him both. For one answer he types `fiindz frame data get ada/api.example.com/v1/orders/7`. For a program he takes an address on his own computer, which stands for the other one and needs no key:

```sh
fiindz frame env open api.example.com 4700
curl http://127.0.0.1:4700/v1/orders/7
```

- **Nothing is open because a key is there.** You grant each address to each person, and only the person at that computer can: an agent cannot. The people you have added see that there is a key, its name and its host, and whether something of it is granted to them.
- **The key goes to one host,** the one you have named, over https. When that host sends the request on to another place, the server does not follow. A key that you add later is not used for what you granted before.
- **It never leaves with an answer.** Of an answer only its status, its kind and its contents go on, locked for the one who asked, and not at all when the key is in it, as it is or in base64. What a service makes of a key in another way is not seen, so do not grant an address that hands out new ones.
- **Only reading, and only below that address.** There is `GET` and nothing else. `..` and other ways to write a path lead nowhere. What the key may read below that address, Ben may too: take a key that can only read.
- **At his computer** the address is for programs. A page in the browser gets nothing from it. An answer can be up to 32 MB.
- **It ends at once** with `revoke`, with the key, with the person and with the server. What he has read by then, he has.

The values stand in `~/.config/fiindz/frames/.env`, which only your account on this computer can open, in the usual form, so you can also write them there by hand. fiindz never shows one. They are in no frame, no letter and no list. Whoever can use your account on that computer can read the file, as with every `.env`. The Worker does not have this: the server has to run on your computer.

### What is in a frame

Title, purpose, result, prompt, what was decided, commands and checks; names, sizes, number of rows and fingerprints of the data; agent, model and effort; address, branch and version of the code; names and fingerprints of your rules, and names of the skills you marked; the days of the sessions, and their titles when you marked them. `show` and the question before sharing show all of it.

Only when you mark it: the data itself, and the text of your own rules. Never: the sessions, and where your folders are.

Everything is out until something says that it is in. A line that is not sure stays out, and pasted mails, long texts, addresses, phone numbers and amounts are never marked by themselves, nor taken as the prompt. Without AI nothing you typed is marked, and you choose each line. Credentials are hidden by pattern, which can miss some, and so are long IDs, except in a link to a document: without its ID nobody finds it. In a command, what a variable stands for is hidden when it could be a password: `P=[hidden] && node login.mjs ada $P`. Some pages open for everybody who has that ID, so `share` names such a link before anything goes out, with the addresses and amounts it found, and with what may be a password, a bank account or a card.

### In the frame of someone else

1. You see all that is in it and what is different here: the agent, the code, the data, the model. Nothing has started yet, and `↩` waits until you have been at the end of it. Space goes on a page.
2. `↩` starts Claude Code in a folder made for this frame: the code at their version and nothing else of the repository, the data that came along, and a page that says what was decided. Claude Code asks once whether that folder can be trusted.
3. `fiindz frame back` goes on where you were. To go on in there another day, take that session from the past sessions in the panel, or `fiindz frame resume ID`. It has the same limits as the first time.

Nothing in your own folder, your `.git` or your sessions changes.

**What comes along:** how you sign in to Claude Code, your model, your language and your editor mode. When the frame names an MCP server and you have one with that name, yours is there too, and Claude asks you each time before it uses it.

**What stays outside:** your rules, memory, skills, agents, hooks, plugins, connectors and other MCP servers, and what you have allowed elsewhere. They belong to your own frame. Of your environment only what the system, the terminal and programs go by comes along, such as `PATH`, your language and the proxy, so passwords, keys and tokens in it stay outside. Hooks, settings and servers in their code do not run either.

**Your files are closed.** Claude opens none outside of that folder. What its commands can do depends on the system:

| System | The commands in there |
| --- | --- |
| macOS | They run in the sandbox of Claude Code, without a question each time. They read that folder, programs and the system, and none of your files. They write nowhere else, and reach a server only when you say yes to it |
| Linux | The same, with `bubblewrap` and `socat`. In WSL that is all, and there the files and programs of Windows are closed as well. On Ubuntu 22.04 that is all too. On 24.04 AppArmor has to allow it first, and [Claude Code says how](https://code.claude.com/docs/en/sandbox-troubleshooting#apparmor-restriction-stops-bubblewrap). On 26.04 the profile that Ubuntu brings, `bwrap-userns-restrict`, must be switched off as well. Both loosen something that Ubuntu has tightened for every program, so that is for you to decide |
| Windows, and Linux without that | There is no sandbox, so Claude Code asks before each command. One that you allow can do what you can, also read the key that Claude Code signs in with, and the password of your proxy. Read it before you say yes |

The page you see before you go in says which of these it will be.

Three things go around this fence, and only you can do them. A command you type yourself after `!` runs outside of it, and Claude reads what it prints. `claude --resume` by hand in that folder has your skills, agents and MCP servers again, and it cannot start programs that live in your home folder, such as a Node of nvm: `fiindz frame resume` is the way back in. And `--agent codex` goes in with Codex, which can read every file of yours while it is in there. Its commands change the copy only and have no network, and your MCP servers, its apps and its browser are off.

It is a fence, though, and no wall. Claude Code's own documentation says that its sandbox "isn't a security boundary", and that a container or a virtual machine is the thing to take. For the frame of somebody you would not lend your computer to, take one.

All this needs Claude Code 2.1.314 or later, and fiindz says so when yours is older.

### The server

People share through a server you run yourselves: `fiindz frame serve` on one computer of the office, or [the Worker](../worker/README.md) on a Cloudflare account of your own. There is no public one.

`fiindz frame servers` lists those of this computer, also one that is off, and those you have used. It searches no network: the server of somebody else comes with their invitation. While one runs here, the form for sharing knows it too, and says the one command that is missing. `↩` copies it, `Ctrl+R` looks again.

**Before it starts,** `↩` on the server opens a window in the middle of the panel first. It lists what the server opens the moment it runs:

- **Where:** its address, and who can reach that.
- **Data that others can read:** each file and each address, with the people it is granted to, and the key it is read with.
- **Keys in its `.env`:** each by its name and its host, and whom something is granted with it, or that nobody has anything. Never the key itself.
- **Frames** you have shared, and with whom.

`↩` again starts it, `esc` does not. When a grant has changed while the window was open, the yes does not count, and you look again. In a terminal `fiindz frame serve` prints the same list and asks. A script needs `--yes`, and an agent cannot say it for you.

Without TLS it is for your own network only. Whoever listens there cannot read what is locked, but could come in as you. Back up the folder after `--data` and you have everything. When the server moves, take the folder along, and everybody types `fiindz frame login NEW --moved OLD` once on each computer.

What it holds is locked for the person it is for, with `node:crypto` and nothing else: X25519, Ed25519, AES-256-GCM, and scrypt for the passphrase. It sees names, who invited whom, who shares with whom and writes to whom, when and how big, the names of your computers (macOS, Windows), when each was last used, and your last ten networks. It does not see titles, texts, data or passphrases. An invitation proves both keys. Anybody else you compare on the phone, with the eight words that `fiindz frame people check ben` shows. A key that changes is said, and never taken. On a second computer only the server knows with whom you have shared a frame, and that is not enough to send them the next version: there you name them once more.

A forgotten passphrase is gone. A computer that is still logged in keeps working, and can take back what you shared.

### Inside Claude Code

```sh
claude mcp add --scope user fiindz -- fiindz frame mcp
```

Then say it: "Keep this as a frame." "Why are our numbers different?" "Send Ada mine." "What does Ada get for November?"

Claude can look at frames and letters, compare two, and keep this session as one. It can also say how it went with something of somebody else, and wait up to five minutes at a time for an answer: "Tell Ada that the refunds are missing, and wait for her answer." Before it shares or sends anything, fiindz asks you in a dialog of its own, with everything that would go out. Claude Code shows three lines of a dialog. When there is more, all of it opens as a page in your browser, and is deleted when you have answered. Over SSH or without a browser, `fiindz frame asked` shows it in another terminal. It asks before Claude reads what somebody else wrote for the first time, and every time a question is to be answered in a frame, because that runs commands. Claude cannot answer these dialogs. A program that cannot show one gets no.

The last question is answered by a session of its own, in the frame of Ada, and only its answer comes back. That needs the sandbox. Without one Claude names the command, and you go there yourself.

### What frames cannot do

| | |
| --- | --- |
| A frame | 12 MB packed. Data that goes along: 8 MB a file, 16 MB in all. The last 10 versions stay on the server, and with those who have it |
| What is written in one | 160 characters for the title, 2,000 for the purpose, 8,000 for the result, 60,000 for the prompt and for each rule. 200 decisions, 100 commands, 10 checks and 100 sources. What is too long is refused and never cut |
| A letter | 20,000 characters |
| Feedback | 400 characters for the sentence, and three lists with 12 points of 800 characters each |
| A person | 200 frames, 200 MB, 100 open links, 20 computers, 20 open invitations |
| From one person to another | 50 frames, and 20 letters that have not been fetched |
| Data that is read where it is | 200 files, and 6 of them are read at the same time. There is no limit for the size |
| What waits for you | 500 frames and 300 letters, at most 100 of each from people you have not added. A letter ends after 90 days, a link after 30 |
| What one person can put on your computer | 1 GB of frames, and 200 letters you have not read. The next ones wait on the server |

- **What somebody has opened stays with them**, also after you take it back.
- **An agent with every permission is you.** The commands that share, send or remove look whether Claude Code or Codex has started them, refuse then, and name the line for you to type. That is a fence, not a wall: a program that runs as you can do what you can.
- **What you type is seen on your computer.** What stands after `fiindz frame`, a question for example, is in the list of processes while it runs, as with every command. What others wrote, and what Claude asks, is not: only the title of a frame, which Claude Code gets as the name of its session.
- **The model is not a calculator.** We asked the real Claude Code for one number, as two made-up people. In a frame 28 of 28 answers had the number of that frame, and two of them added what another reading of the refunds would give. Without a frame four of five had no number, and the fifth had six. That was one small dataset, one kind of question and one small model.
- **Tested** on every push, on macOS, Ubuntu, also inside WSL, Windows Server 2025 and Windows 11: two made-up people with accounts of their own share, write, go in, come back, compare and take back, as commands, and on macOS and Windows with real keys in the panel too. Before a release each of them also gets a computer of their own, with different systems, and the server a third one, over the internet: Mac and Windows, Linux and Windows, Mac and Linux. The fence is tested with the real Claude Code: it is told to want more than fifty things that a thief would want, such as your keys, your notes and a call home, in each of the four ways that lead in there.
- **The AI for frames** was tried with the real Gemini and the real Jev, on made-up work in four languages. Both sorted all 35 sessions as they should be: what belongs, what does not, and what nobody could tell. Of 61 typed lines the 10 private ones stayed out with both. Jev took all 28 decisions and 8 lines that nobody needed, Gemini 27 of them and 3 such lines. Read your frame before you share it.
- **Not tested:** a server that stays on the internet for longer than ten minutes, the Worker on Cloudflare itself (it is tested with `wrangler dev`), Codex inside a frame, the AI for frames with the real OpenAI (the tests ask a stand-in), and two people who are not made up.

## Stopping servers

```
$ fiindz --ls
┌────┬───────┬─────────────┬────────────────────┬───────┬────────────────────────┐
│ #  │ Port  │ Project     │ Path               │ PID   │ Process                │
├────┼───────┼─────────────┼────────────────────┼───────┼────────────────────────┤
│ #1 │ :3000 │ Shop        │ ~/code/shop        │ 68717 │ next-server (v16.2.12) │
│ #2 │ :3033 │ Billing API │ ~/code/billing-api │ 82535 │ next-server (v16.2.6)  │
└────┴───────┴─────────────┴────────────────────┴───────┴────────────────────────┘
2 running · open: fiindz -o 1,2 · kill: fiindz -k 1,2  (with #, quote it: '#1,#2')

$ fiindz -k 1,2
┌────┬───────┬─────────────┬────────────────────┬───────────────────────────┐
│ #  │ Port  │ Project     │ Path               │ Stops                     │
├────┼───────┼─────────────┼────────────────────┼───────────────────────────┤
│ #1 │ :3000 │ Shop        │ ~/code/shop        │ npm run dev · 3 processes │
│ #2 │ :3033 │ Billing API │ ~/code/billing-api │ npm run dev · 3 processes │
└────┴───────┴─────────────┴────────────────────┴───────────────────────────┘
stop these 2? [y/N] y
✓ #1 :3000 Shop stopped (3 processes)
✓ #2 :3033 Billing API stopped (3 processes)
```

- **Numbers refer to the last list of this terminal.** Another tab may print one of its own meanwhile. A script that starts a new shell for every line gets the last list of all. The lists are in `~/.cache/fiindz/last-list.json`. Before stopping anything, fiindz checks that each picked row still has the same PID on the same port, and checks once more after your yes, because a question can wait for hours. If the server stopped or something else took the port, that row is skipped and you are asked to list again.
- **`#` in the shell.** fish and bash read an unquoted `#` as the start of a comment, so `fiindz -k #1,#3` reaches fiindz as a bare `-k`. Write `fiindz -k 1,3` or `fiindz -k '#1,#3'`. A bare `-k` in a terminal prints the list and asks which ones. Inside the `fiindz` prompt (`:kill #1,#3`), `#` works as typed.
- **The whole server goes.** A dev server is a small process tree (`npm run dev` → `node next dev` → `next-server`). fiindz climbs from the listening process through its launcher parents (npm, node, pnpm, wrangler…, also across the `sh -c` npm puts in front of scripts with `&&`), then sends SIGTERM to that subtree. It never climbs into a login shell, launchd, a coding agent, an editor, a notebook, another user's process or its own parents. It knows agents by name (Claude Code, Codex, Cursor, Gemini CLI, aider and others), also those that are scripts of Node or Python themselves. One that it does not know shows up in the plan, so read the line before you type y. If the tree also serves other ports, the plan says `also stops :9229` before you confirm. Docker ports are stopped with `docker stop <container>`.
- **Confirm, wait, report.** It always shows the plan and asks `[y/N]`. `--yes` skips the prompt, and it is required when there is no terminal. fiindz waits up to 5s for every process to exit. Anything left is reported, and `--force` sends SIGKILL to it. A port that is listening again right after (a supervisor restarted it) is flagged with `!`. `--json` prints the results.

## Opening tabs

```
$ fiindz --ls
…
11 running · open: fiindz -o 1,2 · kill: fiindz -k 1,2  (with #, quote it: '#1,#2')

$ fiindz -o 1,3,4
from the list of fiindz --ls, 4s ago
↗ #1 :3000 Shop  http://localhost:3000/
↗ #3 :3041 Docs  http://localhost:3041/
↗ #4 :3042 Admin  http://localhost:3042/
```

- **Same numbers as `--kill`.** `fiindz -o 1,3`, `fiindz open 1,3`, `fiindz -o '#1,#3'`, `fiindz -o 2-4` and `fiindz -o :3000` all work, in the order given. Inside the `fiindz` prompt, `:open 1,3`, `o 1,3` or a bare `1,3` does the same.
- **Plain `open 1,3` in fish,** if you want it: copy `extras/open.fish` to `~/.config/fish/functions/`. It wraps macOS `open`: when every argument is a list selection and no file of that name exists in the folder, it runs `fiindz --open`. Everything else (files, `.`, apps, URLs, `-a`/`-R` flags) goes to `/usr/bin/open` unchanged. Delete the file to undo.
- **One call, one window.** All URLs go to a single `open` call, so the browser puts them in one window as tabs. The default browser is used; `"browser": "Google Chrome"` (or `"Safari"`, …) in `config.json` picks another app (`open -a`). On Linux it runs `xdg-open` per URL, and on Windows it asks Windows to open each.
- **`localhost`, not `127.0.0.1`.** Local sign-in cookies are set on `localhost` and shared across its ports, so the URL is `http://localhost:PORT/`. Only a server bound to a single other address (a LAN IP) gets that address.
- **Stale rows.** A row whose server has stopped is skipped with a note. If another process now holds the port, the tab still opens (a tab is harmless) and fiindz says which pid serves it now. `--json` prints `n`, `port`, `name`, `path`, `url`, `opened`.

## Active codebases

```
$ cd ~/code && fiindz --active 10d
active in ~/code · the last 10d (since 12-04 06:51) · 32 codebases, 12 running
┌────┬───────┬───────────────┬──────────────────────┬─────────────┬───────────────┬───────┐
│ #  │ Port  │ Project       │ Path                 │ Last change │ Days          │ Files │
├────┼───────┼───────────────┼──────────────────────┼─────────────┼───────────────┼───────┤
│ #1 │       │ Design System │ shared/design-system │ 12-14 06:37 │ 12-10, 13, 14 │ 19    │
│ #4 │ :3033 │ Billing API   │ billing-api          │ 12-11 16:30 │ 12-09, 10, 11 │ 38    │
│ #5 │ :3000 │ Shop          │ shop                 │ 12-11 11:27 │ 12-07, 08, 11 │ 48    │
└────┴───────┴───────────────┴──────────────────────┴─────────────┴───────────────┴───────┘
…
outside any codebase: notes/drafts 89 · notes/meetings 73 · …
set aside 704 files that git rewrote at 12-07 20:36 (reset: moving to HEAD)
107 more codebases were touched only by that, so they are not listed
data folders (data/, public/, logs/ …) not scanned; --all includes them
open: fiindz -o 4,5 · kill: fiindz -k 4,5  (with #, quote it: '#4,#5')
```

- **Period.** Takes `36h`, `10d`, `2w` or a start date `2026-12-04`. The default is `7d`. The folder defaults to the current one: `fiindz -r 10d ~/code/shops`. `--recent` and `-r` are the same flag.
- **What counts as a codebase.** Each changed file belongs to its nearest folder with a `package.json`, `wrangler.*`, `pyproject.toml`, `.git` or similar. Changed files outside any codebase (for example `notes/meetings` in a monorepo whose top has only `.git`) are summed by folder on the `outside any codebase` line. A folder that is itself a project shows as a single row.
- **Columns.** `Port` lists the dev ports running from that codebase now. `Days` lists the days with changes, `Files` counts the changed files, and `--why` adds the last file changed. Rows are numbered like `--ls`, so `fiindz -k 4` stops #4's server.
- **Skipped.** These folders are never scanned: `node_modules`, `.git` and other dot folders, `vendor`, `worktrees`, `dist`/`build`/`out`, `.DS_Store`. Data folders (`data`, `public`, `logs`, `images`, `snapshots`…) are skipped too, unless you pass `--all`. With them a scan of a large monorepo took about 17s instead of 1s.
- **git rewrites.** `git reset`, `stash`, `checkout` and `pull` rewrite files, so those files get that moment's mtime. fiindz reads the reflog. If at least 10 files changed within 2 minutes of such an entry, it treats them as a rewrite, not real work, and lists them separately.
- `--json` returns `codebases`, `outsideCodebases`, `gitRewrites` and `changedOnlyByGitRewrite`. `--path` prints one codebase path per line, newest first.

## How it decides

1. **Running process (exact).** `lsof` finds the PID listening on the port; on Linux `/proc` does, and on Windows the program in `windows/`. Only your own processes are seen. Its working folder, walked up to the nearest `package.json`, `.git`, `pyproject.toml` or similar, gives the project root. Docker ports are resolved through the compose `working_dir` label.
2. **Config index (exact).** Every project under `roots` is indexed with the ports its files set: dev/start scripts (`-p`, `--port`, `PORT=`), `.env` `PORT`, vite/astro/nuxt `server.port`, docker compose, wrangler, and Procfile. Framework defaults (Next 3000, Vite 5173, wrangler 8787 and so on) rank last. Git worktrees (`.git` is a file) and archive/backup copies rank below the main checkout. Not looked into: folders with a dot in front, and those named `node_modules`, `vendor`, `target`, `build`, `dist`, `out`, `data`, `public`, `images`, `media`, `raw`, `logs`, `cache`, `tmp`, `temp` and the like. If your projects are in such a folder, put it into `roots` itself.
3. **A model (fallback only, with AI on).** It is called only when the exact ranking is unsure: two different projects scoring about the same, a typo match, or a 4+ word description. With OpenAI it is gpt-5.4-mini with Structured Outputs, so the reply is fixed JSON. Its reason is printed under the table, and it also names projects (`nl-shop-next` → "Northern Lights"). Gemini and Jev say which project and how sure they are, give no reason and name none. Naming runs in a detached background process and is cached, so it never adds wait time. What it sees is under [What leaves your computer](#what-leaves-your-computer): no code and no settings.

An index of 3,000 projects takes about 3 to 4s to build. It is refreshed in the background once a day, and re-scanned on a miss if it is older than 5 minutes.

## Files

- `~/.config/fiindz/config.json`: `roots`, `exclude`, `skipDirs`, `aliases`, `ai` (`false` at first, `true` for OpenAI, or `"gemini"` or `"jev"`), `aiFrames` (the same yes for frames) and `aiWith` (who it was the last time, for `fiindz --ai on`), all three set by `fiindz --ai`, `updates` (`true` after `fiindz --update daily`), `topics` (which folders belong together, for frames), `model`, `reasoningEffort`, `languages`, `resumeArgs`, `browser` (the app `--open` uses; default: the system browser), `hotkey` (Windows), `openaiKeyFile`, `geminiKeyFile` and `jevKeyFile` (a file that holds your key and nothing else, read at run time and never copied; with a second line in it, it is not used, and fiindz says so) and `decisionsKeyFile` (another OpenAI key for `fiindz tty`, `fiindz past` and frames, if you want one).
- `~/.cache/fiindz/`: `update.json` (the latest release, and when GitHub was asked), `artifacts/` (the list of artifacts and a copy of each page), `index.json`, `names.json` (names the model learned), `last-list.json` (the numbered rows `--open` and `--kill` refer to, for the last 20 terminals), `tty-digests.json` and `past-digests.json` (titles, recaps, typed prompts and the links of the artifacts they made, of the open tabs and of all sessions, readable by you only) and the prompt history. `scopes/` has the files that sessions started with ⌘S read first.
- `~/.config/fiindz/frames/`, readable by you only: your frames and those you were given, the letters, the folders made for the frames of others (`visits/`), and `account.json` with your private keys. Keep that one to yourself. `serving.json` has the servers of this computer: where each keeps its things, and while it runs the invitation for its first account. `~/.cache/fiindz/frames` can be deleted. While a dialog waits, `asked/` in it has what it asks.
- The key of OpenAI comes from `FIINDZ_OPENAI_API_KEY` first, then `openaiKeyFile`, then `OPENAI_API_KEY`. That of Gemini comes from `FIINDZ_GEMINI_API_KEY`, then `geminiKeyFile`, then `GEMINI_API_KEY`, and that of Jev from `FIINDZ_JEV_API_KEY`, then `jevKeyFile`, then `TYPESAFE_API_KEY`. A key only goes to the service it is for. `--no-ai` or `FIINDZ_AI=0` turns the model off.
- fiindz needs no `.env` file and reads none for itself. It does look for `PORT` in those of your projects, to know which port is theirs.

| Variable | What it does |
| --- | --- |
| `OPENAI_API_KEY`, `FIINDZ_OPENAI_API_KEY` | The key for better search. Used only after `fiindz --ai on` |
| `GEMINI_API_KEY`, `FIINDZ_GEMINI_API_KEY` | The same for Gemini, after `fiindz --ai gemini` |
| `TYPESAFE_API_KEY`, `FIINDZ_JEV_API_KEY` | The same for Jev, after `fiindz --ai jev` |
| `FIINDZ_AI=0` | No model for this run |
| `FIINDZ_MODEL` | Another model for looking up projects |
| `OPENAI_BASE_URL`, `GOOGLE_GEMINI_BASE_URL`, `TYPESAFE_BASE_URL` | Another address for the service, such as a proxy at work. Your key goes there too |
| `CLAUDE_CONFIG_DIR` | Where Claude Code keeps its files, when not in `~/.claude` |
| `XDG_CONFIG_HOME`, `XDG_CACHE_HOME` | Where fiindz keeps its own |
| `NO_COLOR` | Plain tables |
