# Working on fiindz

Bug reports, small fixes and "it broke on my machine" are all welcome. A hole that others could use goes [here](SECURITY.md) instead. For anything larger, open an issue first, so that nobody writes a week of code for a no.

```sh
git clone https://github.com/embit087/fiindz && cd fiindz
npm link        # `fiindz` now runs this folder
npm test        # a minute and a half, up to three on Windows
```

That is the whole setup. There is no build step and there are no dependencies, and both are meant to stay that way. If something needs a package, it probably needs to be smaller.

## Where things are

| Where | What |
| --- | --- |
| `bin/fiindz.mjs` | every command, and `fiindz tty --serve`, the service behind both panels |
| `lib/tty.mjs`, `lib/artifacts.mjs`, `lib/scope.mjs` | tabs and sessions, claude.ai artifacts, starting a session from what was picked |
| `lib/linux.mjs`, `lib/win.mjs` | what Linux and Windows do differently |
| `lib/ask.mjs` | every question to a model, for OpenAI, Gemini and Jev |
| `lib/frame/` | frames: `cli.mjs` has the commands, `app.mjs` what they do, `list.mjs` the list in the panel, `shell.mjs` what was typed into a shell, `server.mjs` and `keys.mjs` the server and every lock |
| `worker/` | the same server as a Cloudflare Worker |
| `panel/Panel.swift` | the Mac panel |
| `windows/` | the Windows panel (`Panel.cs`, `Panel.xaml`, `Pages.cs`) and what talks to Windows (`Helper.cs`) |
| `docs/` | `GUIDE.md` and `MANUAL.md`, which `npm run docs` turns into fiindz.com/docs |
| `site/`, `brand/` | fiindz.com and the logo |

The two panels do the same thing in two languages. A change in one belongs in the other, or in the issue that says why not.

The Windows part is C# 5, because that is what the compiler in every Windows speaks. No `?.`, no `$""`, no `nameof`. You get used to it.

## Tests

`npm test` runs on macOS, Linux and Windows: an empty home folder, made-up projects and sessions, a real server, and a stand-in for OpenAI, Gemini and Jev that writes down what it is sent. Frames have two made-up people, Ada and Ben, with accounts, data and opinions of their own; `test/frame/made-up/` is where they live. If your change sends something new, `test/ai.test.mjs` and the table in the manual have to know about it. `test/careful.test.mjs` has the names, scripts and pages that want to be more than that: put yours there when you find one.

`npm run test:windows` and `npm run test:mac` are the big ones. They open Windows Terminal or Terminal with made-up Claude Code sessions, press the real keys, and save a picture of every step. They take the screen, the keyboard and your settings of Claude Code, and the Windows one closes every tab it finds, so both refuse to start unless `CI` is set. Do that only in a virtual machine you do not love, or let GitHub do it: all of this runs on every push, on macOS, Ubuntu, Windows Server 2025 and Windows 11, with Node 20 and the current LTS. The pictures are attached to each run. What those machines cannot show is a Windows that asks before something runs as administrator, because on them everything does. If your change is about that, please try it on your own.

Two need something that you may not have. `FIINDZ_TEST_CLAUDE=1 node --test test/frame/fence.test.mjs` takes the real Claude Code into the frame of somebody else and makes it want your keys, your notes and a call home. It costs nothing, because a stand-in gives the orders. With `FIINDZ_TEST_LINK=1` as well, the home folder is a link, as it often is at a company. `FIINDZ_TEST_WORKER=1 node --test test/frame/server.test.mjs` asks the Worker what the server is asked, and needs `wrangler`. GitHub runs both, the first one inside WSL too.

In all of these Ada and Ben share one computer. A branch called `release/…` also gives each of them their own, with different systems, and puts the server on a third, over the internet: `test/frame/apart.mjs`. `node test/frame/apart.mjs here` tries the same on yours.

Please add a test for what you fix. The best ones read like the bug report.

## Style

- Say things once and plainly, in the code, in the docs and on the screen. If something cannot be done, one clear sentence that says so is a feature.
- Comments say why. The code already says what.
- Nothing is sent anywhere unless the person has turned it on and has seen what it is.
- Sample data is made up. Please check your screenshots for real projects, tokens and that one embarrassing folder name.

By sending a pull request you agree that your change may be published as part of fiindz.
