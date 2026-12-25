import { amount, checkSum } from '../feedback/sums'

// No space at either end: a space that could match in two places makes the time double with every number.
const AMOUNT = String.raw`(?:₹\s*)?\d+(?:,\d+)*(?:\.\d+)?(?:\s*(?:%|(?:k|thousand|lakhs?|crores?|cr|million)\b))?`
// Not inside a fraction, a power or a longer sum, where the numbers mean something else.
const SUM = new RegExp(
  String.raw`(?<![\d.,])(?<![\^(/*×÷+−-]\s*)(${AMOUNT}(?:\s*[-+*/×÷x−]\s*${AMOUNT})+)\s*=\s*(${AMOUNT})(?![\d.,]*\d|\s*(?:[/^*×÷%]|x\s*\d|(?:k|thousand|lakhs?|crores?|cr|million)\b))`,
  'gi',
)

/** Every sum in an answer that our own code can check. `result` is null if the student got it right. */
export function sumsIn(answer: string): { quote: string; result: string | null }[] {
  return [...answer.matchAll(SUM)].flatMap(([quote, sum, says]) => {
    const checked = checkSum(sum, says, answer)
    return checked ? [{ quote: quote.trim(), result: checked.right ? null : amount(checked.value) }] : []
  })
}
