<p align="center"><img src="brand/banner.svg" width="760" alt="fiindz, with the two i's highlighted like a search match"></p>

<h3 align="center">Manage Claude Code sessions and artifacts across every window</h3>

Forty Terminal tabs. Nine of them are Claude. One solved today's problem last Tuesday, and one has been waiting for your answer since lunch.

Press **Option+F**, type what you remember, press return. You are there.

![Option+F opens the panel; a search finds the tab, the arrows change the list and choose, return goes there, a new session starts from an artifact, a codebase and an older session, then the results are grouped and two old sessions are deleted](brand/tour.gif)

The data is made up, the panel is real. Try the keys yourself at [fiindz.com](https://fiindz.com), or read the [manual](https://fiindz.com/docs/what-is-fiindz).

Yes, two i's. One was not finding anything.

## Run it

```sh
npm install -g --allow-git=all github:embit087/fiindz
fiindz --panel on
```

Then press Option+F in any Terminal tab, also while Claude is working in it. macOS asks once whether the panel may control Terminal. It has to, that is the whole trick.

No account, no `.env` to fill in, no key to paste. `fiindz --doctor` tells you how it feels.

## Getting around

| Key | What it does |
| --- | --- |
| `⌥F` | Opens the panel. Again, or `esc`, closes it |
| just type | Searches titles, recaps and what you typed in the session, not only the name |
| `←` `→` | Changes the list. Your words stay. Artifacts are one step left of open tabs |
| `↑` `↓` | Chooses. `⌘1` to `⌘9` jump. On an artifact the page shows beside the list, `⌘↓` scrolls it |
| `↩` | Goes there |
| `⌘S` | Picks a row to start from. Pick more, in any list, then `↩` |
| `⌘↩` | Marks everything that matches. Once more puts it in a group named after your search. `⇥` adds or removes one |
| `⌘⌫` | Picks a row to close or delete. Pick more the same way, `↩` does it, `esc` keeps them |

| List | `↩` | From the command line |
| --- | --- | --- |
| Open tabs | goes to the tab, minimized or not | `fiindz tty 'payments fail twice'` |
| Past sessions | continues it in its own folder | `fiindz past 'csv export'` |
| Artifacts | opens it in the browser | `fiindz artifacts 'roadmap'` |
| Groups | shows that window, minimizes the rest | `fiindz group 'checkout'` |
| Codebases | opens a new tab in the folder | `fiindz shop` |

## Old work in, new work out

The diagram from Monday, the codebase, and the session that almost solved it. `⌘S` on each, then `↩`.

Claude Code opens in the right folder, reads all three and asks what to make. The old session is not touched. What comes out is in the panel next time, ready to be the start of something else.

## Who is busy

Which sessions are thinking right now? The panel shows `working 4m` in green. So does `fiindz busy`.

## Port 3000 is already in use

```
$ fiindz 3000        whose is it?
$ fiindz --ls        every dev server, numbered
$ fiindz -o 1,3      open two of them in the browser
$ fiindz -k 2        stop one: the whole tree, after a [y/N]
```

![On a fresh Ubuntu: fiindz 3000 names the project and its process, fiindz --ls lists both servers](site/docs/img/linux-port.png)

This part does not need a Mac. Installed from this repository on three empty Linux machines, 18 December 2026:

| Machine | Install | Result |
| --- | --- | --- |
| Debian 12, Node 24 | `git clone`, then `npm link` | 3 seconds, `npm test` passes |
| Debian 12 slim, Node 20 | `npm install -g` | 3 seconds, ports, servers and past sessions work |
| Ubuntu 24.04, Node 26 | `npm install -g --allow-git=all` | 3 seconds, the same |

None of them had `lsof`. The first round found that out the hard way, so fiindz now reads `/proc` by itself.

## What leaves your Mac

To OpenAI: nothing, until you run `fiindz --ai on`. That prints exactly what it would send and waits for a yes, even if your `OPENAI_API_KEY` has been sitting there all along. With it off, fiindz matches words. With it on, it also understands what you meant. [The details](docs/MANUAL.md#what-leaves-your-computer).

Your artifacts come from claude.ai, through your own Claude Code.

## The small print, in normal size

- **The panel** needs macOS 14, Apple's Terminal app and the Xcode command line tools (`xcode-select --install`). Not iTerm, not Ghostty, not the one in your editor. Sorry.
- **The command** needs Node 20 or later. It also runs on Linux: ports, servers and past sessions, without the panel.
- **The artifact list** uses a switch Claude Code does not document, so an update may break it.
- **Deleting an artifact is for good.** Deleted sessions go to the Trash.

## Work on it

```sh
git clone https://github.com/embit087/fiindz && cd fiindz
npm link        # `fiindz` now runs this folder
npm test
```

No dependencies, no build step. Changes to `bin/` and `lib/` apply the next time the panel opens; after changing `panel/Panel.swift` run `fiindz --panel on` again.

| Where | What |
| --- | --- |
| `bin/fiindz.mjs` | every command, and the service behind the panel |
| `lib/` | Terminal tabs, Claude Code sessions, artifacts |
| `panel/` | the Option+F window, in one Swift file |
| `site/`, `brand/` | fiindz.com and the logo |
| [`docs/MANUAL.md`](docs/MANUAL.md) | everything else, at length |

**Remove it:** `fiindz --panel off`, `npm uninstall -g fiindz`, and delete `~/.config/fiindz`, `~/.cache/fiindz` and `~/Library/Application Support/fiindz`.

Made by [Hochien Wu](https://hochienwu.com). Not affiliated with Anthropic.
