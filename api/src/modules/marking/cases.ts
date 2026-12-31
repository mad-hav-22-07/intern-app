/* What the marking needs to know about a case, beyond its question: the rules in it, what is unclear,
   the groups to expect, sensible ranges for the guesses and the follow-up questions. Only cases listed here
   can be marked. To add one, write its details the same way and test it before it goes live. */

export type MarkedCase = {
  /** The time period the question asks for. A final answer for another period loses points. */
  askedPeriod: 'day' | 'week' | 'month' | 'year'
  details: string
}

export const MARKED_CASES: Record<string, MarkedCase> = {
  'pc-chai-on-campus': {
    askedPeriod: 'day',
    details: `## Case details
Question: A residential college campus has about 10,000 students and 2,000 staff. How many cups of tea and coffee are sold there on a normal weekday? Leave out what the mess serves with meals.

Rules (for C2)
- R1: leave out the tea the mess serves with meals
- R2: one normal weekday (not a Sunday, holiday or exam week)

Unclear points (for C1)
- Do vending-machine drinks count?
- Do bottled or canned drinks count?
- Does one cup shared by two people count once?

Expected groups and rough share of the total (for S3)
- Students: about 64%
- Staff: about 26%
- Day visitors and contract workers: about 11%
- A group under about 15% missing = Partly. A bigger group missing = No.

Big guesses (for A1 and F2)
- Share of students who buy, cups per student buyer
- Share of staff who buy, cups per staff buyer
- The one that matters most: share of students who buy

Sensible ranges (for A2; within about 3x is fine)
- Share of students who buy outside the mess: 20% to 70%
- Cups per student buyer: 1 to 3
- Share of staff who buy: 40% to 90%
- Cups per staff buyer: 1 to 3
- Day visitors: 500 to 3,000, about 1 cup each
- Outlets on campus: 5 to 20; cups an hour at a busy outlet: 50 to 200

Reference answer (not scored): about 9,000 cups a day.
Second-method idea: count from the sellers' side (outlets x hours x cups an hour).
Follow-up questions for "Try this": What changes on a Sunday? What changes in exam week? A new cafe opens; how many cups would it take?



Extra rules for this case

1. C2 = No also when the answer shows no working at all (nothing to quote).
2. C2 = Partly when the working has numbers that could include or leave out mess tea and nothing says which.
3. A2 is judged within the student's own scope. If a number is high only because the rule was broken (mess tea counted), that is C2's mistake, not A2's.
4. A2 = No when the answer gives no guesses at all.`,
  },
}
