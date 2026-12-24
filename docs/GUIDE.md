<!-- The guide on fiindz.com/docs. Each `# title` is a page; the comment before it says `group · address`. `npm run docs` builds it, with MANUAL.md as the reference part. The keys are those of a Mac: the site writes them for the system of the reader (site/system.js). -->

<!-- Start · what-is-fiindz -->
# What is fiindz

fiindz is a panel over your terminal, on macOS and Windows. It holds every Claude Code session and every claude.ai artifact you have, across all your windows, and takes you to the right one after a few words.

Press **Option+F**, type what you remember, press return.

![The panel over a Terminal window, with the open tabs of three windows](../site/docs/img/open.jpg)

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

**It keeps how you got to a result.** The data, the decisions and the commands of a session become a frame. You can go back into it, or into the one of a colleague who got another number. See [Frames](#frames).

## How it is built

One Node command without dependencies, and a panel that is made on your own computer: from one Swift file on a Mac, from a little C# on Windows. It reads what Claude Code already keeps on your disk, so there is no account, no server and nothing to sync. The one exception is [sharing frames](#share-frames), with a server that one of you runs.

Nothing goes to an AI model until you turn that on. See [What leaves your computer](MANUAL.md#what-leaves-your-computer).

## What you need

- **The panel:** macOS 14 or later with Apple's Terminal app, or Windows 11 with Windows Terminal.
- **The command:** Node 20.9 or later, on macOS, Windows or Linux. The install line for a Mac and Linux also needs Git.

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

**Something is missing?** Both lines need Apple's command line tools, Git for the first and Swift for the second: `xcode-select --install`.

## On Windows

In PowerShell or cmd:

```sh
npm.cmd install -g --allow-remote=all https://github.com/embit087/fiindz/tarball/main
fiindz.cmd --panel on
```

Press Alt+Shift+Z, in any program. For another key: `fiindz --hotkey ctrl+alt+k`.

![The panel over Windows Terminal on Windows 11: a search for menu finds the session about the menu of the café](../site/docs/img/windows.jpg)

The first run takes a few seconds, because fiindz makes its Windows part on your computer with the C# compiler that Windows has on board. Nothing else is downloaded, and Git is not needed.

**Why `.cmd`?** A fresh Windows does not let PowerShell run scripts, and npm puts one in front of every command it installs. The `.cmd` next to it always works. To leave it out, allow scripts for yourself: `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`.

**Work in WSL?** Install fiindz on Windows. It sees the sessions, servers and folders of a Linux that is running. To make [frames](#frames) of the sessions in there, install it in that Linux too.

What is different from a Mac, and what Windows does not let fiindz do, is under [Windows](MANUAL.md#windows).

## On Linux

```sh
npm install -g --allow-git=all github:embit087/fiindz
```

npm fetches it with Git, so that has to be there. The panel is for macOS and Windows. The command works on Linux without it: which project is behind a port, what is running, stopping servers, finding and continuing past sessions, and [frames](#frames), which `fiindz frame` shows as a list in the terminal.

![fiindz on a fresh Ubuntu 24.04](../site/docs/img/linux-install.png)

`lsof` and `ps` do not have to be there.

![Which project is behind port 3000, and what else runs](../site/docs/img/linux-port.png)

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

With a key for [Gemini](https://ai.google.dev/gemini-api/docs/decisions) in `GEMINI_API_KEY`, or for [Jev](https://docs.typesafe.ai) in `TYPESAFE_API_KEY`, it is one of these:

```sh
fiindz --ai gemini
fiindz --ai jev
```

Each of them says what it would send and waits for a yes.

## Update and remove

```sh
fiindz --update
```

It asks GitHub for the latest release, shows what it would type, and waits for your yes. On a Mac it makes the panel again as well. `fiindz --update v0.17.0` goes to one version, also back to an older one.

fiindz does not look for a new version by itself. If you want it to, `fiindz --update daily` asks once a day and tells you, in the terminal and in the panel. It installs nothing. `fiindz --update off` ends it.

A version before 0.18 does not know this command. There the install lines do it, on a Mac both of them. They bring what is on `main`.

To remove it: `fiindz --panel off`, then `npm uninstall -g fiindz`, on Windows `fiindz.cmd` and `npm.cmd`. If you shared frames or gave fiindz to Claude Code, first `fiindz frame leave` and `claude mcp remove fiindz`. What fiindz kept is in `.config/fiindz` and `.cache/fiindz` in your home folder, and on a Mac also in `~/Library/Application Support/fiindz` and `~/Library/Logs/fiindz-panel.log`. Delete it when you are sure.

<!-- Start · around-the-panel -->
# Around the panel

Your hands stay on the keyboard. These keys do everything.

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
| `⌘M` `⌘L` | Makes a [frame](#frames) of a session, and shares it |

The line at the bottom always says what the keys do for the row you are on.

## The eight lists

**Open tabs** is where it opens. Artifacts are one step to the left, past sessions one step to the right.

| List | What `↩` does |
| --- | --- |
| Artifacts | opens it in the browser |
| Open tabs | goes to the tab |
| Past sessions | continues it in its own folder |
| Codebases | opens a terminal tab there |
| Groups | shows that window, minimizes the others |
| Frames | goes on in yours, shows you that of someone else first. The row **Server** at the top leads to the people you share with |
| Inbox | opens the letter, to read and to answer |

## Getting out

`esc` undoes one thing at a time: first the words you typed, then what you picked, then the group you are in, and then it closes.

<!-- Use · find-a-session -->
# Find a session

Open the panel and type what the work was about, not what the tab is called.

![A search finds the tab by what was said in it](../site/docs/img/search.jpg)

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

More detail: [Finding a terminal tab](MANUAL.md#finding-a-terminal-tab), [Continuing a past session](MANUAL.md#continuing-a-past-session).

<!-- Use · look-at-artifacts -->
# Look at artifacts

Press `←` once from the open tabs. Your artifacts are on the left, the page of the highlighted one on the right.

![An artifact with a business model beside the list](../site/docs/img/artifacts.jpg)

`↑` and `↓` turn the pages, `⌘↓` scrolls one, `↩` opens it in the browser and `⌘C` copies its link. A search also reads the text inside the pages.

This is where diagrams stop getting lost. Ask Claude Code for the architecture, the data model or the business model as an artifact once, and it is two keys away from every tab.

## Back to the session that made it

The page is fine, but one column has to change, and the session that knows why the others are there is three weeks old. Press `⌘R`. When that session is still open you are in its tab, otherwise Claude Code continues it, in the folder it was started in.

The line above the page says which one it is: `⌘R continue “Checkout retry bug”`.

Somebody sent you the link of your own page? `fiindz https://claude.ai/artifact/…` finds the session too, and so does pasting it in the panel.

It works for what Claude Code made on this computer. For other artifacts there is no line, and `⌘S` [starts a new session](#start-something-new) from the page.

More detail: [Artifacts](MANUAL.md#artifacts), [From an artifact to its session](MANUAL.md#from-an-artifact-to-its-session).

<!-- Use · start-something-new -->
# Start something new

The best start for a new session is often something you already have. `⌘S` picks it, in any list.

1. `←` to artifacts, `⌘S` on the architecture diagram.
2. `←` to codebases, `⌘S` on the project.
3. `←` to past sessions, `⌘S` on the one that already solved half of it.
4. `↩` starts Claude Code with all three.

![An artifact, a codebase and a session picked together](../site/docs/img/scope.jpg)

Claude opens in the folder of the codebase, reads what you picked, says in one line what each one gives it, and asks what to make.

![The new session at work](../site/docs/img/stream.jpg)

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

No single search finds them? Pick open tabs one by one with `⌘S`, over several searches if you like. Then press `⌘↩`, type a name, and press `↩`.

![Three artifacts in one group](../site/docs/img/groups.jpg)

**Tabs** move into a window of their own, from whichever windows they were in. What runs in them keeps running. Choosing the group later shows that window and minimizes the rest.

**Artifacts** go into a folder at the top of the list. One artifact can be in several.

`⇥` adds or removes a single row before you press `⌘↩` the second time.

## Delete what is done

`⌘⌫` turns a row red. Go on and pick more the same way. Open tabs that you have picked with `⌘S` turn red all at once. The line at the bottom says what will happen, `↩` does it for all of them and `esc` keeps them.

![Two old sessions picked to delete](../site/docs/img/delete.jpg)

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

![A server found by its port and stopped with everything it started](../site/docs/img/linux-stop.png)

Stopping takes the whole tree: `npm run dev`, the server and what it started. It shows the plan and asks first.

A project that is not running is found by the port in its settings: the dev script, `.env`, the Vite or Wrangler config, Docker Compose.

More detail: [Usage](MANUAL.md#usage), [Stopping servers](MANUAL.md#stopping-servers).

<!-- Together · frames -->
# Frames

You and Ada both ask Claude Code for the revenue of November. You get $431,905.20. Ada gets $482,310.45. Both are right.

Yours is for the tax office: without tax, minus the refunds. Ada's is for the board, which wants the number that is on the invoices, and it comes from a newer export with six more of them. The question says none of that, so nobody notices until the meeting on Thursday.

A **frame** is what the question leaves out: the data, what was decided, the commands, the version of the code, and what came out. You make one from a session you already had. Weeks later you go back into it, or into the one of somebody else, and get that number and not a third one.

![The frames: that of Ada and your own, with what is in it beside the list](../site/docs/img/frames.jpg)

## Make one

Press `⌘M` on an open tab or a past session. In a terminal, `fiindz frame make` takes the last session in this folder.

A form shows what could belong to it: the lines you typed, the commands that ran, the files that were read. The space bar takes one in or leaves it out, `↩` keeps the frame. What you leave out stays out, and so does your question about the holiday in Spain.

## Go back into it

Your frames are a list in the panel, after the groups. Type what one is for: `tax office` finds it. `↩` goes on with the session it came from, in its tab when that is still open and in a new one when it is not.

## Go into the frame of someone else

`↩` shows what is in it and what is different on your computer. Nothing has started yet. A second `↩` starts Claude Code in a folder made for that frame, with their code at their version, their data and their definitions.

Your rules and your memory stay outside, because they belong to your number. Mixing the two is how you got a third one in the first place.

When you are done, the first row of the list is the way back. `↩`, and you are in your own session again, as you left it. The one in there is kept with your past sessions, if you want to ask it something more.

## Why are the numbers different?

`⇥` marks one frame, `↑` and `↓` go to the other, `⌘↩` compares them. The page says what can be the reason and what cannot: another file with the same name, a decision, a step, the version of the code.

![Two frames compared: the same code, another file and other decisions](../site/docs/img/compare.jpg)

Next: [Share frames](#share-frames).

<!-- Together · share-frames -->
# Share frames

Frames and letters travel through a server that one of you runs. It carries locked boxes: it cannot read a title, a text or a row of data.

In the panel all of it is in **Frames**, under **Server**, the row at the top. `↩` opens it, `esc` goes back to the frames.

## Once for everybody

On one computer in the office, go to **Frames**, open **Server**, and press `↩`. A window says what the server opens, and to whom: files, addresses, the keys in its `.env`. The first time that is nothing. `↩` starts it in a new tab, which stays open as long as it runs. `↩` again makes your account. It is this command:

```sh
fiindz frame serve 4620 0.0.0.0 --data ~/frames
```

Then **Invite somebody**, the third row: `↩` makes a link for one person and copies it. Send it on a way only they read. Everybody who has an account can do that, and each link works once.

## Once for each person

Paste the link into the search of **Frames**, and press `↩`. Without a panel:

```sh
fiindz frame join 'http://192.168.1.20:4620/i#…'
```

A name, a passphrase, done. Both of you are in the list of the other one now. The passphrase never leaves your computer, which also means that nobody can reset it for you.

## The people, and what they have

Each person is a row under **Server**. The page beside it says what they have of yours, what you have of theirs, and how sure it is that it is them. `↩` writes to them. What you have shared stands below, and `↩` shares it with more.

`⌘⌫` is the way back in each row: it takes a frame back, shuts a person out, or stops the server. It says what that means and waits for `↩`.

## Share, ask, answer

`⌘L` on one of your frames asks with whom. The data goes along only when you mark it.

What comes from others is counted behind the name of the list: **Frames 1**, **Inbox 2**. Who has come with your link is counted at **Frames** too, and the row **Server** says so. A letter is a question, an answer, a result or a note, usually about a frame. It stands in **Inbox**. `↩` opens it, and you write below it. You see all that goes out before it does.

`fiindz frame unshare` takes a frame back. What somebody has opened by then, they have. Email works the same way, it just does not say so.

## Say how it went

You have used a file of Ada, and a column in it is empty. Tell Claude in that session:

> Give Ada feedback on orders.csv: the refunds are missing.

Claude knows what it did with the file and what came back. It writes that down in five parts: whether it worked, one sentence, what it was for, what did not work, and what would help. You read it, and with your yes it goes to Ada. Without such a session, **Give feedback** in **Inbox** starts one.

A notice tells Ada, also while her panel is closed. In **Inbox** she sees at a glance what is wrong, and `↩` starts her Claude with it. The answer comes into your inbox. Each letter waits for a yes, unless you tick the box that lets Claude go on in this one conversation.

![The inbox: what the Claude of Ada found, and an earlier question with its answer](../site/docs/img/letter.jpg)

## Let them read a file where it is

A copy that goes along with a frame is as it was that day. For an export that is new every morning, let them read the one you have:

```sh
fiindz frame data share ~/exports/orders.csv ben
```

Ben finds it in **Server** and gets it as it is at that moment. He cannot change it, and sees nothing beside it. It works while the server runs on your computer. `⌘⌫` ends it.

## Let them use a source without its key

When the numbers come from a service that wants a key, the key stays on your server, and the server asks for them:

```sh
fiindz frame env add SHOP_TOKEN api.example.com
fiindz frame env grant 'https://api.example.com/v1/orders/*' ben
```

You type the key once, and it is not shown. Ben sees in **Server** what is granted to him and what is not. `↩` on what is granted gives him an address on his own computer, and his programs ask there without a key. `↩` on what is not granted writes to you.

## Where the numbers come from

`fiindz frame data` is the list for a project: which files, links and MCP servers its numbers come from. `fiindz frame data collect` fills it from the sessions you had there.

## Ask from inside Claude Code

```sh
claude mcp add --scope user fiindz -- fiindz frame mcp
```

Then "Keep this as a frame" is an order Claude can follow, and "Why are our numbers different?" a question it can look into. On a Mac even "What does Ada get for November?" works: a session of its own answers it, inside the frame of Ada.

Before anything is shared or sent, fiindz asks you and shows every word of it. It asks you and not Claude, so Claude cannot say yes for you.

## What you should know

- What a colleague sends is treated like mail from a stranger. The commands in a frame are shown, and never run by fiindz.
- In the frame of someone else Claude Code has none of your rules, your keys and your files. On a Mac a sandbox keeps the commands away from them too. Linux has one with `bubblewrap` and `socat`, when the system lets it. Windows has none, so Claude Code asks before each command. Read them before you say yes.
- There is no public server. For someone outside, `fiindz frame share NAME -o frame.md` makes a file.

All commands, limits and what the server sees: [Frames, and sharing them](MANUAL.md#frames-and-sharing-them).
