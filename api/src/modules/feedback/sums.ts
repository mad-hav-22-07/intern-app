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
  if (size < 1) return inIndia(value, { maximumSignificantDigits: 3 })
  // 262.5 stays, but 1,558.44 trips is only 1,558.
  return inIndia(value, { maximumFractionDigits: size >= 100 && !same(value * 100, Math.round(value * 100)) ? 0 : 2 })
}
const asPercent = (value: number) => `${inIndia(value * 100, { maximumFractionDigits: 1 })}%`

const IN_FULL: Record<string, string> = { cr: 'crore', lac: 'lakh', mn: 'million', bn: 'billion' }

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
      return unit === '%' || unit === 'k' ? `${shown}${unit}` : unit ? `${shown} ${IN_FULL[unit] ?? unit}` : shown
    })
    .join('')
}

type Worked = { value: number; shown: string; numbers: number[]; onlyPercent: boolean }

const isSum = (tokens: Token[]) => tokens.some((token, i) => i > 0 && 'sign' in token && '+-*/'.includes(token.sign))

function workOut(tokens: Token[]): Worked | null {
  const value = valueOf(tokens)
  if (value === null) return null
  const numbers = tokens.flatMap((token) => ('value' in token ? [token] : []))
  return { value, shown: written(tokens), numbers: numbers.map((n) => n.value), onlyPercent: numbers.every((n) => n.unit === '%') }
}

/** A sum the model wrote. Null if it can't be worked out. */
export function solve(text: string): Worked | null {
  const tokens = tokensOf(text)
  return tokens && isSum(tokens) ? workOut(tokens) : null
}

function withResult({ shown, value, onlyPercent }: Worked): string {
  const result = onlyPercent ? asPercent(value) : amount(value)
  const exact = same(valueOf(tokensOf(result)!)!, value)
  return `${shown} ${exact ? '=' : '≈'} ${result}`
}

/** The sum with its result, to show under a fix. Null if it can't be worked out. */
export function workedSum(text: string): string | null {
  const sum = solve(text)
  return sum && withResult(sum)
}

const same = (a: number, b: number) => Math.abs(a - b) <= 1e-9 * Math.max(Math.abs(a), Math.abs(b))
const near = (a: number, b: number) => Math.abs(a - b) <= 0.01 * Math.abs(b)

type Said = { digits: string; unit: string; scale: number; value: number }

/** `value` is what the sum comes to. It tells whether "5 L" is five litres or five lakh. */
function readResult(says: string, value: number): Said | null {
  const asLakh = says.replace(/(\d)\s*L(?![a-z])/i, '$1 lakh')
  if (asLakh !== says) {
    const [plain, lakh] = [readNumber(says), readNumber(asLakh)].map((said) => Math.abs(Math.log(Math.abs(said!.value / value))))
    if (lakh < plain) return readNumber(asLakh)
  }
  return readNumber(says)
}

function readNumber(says: string): Said | null {
  const match = new RegExp(String.raw`([-−–]\s*)?(${NUMBER})(?:\s*(${UNIT}))?`, 'i').exec(withoutRupees(says))
  if (!match) return null
  const [, minus, number, word] = match
  const digits = number.replaceAll(',', '')
  const unit = unitOf(word)
  const scale = (SCALE[unit] ?? 1) * (minus ? -1 : 1)
  return { digits, unit, scale, value: Number(digits) * scale }
}

/** Whether these digits, in this unit, may stand for the value. */
function standsFor(value: number, digits: string, scale: number): boolean {
  const stated = Number(digits) * scale
  if (value === stated || near(stated, value)) return true
  // Rounded to as many digits as were written: 9,600 as "about 10,000", but not 56 as 55.
  const [, zeros] = /(0*)$/.exec(digits)!
  const step = digits.includes('.') ? 10 ** -digits.split('.')[1].length : 10 ** Math.min(zeros.length, digits.length - 1)
  const steps = value / scale / step
  const rounded = [Math.floor(steps), Math.ceil(steps)].some((n) => same(n * step, Number(digits)))
  return rounded && Math.abs(stated - value) <= 0.05 * Math.abs(value)
}

const unitsIn = (tokens: Token[]) => tokens.flatMap((token) => ('unit' in token && token.unit ? [token.unit] : []))

/** Null when it can't be told: the two may only be written in different units. */
function isRight(value: number, tokens: Token[], said: Said): boolean | null {
  const { digits, unit, scale } = said
  if (standsFor(value, digits, scale)) return true
  // "Shop fell 15k x 195 = -29 lakh" or "income - costs = 2 lakh loss": the words around it say which way it goes.
  if (standsFor(-value, digits, scale)) return null
  const units = unitsIn(tokens)
  const bothHaveUnits = units.some((one) => one !== '%') && unit && unit !== '%'
  const isPower = (powers: number[]) =>
    powers.some((power) => standsFor(value, digits, scale * power) || standsFor(value, digits, scale / power))
  // "1.4 × 25% = 35 lakh" after a line about 1.4 crore people, or "10,000 × 40 = 4,000" for 40%, is shorthand.
  if (!bothHaveUnits && isPower([1e3, 1e5, 1e7])) return null
  if ((!units.includes('%') || unit === '%') && isPower([100])) return null
  // Nobody is out by a thousand times with the units in view, so one is left out.
  const ratio = Math.abs(said.value / value)
  return !bothHaveUnits && value && said.value && (ratio >= 1e3 || ratio <= 1e-3) ? null : false
}

