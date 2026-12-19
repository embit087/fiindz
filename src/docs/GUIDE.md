<!-- The guide on fiindz.com/docs. Each `# title` is a page; the comment before it says `group · address`. `npm run docs` builds it, with MANUAL.md as the reference part. -->

<!-- Start · what-is-fiindz -->
# What is fiindz

fiindz is a panel over Terminal on macOS. It holds every Claude Code session and every claude.ai artifact you have, across all your windows, and takes you to the right one after a few words.

Press **Option+F** in any Terminal tab, type what you remember, press return.

![The panel over a Terminal window, with the open tabs of three windows](img/open.jpg)

## What it does

**It finds by what was said.** A search reads titles, recaps and what you typed in the session. "payments fail twice" finds the tab that is called Checkout retry bug.

**It works across windows.** You never look for the window first. Return brings the tab to the front, minimized or not.

**It shows artifacts where you work.** The page appears beside the list: an architecture diagram, a business model, a roadmap. No browser needed to check which one it was.

**It starts new work from old work.** Pick an artifact, a codebase and an earlier session, and a new Claude Code session opens that has all three. See [Start something new](#start-something-new).

**It keeps things together.** A search becomes a group: tabs move into one window, artifacts into one folder. See [Group and tidy up](#group-and-tidy-up).

## How it is built

One Node command without dependencies and one Swift file for the panel. It reads what Claude Code already keeps on your disk, so there is no account, no server and nothing to sync.

Nothing goes to an AI model until you turn that on. See [What leaves your computer](#what-leaves-your-computer).

## What you need

- **The panel:** macOS 14 or later, with Apple's Terminal app.
- **The command:** Node 20 or later, on macOS or Linux.

Next: [Install](#install).

<!-- Start · install -->
# Install

```sh
npm install -g --allow-git=all github:embit087/fiindz
fiindz --panel on
```

The first line installs the command. The second builds the panel and starts it at login. Press Option+F in a Terminal tab.

macOS asks once whether the panel may control Terminal, and a second time when you first group tabs. Both answers survive an update.

**Nothing to configure.** There is no `.env` file to prepare and no key to set. `fiindz --doctor` shows what it found.

**The panel does not build?** It needs Apple's command line tools: `xcode-select --install`.

**Why the flag?** npm 12 refuses packages from GitHub unless you allow them. Older versions ignore it.

## On Linux

The panel is for macOS. The command works on Linux without it: which project is behind a port, what is running, stopping servers, finding and continuing past sessions.

![fiindz on a fresh Ubuntu 24.04](img/linux-install.png)

Tested on clean machines with Debian 12 and Ubuntu 24.04 and with Node 20, 24 and 26. `lsof` and `ps` do not have to be there.

![Which project is behind port 3000, and what else runs](img/linux-port.png)

## From source

```sh
git clone https://github.com/embit087/fiindz && cd fiindz
npm link
npm test
```

`fiindz` now runs this folder.

## Better search, with your own key

Word search works as it is. With an OpenAI key fiindz also understands descriptions:

```sh
export OPENAI_API_KEY=…
fiindz --ai on
```

It prints exactly what it would send and waits for a yes.

## Update and remove

Run the install line again to update. To remove it: `fiindz --panel off`, then `npm uninstall -g fiindz`.

<!-- Start · around-the-panel -->
# Around the panel

Your hands stay on the keyboard. Seven keys do everything.

| Key | What it does |
| --- | --- |
| `⌥F` | Opens the panel. Again, or `esc`, closes it |
| type | Searches the list |
| `←` `→` | Changes the list. Your words stay |
| `↑` `↓` | Chooses. `⌘1` to `⌘9` jump |
| `↩` | Goes there |
| `⌘S` | Adds the row to a new session |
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
| Codebases | opens a Terminal tab there |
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

More detail: [Artifacts](#artifacts).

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
