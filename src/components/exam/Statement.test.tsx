import { render } from '@testing-library/react'
import { expect, test } from 'vitest'
import { Inline } from './Statement'

const html = (text: string) => render(<Inline text={text} />).container.innerHTML.replace(/ class="[^"]*"/g, '')

test('renders code, emphasis and strong', () => {
  expect(html('Use `HAVING` on the *grouped* count, **not** `WHERE`.')).toBe(
    'Use <code>HAVING</code> on the <em>grouped</em> count, <strong>not</strong> <code>WHERE</code>.',
  )
})

test('leaves stars in code and arithmetic alone', () => {
  expect(html('`COUNT(*)` is 2 * n * m')).toBe('<code>COUNT(*)</code> is 2 * n * m')
})

test('shows markup typed into a statement as text', () => {
  expect(html('<b>x</b>')).toBe('&lt;b&gt;x&lt;/b&gt;')
})