const inUnit = (token: Token, unit: string): Token =>
  'unit' in token && !token.unit ? { ...token, unit, value: token.value * SCALE[unit] } : token

/** Other ways to read "9.6 + 2 lakh" or "12 + 6 = 18 lakh", where numbers without a unit are in lakh too. */
function unitsLeftOut(tokens: Token[], said: Said): Token[][] {
  const units = new Set([...unitsIn(tokens), said.unit].filter((unit) => unit && unit !== '%'))
  const bare = tokens.flatMap((token, i) => ('unit' in token && !token.unit ? [i] : [])).slice(0, 6)
  return [...units].flatMap((unit) =>
    Array.from({ length: 2 ** bare.length - 1 }, (_, n) =>
      tokens.map((token, i) => (((n + 1) >> bare.indexOf(i)) & 1 && bare.includes(i) ? inUnit(token, unit) : token)),
    ),
  )
}

/** Every number in a text, both as written and with its unit counted in. */
function numbersIn(text: string): number[] {
  const all = new RegExp(String.raw`(${NUMBER})(?:\s*(${UNIT}|l(?![a-z])))?`, 'gi')
  return [...withoutRupees(text).matchAll(all)].flatMap(([, digits, unit]) => {
    const value = Number(digits.replaceAll(',', ''))
    return [value, value * (SCALE[unitOf(unit)] ?? (unit ? SCALE.lakh : 1))]
  })
}

/** How many different numbers in a sum are not in the answer. */
export function numbersNotIn(answer: string, { numbers }: Worked): number {
  const theirs = numbersIn(answer)
  return new Set(numbers.filter((n) => !theirs.some((own) => same(own, n)))).size
}

const GOES_ON = String.raw`\s*[-+−–×x*÷/]\s*(?:₹\s*)?[\d.(]`
const STEP = new RegExp(String.raw`=\s*((?:₹\s*)?${NUMBER}(?:\s*${UNIT})?)(?=${GOES_ON})`, 'gi')

/** In "10 x 5 + 4 x 5 = 50 + 20 = 70" the 50 is the start of the next step, and not what the sum comes to. */
const startsNextStep = (answer: string, stated: number) =>
  [...answer.matchAll(STEP)].some(([, says]) => same(Math.abs(readNumber(says)!.value), Math.abs(stated)))

/** `result` and `said` are the right result and the student's, as text. */
export type CheckedSum = { right: boolean; shown: string; value: number; stated: number; result: string; said: string }

/**
 * Whether a sum the model found in the answer is right. It is only called wrong when all of its numbers are the
 * student's own, since the model may have copied it badly. Null when we can't tell.
 */
export function checkSum(sum: string, says: string, answer: string): CheckedSum | null {
  const tokens = tokensOf(sum)
  // "114 lakh = 11.4 crore" has nothing to work out, but it can be wrong.
  const isChangeOfUnit = tokens?.length === 1 && [sum, says].every((text) => /lakh|lac|cr/i.test(text))
  if (!tokens || !(isSum(tokens) || isChangeOfUnit)) return null
  const theirs = workOut(tokens)
  const said = theirs && readResult(says, theirs.value)
  if (!said) return null

  let reading = theirs
  let right = isRight(theirs.value, tokens, said)
  if (right !== true) {
    const others = unitsLeftOut(tokens, said)
    if (others.some((read) => isRight(valueOf(read)!, read, said))) return null
    // "12 + 6 = 20 lakh" is a wrong sum in lakh, so it comes to 18 lakh and not to 18.
    const inOneUnit = others.at(-1)
    if (inOneUnit && inOneUnit.every((token) => !('sign' in token) || '+-'.includes(token.sign))) {
      const filled = workOut(inOneUnit)!
      if (Math.abs(filled.value - said.value) < Math.abs(theirs.value - said.value)) {
        reading = filled
        right = isRight(filled.value, inOneUnit, said)
      }
    }
    if (right === null) return null
    if (!right && (numbersNotIn(answer, theirs) || !isNumberIn(answer, Math.abs(said.value)))) return null
    if (!right && startsNextStep(answer, said.value)) return null
  }
  const { value, shown } = reading
  const asText = said.unit === '%' ? asPercent : amount
  return { right, value, shown, stated: said.value, result: asText(value), said: asText(said.value) }
}

// No space at either end: a space that could match in two places makes the time double with every number.
const PLAIN = String.raw`(?:₹\s*)?${NUMBER}(?:\s*(?:${UNIT}|l(?![a-z])))?`
const PLAIN_SUM = new RegExp(String.raw`(?<![\d.,])${PLAIN}(?:\s*(?:of(?![a-z])|[-+−–×x*÷/])\s*${PLAIN})+\s*$`, 'i')
const PLAIN_RESULT = new RegExp(String.raw`^\s*(?:(?:~|about|approx\.?)\s*)?${PLAIN}`, 'i')
const ONLY_AN_AMOUNT = new RegExp(String.raw`^\s*${PLAIN}\s*$`, 'i')
const LAKH = /(\d)\s*l(?![a-z])/gi

