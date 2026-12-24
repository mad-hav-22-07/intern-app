import { company } from '@shared/contracts/bluebook'
import { z } from 'zod'
import { COMPANIES } from '../../../data/bluebook'
import type { Module } from '../../app'

export const bluebook: Module = (app) => {
  app.get('/companies', { schema: { response: { 200: z.array(company) } } }, () => COMPANIES)
}
