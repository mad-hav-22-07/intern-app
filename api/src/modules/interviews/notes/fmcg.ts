import type { QuestionNotes } from './types'

export const NOTES: Record<string, QuestionNotes[]> = {
  'm-gd': [
    {
      answer:
        'An open topic: any side is fine. A strong opening takes 45 to 60 seconds, about 100 to 150 words. It says what patience means here, gives one everyday example, takes a position or sets out two sides, and hands over with a question. For: ten-minute delivery and skipped intros make any wait feel wrong. Against: saved time can go into slow things, such as learning an instrument. When two people talk over each other: name both fairly, let each finish in turn, and return to the topic: “Two points here. Let’s finish Asha’s on delivery, then come to Ravi’s on work.” There is no real group, so the names and points of other speakers may be made up.',
      strong: [
        'Gives the group something to argue about, not a speech',
        'One concrete example from daily life',
        'When stepping in: calm, short, and brings both speakers back in',
      ],
      mistakes: [
        'A dictionary definition or a quotation as the opening',
        'Drifts to “technology, good or bad?”',
        'Covers every point, so nobody else has one',
        'Steps in by scolding, or by giving their own opinion instead',
      ],
      pushOn: [
        'Two people have spoken over each other. Bring the discussion back.',
        'One says that ten-minute delivery has spoiled us, the other that waiting was never a virtue. What do you say, word for word?',
        'Somebody asks you: isn’t patience just having no choice? Reply in two sentences.',
      ],
      hint: 'Think of one thing that you used to wait for and don’t any more. Did losing that wait cost you anything?',
    },
    {
      answer:
        'An open question. A strong summary takes under a minute, about 80 to 130 words. It gives the main point of each side, what the group agreed on, what stayed open, and stops. It is about the group’s discussion, not the student’s own opinion, and adds no new argument. For example: “We agreed that waits have become shorter and that we notice small delays more. We differed on whether that reaches the things that matter: some of us see it in studies and work, others said that we still wait for what we care about. So most of us would say that convenience changes what we wait for, more than whether we can.” There was no real group. Points that the student gives to others may be made up, but should fit what was said in this conversation.',
      strong: [
        'Both sides, each in one fair sentence',
        'Says where the group agreed and where it didn’t',
        'Short enough for the time, with a clear last sentence',
      ],
      mistakes: [
        'Repeats their own opening and calls it a summary',
        'Brings in a new argument or example',
        'Claims that everybody agreed when they didn’t',
        'Retells who said what, in order',
      ],
      pushOn: [
        'That was mostly your side. What would the others say that you left out?',
        'What did the group agree on? One sentence.',
        'You have ten seconds, not two minutes. What do you keep?',
      ],
      hint: 'Finish these two sentences: “We all agreed that…” and “We didn’t agree on…”.',
    },
  ],
  'm-pi': [
    {
      answer:
        'An open question. The point is influence without power: a senior, a professor, a shopkeeper, a parent, another team. In two minutes: who it was, why they had no reason to listen, what they wanted, what the student said or did, and what the person did then. Best is a student who first found out what the other one cared about, and changed the offer, not only the volume. On the follow-up: the actual sentence, or something close to it, and why it worked on this person. “I told the shopkeeper that he could return whatever he hadn’t sold in a week” is an answer; “I explained the benefits” is not. A small result is fine.',
      judge: 'Judge only what is told. Ask for missing facts, never supply them.',
      strong: [
        'It is clear why the person could have said no',
        'Knows what the other person wanted',
        'Quotes what was said, and tells what the person then did',
      ],
      mistakes: [
        'The person had to listen: a junior, or a member of the student’s own team',
        '“I convinced them with logic”, with no words and no reason',
        'Kept asking until they gave in',
        'Tells what the team achieved, not how one mind changed',
      ],
      pushOn: [
        'What specifically did you say that changed their mind?',
        'What was their reason for saying no at first?',
        'How do you know that they agreed, and weren’t only being polite?',
      ],
      hint: 'Think of somebody who could simply have ignored you. What did they care about that you could offer?',
    },
    {
      answer:
        'An open question with two halves, and both need an answer. Why FMCG: something true of this business, not of any company. Products are cheap, bought every week, and earn little per piece, so volume and being on the shelf decide. Millions of small shops sell them. Why supply chain: the work itself. Forecast what each place will buy, balance empty shelves against unsold stock, plan factories and trucks. Then the link to the student: a project, a course, a shop they watched, a family business. An engineering link is good if it is specific, such as queues, optimisation or plant work. Good answers know the dull side too. If they would rather do sales or marketing, saying so with a reason is fine.',
      strong: [
        'Answers both halves, with something specific for each',
        'Gives a real supply chain problem and why it is hard here',
        'Evidence from their own life or work',
      ],
      mistakes: [
        '“I use your products every day” or “big brands” as the whole reason',
        'Talks about marketing and forgets the supply chain',
        'Says that supply chain is transport only',
        'Reasons that would fit any industry',
      ],
      pushOn: [
        'A soap is out of stock in one town and piling up in the next. How could that happen?',
        'What would a bad week in this job look like?',
        'That reason also fits a car company. Why this one?',
      ],
      hint: 'Pick one packet in the shop near your hostel. What had to go right for it to be there today?',
    },
  ],
  'm-case': [
    {
      answer:
        'First pin it down: share of value or of volume, since when, in all tier-2 towns or some? Did our sales fall, or did the market grow faster? If sales go from 100 to 105 and the market from 1,000 to 1,150, share still drops from 10% to 9.1%. Then split share: in how many shops are we stocked, and how much do we sell where we are? Stocked in shops with 70% of sales, taking 20% there, gives 14%; at 50% it is 10%. Causes to test: weak distributor, empty shelves, no small sachet, a regional brand, advertising moved to metros. Growth in metros suggests that the product works, but may come from online sales or big bottles.',
      judge: 'If asked for data, say that there is none here and ask what they would expect.',
      strong: [
        'Asks whether sales fell or the market grew faster',
        'Separates “not in the shop” from “in the shop, not chosen”',
        'Uses the metro growth as a clue',
        'Says which cause they’d test first, and how',
      ],
      mistakes: [
        'Reads “losing share” as “sales are falling”',
        'A long list of causes (4Ps) with no order',
        'Assumes that small towns only want cheap',
        'Goes straight to advertising or a price cut',
      ],
      pushOn: [
        'You can phone ten shopkeepers. What do you ask?',
        'What does the growth in metros tell you?',
        'Which cause do you believe most? What would prove it wrong?',
      ],
      hint: 'Follow one bottle to one buyer in a small town. At which step could you lose her to another brand?',
    },
    {
      answer:
        'A plan for about 13 weeks, tied to the cause the student named. Weeks 1 and 2: check the cause in shops, note the starting numbers. Weeks 3 to 11: try one fix in a few towns, and leave similar towns alone to compare. Then decide. Fix by cause: not stocked, so a second distributor or a better margin; wrong pack, so a small sachet; stocked but not chosen, so work on price, display or message. Measure share in the pilot towns against the others. If ours go from 10% to 11.5% while similar towns fall to 9.5%, the gain is 2 points, not 1.5. Also count shops stocked. Use sales from shop to customer: what we ship to distributors can sit in a warehouse. Watch margin, and whether sachets only replace our bottles.',
      strong: [
        'One main action, which follows from the diagnosis',
        'Compares with towns where nothing changed',
        'Gives a target, a date and what would make them stop',
      ],
      mistakes: [
        'Does everything everywhere, so nothing can be learned',
        'A fix that doesn’t match their own diagnosis',
        'Measures by “sales went up” or by what was shipped',
        'A new product or factory: too slow for a quarter',
      ],
      pushOn: [
        'Sales rise 5% in your towns. How do you know that it was you?',
        'You have the budget for one of these. Which one goes?',
        'What result would make you stop after three months?',
      ],
      hint: 'Suppose you change something in five towns. What would you need to look at besides those five?',
    },
  ],
}
