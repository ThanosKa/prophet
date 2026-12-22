# Sidepanel release notes

The extension version lives in `manifest.ts`. Newest release first.

## 1.0.12

- When a click or a fill can't find its element on the page, the agent is told that nothing was done. It used to be told the action worked.
- The agent is told when a page may still be loading after a timeout, when a search of the snapshot was cut to 20 results, and the real reason a wait failed.
- The model picker's Sonnet and Opus are now Claude Sonnet 5.6 and Claude Opus 5.6.
- The warning about repeating the same call now comes from the server, not the extension.

**Deploy order:** deploy the server (marketing app) before uploading this build to the Chrome Web Store.

## 1.0.11

Nothing records whether 1.0.10 was uploaded to the Chrome Web Store, so this release also carries its change.

- Snapshots are faster: about 2.5x on a large page, with the same text the agent saw before.
- The "stuck" warning tells the agent it is repeating itself only when the call and its result both repeat. It used to fire on the third snapshot even when the page had changed.
- `get_page_content` tells the agent when it shortened a page's text, and when a page had no text.

From 1.0.10:

- When a Run ends or another Run replaces it, the "working" overlay with its Stop button leaves the tab. It used to stay behind, and follow you across tabs, while nothing was running.

## 1.0.10

- When a Run ends or another Run replaces it, the "working" overlay with its Stop button leaves the tab. It used to stay behind, and follow you across tabs, while nothing was running.

## 1.0.9

1.0.8 may not have been uploaded to the Chrome Web Store (nothing records an upload), so this release also carries its changes.

- The agent no longer waits the full timeout when a page loads instantly: navigating, going back or forward, reloading, opening a new tab and the wait tools now notice a load that finishes right away.

From 1.0.8:

- Signing out reloads the side panel once. It used to reload repeatedly, for up to about a minute, until the web app refreshed its session cookie.

## 1.0.8

- Signing out reloads the side panel once. It used to reload repeatedly, for up to about a minute, until the web app refreshed its session cookie.

## 1.0.7

1.0.6 was never uploaded to the Chrome Web Store, so this release also carries its changes.

From 1.0.6:

- The agent runs up to 20 Turns before it pauses and waits for you to say "continue" (was 10). The pause message states the real Turn limit.
- Claude Haiku 5.5 is the default model; saved model choices are migrated.
- The balance in the account menu notes how much of it is Purchased credits that never expire.

Agent loop:

- The last Turn of a Run runs no tools, and Claude answers instead. Long Runs also pause at the Run budget before the prompt gets expensive. Both show a notice after the reply; send "continue" to keep going.
- Every continuation of a Run carries its `runId` from `session_created`. A Run that another side panel replaced stops with a notice instead of an error.
- A `pause_turn` no longer ends the Run: the extension resumes it.
- Tool inputs are checked against their schema before a tool runs; an invalid call is reported back to Claude instead of running.
- A request over 4 MB isn't sent; the Run stops with a "grew too large" notice instead of "That image is too large".

Size limits and display:

- Page snapshots are capped at 20,000 characters, with a hint for Claude to use `search_snapshot`; each element's name and value at 200 characters.
- An image too large to send (over about 1.5 MB), or not JPEG, PNG, GIF or WebP, is refused when you attach it, with a message.
- The context meter measures the chat against the model's real 1M-token window instead of 200K.
- After a reload, each reply shows the actions its Run took, with failed actions marked. Failed actions are also marked live.

**Deploy order:** deploy the server (marketing app) before uploading this build to the Chrome Web Store. This build sends `runId` and relies on the server's Run record, last-Turn rule and size limits; an older server rejects every request of a Run after its 11th Turn.
