import { cleanup, render } from '@testing-library/react'
import { afterEach, expect, test } from 'vitest'
import { ReplyText } from './ReplyText'

afterEach(cleanup)
const html = (text: string) => render(<ReplyText text={text} />).container.innerHTML.replace(/ class="[^"]*"/g, '')

test('paragraphs, both kinds of list, bold and code', () => {
  expect(html('First line\nsame paragraph.\n\nSecond, with **bold** and `code`.\n\n- one\n- two\n\n1. a\n2. b')).toBe(
    '<div><p>First line same paragraph.</p><p>Second, with <strong>bold</strong> and <code>code</code>.</p>' +
      '<ul><li>one</li><li>two</li></ul><ol><li>a</li><li>b</li></ol></div>',
  )
})

test('a list with empty lines between its items stays one list', () => {
  expect(html('1. a\n\n2. b')).toBe('<div><ol><li>a</li><li>b</li></ol></div>')
})

test('markup is shown as text, and a link keeps only its words', () => {
  expect(html('<img src=x onerror=alert(1)> [Optiver](javascript:alert(1)) https://example.com')).toBe(
    '<div><p>&lt;img src=x onerror=alert(1)&gt; Optiver) https://example.com</p></div>',
  )
  expect(html('## Rounds')).toBe('<div><p>Rounds</p></div>')
})

test('a bold part still being written shows no stars', () => {
  expect(html('Compare **Opti')).toBe('<div><p>Compare Opti</p></div>')
  expect(html('**Optiver** and **Jane')).toBe('<div><p><strong>Optiver</strong> and Jane</p></div>')
})
