import { SOLUTIONS } from '../../solutions'
import { fitsEverySize } from '../fits'
import { lacks, same, shows } from '../check'
import { PHONE, type Feature } from '../visit'

const RIGHT = SOLUTIONS['cp-pair-sum'].python!
const WRONG = `class Solution:
    def twoSum(self, nums, target):
        return [0, 1]`
const ENDLESS = `class Solution:
    def twoSum(self, nums, target):
        while True:
            pass`
const BROKEN = `class Solution:
    def twoSum(self, nums, target):
        return [nums[99], 0]`

/** Ways out of the page. The code prints those it finds, by name and through what JavaScript evaluates. */
const WAYS_OUT = 'fetch XMLHttpRequest WebSocket EventSource WebTransport Worker SharedWorker importScripts indexedDB caches cookieStore BroadcastChannel navigator location postMessage addEventListener'
const REACHES_OUT = `import js
from pyodide.code import run_js
names = '${WAYS_OUT}'.split()
print('found:', [n for n in names if hasattr(js, n) or run_js('typeof ' + n) != 'undefined'])
${RIGHT}`

export const python: Feature = {
  name: 'Python in the browser',
  async run({ check, open }) {
    const asha = await open('asha')
    const { page } = asha
    const main = page.getByRole('main')
    const language = page.getByLabel('Language')
    const editor = page.getByLabel(/^Code editor/)
    const press = (name: string) => page.getByRole('button', { name, exact: true }).click()
    const submit = async (code: string) => {
      await editor.fill(code)
      await press('Submit')
    }

    await check('Asha picks Python, and nothing is downloaded until she runs something. A broken download says so', async () => {
      const asked: string[] = []
      page.on('request', (request) => /pyodide|python_stdlib/.test(request.url()) && asked.push(request.url()))
      await asha.go('/practice/cp-pair-sum')
      await language.selectOption('Python 3')
      await editor.fill(RIGHT)
      await page.waitForLoadState('networkidle')
      same(asked, [], 'files of Python:')
      await page.route('**/assets/python_stdlib-*', (route) => route.fulfill({ status: 429, body: '' }), { times: 1 })
      await press('Run')
      await shows(main, 'Python didn’t finish downloading. Press Run to try again.')
    })
    await check('The next Run shows how much has arrived, then the result', async () => {
      let arrive = () => {}
      const held = new Promise<void>((done) => (arrive = done))
      await page.route('**/assets/python_stdlib-*', async (route) => (await held, route.fallback()), { times: 1 })
      await press('Run')
      await shows(main, /Downloading Python \d+% of 5\.4 MB/)
      arrive()
      await shows(main, 'All examples passed')
    })
    await check('The right answer passes every case, and a wrong one fails', async () => {
      await submit(RIGHT)
      await shows(main, /Accepted (\d+) of \1 cases passed/)
      await submit(WRONG)
      await shows(main, 'Wrong answer')
      await submit(BROKEN)
      await shows(main, 'IndexError: list index out of range (line 3)')
    })
    await check('A huge answer or a huge line of printing doesn’t freeze the page', async () => {
      await submit('class Solution:\n    def twoSum(self, nums, target):\n        print("b" * 50_000_000)\n        return list(range(1_000_000))')
      await shows(main, 'Wrong answer')
      await page.getByRole('tab', { name: 'Test cases' }).click()
      await shows(main, 'Edit a value to run your own input.')
    })
    await check('A loop that never ends is stopped, the page still answers meanwhile, and the next run works', async () => {
      await submit(ENDLESS)
      await shows(main, 'Running your code.')
      await page.getByRole('tab', { name: 'Test cases' }).click()
      await shows(main, 'Edit a value to run your own input.')
      await page.getByRole('tab', { name: 'Result' }).click()
      await main.getByText('Your solution did not finish this case in time.').waitFor({ timeout: 20_000 })
      await submit(RIGHT)
      await shows(main, 'Accepted')
    })
    await check('Her code finds no way to the network, storage or the page', async () => {
      await submit(REACHES_OUT)
      await shows(main, 'found: []')
      await shows(main, 'Accepted')
    })
    await check('On a phone the wait and the result fit', async () => {
      const { page: phone, go } = await open('chitra', PHONE)
      const below = phone.getByRole('main')
      await go('/practice/cp-pair-sum')
      await phone.getByRole('tab', { name: 'Your code' }).tap()
      await phone.getByLabel('Language').selectOption('Python 3')
      await phone.getByLabel(/^Code editor/).fill(RIGHT)
      let arrive = () => {}
      const held = new Promise<void>((done) => (arrive = done))
      await phone.route('**/assets/python_stdlib-*', async (route) => (await held, route.fallback()), { times: 1 })
      await phone.getByRole('button', { name: 'Submit', exact: true }).tap()
      await shows(below, 'Downloading Python')
      await fitsEverySize(phone, 'the wait')
      arrive()
      await shows(below, 'Accepted')
      await lacks(below, 'Downloading Python')
    })
  },
}
