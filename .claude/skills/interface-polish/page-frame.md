# The page frame and one role at a time

A student who has learned one page should be able to guess the next. Pages differ in what they list, not
in where things are.

## The frame

From top to bottom, always in this order. Leave out a row the page doesn't need; never move one.

| Row | Holds |
| --- | --- |
| Title | `PageHeader`: the same words as the sidebar, one line on what the page is for, at most one main action on the right |
| Views | `Tabs`, only when the page has two or more different lists |
| Filters | Search first, then selects, then a checkbox. The number of results sits at the right end |
| Content | Groups under topic headings |

- `Shell` sets the left edge and the width. A page adds no outer margin and never centres itself. Long text
  gets a `max-w-*`, but starts at the same left edge.
- Gaps between the rows come from the shared components. If one page needs a different gap, change the
  component or drop the idea.
- Tabs switch between lists and selects narrow one list. Don't draw a filter as a row of tabs on one page
  and as a select on the next.
- A side panel goes on the right and lines up with the top of the content, not with the title.
- A page about one thing starts with a link back to its list, then the same title row.
- Loading, empty and error states sit where the first row would be. The title and filters don't move.
- An address with nothing behind it shows `Missing` under the link back: what isn't there, and one button.
- Progress is always "3 of 21 done". The checkbox that hides what is done says "Not done yet", and the first option
  of a select is "Any type", "Any source" and so on.

## On a phone

The same rows in the same order, one below the other. The main action goes under the title, search gets a line of its own,
the topic index becomes a select, and a side panel goes after the content. A table becomes rows with the same facts.
Don't hide a fact because there is no room for it.

## Is it a table?

Use a table when students compare the same facts down a column, such as cutoffs or stipends. If each item
is a name and one fact, use rows. A bordered grey table on every page makes the site look like one long
spreadsheet.

Put a fact in a column only if it changes from row to row. "Quant" on every row of the Quant page is noise.

## One role at a time

- The role switcher in the sidebar decides what Prepare shows. No page has its own role filter, and no
  row under Prepare carries a role label.
- Inside a role, group items under topic headings in the order a student would study them. Never one long
  list sorted by name or difficulty.
- Something borrowed from another role comes last, under a heading that says so.
- When the role changes, stay on the same page and clear a topic filter the new role doesn't have.
- If a role has nothing on a page, say that and link to a page where it has something. Don't fill the gap
  with another role's items.

## Home

Three questions: what do I do today, where was I, what is due soon. Anything that answers none of them
belongs on its own page.

## Check it

Photograph every page as the same student at 360, 1280 and 1920 px and put them side by side. The title, the
filters and the first row should start at the same place on each. Then blur your eyes: you should still see
one main thing and the groups under it.

Sources, for ideas and not text: https://www.nngroup.com/articles/consistency-and-standards/ and the
layout and product pages of https://github.com/pbakaus/impeccable at 58fa66e.
