/** What the stand-in for Claude sends back all at once, after `wait` milliseconds. */
export type Whole = { status?: number; body: object; wait: number }

export const STAND_IN = 'This comes from the stand-in on this laptop, which can’t judge an answer.'

export const busy: Whole = { status: 529, body: { type: 'error', error: { type: 'overloaded_error', message: 'Overloaded' } }, wait: 500 }
