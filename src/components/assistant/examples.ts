import type { RoleId } from '@/data/roles'

type Example = { about: string; question: string }

const CONTESTS = 'Which contests can I enter this week?'
const CASES = 'Which case competitions close next?'
const WEEKS = 'I have three weeks before the online tests. Where do I start?'

/** One question for each kind of thing it can look up. The companies are all in the Blue Book under that role. */
const FOR_ROLE: Record<RoleId, [company: string, numbers: string, prepare: string, competitions: string]> = {
  sde: ['What does Google ask in its interviews?', 'What CGPA cutoff do SDE companies usually set?', WEEKS, CONTESTS],
  quant: ['What are the rounds at Optiver?', 'Which quant firms take mechanical students?', 'How should I practise for a mental maths test?', CONTESTS],
  consult: ['What are the rounds at Bain?', 'What CGPA cutoff do consulting firms usually set?', 'I have never solved a case. Where do I start?', CASES],
  finance: ['What do Barclays interviews cover?', 'Which finance companies take every branch?', 'What should I know about valuation before an interview?', CASES],
  aiml: ['What does American Express ask data science interns?', 'What stipend do data science internships usually pay?', 'What do interviewers ask about an ML project?', 'Which hackathons can I still enter?'],
  fmcg: ['What are the rounds at Hindustan Unilever?', 'How many FMCG companies hold a group discussion?', 'How do I practise for a group discussion?', CASES],
  core: ['What does Applied Materials ask in its interviews?', 'Which core companies take mechanical students?', 'How should I revise my core subjects for a technical interview?', 'Which competitions close this month?'],
}

export function examplesFor(role: RoleId | undefined): Example[] {
  const [company, numbers, prepare, competitions] = FOR_ROLE[role ?? 'sde']
  return [
    { about: 'One company', question: company },
    { about: 'Every company', question: numbers },
    { about: 'What to study', question: prepare },
    { about: 'Competitions', question: competitions },
  ]
}

export const examplesAbout = (company: string): Example[] => [
  { about: 'Rounds', question: `What are the rounds at ${company}, and what do they ask?` },
  { about: 'Cutoff and pay', question: `What cutoff and stipend did ${company} give?` },
  { about: 'What to study', question: `How should I prepare for ${company}?` },
]
