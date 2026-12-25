import type { RoleId } from './roles'

export type Round = {
  id: string
  label: string
  /** What this round really asks. Nothing we don't have. */
  desc: string
  minutes: number
  /** What the interviewer asks, in order. Only a sum has a `result`. */
  script: { q: string; followUp?: string; listeningFor?: string; result?: number }[]
}

export const ROUNDS: Record<RoleId, Round[]> = {
  sde: [
    {
      id: 'sde-dsa',
      label: 'DSA round',
      desc: 'Two problems to talk through before you would write any code, then their complexity.',
      minutes: 45,
      script: [
        { q: "Let's start with a warm-up. Given an array of integers and a target, return the indices of the two numbers that add to the target. Walk me through your approach before you write any code.", followUp: 'Now suppose the array is sorted. Can you do it without extra space?' },
        { q: 'Next one. Design a data structure that supports insert, delete and getRandom, all in O(1) average time. What are you reaching for?', followUp: 'Take me through one delete, step by step. What keeps it O(1), whichever value goes?' },
        { q: 'Last question. What are the time and space complexity of that data structure, and where would it degrade in production?' },
      ],
    },
    {
      id: 'sde-tech',
      label: 'Technical and CS fundamentals',
      desc: 'A login request end to end, processes and threads, and a slow query on a big table.',
      minutes: 40,
      script: [
        { q: 'Pick a backend project you have built. Walk me through what happens, end to end, when a user hits its login endpoint.', followUp: 'Where exactly does the session live, and what breaks if you run two instances of that server?' },
        { q: 'Explain the difference between a process and a thread, and tell me when you would deliberately choose one over the other.' },
        { q: 'You have a table with fifty million rows and a query that filters on two columns. How do you make it fast, and what does that cost you?' },
      ],
    },
    {
      id: 'sde-hr',
      label: 'HR and behavioural',
      desc: 'Yourself in ninety seconds, why a company that you pick, and what you still have to learn.',
      minutes: 25,
      script: [
        { q: 'Tell me about yourself, and keep it to about ninety seconds.', followUp: 'Now take one project you did in a team. What went wrong on it, and what did you personally do about it?' },
        { q: 'Name a company you want to intern at. Why that one, and why a software role there? Be concrete.' },
        { q: 'Where do you see the gap between what you know today and what that role needs?' },
      ],
    },
  ],
  quant: [
    { id: 'q-prob', label: 'Probability round', desc: 'Expected flips, drawing the first ace, and a broken stick.', minutes: 40, script: [ { q: 'You flip a fair coin until you see two heads in a row. What is the expected number of flips?', followUp: 'Now generalise it to k heads in a row.' }, { q: 'Three players take turns to draw one card each from a shuffled deck, and nobody puts a card back. They stop as soon as someone draws an ace. What is the probability that it is the second player?' }, { q: 'A stick is broken at two uniformly random points. What is the probability the three pieces form a triangle?' } ] },
    { id: 'q-mental', label: 'Mental maths', desc: 'Three sums in your head. The full test of 80 questions is under Mock exams.', minutes: 1, script: [ { q: 'Ready? 47 × 63.', result: 2961 }, { q: '18% of 2,450.', result: 441 }, { q: '√2809.', result: 53 } ] },
    { id: 'q-market', label: 'Market making', desc: 'Give a bid and an ask, then decide whether to move them after a trade.', minutes: 30, script: [ { q: 'I want a market on the number of countries in Africa. Give me a bid and an ask.', followUp: 'I lift your offer. Do you want to update your market?' }, { q: 'Now make me a market on the sum of the digits of my phone number.' } ] },
  ],
  consult: [
    { id: 'c-case', label: 'Case interview', desc: 'A cinema chain whose profits are falling, ending with your advice to the CEO.', minutes: 35, script: [ { q: 'Our client is a regional cinema chain with twelve properties. Profits have fallen 30% over two years while footfall is flat. What is going on?', followUp: 'Take the cost side. Which costs would you look at, and how would you size them?' }, { q: 'Ticket prices are unchanged and concession revenue per head is down 40%. What does that tell you?' }, { q: 'Give me your recommendation to the CEO in ninety seconds, with the risks.' } ] },
    { id: 'c-guess', label: 'Guesstimate round', desc: 'Size one market, defend an assumption, and check the answer another way.', minutes: 20, script: [ { q: 'How many air conditioners are sold in Chennai in a year?', followUp: 'What share of homes in Chennai do you think have an AC? Defend that number, or change it.' }, { q: 'Sanity-check your answer against something you know independently.' } ] },
    { id: 'c-pei', label: 'Personal experience interview', desc: 'One story about leading a team that disagreed, and what you would change.', minutes: 25, script: [ { q: 'Tell me about a time you led a team through disagreement.', followUp: 'What did the person who didn’t get their way say afterwards?' }, { q: 'What would you do differently if you ran that again tomorrow?' } ] },
  ],
  finance: [
    { id: 'f-apt', label: 'Aptitude and maths', desc: 'A percentage question, and which of four segments pulls a company’s revenue down.', minutes: 10, script: [ { q: 'A stock falls 20% then rises 20%. Where is it relative to where it started?' }, { q: 'A company sells in four segments. Here is each one’s revenue in the same quarter of last year and this year, in ₹ crore. A: 500, now 460. B: 300, now 310. C: 150, now 140. D: 50, now 40. Which segment drags the total down most, and by how much?' } ] },
    { id: 'f-tech', label: 'Technical and markets', desc: 'Explain a call option without formulas, then argue one market view.', minutes: 30, script: [ { q: 'Explain what a call option is to someone who has never traded. No formulas.', followUp: 'What happens to its value if volatility rises and nothing else changes?' }, { q: 'What is one market view you hold right now, and what would prove you wrong?' } ] },
    { id: 'f-hr', label: 'Fit round', desc: 'Why finance and not engineering, and what you read this morning.', minutes: 20, script: [ { q: 'Why finance and not the engineering role your degree points at?' }, { q: 'What did you read this morning?' } ] },
  ],
  aiml: [
    { id: 'a-fund', label: 'ML fundamentals', desc: 'Bias and variance in a model you trained, attention in words, and data leakage.', minutes: 35, script: [ { q: 'Explain the bias-variance tradeoff using a model you have actually trained.', followUp: 'Suppose a model’s validation loss is lower than its training loss. What could be happening?' }, { q: 'Explain attention to me without writing a single equation.' }, { q: 'How would you detect data leakage in a pipeline you inherited?' } ] },
    { id: 'a-proj', label: 'Model choice and serving', desc: 'Why that architecture, what it beat, and what changes at a hundred thousand users.', minutes: 40, script: [ { q: 'Pick the project you are proudest of. Why did you choose that architecture over the obvious baseline?', followUp: 'What was your baseline, and by how much did you beat it?' }, { q: 'What would you change if you had to serve this to a hundred thousand users tomorrow?' } ] },
    { id: 'a-code', label: 'Coding round', desc: 'One data structures problem, and how you would debug a model that never converges.', minutes: 45, script: [ { q: 'Implement a function that returns the top-k most frequent elements. Complexity target is better than O(n log n).' }, { q: 'A training loop runs but never converges. Talk me through how you would debug it.' } ] },
  ],
  fmcg: [
    { id: 'm-gd', label: 'Group discussion', desc: 'Write how you would open on an abstract topic, step in, and sum up. There is no group here.', minutes: 15, script: [ { q: 'Topic: "Is convenience making us worse at patience?" You have thirty seconds to think, then open.', followUp: 'Two people have spoken over each other. Bring the discussion back.' }, { q: 'Two minutes left. Summarise for the group.' } ] },
    { id: 'm-pi', label: 'Personal interview', desc: 'A time you changed someone’s mind, and why FMCG.', minutes: 30, script: [ { q: 'Tell me about a time you influenced someone who had no reason to listen to you.', followUp: 'What specifically did you say that changed their mind?' }, { q: 'Why FMCG, and why the supply chain side of it?' } ] },
    { id: 'm-case', label: 'Business case', desc: 'Find out why a shampoo brand is losing small towns, and plan the next quarter.', minutes: 25, script: [ { q: 'A shampoo brand is losing share in tier-2 towns while growing in metros. Diagnose it.' }, { q: 'What would you do in the next quarter, and how would you measure whether it worked?' } ] },
  ],
  core: [
    { id: 'k-tech', label: 'Core technical', desc: 'One equation from a project or lab of yours: its assumptions, limits and derivation.', minutes: 40, script: [ { q: 'Which equation have you used most, in a project or a lab? Write it down, then walk me through the assumptions behind it.', followUp: 'Which of those assumptions breaks first in a real plant?' }, { q: 'Now derive that equation, step by step. Words and plain symbols are enough.' } ] },
    { id: 'k-proj', label: 'Talking to a plant manager', desc: 'Describe your project to someone who runs a plant, and the failure you didn’t expect.', minutes: 30, script: [ { q: 'Describe your project as if I were a plant manager, not an academic.' }, { q: 'What was the failure mode you did not anticipate?' } ] },
    { id: 'k-hr', label: 'HR round', desc: 'A plant posting for two years, and why you chose core.', minutes: 20, script: [ { q: 'Are you comfortable with a plant posting for the first two years?' }, { q: 'Why core, when most of your batch is going non-core?' } ] },
  ],
}
