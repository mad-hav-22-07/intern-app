import type { BankDifficulty, BankItem } from './questionBank'
import type { RoleId } from './roles'

export const ON_COURSE_PAGE = 'Solutions on the course page'

/** One paper, quiz or problem set. The page has the PDF. */
export const mit = (
  id: string,
  path: string,
  title: string,
  difficulty: BankDifficulty,
  topics: string[],
  roles: RoleId[],
  note?: string,
): BankItem => ({
  id: `mit-${id}`,
  title,
  source: 'MIT OCW',
  url: `https://ocw.mit.edu/courses/${path}/`,
  difficulty,
  topics,
  roles,
  note,
})

/** All the exams of one course. */
export const mitExams = (course: string, title: string, topic: string, roles: RoleId[]): BankItem => ({
  id: `mit-${course}`,
  title,
  source: 'MIT OCW',
  url: `https://ocw.mit.edu/courses/${course}/pages/exams/`,
  difficulty: 'Hard',
  topics: [topic],
  roles,
})

export const gate = (
  year: number,
  paper: string,
  path: string,
  subject: string,
  topics: string[],
  roles: RoleId[] = ['core'],
): BankItem => ({
  id: `gate-${year}-${paper.toLowerCase()}`,
  title: `GATE ${year} paper: ${subject}`,
  source: 'GATE',
  url: `https://${path}`,
  difficulty: 'Hard',
  topics,
  roles,
  note: 'Official key on the GATE site',
})

export const indiaBix = (
  path: string,
  title: string,
  topic: string,
  roles: RoleId[],
  difficulty: BankDifficulty = 'Easy',
): BankItem => ({
  id: `ix-${path.replace('/', '-')}`,
  title,
  source: 'IndiaBIX',
  url: `https://www.indiabix.com/${path}/`,
  difficulty,
  topics: [topic],
  roles,
})
