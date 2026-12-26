import { SOLUTIONS as TYPESCRIPT } from '../../solutions/drivers/typescript'
import { SQL_SOLUTIONS } from '../../solutions/sql'
import { same, shows } from '../check'
import type { Feature } from '../visit'

const WRONG = `var twoSum = function (nums, target) {
  return [0, 1]
}`
const RIGHT = `var twoSum = function (nums, target) {
  const seen = new Map()
  for (let i = 0; i < nums.length; i++) {
    if (seen.has(target - nums[i])) return [seen.get(target - nums[i]), i]
    seen.set(nums[i], i)
  }
  return []
}`

export const practice: Feature = {
  name: 'Practice',
  async run({ check, open }) {
    const asha = await open('asha')
    const { page } = asha
    const main = page.getByRole('main')
    const editor = page.getByLabel(/^Code editor/)
    const language = page.getByLabel('Language')
    const sql = page.getByLabel('SQL query')
    const submit = page.getByRole('button', { name: 'Submit', exact: true })

    await check('Asha finds Pair Sum by searching and opens it', async () => {
      await asha.go('/practice')
      await shows(main, 'Coding problems and SQL for SDE')
      await page.getByLabel('Search practice').fill('pair sum')
      await page.getByRole('link', { name: 'Pair Sum', exact: true }).click()
      await shows(page.getByRole('heading', { level: 1 }), 'Pair Sum')
    })
    await check('Her editor opens in JavaScript, and a wrong answer is marked wrong', async () => {
      same(await language.inputValue(), 'javascript', 'the language:')
      await editor.fill(WRONG)
      await submit.click()
      await shows(main, 'Wrong answer')
      same(await page.getByText('Solved', { exact: true }).count(), 0, 'times it says "Solved":')
    })
    await check('The right answer passes every case, hidden ones too', async () => {
      await editor.fill(RIGHT)
      await asha.save('/me/items', () => submit.click())
      await shows(main, /Accepted (\d+) of \1 cases passed/)
      await shows(page.getByRole('status'), 'Accepted. Counted toward today.')
    })
    await check('Her code is still there after a reload', async () => {
      await page.reload()
      await editor.waitFor()
      same(await editor.inputValue(), RIGHT, 'the code she wrote:')
    })
    await check('The list shows it as solved, and her streak goes from 4 to 5', async () => {
      await asha.go('/practice')
      await shows(main.getByRole('listitem').filter({ hasText: 'Pair Sum' }), 'Solved')
      await shows(page.getByLabel('Streak'), '5-day streak')
    })
    await check('Every other language opens with its starter code (not run here)', async () => {
      await asha.go('/practice/cp-pair-sum')
      const names = await language.getByRole('option').allInnerTexts()
      for (const name of names.filter((n) => n !== 'JavaScript')) {
        await language.selectOption(name)
        await shows(page.locator('pre').filter({ hasText: /twoSum/i }).first(), /your code here/)
      }
    })
    await check('As Quant she sees no cases or SQL, but both are still there for other roles', async () => {
      await asha.go('/practice?role=quant')
      await shows(main, 'Coding problems and guesstimates for Quant')
      same(await main.getByRole('heading', { level: 2, name: /^(SQL|Business cases)$/ }).count(), 0, 'headings for other roles:')
      await page.getByRole('navigation', { name: 'Topics' }).getByRole('link', { name: /^More cases/ }).click()
      await main.getByRole('link', { name: 'Close the loss-making centre?', exact: true }).waitFor()
    })
    await check('Every TypeScript solution we have passes every case', async () => {
      for (const [id, code] of Object.entries(TYPESCRIPT)) {
        await asha.go(`/practice/${id}`)
        await language.selectOption('TypeScript')
        await editor.fill(code)
        await submit.click()
        await shows(main, /Accepted (\d+) of \1 cases passed/)
      }
    })
    await check('In TypeScript, a syntax error says its line, and a loop that prints without end is stopped', async () => {
      await editor.fill('function countLandBlocks(field: number[][]): number {\n  return (1\n}')
      await submit.click()
      await shows(main, "Line 3: ')' expected.")
      await editor.fill('function countLandBlocks(field: number[][]): number {\n  while (true) console.log("again")\n}')
      await submit.click()
      await shows(main, 'Time limit exceeded')
    })
    await check('An answer of 200 million letters doesn’t freeze the page', async () => {
      await editor.fill('function countLandBlocks(field) {\n  return "a".repeat(200e6)\n}')
      await submit.click()
      await shows(main, 'Wrong answer')
      await page.getByRole('tab', { name: 'Test cases' }).click()
      await shows(main, 'Edit a value to run your own input.')
    })
    await check('Code can’t reach the network, what the browser keeps, or other tabs', async () => {
      const names = ['fetch', 'XMLHttpRequest', 'WebSocket', 'importScripts', 'Worker', 'indexedDB', 'caches', 'navigator', 'BroadcastChannel']
      await editor.fill(`function countLandBlocks(field) {
  throw new Error('There are ' + ${JSON.stringify(names)}.filter((name) => name in globalThis).length + ' left')
}`)
      await submit.click()
      await shows(main, 'There are 0 left')
    })
    await check('Every SQL solution is accepted on the visible and the hidden rows', async () => {
      await asha.go('/practice?type=sql')
      await main.getByRole('link', { name: 'Shortlisted Companies', exact: true }).click()
      await shows(main, 'Expected output')
      for (const [id, query] of Object.entries(SQL_SOLUTIONS)) {
        await asha.go(`/practice/sql/${id}`)
        await sql.fill(query)
        await submit.click()
        await shows(main, 'Hidden rows Matches')
      }
    })
    await check('A wrong query shows what it returned, a mistake shows SQLite’s message, and an endless one is stopped', async () => {
      const run = page.getByRole('button', { name: 'Run', exact: true })
      await sql.fill('SELECT name FROM students')
      await run.click()
      await shows(main, 'Your query returns 1 column. The answer has 3: name, branch, package_lpa.')
      await sql.fill('SELECT nam FROM students')
      await run.click()
      await shows(main, 'no such column: nam')
      await sql.fill('WITH RECURSIVE t(x) AS (SELECT 1 UNION ALL SELECT x + 1 FROM t) SELECT COUNT(*) FROM t')
      await run.click()
      await shows(main, 'Time limit exceeded')
    })
  },
}
