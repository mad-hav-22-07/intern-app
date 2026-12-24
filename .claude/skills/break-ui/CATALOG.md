# Worst-case values

Use the rows that fit the page. The names are invented; never use a real student's. Links use `example.com`.

## Names

| Value | Breaks |
| --- | --- |
| `Venkata Satya Sai Krishna Subrahmanyam Chaganti` | Wraps, or pushes the rest of the row away |
| 80 characters, the limit in `shared/contracts/me.ts` | Truncation with no way to read the rest |
| `Om` | Two letters, the minimum; the name column looks empty |
| `ZZ23B001` | A new account's name is its roll number, so rows show it twice |
| `Karthik S` | A single-letter surname; initials and sorting |
| `ananya` | Initials should still be capitals |
| `Mary D'Souza-Fernandes` | Apostrophe and hyphen; search, line breaks |
| `Sam   Lee` | Repeated spaces; empty words in the initials |
| `தமிழ்ச்செல்வி` | Tall script, clipped by tight line height |
| A name that starts with an emoji | `name[0]` returns half a character |
| Two students called `Aditya Kumar` | Only the roll number tells them apart |

## Posts, comments and titles

| Value | Breaks |
| --- | --- |
| A title at the limit, and one of 5 characters | Card height, header rows |
| `https://example.com/careers/2027/summer-internship/software-engineering/apply?source=campus` as a title | Nothing to break at, so it overflows |
| `Resume_Final_v12_updated_FINAL (2).pdf` | Cutting the end hides the part that differs |
| A pasted interview experience of 8,000 characters | Clamps, text box growth |
| One very long line of code | Sideways scroll on the whole page |
| `<b>bold</b>`, `&amp;`, `**bold**` | Must appear exactly as typed, unless the page formats it on purpose |
| Blank lines between paragraphs | Dropped, or doubled row height |
| Replies ten levels deep | Indent squeezes the text to a sliver |
| `100%`, `C++`, `dp[i][j]`, `'` in a search box | Search errors or wrong matches |

## Numbers

| Value | Breaks |
| --- | --- |
| `0` and `1` | Empty bars, dividing by zero, plurals |
| `12840` | Needs a separator; badge width |
| `-12` | A negative score |
| More done than the goal, such as 7 of 3 | Progress bars past the end |
| `99` changing to `100` | Width jump |
| Missing | `undefined`, `NaN`, or a made-up 0 |

## Lists

| Value | Breaks |
| --- | --- |
| Exactly one page, and one more | Off-by-one, an empty second page |
| 200 or more | Slow scrolling, rows past the server's cap |
| One item ten times the size of the rest | Grid rows stretch to match it |
| Every status or badge at once | Uneven widths, misaligned rows |
| Some optional fields filled and others not | Misaligned rows |

## Time

| Value | Breaks |
| --- | --- |
| Now, 6 days ago, 8 days ago, last year | The switch from "6d ago" to a date, and when the year appears |
| A deadline that has just passed | "in -1 days", or a closed listing still open |
| `2026-12-31T18:45:00Z` | Already 1 January in India; days and streaks use Indian time |

## People and accounts

| Value | Breaks |
| --- | --- |
| New account with no branch, year, CGPA or target roles | Stray separators, blank cards |
| Your own row in a list | Actions that make no sense on yourself |
| An anonymous post, seen by its author and by someone else | "You, anonymously", edit menu, name shown |
| A company logo that fails to load | Broken image instead of initials |
