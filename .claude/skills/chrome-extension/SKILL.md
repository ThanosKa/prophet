---
name: chrome-extension
description: How Prophet's Chrome extension (apps/sidepanel) is wired, covering the manifest, messages, sign-in, page tools and releases. Use when changing the manifest, background or content script, extension messages, or an agent tool that touches the page.
---

# Prophet's extension

Manifest V3, built with Vite and `@crxjs/vite-plugin` from `apps/sidepanel`.

## Where things are

| What                                | File                                                                     |
| ----------------------------------- | ------------------------------------------------------------------------ |
| Manifest (typed, not JSON)          | `apps/sidepanel/manifest.ts`                                             |
| Background, content script          | `apps/sidepanel/src/background.ts`, `apps/sidepanel/src/content.ts`      |
| Message types and senders           | `apps/sidepanel/src/lib/extension-messages.ts`                           |
| API URL and dev flags               | `apps/sidepanel/src/lib/config.ts`                                       |
| Agent loop and page tools           | `apps/sidepanel/src/lib/agent/`                                          |
| Tool names, descriptions and inputs | `apps/shared/schemas/tool-catalogue.ts`                                  |
| Sign-in between site and extension  | `.claude/docs/chrome-extension-auth.md` (read it before touching auth)   |

## Rules

- **Messages**: add a member to the `ExtensionMessage` union and send it with `sendToExtension` or `sendToTab`, so the sender, the receiver and the response type stay in step. Receivers parse with `parseExtensionMessage`; a message is untrusted input.
- **Anthropic**: the extension never calls Anthropic and never holds `ANTHROPIC_API_KEY`. It calls the API at `VITE_API_URL`, which is where auth and credits are enforced.
- **Sign-in**: Clerk owns the session. Don't store a token under a key of our own.
- **Tools** call `chrome.*` and the CDP commander directly (`docs/adr/`, ADR-0004). A new tool needs its entry in the catalogue and its implementation in the extension.
- **Old builds stay installed** after a deploy (ADR-0002), so an API or tool change has to keep working for the released version.
- **Permissions**: a new permission or host in the manifest can show every user a prompt and slow the store review. Say so in the PR.

## Release

Bump the version in `manifest.ts` and `apps/sidepanel/package.json`, and add the notes to `apps/sidepanel/RELEASE_NOTES.md`.
