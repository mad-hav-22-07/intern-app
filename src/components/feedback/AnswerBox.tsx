import { useEffect, useImperativeHandle, useLayoutEffect, useRef, type ComponentProps, type Ref } from 'react'
import { Textarea } from '@/components/ui/Field'
import { cn } from '@/lib/cn'
import { piecesOf, type Mark } from './marks'

export type AnswerBoxHandle = { focus: () => void; select: (mark: Mark) => void }

const FIRST_WORD = /^(?:[\p{L}\p{M}\p{N}]+|.)/su

/** Numbers on the same line of the answer stand side by side instead of on top of each other. */
function spread(copy: HTMLElement) {
  let line = NaN
  let taken = 0
  for (const number of [...copy.querySelectorAll<HTMLElement>('[data-problem]')].reverse()) {
    if (number.offsetTop !== line) taken = 0
    line = number.offsetTop
    number.style.left = `${-1 - taken++ * 0.75}rem`
  }
}

/**
 * The answer, with the words that the feedback is about marked, and the number of the problem beside them.
 * A textarea can't mark words, so an invisible copy of the text lies over it. Both must wrap alike.
 */
export function AnswerBox({
  value,
  marks,
  ref,
  ...rest
}: Omit<ComponentProps<'textarea'>, 'value' | 'ref'> & { value: string; marks: Mark[]; ref: Ref<AnswerBoxHandle> }) {
  const box = useRef<HTMLTextAreaElement>(null)
  const copy = useRef<HTMLDivElement>(null)
  const follow = () => {
    if (copy.current) copy.current.scrollTop = box.current!.scrollTop
  }
  useLayoutEffect(() => {
    follow()
    if (copy.current) spread(copy.current)
  })
  useEffect(() => {
    const wrapAgain = () => copy.current && spread(copy.current)
    window.addEventListener('resize', wrapAgain)
    return () => window.removeEventListener('resize', wrapAgain)
  }, [])

  useImperativeHandle(ref, () => ({
    focus: () => box.current!.focus(),
    select({ n, from, to }) {
      const { offsetTop = 0 } = copy.current?.querySelector<HTMLElement>(`[data-problem="${n}"]`) ?? {}
      box.current!.focus({ preventScroll: true })
      box.current!.setSelectionRange(from, to)
      box.current!.scrollTop = offsetTop - box.current!.clientHeight / 3
    },
  }))

  return (
    <div className="relative">
      <Textarea
        ref={box}
        value={value}
        onScroll={follow}
        className="block h-[clamp(14rem,100dvh-24.5rem,34rem)] resize-y [scrollbar-gutter:stable]"
        {...rest}
      />
      {marks.length > 0 && (
        <div
          ref={copy}
          aria-hidden
          className="pointer-events-none absolute inset-y-0 -left-10 right-0 overflow-hidden border border-transparent mix-blend-multiply [scrollbar-gutter:stable]"
        >
          <div className="relative ml-10 whitespace-pre-wrap break-words px-3.5 py-2 text-sm leading-relaxed text-transparent">
            {piecesOf(value, marks).map(({ text, marked, starts }, i) => {
              // The numbers stand after the first word: before it, they could stay on the line above.
              const word = starts.length ? FIRST_WORD.exec(text)![0] : ''
              return (
                <span key={i} className={cn(marked && 'box-decoration-clone rounded-xs bg-accent-soft')}>
                  {word}
                  {starts.map((n) => (
                    <span key={n} data-problem={n} className="absolute text-xs font-semibold leading-6 text-ink">
                      {n}
                    </span>
                  ))}
                  {text.slice(word.length)}
                </span>
              )
            })}
            {/* A last empty line would otherwise take no height here. */}
            {'\n '}
          </div>
        </div>
      )}
    </div>
  )
}
