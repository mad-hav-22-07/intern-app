import { z } from 'zod'
import { questionFiles } from './files'

export const LEVELS = ['easy', 'medium', 'hard'] as const
export type Level = (typeof LEVELS)[number]
export type Section = keyof typeof questionFiles

// Options are shuffled, so nothing may point at one by its position.
const BY_POSITION = /\bof the above\b|\b[Oo]ptions? \(?[A-D]\b/

const question = z
  .strictObject({
    id: z.string().min(1),
    topic: z.string().min(1),
    difficulty: z.enum(LEVELS),
    text: z.string().trim().min(1),
    code: z.string().min(1).optional(),
    options: z.array(z.string().trim().min(1)).length(4),
    answer: z.number().int().min(0).max(3),
    explain: z.string().trim().min(1),
  })
  .refine((q) => new Set(q.options).size === 4, { path: ['options'], message: 'Two options are the same' })
  .refine((q) => BY_POSITION.test(q.text) || ![...q.options, q.explain].some((s) => BY_POSITION.test(s)), {
    message: 'Options are shuffled, so don\'t write "all of the above" or "option B"',
  })
export type Question = z.infer<typeof question>
export type Bank = Record<Section, Question[]>

/** Throws, naming the file and the question, if anything in the bank is wrong. */
export function readBank(files: Record<Section, unknown>): Bank {
  const seen = new Set<string>()
  const read = (section: string, file: unknown) => {
    const { data, error } = z.array(question).safeParse(file)
    if (error) throw new Error(`api/data/questions/${section}.json\n${z.prettifyError(error)}`)
    for (const { id } of data) {
      if (seen.has(id)) throw new Error(`api/data/questions/${section}.json: the id ${id} is used twice`)
      seen.add(id)
    }
    return data
  }
  return Object.fromEntries(
    Object.entries(files).map(([section, file]) => [section, read(section, file)]),
  ) as Bank
}

export const bank = readBank(questionFiles)
