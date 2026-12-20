# The server for frames, on Cloudflare

This is `fiindz frame serve` as a Worker, for people who would rather not leave a computer on. It runs on a Cloudflare account of your own. There is no public one.

## Set it up

You need a Cloudflare account and [wrangler](https://developers.cloudflare.com/workers/wrangler/), logged in to it.

1. Say where it lives, in `wrangler.jsonc`. On a domain you have there:

   ```jsonc
   "routes": [{ "pattern": "frames.example.com", "custom_domain": true }],
   ```

   Or without one, `"workers_dev": true` instead of `false`.

2. Make the bucket, send the Worker, and give it a word for the first account:

   ```sh
   cd worker
   npx wrangler r2 bucket create fiindz-frames
   npx wrangler deploy
   node -p "crypto.randomBytes(16).toString('base64url')"
   npx wrangler secret put FIRST_INVITATION
   ```

   The line with `node` prints a word of 22 letters. Paste it when `secret put` asks.

3. Use the word. It works once:

   ```sh
   fiindz frame join 'https://frames.example.com/i#THE-WORD'
   ```

Everybody else comes with `fiindz frame invite`, one link for each person.

## What you can set

| Name | |
| --- | --- |
| `FIRST_INVITATION` | The word for the first account. It opens nothing once somebody is there, so `npx wrangler secret delete FIRST_INVITATION` is only for tidy people |
| `PEOPLE` | How many accounts there can be. 1000 in `wrangler.jsonc` |
| `LINKS` | `anyone`: also somebody without an account can put a frame behind a link. Without it only those who have one |
| `DEBUG` | Anything: errors go to the log. There is no other log |

The other limits are in [`lib/frame/server.mjs`](../lib/frame/server.mjs), at the top: 200 MB and 200 frames a person, and so on.

## What it knows

It holds locked boxes and never gets a key. It sees names, who invited whom, who shares with whom and writes to whom, when and how big, the names of the computers (macOS, Windows), when each was last used, and network addresses: a hash of them counts tries for a day, to slow down whoever guesses passphrases, and one of the last ten networks of each person stays, so that a guesser cannot lock them out. A hash of an address can be turned back by whoever has the disk, so take it as known. It does not see titles, texts, data or passphrases. Cloudflare sees what every host sees: which addresses connect, and when.

A person who leaves with `fiindz frame leave` takes everything along. What sits behind a link goes after 30 days.

## Before you open it to people you do not know

Then put a rate limit of Cloudflare in front. The Worker counts tries for each name and network, but a request that it refuses has still been a request. Nobody can come in without an invitation, and one who has an account can invite 20 people at a time.

## How it is made

The small things, such as accounts, letters and who may have what, are in Durable Objects, one for each person, invitation and link. Each does one thing after the other, so two at once cannot lose anything. The frames are bytes in the bucket. [`store.mjs`](store.mjs) is all that knows about Cloudflare: the server itself is the same file that `fiindz frame serve` runs.

```sh
FIINDZ_TEST_WORKER=1 node --test test/frame/server.test.mjs
```

runs the tests of the server against it, in `wrangler dev` on your computer, and GitHub does the same on every push. That is how far it has been tested. On Cloudflare itself nobody has run it yet, so if you are the first, please say how it went.
