import { INTERVIEWS_OPEN } from '@shared/interviewsOpen'

export type Step = {
  /** Everything on the page that fits is outlined. The box sits beside the first. */
  target: string
  title: string
  text: string
}

const links = (...paths: string[]) => paths.map((path) => `aside a[href="${path}"]`).join(', ')

const pages = INTERVIEWS_OPEN ? 'six' : 'five'

const aboutInterviews = (hasClaude: boolean) =>
  hasClaude
    ? ' In Mock interviews an AI interviewer asks you questions, follows up on what you type, and reviews your answers at the end.'
    : ' Mock interviews has rounds of interview questions to answer in writing, against the clock.'

/** In the order of the sidebar. When a page changes, check that its line here and in `pages/Guide.tsx` still holds. */
export const stepsFor = (role: string, dailyGoal: number, wide: boolean, hasClaude: boolean): Step[] => [
  {
    // On a phone this is in the bar, above the menu.
    target: `${wide ? 'aside' : '[data-bar]'} button[aria-label^="Preparing for"]`,
    title: `You’re preparing for ${role}`,
    text: wide
      ? `The ${pages} pages in this panel follow the role shown here. This is also where you switch to another of your roles, or add one.`
      : `The ${pages} pages under Prepare follow the role shown here. Press it to switch to another of your roles, or to add one. Menu, beside it, opens every page.`,
  },
  {
    target: links('/material', '/questions'),
    title: 'Study material and Question bank',
    text: `Study material is what to study for ${role}, with how far you’ve got. Question bank links to questions on other sites, by topic, and you tick the ones you’ve solved.`,
  },
  {
    target: INTERVIEWS_OPEN ? links('/practice', '/mock-interview') : links('/practice'),
    title: INTERVIEWS_OPEN ? 'Practice and Mock interviews' : 'Practice',
    text: `Practice has problems to solve here: code and SQL that we check, and cases with a worked solution${hasClaude ? ', where AI can point out what is wrong with your answer' : ''}.${INTERVIEWS_OPEN ? aboutInterviews(hasClaude) : ''}`,
  },
  {
    target: links('/mock-exam', '/attempts'),
    title: 'Mock exams and My attempts',
    text: 'Sit a timed paper or coding round, alone or against a friend. Once you finish, open it in My attempts to go over the questions and what you answered.',
  },
  {
    target: links('/blue-book', '/competitions'),
    title: 'Blue Book and Competitions',
    text: 'Blue Book has the rounds, cutoffs and stipends of companies that hired interns from IIT Madras. Competitions lists contests you can still enter, and keeps the ones you add on a calendar.',
  },
  {
    target: links('/assistant'),
    title: 'Assistant',
    text: hasClaude
      ? 'Ask about a company, a competition or what to study next. It answers from this site’s own data and can be wrong, so check what matters in the Blue Book.'
      : 'This will answer questions about companies, competitions and what to study next. It isn’t switched on yet, so use the Blue Book and Study material for now.',
  },
  {
    target: links('/forum', '/friends'),
    title: 'Forum and Friends',
    text: `Ask questions and share interview write-ups in Forum, under your name or anonymously. Add batchmates in Friends to compare streaks and challenge each other to mock exams. A challenge shows up on whatever page you’re on, but never during a paper${INTERVIEWS_OPEN ? ' or an interview' : ''}.`,
  },
  {
    // On a phone the goal on Home is behind the menu.
    target: `aside section[aria-label="Streak"]${wide ? ', [data-tour="goal"]' : ''}`,
    title: 'Your streak and daily goal',
    text: `Tick an item, solve a problem, answer today’s question, finish a mock exam${INTERVIEWS_OPEN ? ' or interview' : ''}, or post in Forum under your name, and the day counts towards your streak. Your goal is ${dailyGoal} a day. You can change it in your profile.`,
  },
]
