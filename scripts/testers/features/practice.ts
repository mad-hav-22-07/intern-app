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
    await check('A SQL problem opens with its tables and editor, and says that SQL can’t run (the service is out of reach here)', async () => {
      await asha.go('/practice?type=sql')
      await main.getByRole('link', { name: 'Shortlisted Companies', exact: true }).click()
      await shows(main, 'Expected output')
      await page.getByLabel('SQL query').waitFor()
      await shows(main, 'SQL can’t run right now')
    })
  },
}
