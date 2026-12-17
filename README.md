<p align="center"><img src="brand/banner.svg" width="760" alt="fiindz. The two i's are a pair of eyes, looking around."></p>

<h3 align="center">Which tab was that in?</h3>

You have forty Terminal tabs, a dev server on port 3000 that nobody remembers starting, and a Claude Code session from Tuesday that already solved today's problem.

fiindz finds all of them. Type what you remember, hit return, you are there.

Yes, two i's. One was not finding anything.

## Run it

```sh
npm install -g github:embit087/fiindz

fiindz 3000          # whose port is this?
fiindz --panel on    # then press Option+F in any Terminal tab
```

The first lookup reads the project folders in your home once, which takes a few seconds. After that it is instant.

## What you type, what you get

| You type | You get |
| --- | --- |
| `fiindz 3000` or a whole localhost URL | the project behind the port, and whether it is running |
| `fiindz shop` | a project by its name, typos and all |
| `fiindz tty 'payments fail twice'` | the Terminal tab where you were fixing that |
| `fiindz past 'that csv thing'` | an old Claude Code session, continued in its own folder |
| `fiindz artifacts 'roadmap'` | one of your claude.ai artifacts |
| `fiindz busy` | which Claude sessions are thinking right now |

**Option+F does all of it without the typing of commands.** ← and → switch between open tabs, past sessions, codebases, groups and artifacts. ⌘↩ gathers the matching tabs into one window. ⌘⌫ picks things to close or delete, and nothing goes until you press return.

## Port 3000 is already in use

```
$ fiindz --ls
 #1  :3000  Shop         ~/code/shop         next-server
 #2  :3033  Billing API  ~/code/billing-api  next-server

$ fiindz -o 1        open it in the browser
$ fiindz -k 2        stop it: the whole tree, after a [y/N]
$ fiindz -r 10d      everything you worked on in the last ten days
```

## What leaves your Mac

To OpenAI: nothing, until you run `fiindz --ai on`. That prints exactly what it would send and waits for a yes, even if your `OPENAI_API_KEY` has been sitting there all along. With it off, fiindz matches words. With it on, it also understands what you meant. [The details](docs/MANUAL.md#what-leaves-your-computer).

Your artifacts come from claude.ai, through your own Claude Code.

## The small print, in normal size

- **The command** needs Node 20 or later. It has only been tested on macOS.
- **The panel, tabs and groups** need macOS 14, the Xcode command line tools (`xcode-select --install`) and Apple's Terminal app. Not iTerm, not Ghostty, not the one in your editor. Sorry.
- **Sessions and artifacts** need Claude Code. The artifact list uses a switch Claude Code does not document, so an update may break it.
- **Deleting an artifact is for good.** Deleted sessions go to the Trash.
- macOS asks whether the panel may control Terminal. It has to, that is the whole trick.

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
| `site/`, `brand/` | fiindz.com and the eyes |
| [`docs/MANUAL.md`](docs/MANUAL.md) | everything else, at length |

**Remove it:** `fiindz --panel off`, `npm uninstall -g fiindz`, and delete `~/.config/fiindz`, `~/.cache/fiindz` and `~/Library/Application Support/fiindz`.

Made by [Hochien Wu](https://hochienwu.com).
