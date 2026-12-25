import type { QuestionNotes } from './types'

export const NOTES: Record<string, QuestionNotes[]> = {
  'c-case': [
    {
      answer:
        'Profit = visitors × (ticket + concession + other money per visitor) − costs. Visitors are flat, so either money per visitor fell or costs rose. Compare both with two years ago, cinema by cinema. Costs: film hire is a share of ticket sales and concession supplies follow concession sales, so with flat sales they move only if the rate did. Rent, staff, electricity and maintenance are fixed. Size each as monthly cost × 12 properties × 12 months, for both years. At a 20% margin, a 7.5% rise in total costs alone gives the 30% fall.',
      judge: 'The question gives no other data. If asked for some, say so and ask what they would expect.',
      strong: [
        'Uses “footfall is flat” to rule out a loss of visitors',
        'Splits revenue and costs, and says what to look at first and why',
        'Asks whether all twelve cinemas fell or only a few',
      ],
      mistakes: [
        'Blames streaming or fewer visitors, although footfall is flat',
        'Assumes that flat footfall means flat revenue',
        'Lists costs without saying which are fixed, or which rose',
        'Proposes fixes before finding the cause',
      ],
      pushOn: [
        'Take the cost side. Which costs would you look at, and how would you size them?',
        'If they only named costs: What else could cut profit when the number of visitors hasn’t changed?',
        'Which one number would you ask me for first, and why?',
      ],
      hint: 'Write profit as what one visitor brings in, times visitors, minus costs. Which piece have I already told you hasn’t moved?',
    },
    {
      answer:
        'The same people come and spend less at the counter. Little of a ticket stays with the cinema, because the film’s distributor takes a large share. Most of a snack’s price stays. So this drop hits profit harder than revenue and could explain the whole fall. Test: a 40% drop gives 30% less profit when concessions used to earn 75% of the size of total profit. Example per visitor: ticket ₹200, half kept; concession ₹100, ₹75 kept; fixed costs ₹75; profit ₹100. Concession falls to ₹60, ₹45 is kept, profit is ₹70: down 30%. Revenue falls only 13%. It says where, not why. Next: do fewer people buy, or do buyers spend less? Where, and since when? Causes to test: prices, queues, outside food, theft, how combos are booked.',
      strong: [
        'Says that concessions keep far more of each rupee than tickets',
        'Checks whether the drop is big enough to explain the 30%',
        'Splits the drop into share of visitors who buy and spend per buyer',
      ],
      mistakes: [
        'Says that profit or revenue must also fall 40%',
        'Calls snacks too small to matter',
        'Jumps to one cause, such as high prices, as if it were proved',
      ],
      pushOn: [
        'Is that enough to explain the whole 30%? How would you check?',
        'Spend per head is an average. What two things could have moved it?',
        'You named a cause. What data would show that you are wrong?',
      ],
      hint: 'Think about how much of a ₹200 ticket the cinema keeps, and how much of a ₹200 popcorn.',
    },
    {
      answer:
        'Advice first: win back spending at the snack counter, and leave ticket prices and staff alone for now. Why: visitors and ticket prices are flat, concession spend per head fell 40%, and that money is mostly margin, so it can explain most of the lost profit. What: compare till data across the twelve cinemas to see who stopped buying what. Then try the matching fix in two or three, such as faster counters or cheaper combos, against similar cinemas left alone. Roll out what raises profit per visitor. Risks: the cause isn’t confirmed; discounts can cut margin; costs may also have risen. To undo a 40% fall, spend must rise 67%, so promise part of it.',
      strong: [
        'Opens with one clear recommendation',
        'Ties it to the 40% and the 30%, and says what isn’t known yet',
        'Gives a small test, a number to watch and a date',
        'Names risks of this plan, and what to do about them',
      ],
      mistakes: [
        'Retells the analysis and reaches the advice last, or never',
        'Gives five ideas with no order',
        'Risks that fit any business, such as “competition”',
        'Makes marketing for more footfall the main fix',
        'Thinks that a 40% rise undoes a 40% fall',
      ],
      pushOn: [
        'The CEO has money for one thing this quarter. Which one?',
        'What result after eight weeks would make you stop?',
        'You named a risk. What would you do if it happened?',
      ],
      hint: 'Imagine that the CEO leaves after your first sentence. What must that sentence be?',
    },
  ],
  'c-guess': [
    {
      answer:
        'One sound route, for Greater Chennai. 1.2 crore people ÷ 4 = 30 lakh households. 30% own an AC = 9 lakh, × 1.2 each = 10.8 lakh in use. Lasting 10 years: 1.08 lakh replaced a year. New buyers: ownership rises 3 points a year = 0.9 lakh. Homes: about 2 lakh. Offices, shops and hotels add a quarter: about 2.5 lakh. Anything from 1.5 to 4 lakh with clear reasons is fine, and so is a smaller answer for the city alone. Share of homes with an AC: national surveys give 5% to 13% for India, but Chennai is hot and richer, so 25% to 40% is defensible. A good defence splits homes by income. At 60% owning, the result is about 3.8 lakh.',
      strong: [
        'Asks or states: city or metro area, homes only or offices too',
        'Separates replacements from first-time buyers',
        'Gives a reason for the biggest assumption',
        'Ends with one rounded figure a year',
      ],
      mistakes: [
        'Counts every AC in use as sold this year: about 11 lakh',
        'Multiplies by people, not households',
        'Forgets replacements, or offices and shops',
        'Changes the share of homes with an AC when pushed, but not the final answer',
      ],
      pushOn: [
        'What share of homes in Chennai do you think have an AC? Defend that number, or change it.',
        'If their share is above 40%: What would your answer be at 30%?',
        'You have the ACs in use. How many of those were bought this year?',
      ],
      hint: 'People buy an AC in a given year for two different reasons. Count the homes behind each one.',
    },
    {
      answer:
        'Use a route that shares no assumption with the first. From above: India buys about 1.1 to 1.4 crore room ACs a year. Greater Chennai has about 0.8% of the people, so about 1 lakh by population alone. It is hotter and richer than average, so two or three times that: 2 to 3.5 lakh. From the shops: 500 outlets × 40 a month × 12 = 2.4 lakh; the outlet count is a guess. From the homes: 2 lakh sold to 30 lakh homes means one home in 15 buys each year: believable. Then say what it means: within about twice is fine; if not, change the assumption that is off. A rough or older national figure is fine.',
      strong: [
        'Uses an outside fact or the sellers’ side, not the first numbers again',
        'Compares the two results and says whether the gap matters',
        'Names the shakiest assumption and which way it would move the answer',
      ],
      mistakes: [
        'Repeats the same calculation or only says “it seems reasonable”',
        'Scales national sales by population only',
        'Finds a large gap and ignores it',
        'Invents a source, such as “I read that Chennai sells exactly this”',
      ],
      pushOn: [
        'Those two numbers don’t match. Which one do you trust more, and why?',
        'That check uses the same assumption as before. Give me one that doesn’t.',
        'Which one of your assumptions would you pay to find out?',
      ],
      hint: 'Forget Chennai’s homes. Who else could count these sales: the shops, the makers, the whole country?',
    },
  ],
  'c-pei': [
    {
      answer:
        'An open question: any real team counts, from a course, a club or home. In two minutes: what was at stake, who disagreed and why, what “I” did in order, the result, and what it cost. The disagreement must be real, over a decision that mattered. Best is a student who can put the other side fairly, looked for evidence or a small test, and either won people over or changed their own mind. On the follow-up: what the person really said or did next, even if they were still unhappy. An honest “we never talked about it” beats a neat ending, if the student says what they make of it.',
      judge: 'Judge only what is told. Ask for missing facts, never supply them.',
      strong: [
        'Says “I” for their own actions and “we” for the team’s',
        'Gives the other person’s reason so that it sounds sensible',
        'Has real details: how many people, when, which words',
        'Tells what happened, good or bad',
      ],
      mistakes: [
        'Only “we”, so nobody can tell what the student did',
        'No real disagreement, or “I convinced everyone” with no how',
        'Makes the other person the villain',
        'Talks about the project, not the people',
      ],
      pushOn: [
        'What did the person who didn’t get their way say afterwards?',
        'What did you yourself say or do at that moment? Take me into that conversation.',
        'What was the best argument against you?',
      ],
      hint: 'Pick one moment when somebody said no to you. Who was it, what did they want, and what did you do next?',
    },
    {
      answer:
        'An open question. A strong answer names one decision in the same story, what it cost, what they would do instead and when, and why that would have changed the result. For example: “I would have asked both sides for their numbers in week one. We argued for ten days about something that a two-hour test settled.” Better still, they have since done it differently, and say where. It should be about their own behaviour, not about other people or luck. It is fine to keep the main decision and change how it was made. If the first story had an obvious weak spot, they should name that one themselves.',
      strong: [
        'One specific change, at a specific moment in the story',
        'Admits a real mistake without drama',
        'Shows a later occasion on which they acted on it',
      ],
      mistakes: [
        '“Nothing, it went well”',
        '“I would communicate better” or “plan more”, with no action behind it',
        'A strength dressed as a mistake: “I worked too hard”',
        'What others should have done differently',
      ],
      pushOn: [
        'When exactly would you have done that, and who would have objected?',
        'What did your way of doing it cost the team?',
        'Have you had the chance to do it differently since? What happened?',
      ],
      hint: 'Go back to the day when the team lost the most time. What did you know then that you didn’t act on?',
    },
  ],
}
