export type QuestionNotes = {
  /** The student reads this in the review, so nothing in it may be an order to the interviewer. */
  answer: string
  /** Orders to the interviewer about this question. No student sees them. */
  judge?: string
  strong: string[]
  mistakes: string[]
  pushOn: string[]
  hint: string
}
