/* Models are unreliable at arithmetic, so this decides whether a sum is right. It reads sums as text and never runs them. */

const SCALE: Record<string, number> = {
  '%': 0.01,
  k: 1e3,
  thousand: 1e3,
  lakh: 1e5,
  lac: 1e5,
  million: 1e6,
  mn: 1e6,
  crore: 1e7,
  cr: 1e7,
  billion: 1e9,
  bn: 1e9,
}
const NUMBER = String.raw`(?:\d[\d,]*(?:\.\d+)?|\.\d+)`
const UNIT = String.raw`(?:%|(?:k|thousand|lakh|lac|million|mn|crore|cr|billion|bn)s?(?![a-z]))`
const TOKEN = new RegExp(String.raw`\s*(?:(${NUMBER})(?:\s*(${UNIT}))?|(of(?![a-z])|[-+*/()×÷−–x]))`, 'iy')
const SIGNS: Record<string, string> = { '×': '*', x: '*', of: '*', '÷': '/', '−': '-', '–': '-' }

const withoutRupees = (text: string) => text.replace(/₹|\b(?:rs|inr)\b\.?/gi, '')
const unitOf = (unit?: string) => unit?.toLowerCase().replace(/s$/, '') ?? ''

type Token = { sign: string } | { value: number; digits: string; unit: string }

function tokensOf(text: string): Token[] | null {
  const tokens: Token[] = []
  const line = withoutRupees(text).trim()
  TOKEN.lastIndex = 0
  while (TOKEN.lastIndex < line.length) {
    const match = TOKEN.exec(line)
    if (!match) return null
    const [, digits, unit, sign] = match
    if (sign) tokens.push({ sign: SIGNS[sign.toLowerCase()] ?? sign })
    else {
      const plain = digits.replaceAll(',', '')
      tokens.push({ value: Number(plain) * (SCALE[unitOf(unit)] ?? 1), digits: plain, unit: unitOf(unit) })
    }
  }
  return tokens
}

/** The value of a sum such as `1.2 crore * 8% / 1.5`. Null if it is anything else. */
function valueOf(tokens: Token[]): number | null {
  let at = 0
  const sign = () => {
    const token = tokens[at]
    return token && 'sign' in token ? token.sign : ''
  }
  function part(): number {
    if (sign() === '-') {
      at++
      return -part()
    }
    if (sign() === '(') {
      at++
      const inside = total()
      if (sign() !== ')') return NaN
      at++
      return inside
    }
    const token = tokens[at++]
    return token && 'value' in token ? token.value : NaN
  }
  function product(): number {
    let value = part()
    for (let next = sign(); next === '*' || next === '/'; next = sign()) {
      at++
      value = next === '*' ? value * part() : value / part()
    }
    return value
  }
  /** Whether a percentage stands here with nothing multiplied to it. */
  const bareShare = () => {
    const [token, after] = tokens.slice(at, at + 2)
    return !!token && 'unit' in token && token.unit === '%' && !(after && 'sign' in after && '*/'.includes(after.sign))
  }
  function total(): number {
    let onlyShares = bareShare()
    let value = product()
    for (let next = sign(); next === '+' || next === '-'; next = sign()) {
      at++
      const share = bareShare()
      const added = (next === '+' ? 1 : -1) * product()
      // "1,220 + 20%" is a fifth more, but "60% + 20%" is 80%.
      value += share && !onlyShares ? added * value : added
      onlyShares &&= share
    }
    return value
  }
  const value = total()
  return at === tokens.length && Number.isFinite(value) ? value : null
}

const inIndia = (value: number, digits: Intl.NumberFormatOptions) => value.toLocaleString('en-IN', digits).replace('-', '−')

/** 53,00,000 as `53 lakh`, the way our solutions write it. */
export function amount(value: number): string {
  const size = Math.abs(value)
  if (size >= 1e7) return `${inIndia(value / 1e7, { maximumFractionDigits: 2 })} crore`
  if (size >= 1e5) return `${inIndia(value / 1e5, { maximumFractionDigits: 2 })} lakh`
  return inIndia(value, size < 1 ? { maximumSignificantDigits: 3 } : { maximumFractionDigits: 2 })
}

function written(tokens: Token[]): string {
  const signs: Record<string, string> = { '*': ' × ', '/': ' ÷ ', '+': ' + ', '-': ' − ' }
  return tokens
    .map((token, i) => {
      if ('sign' in token) {
        const before = tokens[i - 1]
        const negative = token.sign === '-' && (!before || ('sign' in before && before.sign !== ')'))
        return negative ? '−' : (signs[token.sign] ?? token.sign)
      }
      const { digits, unit } = token
      const shown = inIndia(Number(digits), { maximumFractionDigits: 6 })
      return unit === '%' ? `${shown}%` : unit ? `${shown} ${unit}` : shown
    })
    .join('')
}

type Worked = { value: number; shown: string; numbers: number[]; unit: boolean; percent: boolean }

const isSum = (tokens: Token[]) => tokens.some((token, i) => i > 0 && 'sign' in token && '+-*/'.includes(token.sign))

function workOut(tokens: Token[] | null): Worked | null {
  if (!tokens) return null
  const value = valueOf(tokens)
  if (value === null) return null
  const numbers = tokens.flatMap((token) => ('value' in token ? [token] : []))
  return {
    value,
    shown: written(tokens),
    numbers: numbers.map((n) => n.value),
    unit: numbers.some((n) => n.unit && n.unit !== '%'),
    percent: numbers.some((n) => n.unit === '%'),
  }
}

