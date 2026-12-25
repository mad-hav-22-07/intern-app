import type { QuestionNotes } from './types'

/**
 * The project questions whose follow-up has an answer that `listeningFor` doesn't give, by the question's own text.
 * For the others, `listeningFor` and `followUp` are enough.
 */
export const PROJECT_NOTES: Record<string, QuestionNotes> = {
  'What did your model have to beat, and by how much did it beat it?': {
    answer:
      'A simple baseline by name, scored on the same test data with the same metric, and the gap. Follow-up: repeat with several splits or seeds and report the spread, or resample the test rows and look at the difference between the two models on the same rows. At 90% accuracy, chance moves one score by about ±4 points on 200 rows and ±2 on 1,000. Two models scored on the same rows can be told apart at smaller gaps, because their luck is mostly shared.',
    strong: ['Both scores, and the size of the test set'],
    mistakes: ['A baseline from a paper on other data', 'Comparing training scores', 'Choosing the best of many seeds'],
    pushOn: ['How would you check that the gap is not luck from one split?', 'How many test examples does that gap stand for?'],
    hint: 'How many test examples changed from wrong to right, and could that happen by chance?',
  },
  'Why did you report that metric? Tell me a case where it would mislead me.': {
    answer:
      'The metric is tied to what each kind of error costs. Blind spots: accuracy looks high when one class is rare; precision ignores missed cases; recall ignores false alarms; ROC AUC can look good when positives are very rare. Follow-up: if the scores are true probabilities, flag a case when its probability is above 1/(1 + 10) = 1/11, about 0.09, since the expected cost of a miss, 10p, then exceeds that of a false alarm, 1 − p. If they are not calibrated, choose the threshold with the lowest total cost on validation data.',
    strong: ['Says who pays for each error', 'Chooses the threshold on validation data, not on test data'],
    mistakes: ['Keeping 0.5', 'Raising the threshold: costly misses need a lower one', '“F1 because it is balanced”, when the costs are not'],
    pushOn: ['Which threshold would you choose if a missed case costs ten times a false alarm?', 'What would a model that always says “no” score on your metric?'],
    hint: 'At which probability do the two possible mistakes cost you the same?',
  },
  'Write down the loss your model minimises and explain each term.': {
    answer:
      'The expression for their own task, and what each term punishes. Cross-entropy: −log of the probability given to the right class. Squared error: large misses count most. An L2 term: pulls weights towards zero. Follow-up: doubling one term’s weight changes the balance, so training settles nearer to what that term wants and the others usually end higher. With an L2 term: smaller weights, a simpler fit, training error up; validation error may go either way. It is not the same as doubling the learning rate, unless it is the only term.',
    strong: ['Knows how the weight between the terms was chosen'],
    mistakes: ['Naming the metric, such as accuracy, as the loss', '“It trains faster”', 'Forgetting the regularising term that the optimiser adds'],
    pushOn: ['What happens to training if I double the weight of the last term?', 'What is the loss for one example that the model gets confidently wrong?'],
    hint: 'If one term suddenly matters twice as much, which part of the result does training give up to please it?',
  },
  'Two users press the same button at the same moment. What does your project do?': {
    answer:
      'Strong: says whether both can pass the check before either writes. A transaction alone does not stop this at PostgreSQL’s default level: both read “free”, both insert, and there are two bookings. What works: a unique constraint, with the error handled; one conditional update such as “set taken where not taken”, checking that a row changed; locking the row before reading it; or the serializable level with a retry. Follow-up: a test that sends two requests at once, held so that both have read before either writes, repeated, and checks that exactly one booking exists.',
    strong: ['The rule sits in the database, not only in the code', 'Says what the loser sees'],
    mistakes: ['“We used a transaction, so it is safe”', 'Disabling the button: that stops one user’s double click, not two users', 'A lock in memory, with two copies of the server', '“It never happened”'],
    pushOn: ['How would you write a test that proves it?', 'Both requests read “free” before either writes. What stops the second?'],
    hint: 'Between reading that it is free and writing that it is taken, what can the other request do?',
  },
  'A service your project depends on is down for an hour. What does the user see?': {
    answer:
      'What fails, what still works, a timeout so that pages don’t hang, a clear message or saved data, and how it recovers. Follow-up: retries add load to a service that is already struggling: one try plus three retries is up to 4 times the requests, and up to 4 × 4 × 4 = 64 times if three layers each do it. They also repeat work, such as charging twice, if the first request did go through. Safer: few retries, waiting longer each time with some randomness, only for requests safe to repeat or with a unique request id, and stopping for a while after many failures.',
    strong: ['Has tried it by switching the service off'],
    mistakes: ['Retrying at once until it works', 'No timeout', 'Retrying a payment or a message with no request id'],
    pushOn: ['How would a retry make things worse?', 'The request went through but the reply was lost. What does your retry do?'],
    hint: 'If every user’s app tries again at the same moment, what does the service see as it comes back?',
  },
  'Work out the main load, flow or current in your design by hand, and take me through the steps.': {
    answer:
      'A sketch in words, assumptions, the balance, numbers with units, and whether the size makes sense. Follow-up: trust neither yet. A factor of two often has a simple cause: radius for diameter, half the load in a symmetric model, peak for average (laminar pipe flow is twice as fast at the centre as on average), or supports (a central load on a beam gives a moment WL/4 if simply supported, WL/8 in the middle if both ends are fixed). A local peak can be real: a small round hole gives about 3 times the plain stress in a wide plate under tension. Check units, total load in against reactions out, then a simple case with a known answer.',
    judge: 'Judge their method. Don’t claim that a sum is wrong unless you are sure.',
    strong: ['Compares the same quantity at the same place'],
    mistakes: ['Trusting the software because it is detailed', 'Changing the hand sum until it fits', 'No units'],
    pushOn: ['Your simulation gives twice that value. Which one do you trust, and why?', 'Which assumption changes your answer most?'],
    hint: 'Before choosing, are both numbers for the same point, the same load and the same supports?',
  },
  'How do you know your simulation is right?': {
    answer:
      'Boundary conditions that match the real thing, a finer mesh or time step until the result stops changing, balances that close (forces, mass, energy), and a comparison with a hand sum, a known case or a test. A finer mesh shows that the equations are solved well, not that they are the right equations. Stress at a perfectly sharp inside corner keeps rising with a finer mesh and never settles: judge it with a real radius or away from the corner. Follow-up: name one condition, such as a “fixed” support or a heat transfer coefficient, vary it over a likely range, and give the change in the result.',
    strong: ['Gives the change in the result between two meshes'],
    mistakes: ['“It converged”: the solver finished, which does not make it right', 'A nice colour plot as proof', 'Tuning inputs until it matches the test'],
    pushOn: ['Which boundary condition were you least sure of, and how much does it matter?', 'By how much did the result change with a finer mesh?'],
    hint: 'What could be wrong in the model even if the computer solves it perfectly?',
  },
  'A digital design works in simulation but not on the board. What do you suspect first?': {
    answer:
      'Timing report first (is every path constrained, is the slack positive?), then pin assignment and voltage levels, clock and reset really arriving, signals crossing between clocks, and the synthesis warnings (latches, removed logic). Confirm by looking: a logic analyser, or a blinking LED on the clock. Follow-up: a plain RTL testbench has no gate delays, so it misses setup and hold violations; metastability from unsynchronised inputs or clock crossings; wrong pins; noisy or bouncing buttons; and start-up values that the simulation sets but the chip may not.',
    strong: ['A way to check each suspect, cheapest first'],
    mistakes: ['“The board is faulty” first', 'Rewriting code without reading the timing report', 'Synchronising each bit of a bus separately'],
    pushOn: ['Which of those would your testbench never have caught?', 'It fails only once in a few minutes. What does that point to?'],
    hint: 'What does the simulator assume about when signals arrive that a real board does not promise?',
  },
  'If you ran this process at lab scale, what changes when it is a thousand times bigger?': {
    answer:
      'For the same shape, 1,000 times the volume means 10 times the length and 100 times the surface, so 10 times less surface for each litre. Heat made by a reaction grows with volume and is removed through surface, so cooling is usually the first trouble: hot spots or runaway. Mixing takes longer, gas transfer gets harder, the flow may turn turbulent, and heating, filling and cleaning take longer. Rate constants do not change at the same temperature and composition. Follow-up: pilot the step whose behaviour can’t be calculated and does most harm if wrong, often heat removal or mixing, not everything.',
    strong: ['Works out the surface for each unit of volume', 'Says what does not change'],
    mistakes: ['“Everything scales by 1,000”', 'Saying that the kinetics change with size', 'Only cost, no physics'],
    pushOn: ['Which of these would you test in a pilot plant first?', 'How does the cooling surface for each litre change?'],
    hint: 'Double every length of a tank. What happens to its surface, and to its volume?',
  },
}