/**
 * Wrong sums that stand in the answer as plainly as "30 x 40 = 1,400" or "= 114 lakh = 11.4 crore". The model copies
 * only the first dozen sums, so it can miss one. A sum that could be read in two ways is left to the model.
 */
export function plainlyWrong(answer: string, caseText: string): { quote: string; result: CheckedSum }[] {
  const mayBeLitres = /\blit(?:re|er)|\bml\b/i.test(`${caseText} ${answer}`)
  return answer.split('\n').flatMap((line) => {
    const steps = line.replace(/^\s*[-*•]\s/, '').split(/=(?!>)/)
    return steps.slice(1).flatMap((after, i) => {
      const before = steps[i]
      const [says] = PLAIN_RESULT.exec(after) ?? []
      if (!says) return []
      const rest = after.slice(says.length)
      const sum = i > 0 && ONLY_AN_AMOUNT.test(before) ? (/^\s*(?:$|[.,;(])/.test(rest) ? before : undefined) : PLAIN_SUM.exec(before)?.[0]
      if (!sum) return []
      const quote = `${sum.trim()} =${says}`
      const isPartOfMore = /(?:[-+−–×*÷/(]|\b(?:x|of|by|per|times|plus|minus|less))\s*$/i.test(before.slice(0, before.length - sum.length))
      const goesOn = /^\s*(?:[-+−–×x*÷/]\s*₹?\s*[\d.]|(?:to|or|hundred)\b)/i.test(rest)
      const isMixed = /[-+−–]/.test(sum) && /[×x*÷/%]|of/i.test(sum)
      if (isPartOfMore || goesOn || isMixed || /[÷/].*(?:[×x*]|of)/i.test(sum)) return []
      if (mayBeLitres && quote.search(LAKH) >= 0) return []
      const result = checkSum(sum.replace(LAKH, '$1 lakh'), says.replace(LAKH, '$1 lakh'), answer)
      // "10 - 12 = 11" is a range and its middle, and "9 - 5 = 8" may be hours.
      const least = /[-−–]/.test(sum) ? 24 : 0
      return result && !result.right && result.value > least ? [{ quote, result }] : []
    })
  })
}

/**
 * The student's later sums, worked out again with a wrong result put right: 5,400 ÷ 3 becomes 2,160 ÷ 3 = 720.
 * `was` holds the results that are no longer right.
 */
export function carriedOn(wrong: CheckedSum, later: { sum: string; stated: number }[]): { lines: string[]; was: number[] } {
  if (wrong.value <= 0) return { lines: [], was: [] }
  const corrected = [{ was: wrong.stated, is: wrong.value }]
  const lines: string[] = []
  for (const { sum, stated } of later) {
    const tokens = tokensOf(sum)!
    const now = tokens.map((token) => {
      const change = 'value' in token && corrected.find(({ was }) => same(was, token.value))
      if (!change) return token
      const [short] = tokensOf(amount(change.is))!
      return { ...short, value: change.is }
    })
    const worked = now.some((token, i) => token !== tokens[i]) && workOut(now)
    if (!worked) continue
    // Only an amount above zero can take the place of a number in the next line.
    if (worked.value > 0) corrected.push({ was: stated, is: worked.value })
    lines.push(withResult(worked))
  }
  return { lines: [...new Set(lines)], was: corrected.map(({ was }) => was) }
}

/** Whether a number appears in any of these texts. */
export const isNumberIn = (text: string, value: number) => numbersIn(text).some((one) => same(one, value))

const AMOUNT = String.raw`(?:₹\s*)?${NUMBER}(?:\s*${UNIT})?`
const GOES_ON_HERE = new RegExp(`^${GOES_ON}`, 'i')
const EQUATION = new RegExp(String.raw`(${AMOUNT}(?:\s*[-+−–×x*÷/]\s*${AMOUNT})+)(\s*[=≈]\s*)(${AMOUNT})`, 'gi')

/** Puts the right result into any sum the model worked out by itself in its text. */
export function correctSums(text: string): string {
  return text.replace(EQUATION, (whole, sum: string, equals: string, says: string, at: number) => {
    // What comes before may belong to the sum, as in "(3 + 4) × 2 + 1".
    if (/[-+−–×*÷/()]\s*$/.test(text.slice(0, at))) return whole
    if (GOES_ON_HERE.test(text.slice(at + whole.length))) return whole
    const tokens = tokensOf(sum)
    const worked = tokens && workOut(tokens)
    const said = worked && readResult(says, worked.value)
    if (!said || isRight(worked.value, tokens, said) !== false) return whole
    return `${sum}${equals}${says.trim().startsWith('₹') ? '₹' : ''}${amount(worked.value)}`
  })
}
