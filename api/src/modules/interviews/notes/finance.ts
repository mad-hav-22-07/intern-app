import type { QuestionNotes } from './types'

export const NOTES: Record<string, QuestionNotes[]> = {
  'f-apt': [
    {
      answer:
        '4% below where it started. 100 × 0.8 = 80, then 80 × 1.2 = 96. The rise is 20% of a smaller number: it adds 16, the fall took 20. The order makes no difference: 100 × 1.2 × 0.8 is also 96. In general, x% down and x% up leaves you down by x² / 100 percent: 20 × 20 / 100 = 4%. To get back to the start after a 20% fall it must rise 25%, because 1 / 0.8 = 1.25. After a 50% fall it must rise 100%. Ten such pairs in a row leave about 66.5% of the start: 0.96 multiplied by itself ten times.',
      strong: [
        'Answers in seconds, with the direction: 4% below',
        'Gives the reason: the two percentages are of different amounts',
        'Can go on to the 25% without a new calculation from scratch',
      ],
      mistakes: [
        '“Back where it started”, by adding −20 and +20',
        'Says 4% above, or “96%” without saying below',
        'Thinks that the order changes the result',
        'Says that a 20% rise brings it back',
      ],
      pushOn: [
        'What rise does it need to get back to exactly where it started?',
        'Does it change anything if the rise comes first?',
        'If this happened ten times in a row, would you be down 40%, more or less?',
      ],
      hint: 'Start with ₹100 and do one step at a time. What is the second 20% taken of?',
    },
    {
      answer:
        'There is no table, so the method is the answer. 1. Compare each quarter with the same quarter last year, since sales can be seasonal, or with the plan. 2. For each segment take the change in rupees, not only in percent. The largest fall in rupees is what drags. 3. “By how much” = its change ÷ last year’s total, in percentage points. These add up to the total’s growth. Example: A 500 → 460, B 300 → 310, C 150 → 140, D 50 → 40. Total 1,000 → 950, down 5%. A takes 4 of those points, though D has the worst percentage (−20%) and takes only 1. If all are growing, look for the one that lowers the total’s growth: large, and growing slower than the rest.',
      strong: [
        'Weighs each segment’s fall by its size',
        'Shows it with a small made-up table',
        'Says what they compare with: last year, last quarter or plan',
      ],
      mistakes: [
        'Picks the segment with the worst percentage',
        'Picks the segment with the lowest revenue',
        'Compares with the quarter before and ignores the season',
        'Never answers “by how much”',
      ],
      pushOn: [
        'One segment fell 20% and another 8%. Which one hurts the total more?',
        'How would you put “by how much” into one number?',
        'All four are growing, and the total is still slowing down. What do you look at now?',
      ],
      hint: 'Make up four segments of very different size and let two of them fall. Which fall does the total feel?',
    },
  ],
  'f-tech': [
    {
      answer:
        'You pay a little today for the right, but not the duty, to buy at a fixed price until a fixed date. Example: for ₹5 you may buy a ₹100 share at ₹100 within three months. At ₹120 you use it: 15 ahead after the 5 you paid. At ₹90 you don’t, and lose the 5. You break even at ₹105. The seller keeps the 5 and must sell if you ask. If volatility rises and nothing else changes, the call is worth more: big rises pay more, and big falls cost no more than the 5. If 90 and 110 are equally likely, it pays 5 on average; if 80 and 120 are, 10. Puts gain too. The effect is small close to expiry.',
      strong: [
        'Says “right, not duty”, the price paid, the fixed price and the date',
        'One example with numbers, including when it is not used',
        'Explains volatility by the limited loss',
      ],
      mistakes: [
        'Leaves out the price paid',
        'Describes a future, where both must trade',
        'Says that the buyer’s loss has no limit',
        'Says that volatility makes the call lose value',
        'Uses “strike” without explaining it',
      ],
      pushOn: [
        'What happens to its value if volatility rises and nothing else changes?',
        'If the fixed price is 100, you paid 5, and it ends at 103: do you use it, and did you make money?',
        'Why would anyone sell you this?',
      ],
      hint: 'Think of paying a token to hold a flat at today’s price. When do you walk away?',
    },
    {
      answer:
        'An open question: no view is right or wrong, only well or badly argued. Four parts: the claim, with what will move, which way and by when; the cause, as a chain without gaps; why the price doesn’t show it already; and one event or number that would prove it wrong, chosen beforehand. Example: “I expect Indian long-term bond yields to fall over six months, because inflation is easing and the central bank has room to cut. If core inflation rises two months in a row, I’m wrong.” Check directions: when yields fall, bond prices rise; a weaker rupee helps exporters and makes imports dearer.',
      judge: 'You don’t know this week’s news, so never call a figure or an event false. Ask where it comes from.',
      strong: [
        'A claim that could turn out wrong, with a date',
        'A cause, not only “it has been rising”',
        'A clear sign that would change their mind',
      ],
      mistakes: [
        '“Markets will be volatile” or “India is a growth story”: can’t be wrong',
        'Only a stock they like, with no reason about price',
        '“I’d be wrong if it goes down”: the result, not the cause',
        'Mixes up yields and bond prices',
      ],
      pushOn: [
        'If everyone knows that, why isn’t it in the price already?',
        'Which single number, by when, would make you give up this view?',
        'What does somebody who disagrees with you see that you don’t?',
      ],
      hint: 'Take something you follow, even petrol or gold. What would you have to read to say “I was wrong”?',
    },
  ],
  'f-hr': [
    {
      answer:
        'An open question. A strong answer has a real reason that finance fits, shown by something the student did: a course, a project, a competition, a company they followed, a talk with someone in the job. It names what the work is day to day and which part they want. It treats engineering fairly: what they take from it, such as working with models and data, and what they missed there. It says what they still don’t know. Pay may be mentioned honestly, but not as the only reason. It must fit the rest of the conversation: somebody who says that they love markets should be able to name one thing they follow.',
      judge: 'Judge the reasons, not the choice. Don’t ask about family, health or money at home.',
      strong: [
        'Evidence from the past year, not a lifelong passion',
        'Names the actual work in this role',
        'Moves towards finance, not only away from engineering',
      ],
      mistakes: [
        '“I am good with numbers”: also true of engineering',
        'Runs engineering down, or says that they ended up in their branch by rank',
        '“Fast-paced, dynamic, great exposure” with nothing behind it',
        'Has no idea what an intern does all day',
      ],
      pushOn: [
        'What have you done in the last year that shows this, apart from telling me?',
        'What do you think an intern here does on a normal Tuesday?',
        'Which part of finance would you not enjoy?',
      ],
      hint: 'When did you last spend an evening on something about money or markets that nobody asked you to do? Start there.',
    },
    {
      answer:
        'An open question that tests a habit and honesty. A strong answer names one thing, where they read it, what happened in two sentences, why it matters to a company, a market or a client, and what they think about it or want to know. A good link: “Oil rose, so airlines’ fuel costs go up and paint makers’ too.” If they read nothing today, the honest answer is to say so and give the last thing they did read. It needn’t be finance news, but in this interview they should be able to say what it means for money.',
      judge: 'You don’t know today’s news, so never say that an item is false or out of date. Ask for a detail or a consequence.',
      strong: [
        'One story, told in two sentences, with its source',
        'Says who gains and who loses',
        'Has a view or a question of their own',
        'Admits what they don’t know',
      ],
      mistakes: [
        'Names only a newspaper or an app, no story',
        'A headline that falls apart at the first follow-up',
        'Lists five topics to look well read',
        'Pretends to have read something',
      ],
      pushOn: [
        'Which company does that help, and which does it hurt?',
        'What did the article not tell you that you’d want to know?',
        'What did you think about it before you read it?',
      ],
      hint: 'It needn’t be this morning, and it needn’t be about shares. What is the last thing you read that you told somebody about?',
    },
  ],
}
