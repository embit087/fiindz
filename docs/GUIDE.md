<!-- The guide on fiindz.com/docs. Each `# title` is a page; the comment before it says `group · address`. `npm run docs` builds it, with MANUAL.md as the reference part. The keys are those of a Mac: the site writes them for the system of the reader (site/system.js). -->

<!-- Start · what-is-fiindz -->
# What is fiindz

fiindz is a panel over your terminal, on macOS and Windows. It holds every Claude Code session and every claude.ai artifact you have, across all your windows, and takes you to the right one after a few words.

Press **Option+F**, type what you remember, press return.

![The panel over a Terminal window, with the open tabs of three windows](img/open.jpg)

## Who it is for

Anyone with more Claude Code sessions than they can keep in their head. Three is enough.

On Tuesday you and Claude fix the checkout. On Friday the same bug is back, and the tab is gone. You could open a new one and explain the whole shop again. Or you press the key, type `rounded twice`, press return, and Tuesday goes on where it stopped: same folder, same conversation, same conclusions.

It is also for the afternoon with forty tabs, when one of them has been waiting for your answer since lunch. And for the dev server on port 3000 that nobody admits to having started.

## Why not just find

Because you are not looking for a file. You are looking for a conversation, one tab of forty, a server, or a page on claude.ai, and `find` has not met any of them. fiindz searches what was said in them and then takes you there: the window comes to the front, the session goes on, the page opens.

For files, stay with `find`. It has one i and fifty years of experience.

## What it does

**It finds by what was said.** A search reads titles, recaps and what you typed in the session. "payments fail twice" finds the tab that is called Checkout retry bug.

**It works across windows.** You never look for the window first. Return brings the tab to the front, minimized or not.

**It shows artifacts where you work.** The page appears beside the list: an architecture diagram, a business model, a roadmap. No browser needed to check which one it was.

