# Writing problems and questions

The first part is about coding problems, which students solve in the editor. After it come practice cases,
then the multiple-choice questions in mock papers.

## The one rule

**Write it yourself. Never copy one.**

LeetCode, Codeforces and HackerRank own the text of their problems, and test sites own their questions.
We link to them from the `src/data/bank*.ts` files, and we never reproduce them.

A coding problem here can be modelled on a well-known one, with the same idea and difficulty, but the
wording, names, examples and story are new. "Two Sum" became "Pair Sum". It names the original in
`origin`, so a student can read its editorial afterwards.

## Where a coding problem goes

| What | Where |
| --- | --- |
| The problem | `src/data/problems/<group>.ts`, in the `<GROUP>_PROBLEMS` array |
| A new group | Also add its array to `ALL_PROBLEMS` in `src/data/problems/index.ts` |
| Its reference solutions | `scripts/solutions/<group>.ts`, under the problem's id |
| A new group's solutions | Also add them to `scripts/solutions/index.ts` |
| Counted on the leaderboard | `shared/problemIds.ts`: add the id, in alphabetical order |

Nothing in `src/` imports `scripts/`, so the solutions never reach the site.

The Practice page lists a problem under its first topic, and `npm test` fails if `TOPICS` in
`src/lib/practiceTopics.ts` has no heading for it. `roles` decides whether SDE and quant students see it there.

## The shape

```ts
import type { CodingProblem } from '../problemTypes'

const pairSum: CodingProblem = {
  id: 'cp-pair-sum',              // starts with cp-, used once, never changed
  title: 'Pair Sum',
  difficulty: 'Easy',             // 'Easy' | 'Medium' | 'Hard'
  topics: ['Array', 'Hash map'],
  roles: ['sde', 'quant'],

  // One string per paragraph. `code`, *emphasis* and **strong** work, and nothing else does.
  // Say what to return, what to return when there is no answer, and why the slow way is too slow.
  statement: ['...'],
  constraints: ['1 <= nums.length <= 200000'],

  signature: {
    name: 'twoSum',               // lowerCamelCase, the method the judge calls
    params: [
      { name: 'nums', type: 'int[]' },
      { name: 'target', type: 'int' },
    ],
    returns: 'int[]',
  },

  // `args` in the same order as `params`.
  cases: [
    { args: [[2, 7, 11, 15], 9], expected: [0, 1], note: 'Shown under the example.' },
    { args: [[1, 2, 3, 9], 6], expected: [] },
    { args: [[-1, -2, -3, -4, -5], -9], expected: [3, 4], hidden: true },
  ],

  starter: { python: '...', cpp: '...', java: '...', javascript: '...' },
  origin: { source: 'LeetCode', title: 'Two Sum', url: 'https://leetcode.com/problems/two-sum/' },
  hints: ['The nudge.', 'The one that gives it away.'],
}
```

The id is what a student's tick is saved under, and the `cp-` at the start is how the site knows it is a
solved problem. Changing an id clears that tick for everyone.

### Types

`int`, `double`, `boolean`, `string`, `int[]`, `string[]` and `int[][]`. There are no linked lists or
trees. A new type means changing `CType` and `encodeValue` in `src/lib/harness.ts` and all eight language
files in `src/lib/drivers/`. Reshape the problem instead if you can.

### Cases

- At least 2 visible and at least 3 hidden. Eight in total is usual.
- The visible ones explain the problem.
- The hidden ones are where bugs live: the smallest legal input, an empty answer, duplicates, negatives,
  all values equal, and the case that breaks the obvious but wrong greedy.
