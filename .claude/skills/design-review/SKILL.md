---
name: design-review
description: Have the designer agent review Hue & Value and the color reader in a real browser for ease of use, looks, and support for people with low vision or color blindness. Use when the user asks for a design review, a UI or UX review, or an accessibility review of the apps. Arguments name the scope: "app", "reader", a screen such as "mixes", "branch" for the current branch's changes, or nothing for both apps.
---

# Design review

Arguments: the scope. Empty means both apps, every screen. `branch` means the screens the
current branch changes (`git diff --name-only main...HEAD`). Anything else names an app or a
screen.

1. **Set up.** Make an output folder in the session's scratchpad, such as
   `<scratchpad>/design-review-<date>`. From `app/`: `npm run build`, then start
   `node tests/worker-like-server.mjs 4174` in the background. From `reader/`: `npm run build`,
   then start `npx vite preview --port 4191 --strictPort` in the background. Skip whichever app
   is out of scope. Make sure `reader/node_modules` exists (the capture helper uses its
   Playwright).
2. **Review.** Start one `designer` agent (Agent tool, `subagent_type: "designer"`) with:
   the scope; the addresses (`http://127.0.0.1:4174/` for Hue & Value,
   `http://localhost:4191/` for the reader); the output folder; for `branch`, the changed files
   and a summary of the change. Ask for the report format in its instructions.
3. **Tidy up.** Stop the two servers you started, by their process ids.
4. **Report.** Give the user the designer's findings table and "Working well" list as written.
   Send the screenshots behind the high findings with SendUserFile, a few at most, combined side
   by side where that helps (`magick a.png b.png +append out.png`). Then ask which findings to
   fix. Do not start fixing until the user says which, and then follow the usual workflow:
   branch, build, screenshots, board, report, ask before committing.

To check a live site instead of a local build, pass its address to the designer in place of the
local one and skip the build and servers.
