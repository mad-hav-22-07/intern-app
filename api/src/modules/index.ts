import type { Module } from '../app'
import { admin } from './admin/routes'
import { attempts } from './attempts/routes'
import { assistant } from './assistant/routes'
import { bluebook } from './bluebook/routes'
import { competitions } from './competitions/routes'
import { exams } from './exams/routes'
import { feedback } from './feedback/routes'
import { forum } from './forum/routes'
import { friends } from './friends/routes'
import { interviews } from './interviews/routes'
import { marking } from './marking/routes'
import { me } from './me/routes'

export const modules: Record<string, Module> = {
  '/me': me,
  '/forum': forum,
  '/friends': friends,
  '/competitions': competitions,
  '/bluebook': bluebook,
  '/assistant': assistant,
  '/feedback': feedback,
  '/interviews': interviews,
  '/marking': marking,
  '/exams': exams,
  '/attempts': attempts,
  '/admin': admin,
}
