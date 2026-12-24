import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, expect, test } from 'vitest'
import { CodeEditor } from './CodeEditor'

afterEach(cleanup)

function open(code: string) {
  function Editor() {
    const [value, setValue] = useState(code)
    return <CodeEditor value={value} onChange={setValue} lang="python" />
  }
  render(<Editor />)
  return screen.getByRole<HTMLTextAreaElement>('textbox')
}

async function shiftTab(editor: HTMLTextAreaElement, start: number, end = start) {
  editor.setSelectionRange(start, end)
  fireEvent.keyDown(editor, { key: 'Tab', shiftKey: true })
  await new Promise(requestAnimationFrame)
  return [editor.selectionStart, editor.selectionEnd]
}

test('Shift+Tab with nothing selected steps out one level and keeps the caret in place', async () => {
  const blank = 'if x:\n        '
  const editor = open(blank)
  expect(await shiftTab(editor, blank.length)).toEqual([blank.length - 2, blank.length - 2])
  expect(editor.value).toBe('if x:\n      ')
})

test('Shift+Tab on a line that has code does not select it', async () => {
  const line = '    total = 1'
  const editor = open(line)
  expect(await shiftTab(editor, line.length)).toEqual([line.length - 2, line.length - 2])
  expect(await shiftTab(editor, 1)).toEqual([0, 0])
})

test('Shift+Tab over several lines keeps them selected', async () => {
  const editor = open('  a\n  b')
  expect(await shiftTab(editor, 1, 6)).toEqual([0, 3])
  await waitFor(() => expect(editor.value).toBe('a\nb'))
})
