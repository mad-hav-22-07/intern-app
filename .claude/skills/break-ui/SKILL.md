---
name: break-ui
description: Try to break one page or component of this site with realistic worst cases (long names, empty lists, 200 or more rows, slow and failing requests, double clicks), then report what broke before fixing anything. Use when asked to break, stress-test or find edge cases in a page, or to check it with long names or empty lists. Not for restyling, code review or security checks.
---

# Breaking UI

Take a page that looks right with everyday data, find the realistic worst case for everything it shows, and report what broke.

Two ways to fail:

1. **Nonsense data.** `"aaaaaaaaaaaa"` and 5,000-character names prove nothing. Use what a real student could type, or the longest value the server accepts.
2. **Stopping at long text.** The breaks that ship are the missing branch that leaves a stray "·", the count of exactly 1, the empty list, the second click.

## Rules

1. **Change the data, not the component.** Editing markup to cause a break tests your edit.
2. **Test data never gets committed or shipped.** It lives in the local database under `.data/` (ignored by Git) or in intercepted requests in the browser. No fixtures, toggles or `?data=` switches in `src/`, no edits to `src/data/` or `api/data/`, no seed script in the repo, and never against the live site.
3. **Report before fixing.** Some breaks are design decisions.

## 1. Map the page

List every value it shows: source, limit, and whether it can be missing. Include counts, times, badges and the length of each list. Limits are in `shared/contracts/`; columns are in `api/src/db/schema.ts`. If you find no limit, that is a finding.

## 2. Load the worst case

Pick values from [CATALOG.md](CATALOG.md) for each field. Spread them over the first few rows.

Stop `npm run dev` and copy `.data/postgres` to `.data/postgres-before` so it can be put back. Then, by where the page gets its data:

- **The API** (`src/lib/api.ts`): start `npm run dev` and send requests as several students. Any roll number works as a token (`api/src/auth.ts`; use a made-up department such as `zz`) and creates that student on first use; `docs/API.md` lists the routes. If the API refuses a value, it can't reach the page, so drop it. The limit is 240 requests a minute per student (100 an hour for people search), so split big lists.

  ```bash
  curl -X PATCH http://127.0.0.1:8787/api/me/profile \
    -H 'Authorization: Bearer dev.zz23b001' -H 'Content-Type: application/json' \
    -d '{"name":"Venkata Satya Sai Krishna Subrahmanyam Chaganti"}'
  ```

- **Rows no route can make** (old dates, high scores): a throwaway `.mts` script outside the repo that uses `openLocalDb('.data/postgres')` from `api/src/db/client.ts`, run from the repo root with `node_modules/.bin/tsx --tsconfig api/tsconfig.json`. Keep `npm run dev` stopped while it runs: two processes on one database silently lose rows.
- **`src/data/` and `api/data/`**: the site's own content, so don't pad it. Open its longest and shortest entries, and search for something that matches nothing.
- **Browser storage** (`ipd.` keys): type the values in through the page's own forms.

For slow, failing or very long responses, run this in the page, then reach the page under test through the sidebar. A reload removes it.

```js
window.realFetch ??= window.fetch
window.fetch = async (url, init) => {
  if (!String(url).startsWith('/api/forum/posts')) return window.realFetch(url, init)
  await new Promise((done) => setTimeout(done, 20_000))
  return Response.json({ error: { code: 'server_error', message: 'Test failure.' } }, { status: 500 })
}
```

Variations: return `window.realFetch(url, init)` after the wait for slow only; `throw new TypeError()` for offline; `Response.json(rows)` for a long list, shaped like the contract; check `init.method` to fail only saves; set `init.headers.authorization = 'Bearer dev.zz23b001'` to load data as another student.

## 3. Break it

- **Widths:** 360 px and, on its side, 740 by 360 (a phone, with touch on), 768, 1024 (a 1280 laptop zoomed to 125%), 1280
  and 1920 px.
- **List length:** none, no search results, one, and 200 or more.
- **Slow:** 20 seconds. The live database can take 30 to wake, so the loading state must hold and not give up.
- **Failing:** a 500 and offline, on load and on save. The page says what happened, retry works, and typed text survives.
- **Double click:** every button that saves, and Enter twice in forms, with a 3 second delay. Expect one request and one new row. Two identical GETs on page load are React's development mode, not a bug.
- **Two students:** the owner and someone else; both sides of a request.

Look in a browser if you can. Otherwise work from the code and mark those findings "not seen".

| What you see | Usual cause | Fix |
| --- | --- | --- |
| Avatar or icon squashed | Flex child shrinking | `shrink-0` |
| Text runs out of its box or pushes a button off the row | Text column won't shrink below its content | `min-w-0` on the text, `shrink-0` on the button |
| Link or file name runs past the edge | No spaces to break at | `wrap-anywhere`, not `break-all` |
| Badge on two lines | `Badge` can wrap | `whitespace-nowrap shrink-0` |
| Half a character in the initials | `word[0]` | `Array.from(word)[0]`, skipping empty words |
| Stray "·" or blank line | Separator shown for a missing field | Leave both out; never fill in a 0 or a guess |
| "1 posts" | Fixed plural | `n === 1 ? 'post' : 'posts'` |
| `12840`, `NaN`, `undefined` | Raw number | `toLocaleString('en-IN')`, and handle missing |
| Numbers jitter or don't line up | Proportional digits | `tabular-nums` |
| Page jumps when data arrives | `Skeleton` smaller than the row | Match the sizes |
| Error and "Nothing here yet" together | Error and empty checked separately | Show one state at a time |
| Two rows after a double click | Button live while saving | Disable it, and have the server refuse the copy |
| Row 101 can't be reached | Route caps the list | Load more, or say how many are shown |

For long text, choose per field. **Wrap** what identifies something, such as names and titles. **Truncate** secondary text, if the full value can be read somewhere without hovering. **Clamp** previews with `line-clamp-2`. **Never cut** numbers, dates or roll numbers.

## 4. Report and stop

**What broke**, worst first. Broken: unreadable, unreachable, lost or wrong. Ugly: readable but visibly off. Fragile: one realistic step from breaking.

| # | Severity | Where | Worst case | What happens | Fix, with `file:line` |
| --- | --- | --- | --- | --- | --- |

**Decisions for you:** breaks with more than one right answer, one line each, with your recommendation.

**What held up:** the cases it already handles.

End with: "Say `fix all` or `fix 1, 3` and I'll apply them."

## 5. Fix when asked

Apply the chosen fixes, then run every state again, everyday data included. When the student is finished, stop `npm run dev`, put `.data/postgres-before` back, and check that `git status` shows only the fixes.

Adapted from https://github.com/emilkowalski/skills at 82d613b, MIT.
