import { useState } from 'react'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { Tabs } from './Tabs'

const animate = vi.fn()

beforeEach(() => {
  vi.mocked(window.matchMedia).mockReturnValue(Object.assign(new EventTarget(), { matches: false }) as MediaQueryList)
  // jsdom lays nothing out. Every tab is 80 wide, one after the other.
  Element.prototype.getBoundingClientRect = function () {
    const tab = this.closest('[role=tab]')!
    return new DOMRect([...tab.parentElement!.children].indexOf(tab) * 80, 0, 80, 30)
  }
  Element.prototype.getAnimations = () => []
  Element.prototype.animate = animate
})
afterEach(() => {
  cleanup()
  animate.mockReset()
})

function Example() {
  const [value, setValue] = useState('a')
  const [count, setCount] = useState(0)
  return (
    <>
      <Tabs value={value} onChange={setValue} items={['a', 'b', 'c'].map((value) => ({ value, label: value.toUpperCase(), count }))} />
      <button onClick={() => setCount(count + 1)}>One more</button>
    </>
  )
}
const press = (name: RegExp) => fireEvent.click(screen.getByRole('tab', { name }))

test('the mark slides over from the tab before, and only when another tab is chosen', () => {
  render(<Example />)
  fireEvent.click(screen.getByText('One more'))
  expect(animate).not.toHaveBeenCalled()

  press(/C/)
  expect(animate).toHaveBeenCalledTimes(1)
  expect(animate.mock.calls[0][0].transform[0]).toContain('translate(-160px, 0px)')
  expect(screen.getByRole('tab', { selected: true }).textContent).toContain('C')
})

test('nothing slides for a student who asked for less motion', () => {
  vi.mocked(window.matchMedia).mockReturnValue(Object.assign(new EventTarget(), { matches: true }) as MediaQueryList)
  render(<Example />)
  press(/B/)
  expect(animate).not.toHaveBeenCalled()
  expect(screen.getByRole('tab', { selected: true }).textContent).toContain('B')
})

test('nothing slides beside a running clock or a code editor', () => {
  const { rerender } = render(<><p role="timer">29:59</p><Example /></>)
  press(/B/)
  rerender(<><textarea className="code-input" /><Example /></>)
  press(/C/)
  expect(animate).not.toHaveBeenCalled()
})