**It starts new work from old work.** Pick an artifact, a codebase and an earlier session, and a new Claude Code session opens that has all three. See [Start something new](#start-something-new).

**It keeps things together.** A search becomes a group: tabs move into one window, artifacts into one folder. See [Group and tidy up](#group-and-tidy-up).

## How it is built

One Node command without dependencies, and a panel that is made on your own computer: from one Swift file on a Mac, from a little C# on Windows. It reads what Claude Code already keeps on your disk, so there is no account, no server and nothing to sync.

Nothing goes to an AI model until you turn that on. See [What leaves your computer](#what-leaves-your-computer).

## What you need

- **The panel:** macOS 14 or later with Apple's Terminal app, or Windows 11 with Windows Terminal.
- **The command:** Node 20 or later, on macOS, Windows or Linux.

Next: [Install](#install).

<!-- Start · install -->
# Install

There is no `.env` file to prepare and no key to set. `fiindz --doctor` shows what it found.

## On a Mac

```sh
npm install -g --allow-git=all github:embit087/fiindz
fiindz --panel on
```

The first line installs the command. The second builds the panel and starts it at login. Press Option+F in a Terminal tab.

macOS asks once whether the panel may control Terminal, and a second time when you first group tabs. Both answers survive an update.

**The panel does not build?** It needs Apple's command line tools: `xcode-select --install`.

## On Windows

In PowerShell or cmd:

```sh
npm.cmd install -g --allow-remote=all https://github.com/embit087/fiindz/tarball/main
fiindz.cmd --panel on
```

Press Alt+Shift+Z, in any program. For another key: `fiindz --hotkey ctrl+alt+k`.

![The panel over Windows Terminal on Windows 11: a search for menu finds the session about the menu of the café](img/windows.jpg)

The first run takes a few seconds, because fiindz makes its Windows part on your computer with the C# compiler that Windows has on board. Nothing else is downloaded, and Git is not needed.

**Why `.cmd`?** A fresh Windows does not let PowerShell run scripts, and npm puts one in front of every command it installs. The `.cmd` next to it always works. To leave it out, allow scripts for yourself: `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`.

**Work in WSL?** Install fiindz on Windows. It sees the sessions, servers and folders of a Linux that is running.

What is different from a Mac, and what Windows does not let fiindz do, is under [Windows](#windows).

## On Linux

```sh
npm install -g --allow-git=all github:embit087/fiindz
```

The panel is for macOS and Windows. The command works on Linux without it: which project is behind a port, what is running, stopping servers, finding and continuing past sessions.

![fiindz on a fresh Ubuntu 24.04](img/linux-install.png)

`lsof` and `ps` do not have to be there.

![Which project is behind port 3000, and what else runs](img/linux-port.png)

## Why the flag

npm 12 refuses packages from outside its registry unless you allow them. Older versions ignore it.

## From source

```sh
git clone https://github.com/embit087/fiindz && cd fiindz
npm link
npm test
```

`fiindz` now runs this folder.

## Better search, with your own key

Word search works as it is. With an OpenAI key in `OPENAI_API_KEY` fiindz also understands descriptions:

```sh
fiindz --ai on
```

It prints exactly what it would send and waits for a yes.

## Update and remove

Run the install line again to update. To remove it: `fiindz --panel off`, then `npm uninstall -g fiindz`.

<!-- Start · around-the-panel -->
# Around the panel

Your hands stay on the keyboard. Nine keys do everything.

| Key | What it does |
| --- | --- |
| `⌥F` | Opens the panel. Again, or `esc`, closes it |
| type | Searches the list |
| `←` `→` | Changes the list. Your words stay |
| `↑` `↓` | Chooses. `⌘1` to `⌘9` jump |
| `↩` | Goes there |
| `⌘S` | Adds the row to a new session |
| `⌘R` | On an artifact: back to the session that made it |
| `⌘↩` | Marks what matches, then makes a group |
| `⌘⌫` | Picks a row to close or delete |

The line at the bottom always says what the keys do for the row you are on.

## The five lists

**Open tabs** is where it opens. Artifacts are one step to the left, past sessions one step to the right.

| List | What `↩` does |
| --- | --- |
| Artifacts | opens it in the browser |
| Open tabs | goes to the tab |
| Past sessions | continues it in its own folder |
| Codebases | opens a terminal tab there |
| Groups | shows that window, minimizes the others |

## Getting out

`esc` undoes one thing at a time: first the words you typed, then what you picked, then the group you are in, and then it closes.

<!-- Use · find-a-session -->
# Find a session

Open the panel and type what the work was about, not what the tab is called.

![A search finds the tab by what was said in it](img/search.jpg)

The best five stand out and the rest is dimmed, so nothing is hidden from you. Return goes there.

## Not open any more?

Press `→`. Your words stay and the same search runs over every session on this disk. Return continues it in a new tab, in the folder it was started in. When it is still open somewhere, return goes to that tab instead.

## Who is working

Tabs in which Claude is busy say `working 4m` in green, and the line at the bottom counts them. In a terminal, `fiindz busy --watch` keeps the same list in view.

## Without the panel

```
fiindz tty 'payments fail twice'
fiindz past 'csv export'
```

More detail: [Finding a terminal tab](#finding-a-terminal-tab), [Continuing a past session](#continuing-a-past-session).

<!-- Use · look-at-artifacts -->
# Look at artifacts

Press `←` once from the open tabs. Your artifacts are on the left, the page of the highlighted one on the right.

![An artifact with a business model beside the list](img/artifacts.jpg)

`↑` and `↓` turn the pages, `⌘↓` scrolls one, `↩` opens it in the browser and `⌘C` copies its link. A search also reads the text inside the pages.

This is where diagrams stop getting lost. Ask Claude Code for the architecture, the data model or the business model as an artifact once, and it is two keys away from every tab.

## Back to the session that made it

The page is fine, but one column has to change, and the session that knows why the others are there is three weeks old. Press `⌘R`. When that session is still open you are in its tab, otherwise Claude Code continues it, in the folder it was started in.

The line above the page says which one it is: `⌘R continue “Checkout retry bug”`.

Somebody sent you the link of your own page? `fiindz https://claude.ai/artifact/…` finds the session too, and so does pasting it in the panel.

It works for what Claude Code made on this computer. For other artifacts there is no line, and `⌘S` [starts a new session](#start-something-new) from the page.

More detail: [Artifacts](#artifacts), [From an artifact to its session](#from-an-artifact-to-its-session).

<!-- Use · start-something-new -->
# Start something new

The best start for a new session is often something you already have. `⌘S` picks it, in any list.

1. `←` to artifacts, `⌘S` on the architecture diagram.
2. `←` to codebases, `⌘S` on the project.
3. `←` to past sessions, `⌘S` on the one that already solved half of it.
4. `↩` starts Claude Code with all three.

![An artifact, a codebase and a session picked together](img/scope.jpg)

Claude opens in the folder of the codebase, reads what you picked, says in one line what each one gives it, and asks what to make.

![The new session at work](img/stream.jpg)

## What it gets

- **A codebase:** the session runs there. A second one becomes a folder it may read.
- **An artifact:** its link, its description and the copy of the page fiindz has.
- **A session:** what you asked in it, where it stood, and the file with everything that was said.
- **A group:** everything in it.

They are listed in one small file that Claude reads first. Nothing is pasted into the chat and nothing is changed in the old session.

What comes out is a new session, and often a new artifact. Both are in the panel the next time you open it.

<!-- Use · group-and-tidy-up -->
# Group and tidy up

Search for a topic and press `⌘↩`. Everything that matches gets a check mark. Press it again and it is a group, named after your search.

![Three artifacts in one group](img/groups.jpg)

**Tabs** move into a window of their own, from whichever windows they were in. What runs in them keeps running. Choosing the group later shows that window and minimizes the rest.

**Artifacts** go into a folder at the top of the list. One artifact can be in several.

`⇥` adds or removes a single row before you press `⌘↩` the second time.

## Delete what is done

`⌘⌫` turns a row red. Go on and pick more the same way. The line at the bottom says what will happen, `↩` does it for all of them and `esc` keeps them.

![Two old sessions picked to delete](img/delete.jpg)

- A **tab** closes, and its session stays in past sessions.
- A **session** goes to the Trash.
- An **artifact** is deleted from claude.ai for good. fiindz says who else can open it and asks again.

<!-- Use · ports-and-servers -->
# Ports and servers

Agents start dev servers and forget them. fiindz knows which project is behind each port.

```
fiindz 3000        whose is it?
fiindz --ls        every dev server, numbered
fiindz -o 1,3      open two of them in the browser
fiindz -k 2        stop one
```

![A server found by its port and stopped with everything it started](img/linux-stop.png)

Stopping takes the whole tree: `npm run dev`, the server and what it started. It shows the plan and asks first.

A project that is not running is found by the port in its settings: the dev script, `.env`, the Vite or Wrangler config, Docker Compose.

More detail: [Usage](#usage), [Stopping servers](#stopping-servers).