/** The sum with its result, to show under a fix. Null if it can't be worked out. */
export function workedSum(text: string): string | null {
  const tokens = tokensOf(text)
  const sum = tokens && isSum(tokens) && workOut(tokens)
  if (!sum) return null
  const result = amount(sum.value)
  const exact = same(valueOf(tokensOf(result)!)!, sum.value)
  return `${sum.shown} ${exact ? '=' : '≈'} ${result}`
}

const same = (a: number, b: number) => Math.abs(a - b) <= 1e-9 * Math.max(Math.abs(a), Math.abs(b))
const near = (a: number, b: number) => Math.abs(a - b) <= 0.01 * Math.abs(b)

/** Null when it can't be told: the two may only be written in different units. */
function isRight(sum: Worked, says: string): { right: boolean; stated: number } | null {
  const match = new RegExp(String.raw`([-−–]\s*)?(${NUMBER})(?:\s*(${UNIT}))?`, 'i').exec(withoutRupees(says))
  if (!match) return null
  const [, minus, digits, word] = match
  const plain = digits.replaceAll(',', '')
  const unit = unitOf(word)
  const scale = (SCALE[unit] ?? 1) * (minus ? -1 : 1)
  const stated = Number(plain) * scale
  const { value } = sum
  if (value === stated || near(stated, value)) return { right: true, stated }

  // Rounded to as many digits as were written: 9,600 as "about 10,000", but not 56 as 55.
  const [, zeros] = /(0*)$/.exec(plain)!
  const step = plain.includes('.') ? 10 ** -plain.split('.')[1].length : 10 ** Math.min(zeros.length, plain.length - 1)
  const steps = value / scale / step
  const rounded = [Math.floor(steps), Math.ceil(steps)].some((n) => same(n * step, Number(plain)))
  if (rounded && Math.abs(stated - value) <= 0.05 * Math.abs(value)) return { right: true, stated }

  // "1.4 × 25% = 35 lakh" after a line about 1.4 crore people, or "10,000 × 40 = 4,000" for 40%, is shorthand.
  const ratio = stated / value
  const isPower = (powers: number[]) => powers.some((power) => near(ratio, power) || near(1 / ratio, power))
  if (!(sum.unit && unit && unit !== '%') && isPower([1e3, 1e5, 1e7])) return null
  if ((!sum.percent || unit === '%') && isPower([100])) return null
  return { right: false, stated }
}

/** Other ways to read "9.6 + 2 lakh", where the first number is in lakh too. */
function unitsLeftOut(tokens: Token[]): Token[][] {
  const scales = new Set(tokens.flatMap((token) => ('unit' in token && token.unit && token.unit !== '%' ? [SCALE[token.unit]] : [])))
  return [...scales].map((scale) => tokens.map((token) => ('unit' in token && !token.unit ? { ...token, value: token.value * scale } : token)))
}

/** Every number in a text, both as written and with its unit counted in. */
function numbersIn(text: string): number[] {
  const all = new RegExp(String.raw`(${NUMBER})(?:\s*(${UNIT}|l(?![a-z])))?`, 'gi')
  return [...withoutRupees(text).matchAll(all)].flatMap(([, digits, unit]) => {
    const value = Number(digits.replaceAll(',', ''))
    return [value, value * (SCALE[unitOf(unit)] ?? (unit ? SCALE.lakh : 1))]
  })
}

export type CheckedSum = { right: boolean; shown: string; value: number; stated: number }

/**
 * Whether a sum the model found in the answer is right. It is only called wrong when all of its numbers are the
 * student's own, since the model may have copied it badly. Null when we can't tell.
 */
export function checkSum(sum: string, says: string, answer: string): CheckedSum | null {
  const tokens = tokensOf(sum)
  // "114 lakh = 11.4 crore" has nothing to work out, but it can be wrong.
  const isChangeOfUnit = tokens?.length === 1 && /lakh|crore/i.test(sum) && /lakh|crore/i.test(says)
  if (!tokens || !(isSum(tokens) || isChangeOfUnit)) return null
  const worked = workOut(tokens)
  const verdict = worked && isRight(worked, says)
  if (!verdict) return null
  if (!verdict.right && unitsLeftOut(tokens).some((read) => isRight(workOut(read)!, says)?.right)) return null
  const { value, shown, numbers } = worked
  const theirs = numbersIn(answer)
  const allTheirs = [...numbers, Math.abs(verdict.stated)].every((n) => theirs.some((own) => same(own, n)))
  return verdict.right || allTheirs ? { ...verdict, value, shown } : null
}

const AMOUNT = String.raw`₹?\s*${NUMBER}(?:\s*${UNIT})?`
const EQUATION = new RegExp(String.raw`(${AMOUNT}(?:\s*[-+−–×x*÷/]\s*${AMOUNT})+)(\s*[=≈]\s*)(${AMOUNT})`, 'gi')

/** Puts the right result into any sum the model worked out by itself in its text. */
export function correctSums(text: string): string {
  return text.replace(EQUATION, (whole, sum: string, equals: string, says: string, at: number) => {
    // What comes before may belong to the sum, as in "(3 + 4) × 2 + 1".
    if (/[-+−–×*÷/()]\s*$/.test(text.slice(0, at))) return whole
    const worked = workOut(tokensOf(sum))
    if (!worked || isRight(worked, says)?.right !== false) return whole
    return `${sum}${equals}${says.trim().startsWith('₹') ? '₹' : ''}${amount(worked.value)}`
  })
}
