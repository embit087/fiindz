<p align="center"><img src="brand/banner.svg" width="760" alt="fiindz, with the two i's highlighted like a search match"></p>

<h3 align="center">Manage Claude Code sessions and artifacts across every window</h3>

<p align="center"><a href="https://github.com/embit087/fiindz/actions/workflows/test.yml"><img src="https://github.com/embit087/fiindz/actions/workflows/test.yml/badge.svg?branch=main" alt="tests on macOS, Windows and Linux"></a></p>

Forty terminal tabs. Nine of them are Claude. One solved today's problem last Tuesday, and one has been waiting for your answer since lunch.

Press one key, type what you remember, press return. You are there. The key is **Option+F** on a Mac and **Alt+Shift+Z** on Windows.

![Option+F opens the panel; a search finds the tab, the arrows change the list and choose, return goes there, a new session starts from an artifact, a codebase and an older session, the results are grouped, two people compare how they got to two numbers, and two old sessions are deleted](brand/tour.gif)

The data is made up, the panel is real. Try the keys yourself at [fiindz.com](https://fiindz.com), or read the [manual](https://fiindz.com/docs/what-is-fiindz).

Yes, two i's. One was not finding anything.

## Who it is for

Anyone with more Claude Code sessions than they can keep in their head. Three is enough.

On Tuesday you and Claude fix the checkout. On Friday the same bug is back, and the tab is gone. You could open a new one and explain the whole shop again. Or you press the key, type `rounded twice`, press return, and Tuesday goes on where it stopped: same folder, same conversation, same conclusions.

**Why not just use `find`?** Because you are not looking for a file. You are looking for a conversation, one tab of forty, the server on port 3000, or a page on claude.ai, and `find` has not met any of them. fiindz searches what was said in them and then takes you there. For files, stay with `find`. It has one i and fifty years of experience.

## Run it

**macOS**

```sh
npm install -g --allow-git=all github:embit087/fiindz
fiindz --panel on
```

Then press Option+F in any Terminal tab, also while Claude is working in it. macOS asks once whether the panel may control Terminal. It has to, that is the whole trick. Both lines need Apple's command line tools, Git for the first and Swift for the second: `xcode-select --install`.

**Windows 11**, in PowerShell or cmd

```sh
npm.cmd install -g --allow-remote=all https://github.com/embit087/fiindz/tarball/main
fiindz.cmd --panel on
```

Then press Alt+Shift+Z, in any program. Not Alt+F: that one opens the File menu, and we are guests here. Want another key? `fiindz --hotkey ctrl+alt+k`.

The `.cmd` is there because a fresh Windows does not let PowerShell run scripts, and npm puts one in front of every command, its own included. Once you allow them with `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`, plain `fiindz` works too.

**Linux**: the first of the two Mac lines, with Git installed. Ports, servers, past sessions and frames, no panel.

No account, no `.env` to fill in, no key to paste. `fiindz --doctor` tells you how it feels.

## Getting around

| Mac | Windows | What it does |
| --- | --- | --- |
| `⌥F` | `Alt+Shift+Z` | Opens the panel. Again, or `esc`, closes it |
| just type | just type | Searches titles, recaps and what you typed in the session, not only the name |
| `←` `→` | `←` `→` | Changes the list. Your words stay. Artifacts are one step left of open tabs |
| `↑` `↓` | `↑` `↓` | Chooses. `⌘1` to `⌘9` or `Ctrl+1` to `Ctrl+9` jump |
| `↩` | `Enter` | Goes there |
| `⌘S` | `Ctrl+S` | Picks a row to start from. Pick more, in any list, then return |
| `⌘R` | `Ctrl+R` | On an artifact: back to the session that made it |
| `⌘↩` | `Ctrl+Enter` | Marks everything that matches. Once more puts it in a group named after your search. Tab adds or removes one |
| `⌘⌫` | `Ctrl+Backspace` | Picks a row to close or delete. Pick more the same way, return does it, `esc` keeps them |
| `⌘M` | `Ctrl+M` | Makes a frame of this session: how you got to that result |
| `⌘L` | `Ctrl+L` | Shares a frame with somebody |
| `⌘↓` | `Ctrl+↓` | Scrolls the artifact beside the list |

Open tabs that you picked with `⌘S` can also go together: `⌘↩` asks for a name and makes them a group, `⌘⌫` closes them all.

| List | Return | From the command line |
| --- | --- | --- |
| Open tabs | goes to the tab, minimized or not | `fiindz tty 'payments fail twice'` |
| Past sessions | continues it in its own folder | `fiindz past 'csv export'` |
| Artifacts | opens it in the browser | `fiindz artifacts 'roadmap'` |
| Groups | shows that window, minimizes the rest | `fiindz group 'checkout'` |
| Frames | goes on in yours, shows you somebody else's first | `fiindz frame use 'tax office'` |
| Frames › Server | the next step: start one, invite somebody, write to them, save a file they let you read | `fiindz frame servers` |
| Inbox | opens what somebody wrote to you, to read and to answer | `fiindz frame inbox` |
| Codebases | opens a new tab in the folder | `fiindz shop` |

## Old work in, new work out

The diagram from Monday, the codebase, and the session that almost solved it. `⌘S` or `Ctrl+S` on each, then return.

Claude Code opens in the right folder, reads all three and asks what to make. The old session is not touched. What comes out is in the panel next time, ready to be the start of something else.

## Which conversation was this?

An artifact says everything except who made it. Three weeks later you want one column changed, and the session that knows why the other columns are there is somewhere else.

`⌘R` or `Ctrl+R` on the artifact goes back to it: to its tab when it is still open, otherwise Claude Code continues it in its own folder. With nothing but the link, `fiindz https://claude.ai/artifact/…` does the same.

This works for what Claude Code made on this computer, for as long as it keeps the session. For the rest fiindz says that it does not know, and `⌘S` starts a new session from the page.

## Same question, two numbers

You and Ada both ask Claude Code for the revenue of November. You get $431,905.20. Ada gets $482,310.45. Both are right, and neither of you knows why.

A **frame** is what the question left out: the data, what was decided, the commands, the version of the code, and what came out. `⌘M` or `Ctrl+M` makes one from the session you are in.

![Two frames side by side: another file with the same name, and three other decisions](site/docs/img/compare.jpg)

- **Compare** the two, and you see why there are two numbers. Here: a newer export, tax, refunds.
- **Go into** the frame of Ada. Claude Code starts in a folder of its own, with that data and those definitions, and gets the number of Ada. Then go back, and you are in your own session as you left it.
- **Share** yours, ask about it, answer, take it back.

Sharing needs a server, and that is one of you: `fiindz frame serve`. There is no public one. What goes through it is locked on your computer for the person you named, so the server sees who, when and how big, and not what.

Whoever runs it can also let one person read a file where it is, or a source in the cloud that needs a key. The server asks with the key, they get the answer, and the key stays in its `.env`. In the panel, **Server** at the top of the frames shows both sides what is granted and what is not. [How it works](https://fiindz.com/docs/frames), and [everything else about it](docs/MANUAL.md#frames-and-sharing-them).

Whoever used it can say how it went: "Tell Ben that six invoices are missing." Claude writes that down, with what it did and what came back, and sends it after your yes. The panel of Ben tells him, and his Claude can answer. All of it is in the list Inbox.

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

On macOS, Windows and Linux. On Linux it needs neither `lsof` nor `ps`. The first three empty machines we tried had no `lsof`, and that is how fiindz learned to read `/proc`.

## What leaves your computer

To a model: nothing, until you run `fiindz --ai on`. That says what it would send and waits for a yes, even if your `OPENAI_API_KEY` has been sitting there all along. With it off, fiindz matches words. With it on, it also understands what you meant. The one it asks is OpenAI, or [Gemini](https://ai.google.dev/gemini-api/docs/decisions) after `fiindz --ai gemini`, or [Jev](https://docs.typesafe.ai) after `fiindz --ai jev`. [The details](docs/MANUAL.md#what-leaves-your-computer).

Your artifacts come from claude.ai, through your own Claude Code. Frames stay on your computer until you share one.

## The small print, in normal size

- **The panel** needs macOS 14 with Apple's Terminal app and the Xcode command line tools (`xcode-select --install`), or Windows 11 with Windows Terminal. Not iTerm, not Ghostty, not the one in your editor. Sorry.
- **On Windows** fiindz makes the part that talks to Windows on your computer, with the C# compiler that Windows has on board. It takes a few seconds the first time and downloads nothing. The result has no signature, so Smart App Control or a strict antivirus may refuse it.
- **WSL** counts. Sessions, servers and folders in a Linux that is running are in the same lists, and return goes there. A Linux that is asleep is left asleep.
- **The command** needs Node 20.9 or later.
- **The frame of somebody else** is material from a stranger, even when the stranger is nice. fiindz shows its commands and never runs them. Claude Code works there without your rules, your keys and your files. On a Mac its commands run in a sandbox, on Linux too once you have `bubblewrap` and `socat`, and on Ubuntu one setting more. On Windows there is none, so it asks before each command, and you should read them.
- **The artifact list** uses a switch Claude Code does not document, so an update may break it.
- **Deleting an artifact is for good.** Deleted sessions go to the Trash or the Recycle Bin.

What Windows does not let us do, one sentence each, is in [the manual](docs/MANUAL.md#windows).

## Work on it

```sh
git clone https://github.com/embit087/fiindz && cd fiindz
npm link        # `fiindz` now runs this folder
npm test
```

No dependencies, no build step. Changes to `bin/` and `lib/` apply the next time the panel opens. After a change in `panel/` (Mac) run `fiindz --panel on` again; one in `windows/` is noticed by itself.

| Where | What |
| --- | --- |
| `bin/fiindz.mjs` | every command, and the service behind the panel |
| `lib/` | tabs, Claude Code sessions, artifacts; `win.mjs` is all that is different on Windows; `frame/` is all about frames |
| `panel/` | the Mac panel, in one Swift file |
| `windows/` | the Windows panel and what talks to Windows, in C# |
| `worker/` | the server for shared frames as a Cloudflare Worker, if you would rather not leave a computer on |
| `test/` | `npm test`; in `windows/` and `mac/` the ones that press real keys |
| `site/`, `brand/` | fiindz.com and the logo |
| [`docs/`](docs) | the guide and the manual: everything else, at length |

Every push is tested on macOS 26 and 15, Ubuntu, Windows Server 2025 and Windows 11 on ARM, with Node 20 and the current LTS, starting from the commands above. The panel is tested with real keys, on Windows and on macOS, with a picture of every step. Frames are tested by Ada and Ben, who do not exist. Pull requests are welcome: [CONTRIBUTING.md](CONTRIBUTING.md).

**Update it**: `fiindz --update`. It says what is out, shows the lines it would type, and waits for your yes. `fiindz --update v0.17.0` goes to that one, also back. It never looks by itself unless you say `fiindz --update daily`, and then it only tells you. Older than 0.18, or in a hurry for what is on `main`? The install lines again, on a Mac both of them.

**Remove it**

```sh
fiindz --panel off
npm uninstall -g fiindz
```

On Windows with `.cmd`, as above. If you shared frames or gave fiindz to Claude Code, say goodbye there first: `fiindz frame leave`, `claude mcp remove fiindz`.

Then delete `.config/fiindz` and `.cache/fiindz` in your home folder, and on a Mac `~/Library/Application Support/fiindz` and `~/Library/Logs/fiindz-panel.log`.

Made by [Hochien Wu](https://hochienwu.com), under the [MIT License](LICENSE). Not affiliated with Anthropic.
