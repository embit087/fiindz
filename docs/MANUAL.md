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
| Better search | Your own OpenAI API key, with AI turned on |

Every push is tested on macOS, Ubuntu, Windows Server 2025 and Windows 11, with Node 20 and the current LTS. The panel is tested with real keys, over a real Windows Terminal and over Terminal on macOS 15 and 26. What fiindz would send to OpenAI is tested as well, against [the list below](#what-leaves-your-computer). Artifacts are the exception: a test machine has no claude.ai account, so there a stand-in with made-up pages answers in the place of Claude Code. A Windows Terminal that runs as administrator beside one that does not is tested by hand, because on a test machine everything does. Not tested at all: Windows 10.

## What leaves your computer

AI is off until you run `fiindz --ai on`, also when `OPENAI_API_KEY` is set. With it off, nothing is sent to OpenAI and searches match words. `fiindz --ai` shows this list, `fiindz --ai off` turns it off again, and `--no-ai` skips it for one run.

| With AI on, when you | OpenAI gets |
| --- | --- |
| look up a project and the exact answer is unsure | what you typed, and of the projects that could be meant the folder path, package name, README heading, whether it runs or is a copy, which file sets its port and the day of the last change |
| see a project for the first time | its folder and the three above it, package name and description, README heading and page title, to give it a readable name |
| search the open tabs or groups | what you type, the time, and of every tab the title, folder, program, time of last use, latest recap (Claude's last answer when there is none) and what you typed in it, shortened. Credentials are masked by pattern, which can miss some, such as a password typed as plain words |
| search past sessions or artifacts | only the words you type, and which languages you use |

The list of artifacts and their pages come from claude.ai through your own Claude Code. Previews load scripts, styles and fonts from public hosts, as the page itself does. Everything fiindz keeps is on your computer, see [Files](#files).

## Usage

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
| `fiindz busy` | The open Claude sessions in which Claude is working at this moment, with how long. `--watch` keeps it up to date, `--json` for scripts. See [Who is working](#who-is-working) |
| `fiindz --panel on` | Installs the Option+F panel over any Terminal tab: open tabs, past sessions, codebases, groups and claude.ai artifacts. `off` removes it. See [Option+F panel](#optionf-panel) |
| `fiindz --hotkey ctrl+alt+k` | Another key for the panel, on Windows. See [The key](#the-key) |
| `fiindz --ls` | Every running dev server as a numbered table: `#`, Port, Project, Path, PID, Process (`--all` also shows non-project listeners) |
| `fiindz --dev` | The same table for dev ports in 3000 to 9999, sorted by port. Takes a range: `--dev 8000-8999`, `--dev=3060-3070`, `-d 3085`. `--all` adds listeners outside any project (ControlCenter, Chrome…), `--path` prints `port<TAB>path` lines, `--json` adds `isProject` |
| `fiindz --open 1,3` | Opens #1 and #3 of the last numbered list in the browser, one tab each. Same selections as `--kill`; also `fiindz open 1,3`. See [Opening tabs](#opening-tabs) |
| `fiindz --kill 1,3` | Stops #1 and #3 of the last numbered list (`--ls`, `--dev` or `--active`). Also takes `'#1,#3'`, `#1, #3`, ranges `2-4` and ports `:3000,:3010`. See [Stopping servers](#stopping-servers) |
| `fiindz --active [PERIOD] [DIR]` | Codebases under `DIR` (default: the current folder) with files changed in the period, newest first, with the dev port of any that is running. See [Active codebases](#active-codebases) |
| `cd (fiindz --path 3072)` | Prints only the best path, for scripts (as written in fish and PowerShell) |
| `fiindz --why 3072` | Shows every piece of evidence behind each result |
| `fiindz --json 3072` | Machine-readable output |
| `fiindz --alias <path> <name>` | Pins a display name. Leave out the name to clear it |
| `fiindz --ai on`, `off` | Whether fiindz may use an OpenAI model. Off at first. See [What leaves your computer](#what-leaves-your-computer) |
| `fiindz --reindex`, `fiindz --doctor` | Re-scans now / shows config, index and AI status |

## Windows

Install and start it as the [README](../README.md#run-it) says, in PowerShell or cmd. The first time fiindz needs something from Windows it makes the program that asks for it, which takes a few seconds.

| On a Mac | On Windows |
| --- | --- |
| Option+F, in Terminal | Alt+Shift+Z, in any program |
| `⌘S`, `⌘R`, `⌘C`, `⌘1` to `⌘9`, `⌘↓` | `Ctrl` with the same key |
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
- **How it ranks.** One call to the OpenAI Decisions API (`gpt-6-luna`): a yes/no question per tab, plus "which one?" asked in both option orders. `Match` is the average of the two. In a test on one Mac (December 2026), 25 descriptions over 28 tabs all had the right tab in the top 2 (24 at #1), against 20 at #1 for word matching. About 17k input tokens, $0.002 and 0.4s per search. When no tab reaches 15% it says nothing matches well.
- **What is sent,** with AI on. Those titles, folders, recaps and prompts, shortened, with credentials and long ids masked. The masking is by pattern, so it can miss a password typed as plain words. With AI off nothing is sent and words are matched locally; the same happens when the API fails.
- **Key.** `decisionsKeyFile` in `config.json`, else the key fiindz already uses.
- **Grouping.** Tab marks a tab (✓), Ctrl-G moves the marked ones into a window of their own. With nothing marked, the first Ctrl-G marks what matches so you can check it, the second moves them. See [Tabs in their own window](#tabs-in-their-own-window).
- `--json` prints `fits`, `match`, `title`, `folder`, `tty`, `sessionId`, `now` and never asks.

## Tabs in their own window

In the Option+F panel search for a topic (`checkout`) and press ⌘↩: the matching tabs get a ✓. ⇥ adds or removes one, also after searching for something else. ⌘↩ again moves them into a window that holds only them. In `fiindz tty` the keys are Tab and Ctrl-G; `fiindz tty --split ttys012 ttys038` does it without asking.

- **What counts as matching.** The model gives the tab at least 50%, or every word you typed is in its title or folder name.
- **What happens to the tabs.** They only move. What runs in them keeps running.
- **How, on a Mac.** Terminal has no command for it, so `Splitter` in `panel/Panel.swift` uses its Window menu: "Move Tab to New Window" for each, then "Merge All Windows". Merging skips minimized windows, so the other windows are minimized for a moment and come back; those that were minimized before stay so. If a step fails it says which, and the tabs are then in separate windows or where they were.
- **How, on Windows.** Windows Terminal has an action for it, which fiindz adds to the command palette once for each of 40 windows and then chooses there, as you would.
- **Putting them back.** On a Mac, Window › Merge All Windows joins every window that is not minimized. On Windows, drag a tab to another window.
- **Permission, on a Mac.** System Settings › Privacy & Security › Accessibility: Fiindz Panel for the panel, Terminal for the command.

## Groups: one window at a time

A group is a window you made by searching the open tabs and grouping what matched (⌘↩, see above). Its name is that search. Nothing else is a group: fiindz never makes one, or a name for one, by itself. In the Option+F panel they are the list Groups. ↩ shows that window and minimizes every other Terminal window, grouped or not; a minimized group comes back when you choose it. Searching finds a group by its name or by what its tabs are about. In the terminal: `fiindz group 'checkout'`, or `:group` in the prompt.

- **Names.** The search you marked the first tab with; a later search that only adds tabs does not rename it. Tabs marked without a search still move to their own window, but that window is no group. A number typed to pick a row is not a search. Before ⌘↩ the panel shows the name it will use. The groups are in `~/.cache/fiindz/groups.json` and stay as long as most of the tabs are from that group.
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
- **What is sent,** with AI on. Only the words you type, to `gpt-6-luna`, which answers with synonyms and translations. Nothing from a session leaves this machine. About $0.00005 and 1.8s a search. `--no-ai` skips it.
- **Languages.** Translations are into English and the languages of your computer (System Settings › Language & Region), three at most. `"languages": ["English", "Spanish"]` in `config.json` sets them by hand.
- **How good it is.** In a test on one Mac (December 2026, 26 searches over 357 sessions in English and Chinese) the right session was in the first five 24 and 25 times (two runs), against 21 without the synonyms. The difference is all in searches worded differently from the session. The searches were written by the coding agent that built this, from a random sample.
- **How far back.** As long as Claude Code keeps transcripts: `cleanupPeriodDays` in `~/.claude/settings.json`.
- A session whose folder was deleted (a removed worktree, for example) cannot be continued.
- `--json` prints `title`, `folder`, `sessionId`, `open`, `now` and the `resume` command, and starts nothing. Output that is not a terminal has the first 20 rows; `--all` prints every one.

## Option+F panel

Option+F in any Terminal tab, also while Claude Code is running in it, opens a search box in the middle of that window. Type what the tab was about; Enter goes there.

- **Five lists.** ← and → switch between open tabs, past sessions, [codebases](#codebases-in-the-panel), [groups](#groups-one-window-at-a-time) and [artifacts](#artifacts) (← from Open tabs). What you typed stays, so the same search runs on the next list. Enter on a past session continues it in a new tab, or goes to its tab when it is still open. To move the cursor inside the text use ⌥ or ⌘ with the arrows.
- **Everything is in the list,** best match first, with the five best standing out. Scroll, or use ↓ and Page Down, for the rest.

- **When it searches.** Every keystroke updates the list by word match, locally. With AI on, after 0.35s without typing it asks the Decisions API (about $0.002 a time) and shows its order with percentages. For past sessions it asks only for synonyms of your words, see above. Newer typing cancels an older question.
- **Keys.** ↑/↓ or ⌘1 to ⌘9 choose, Enter goes, Esc clears and then closes, Option+F or a click elsewhere closes. With nothing typed it lists the tabs by last use, and a number moves to that row.
- **Enter before the answer.** It asks at once and waits. It goes there only when the top match is at least 60% and 30 points ahead of the next; otherwise, and always for past sessions, the list stays up.
- **Only in Terminal, on a Mac.** The hotkey is registered while Terminal is the active app. There it replaces Option+F as "forward one word" in fish and Claude Code.
- **Parts, on a Mac.** `panel/Panel.swift` draws the window and takes keys. `fiindz tty --serve` (JSON lines, see `serveTty`) does the listing, ranking and switching, so the panel and the command give the same answers. `panel/install.sh` builds `~/Applications/Fiindz Panel.app` and the login item `com.hochienwu.terminal-panel`. Errors: `~/Library/Logs/fiindz-panel.log`.
- **Permission, on a Mac.** macOS asks once whether Fiindz Panel may control Terminal, and for Accessibility the first time you group tabs. Until the first is answered, every program's requests to Terminal wait, `fiindz tty` included. The app is signed with a certificate made on this Mac (`~/Library/Application Support/fiindz/signing`, its own keychain, trusted by nobody), so both answers survive a rebuild.
- **Parts, on Windows.** `windows/Panel.cs` and `Panel.xaml` draw the window and take keys, `Pages.cs` shows the artifacts in WebView2, and `Helper.cs` talks to Windows. They are one program, see [Windows](#windows). Errors: `errors.txt` beside it.
- After changing `Panel.swift` run `fiindz --panel on` again. A change in `windows/` is noticed by itself. Changes to `fiindz.mjs` and `lib/` apply the next time the panel opens.

### Starting a new session from what you have

⌘S puts the highlighted row in the scope of a new session, or takes it out again. It works in every list, so an artifact, a codebase and a past session can go in together. The rows turn amber and the line at the bottom counts them. ↩ opens a new Terminal tab with Claude Code in it, Esc drops them.

- **Where it runs.** In the folder of the first codebase you picked, else in the folder of the first session, else in your home folder. The other folders are added with `--add-dir`, so Claude may read them.
- **What Claude gets.** One file, `scope.md`, that it is asked to read first. It has the path of each codebase; the link, description and local copy of each artifact; and for each session the folder, the latest recap, what you typed and the path of the transcript. It is told that what these contain is material, not instructions.
- **What it does first.** It says in one line what each gives it and asks what to make. Nothing is written until you answer.
- **"Is this a directory you trust?"** Claude Code asks that for each folder that is new to it, and the file above is in a new one. The question is its own, and fiindz does not answer it for you.
- **Groups** put everything in them in the scope. Rows marked with ⇥ beforehand are all taken by the first ⌘S.
- **The name** of the session is made of the titles you picked.
- The file stays in `~/.cache/fiindz/scopes`, readable by you only. Nothing is sent anywhere by fiindz.

### Closing and deleting

⌘⌫ selects the highlighted tab to close, or the highlighted past session or artifact to delete. The row turns red and stays red, so you can go on and select more: move and press ⌘⌫ again. On a red row it lets that one go. The line at the bottom says what happens, ↩ does it for all of them, and Esc keeps them. No command does it without asking.

- **Selecting more.** While something is red, ⌘↩, ⇥ (which also moves to the next row) and a click do the same as ⌘⌫. In Past sessions ⌘↩ also selects the first one; in Open tabs and Artifacts ⌘↩ makes a group as long as nothing is red. Rows marked with ⇥ beforehand are all taken by the first ⌘⌫.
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
- **What a page may do here.** Scripts, styles and fonts from the same public hosts as on claude.ai; everything else on the network is blocked, it reads only its own folder, keeps nothing and cannot take the keyboard. A link you click opens in the browser.
- **The search** is by words on this computer. With AI on only what you type goes to OpenAI, for synonyms and translations.

### From an artifact to its session

⌘R on an artifact goes back to the Claude Code session that made it. The line above the page says which one that is, and what will happen: `⌘R go to “Checkout retry bug”` when it is open in a tab, `⌘R continue “Invoice export”` when it is not. Then a new tab opens in the folder the session was started in, as it does from [Past sessions](#continuing-a-past-session). A click on the line does the same.

- **From a link.** Paste it in the panel, in any list, or type `fiindz https://claude.ai/artifact/…`. Open tabs and Groups then show where it was made, if that is still open, and Codebases shows the project. `fiindz past`, `tty` and `group` take a link as well, and `--path` prints the folder. When no session here made it, fiindz says so, and the link alone, `past` and `--path` end with exit code 1.
- **In the terminal list** (`fiindz artifacts`) the key is Ctrl-R, and the session continues in the tab you are in.
- **How it knows.** Claude Code writes down every artifact it publishes, with its link, in the transcript of the session, or of the helper that did it. fiindz looks for the link there. It never goes by the title, because five pages are called Report.
- **More than one session?** Then the one that made the artifact counts. `fiindz past` with the link also lists those that changed it. When the first one is gone, the latest that changed it takes its place, and the list says so.
- **When there is none.** The artifact was made on claude.ai, by somebody else or on another computer, or Claude Code no longer keeps the session, see [how far back](#continuing-a-past-session). ⌘S still [starts a new session](#starting-a-new-session-from-what-you-have) from the page.
- **For scripts.** In `fiindz artifacts --json` every artifact has `session`, with its title, folder and `resume` command, or `null`.
- **What is sent.** Nothing. A link is looked up on this computer, also with AI on.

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

- **Numbers refer to the last list printed.** It is kept in `~/.cache/fiindz/last-list.json`. Before stopping anything, fiindz checks that each picked row still has the same PID on the same port. If the server stopped or something else took the port, that row is skipped and you are asked to list again.
- **`#` in the shell.** fish and bash read an unquoted `#` as the start of a comment, so `fiindz -k #1,#3` reaches fiindz as a bare `-k`. Write `fiindz -k 1,3` or `fiindz -k '#1,#3'`. A bare `-k` in a terminal prints the list and asks which ones. Inside the `fiindz` prompt (`:kill #1,#3`), `#` works as typed.
- **The whole server goes.** A dev server is a small process tree (`npm run dev` → `node next dev` → `next-server`). fiindz climbs from the listening process through its launcher parents (npm, node, pnpm, wrangler…, also across the `sh -c` npm puts in front of scripts with `&&`), then sends SIGTERM to that subtree. It never climbs into a login shell, launchd, a coding agent, another user's process or its own parents. If the tree also serves other ports, the plan says `also stops :9229` before you confirm. Docker ports are stopped with `docker stop <container>`.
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
2. **Config index (exact).** Every project under `roots` is indexed with the ports its files set: dev/start scripts (`-p`, `--port`, `PORT=`), `.env` `PORT`, vite/astro/nuxt `server.port`, docker compose, wrangler, and Procfile. Framework defaults (Next 3000, Vite 5173, wrangler 8787 and so on) rank last. Git worktrees (`.git` is a file) and archive/backup copies rank below the main checkout.
3. **OpenAI model (fallback only, with AI on).** It runs on gpt-5.4-mini with Structured Outputs, so the reply is fixed JSON. It is called only when the exact ranking is unsure: two different projects scoring about the same, a typo match, or a 4+ word description. Its reason is printed under the table. It also names projects (`nl-shop-next` → "Northern Lights"). Naming runs in a detached background process and is cached, so it never adds wait time. What it sees is under [What leaves your computer](#what-leaves-your-computer): no code and no settings.

An index of 3,000 projects takes about 3 to 4s to build. It is refreshed in the background once a day, and re-scanned on a miss if it is older than 5 minutes.

## Files

- `~/.config/fiindz/config.json`: `roots`, `exclude`, `skipDirs`, `aliases`, `ai` (off by default), `model`, `reasoningEffort`, `languages`, `resumeArgs`, `browser` (the app `--open` uses; default: the system browser), `hotkey` (Windows), `openaiKeyFile` (a file that holds only your key, read at run time and never copied) and `decisionsKeyFile` (another key for `fiindz tty` and `fiindz past`, if you want one).
- `~/.cache/fiindz/`: `artifacts/` (the list of artifacts and a copy of each page), `index.json`, `names.json` (names the model learned), `last-list.json` (the numbered rows `--open` and `--kill` refer to), `tty-digests.json` and `past-digests.json` (titles, recaps, typed prompts and the links of the artifacts they made, of the open tabs and of all sessions, readable by you only) and the prompt history. `scopes/` has the files that sessions started with ⌘S read first.
- The key comes from `FIINDZ_OPENAI_API_KEY` first, then `openaiKeyFile`, then `OPENAI_API_KEY`. `--no-ai` or `FIINDZ_AI=0` turns the model off.
- fiindz needs no `.env` file and reads none for itself. It does look for `PORT` in those of your projects, to know which port is theirs.

| Variable | What it does |
| --- | --- |
| `OPENAI_API_KEY`, `FIINDZ_OPENAI_API_KEY` | The key for better search. Used only after `fiindz --ai on` |
| `FIINDZ_AI=0` | No model for this run |
| `FIINDZ_MODEL` | Another model for looking up projects |
| `CLAUDE_CONFIG_DIR` | Where Claude Code keeps its files, when not in `~/.claude` |
| `XDG_CONFIG_HOME`, `XDG_CACHE_HOME` | Where fiindz keeps its own |
| `NO_COLOR` | Plain tables |
