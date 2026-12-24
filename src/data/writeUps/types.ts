import type { RoleId } from '../roles'

export type WriteUpKind = 'experience' | 'guide' | 'advice' | 'practice' | 'course' | 'questions' | 'video'

/** A page on another site. We keep a title, a link and one line of our own, never its text. */
export type WriteUp = {
  title: string
  url: string
  /** Who published it. Never a student's name. */
  source: string
  /** Year and month, such as `2026-05`, or only the year. Left out when the page gives none. */
  date?: string
  kind: WriteUpKind
  /** The company published it itself. */
  official?: true
  /** Names exactly as the Blue Book prints them. Empty when it isn't about one of its companies. */
  companies: string[]
  roles: RoleId[]
  /** What a student gets from it, in one line. */
  learn: string
}

export type Finding = {
  text: string
  /** `company` when it says so itself and no link's `learn` line has it, `students` when several of them agree or disagree. */
  from: 'company' | 'students'
  /** Names exactly as the Blue Book prints them. */
  companies: string[]
  /** Addresses of pages listed in this folder. */
  sources: string[]
}
