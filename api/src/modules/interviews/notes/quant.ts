import type { QuestionNotes } from './types'

export const NOTES: Record<string, QuestionNotes[]> = {
  'q-prob': [
    {
      answer:
        '6 flips. Let E be the expected flips from the start and F after one head. E = 1 + F/2 + E/2 and F = 1 + E/2, because a tail after one head goes back to the start. So F = 4 and E = 6. For k heads: E(k) = 2E(k−1) + 2 = 2^(k+1) − 2, which gives 2, 6, 14, 30 for k = 1 to 4. If heads has probability p, two heads take (1 + p)/p² flips.',
      strong: [
        'Names the states, and says that a tail wipes out the progress',
        'Derives the rule for k from k − 1, then checks it on k = 1',
      ],
      mistakes: [
        '4, from 1 ÷ (1/4). Overlapping pairs are not separate tries. 4 is the wait for a head, then a tail',
        '4, from staying at "one head" after a tail',
        '8, from flipping in separate pairs',
        '2^k for k heads: right for k = 1, wrong from k = 2',
        '12 for three heads, by doubling 6. It is 14',
      ],
      pushOn: [
        'Now generalise it to k heads in a row.',
        'You have one head and the next flip is a tail. Where does that leave you?',
        'A head followed by a tail takes 4 flips on average. Why do two heads take longer?',
        'The coin now lands heads with probability p. What changes?',
      ],
      hint: 'Think about the moment after the first head. What can the next flip do to you? Give that moment its own unknown.',
    },
    {
      answer:
        '212/637, about 0.333, just under 1/3. Player 2 gets the first ace when it is card 2, 5, 8 and so on up to 47. The first ace is card n with probability C(52−n, 3)/C(52, 4), because the other three aces lie somewhere behind it. The first term is 48/52 × 4/51 = 16/221 and the whole sum is 90,100/270,725 = 212/637. Player 1 has 0.360 and player 3 has 0.307: whoever draws earlier in the round has the better chance. In an interview, the sum written out and a reason why it is a little under 1/3 is enough.',
      judge: 'Don’t ask for the exact fraction.',
      strong: [
        'Says that player 1 must miss first',
        'Sees that the pattern repeats every three cards',
        'Says that going first is an advantage',
      ],
      mistakes: [
        '16/221, about 0.072, from stopping after one card each. They go round again until an ace shows',
        '1/13, about 0.077. That is the chance that the second card is an ace, even when the first was one too',
        '12/13 × 1/13, about 0.071. That puts the first card back',
        'Exactly 1/3 "by symmetry". The players are not equal, because player 1 draws first. The value is just below 1/3',
      ],
      pushOn: [
        'Which of the three would you rather be, and why?',
        'What must happen before player 2 can draw the first ace?',
        'If they stopped after one round: Nobody has an ace after one card each. What happens then?',
      ],
      hint: 'What has to be true of the first card? Then think of every later moment when it could be the second player’s turn.',
    },
    {
      answer:
        '1/4. Each piece must be shorter than half the stick. The first piece is longer than half when both breaks fall in the right half: probability 1/4. The same holds for the other two pieces, and two pieces can’t both be longer than half. So 1 − 3/4 = 1/4. By area: with breaks x < y you need x < 1/2, y > 1/2 and y − x < 1/2, an area of 1/8, doubled for y < x. Breaking once and then breaking the longer piece is another question, and gives 2 ln 2 − 1, about 0.386.',
      strong: [
        'Turns "triangle" into "no piece reaches half"',
        'Draws or describes the unit square, or subtracts three events that can’t overlap',
        'Checks the middle piece too',
      ],
      mistakes: [
        '1/2, from asking only that the breaks fall on different sides of the middle. The middle piece can still be too long',
        '1/8, from counting only x < y',
        'Makes the second break on one of the two pieces. That is a different question',
      ],
      pushOn: [
        'What exactly must be true of the three lengths?',
        'The breaks are at 0.1 and 0.9. Does that make a triangle?',
        'Can two of the pieces both be longer than half? How does that help you?',
        'I break it once, then break the longer piece at a random point. Does the chance go up or down?',
      ],
      hint: 'When do three lengths fail to close up? Say it in terms of the longest piece.',
    },
  ],
  'q-mental': [
    {
      answer: '2,961. 50 × 63 = 3,150, less 3 × 63 = 189. Or 55² − 8² = 3,025 − 64.',
      strong: ['Right the first time, with a quick method such as 50 × 63 − 3 × 63'],
      mistakes: ['3,339, from adding 189 where it should be subtracted', 'An answer that does not end in 1: 7 × 3 = 21'],
      pushOn: ['Which method did you use?', 'What must the last digit be?'],
      hint: '47 is close to an easier number.',
    },
    {
      answer: '441. 20% is 490, less 2%, which is 49. Or 10% + 8% = 245 + 196.',
      strong: ['Uses 20% less 2%, or 10% + 8%'],
      mistakes: ['485.1, from taking 1% of 490 off, not 2% of 2,450', '539, from adding 49 where it should be subtracted'],
      pushOn: ['Which method did you use?', 'Is that more or less than a fifth of 2,450?'],
      hint: '18% is close to an easier percentage.',
    },
    {
      answer: '53. 50² = 2,500 and 60² = 3,600. A square that ends in 9 has a root that ends in 3 or 7, and 2,809 is nearer 2,500. 53² = 2,809.',
      strong: ['Finds the range first, then uses the last digit'],
      mistakes: ['57, which has the right last digit but is 3,249 when squared'],
      pushOn: ['How do you know it is not 57?', 'Which two tens is it between?'],
      hint: 'Which two tens is it between, and which digits have a square that ends in 9?',
    },
  ],
  'q-market': [
    {
      answer:
        '54 countries in Africa are members of the UN. The African Union counts 55, because it includes Western Sahara (the Sahrawi Republic). A good market is two numbers around the student’s own estimate, as wide as their doubt: 53 at 55 if they know it, 48 at 58 if they don’t. "I lift your offer" means that the interviewer buys at the ask, so the student has sold. A buyer at that price is a sign that the true number is higher. The usual move is to raise both. Staying put is right only if they say that they are sure of the number. Selling at 52 when it settles at 54 loses 2.',
      strong: [
        'Gives a bid and an ask, with a reason for the width',
        'Asks what counts as a country',
        'Says "I sold, so I am short", then moves both sides up',
      ],
      mistakes: [
        'One number, or a range with no bid and ask',
        'Thinks that they bought',
        'Lowers the market after being lifted',
        'A huge width to be safe: it shows no view',
        'Changes the price of the trade already done',
      ],
      pushOn: [
        'I lift your offer. Do you want to update your market?',
        'What position do you have now, and what do you hope the number is?',
        'Why that width? What would make it tighter?',
        'I lift your new offer too. What now?',
      ],
      hint: 'Start with your best guess and how far off you could be. After a trade, ask what the other side seems to believe.',
    },
    {
      answer:
        'For a ten-digit Indian mobile number, the fair value is about 48. The first digit is 6 to 9, with a mean of 7.5. The other nine have a mean of 4.5 each, so 7.5 + 40.5 = 48. Ten random digits give 45. The standard deviation is about 8.7: √(1.25 + 9 × 8.25) = √75.5. About two times in three the sum is within 8 of 48. So 46 at 50 is a tight market and 43 at 53 a careful one. Counting the country code 91 adds 10. If told that the last digit is 9, the fair value goes to 52.5.',
      strong: [
        'Asks how many digits, and whether the country code counts',
        'Builds the centre from the average digit, 4.5',
        'Notices that the first digit can’t be 0 to 5',
        'Links the width to how much the sum varies',
      ],
      mistakes: [
        '50, from an average digit of 5. The digits 0 to 9 average 4.5',
        'Centres on 45 and forgets the first digit',
        'A width of 40 because the sum can be 6 to 90. The ends almost never happen',
        'Gives a fair value but no bid and ask',
      ],
      pushOn: [
        'How did you get the middle of your market?',
        'Is every digit equally likely to be 0 to 9?',
        'How far from your middle could the real sum easily be?',
        'Suppose I tell you that the last digit is 9. Where is your market now?',
      ],
      hint: 'What does one random digit average? Is any digit of the number not random?',
    },
  ],
}