- Only one answer may be right. If two could be, tighten the statement ("return the smallest", "in
  increasing order") until only one is.

### Starters

Write them for Python, C++, Java and JavaScript. Go, Rust, TypeScript and C# get theirs from the
signature. Each one must compile, run, and return a wrong answer:

```python
class Solution:
    def twoSum(self, nums: List[int], target: int) -> List[int]:
        # your code here
        return []
```

```cpp
class Solution {
public:
    vector<int> twoSum(vector<int>& nums, int target) {
        // your code here
        return {};
    }
};
```

```java
class Solution {
    public int[] twoSum(int[] nums, int target) {
        // your code here
        return new int[0];
    }
}
```

```js
var twoSum = function (nums, target) {
  // your code here
  return []
}
```

- **Python:** students get Python 3.14 with its own library, and no packages such as numpy. `List`, `Optional`,
  `Dict`, `Set` and `Tuple` are imported for you. Each case gets a new `Solution()`, so nothing stored on `self` carries over to the next one. In C++ and Java it does.
- **C++:** the includes and `using namespace std;` are added for you. Array parameters are
  `vector<int>&`, without `const`, so a student may sort in place.
- **Java:** write `class Solution`, not `public class Solution`. `java.util.*` and `java.io.*` are
  imported for you.
- **JavaScript:** use a top-level `var name = function (...)`, because the judge calls it by name.

### Reference solutions

Write a correct one in the same four languages. Four separate solutions agreeing is what proves your
expected answers are right.

## Check it

```bash
npm run verify:problems -- --local          # JavaScript and Python only, no network
npm run verify:problems -- pair-sum         # problems whose id or title contains this
npm run verify:problems -- --file two-pointers   # one file, even before it is in the index
npm run verify:problems                     # everything, C++ and Java on the public judge
```

It checks that every starter runs, that no starter passes, that every solution passes, and that all four
languages print the same answer for every case.

**A problem isn't finished until all four languages pass.** A student can't debug a wrong expected answer,
and will think the mistake is theirs.

SQL problems are in `src/data/sql.ts`, with solutions in `scripts/solutions/sql.ts`. `npm test` runs them in the
same SQLite that students get. Each has a second, hidden set of rows whose right answer is different, so a query that
types in the visible answer fails. Pick hidden rows that also catch the likely mistakes, and add those queries to
`src/lib/sqlJudge.test.ts`.

A new language is one file in `src/lib/drivers/` and one entry in `index.ts` there. Check it with
`npm run verify:driver -- <lang>` first. The top of `scripts/verify-driver.mts` says what the file must
export. TypeScript is not checked there: it runs in the browser, so `npm test` runs its solutions.

## Practice cases

To add one, put a line in `CASES` in `src/data/cases/index.ts`, and its text under the same id in
`guesstimates.ts`, `business.ts` or `product.ts` beside it.

- The id starts with `pc-` and never changes. Don't add it to `shared/problemIds.ts`: nobody checks a case,
  so it must not count as a solved problem.
- Invent the company and the numbers. Everything the solution uses is in the prompt, in a table, or stated as
  an assumption.
- In `tables`, the first cell of a row is its label. Give `head` when there is more than one column of
  numbers. A table where every value is a short number is lined up on the right.
- Three or four follow-up questions, in the order an interviewer would ask them.
- One step of the solution per line, with the sum written out: `10,000 × 40% × 1.5 = 6,000 cups`.
- Have someone else solve it from the prompt alone before you add it. `npm test` checks that every case has
  its text, not that the sums are right.

## Mock paper questions

They are JSON files in `api/data/questions/`, one per subject:

```json
{
  "id": "cs-081",
  "topic": "Heaps",
  "difficulty": "easy",
  "text": "How long does it take to build a heap from n items?",
  "options": ["O(n)", "O(n log n)", "O(log n)", "O(n²)"],
  "answer": 0,
  "explain": "Sifting down from the middle costs O(n) in total."
}
```

- `answer` is the position of the right option, counting from 0. Exactly four options, all different.
- `difficulty` is `easy`, `medium` or `hard`, in small letters. `code` is optional, for a snippet.
- The options are shuffled for every student, so never write "all of the above" or "option B".
- `explain` says why the answer is right, so a student who got it wrong learns something.
- The id is used once across all the files.

`npm test` reads every file. If a question breaks a rule, it names the file and the question's position in
it, counting from 0. It can't tell whether the answer is right, so work each one out yourself before you
add it.

Which subjects a paper uses, and how many questions from each, is in `api/src/modules/exams/papers.ts`. A
paper whose subject has too few questions disappears from the site.
