import type { QuestionNotes } from './types'

export const NOTES: Record<string, QuestionNotes[]> = {
  'k-tech': [
    {
      answer:
        'It depends on the equation. Strong: writes it with symbols and units, lists the assumptions, and says which held in the project. Bending stress σ = My/I: linear elastic, small deflection, plane sections stay plane, slender beam. Bernoulli: steady, constant density, no friction, along a streamline, no pump between the points. Hagen–Poiseuille ΔP = 128μLQ/(πD⁴): laminar (Re below about 2,300), fully developed, Newtonian. Exchanger Q = UA × log-mean ΔT: steady, constant U and specific heats, no loss outside. First-order CSTR C/C₀ = 1/(1 + kτ): perfectly mixed, steady, one temperature. RC charging V(1 − e^(−t/RC)): constant R and C, starts empty. Follow-up: often “clean”, “steady” or “laminar” goes first. Water at 1 m/s in a 25 mm pipe has Re about 25,000: real pressure drop is about ten times the laminar formula. Fouling of 0.0004 m²K/W cuts U from 500 to about 417 W/m²K.',
      judge: 'If their equation is not here, ask about it and don’t call it wrong.',
      strong: ['Says what each assumption removes from the equation', 'Gives a number that shows it held, such as a Reynolds number'],
      mistakes: ['Naming software in place of an equation', '“Ideal conditions” with no list', 'Bernoulli across a pump or a long rough pipe'],
      pushOn: ['Which of those assumptions breaks first in a real plant?', 'What number would you check to know that it still holds?', 'When it breaks, is your answer too high or too low?'],
      hint: 'Which terms did the full equation have before you dropped them, and what let you drop each one?',
    },
    {
      answer:
        'Words and plain symbols are enough. Bending to radius R: strain = y/R, stress = Ey/R; moment M = ∫σy dA = EI/R; so σ = My/I. Bernoulli: forces along a streamline give v dv + dp/ρ + g dz = 0; integrate with ρ constant. Pipe of radius R: force balance gives shear stress rΔP/2L; Newtonian, no slip at the wall: u = ΔP(R² − r²)/(4μL); integrate over the area: Q = πR⁴ΔP/(8μL). Log-mean ΔT: dQ = UΔT dA, ΔT is linear in Q; so Q = UA(ΔT₁ − ΔT₂)/ln(ΔT₁/ΔT₂). CSTR: in − out − reacted = 0: C₀ − C − kCτ = 0. RC: Vs = RC dv/dt + v, with v(0) = 0.',
      judge: 'For any other equation, ask for the next step, and don’t claim an error that you can’t show.',
      strong: ['Names the law it starts from', 'Points at the step where each assumption is used', 'Ends with a check: units, or a limit such as zero flow'],
      mistakes: ['Starting from the result and rearranging it', 'Forgetting the boundary condition, such as no slip or the start value'],
      pushOn: ['Which law are you starting from?', 'In which step did you use the assumption you named earlier?', 'Check it for me: do the units match, and what happens at the extreme case?'],
      hint: 'Draw one small slice of the system. What goes in, what comes out, and what has to balance?',
    },
  ],
  'k-proj': [
    {
      answer:
        'A plant manager cares about output, stops, scrap, energy, safety and cost. Strong: one or two sentences on the problem in plant terms, what the project changes on the floor, one measured result with its unit and what it was compared with, what the plant would need (money, a stop, new skills, maintenance), and what is not proved yet. About a minute to read. Simulation or lab scale must be called that. If the student works out a saving, the assumptions are stated. No result is fine if they say what the plant could decide from it.',
      strong: ['Starts with the plant’s problem, not the method', 'Every technical word is explained or gone', 'Says plainly what has only been tried in a lab or simulation'],
      mistakes: ['Opening with the method or software: “I used ANSYS to…”', 'Percentages with no starting value: “improved efficiency by 20%”', 'A saving in rupees with no working', 'Promising a plant result from a lab test', 'Talking down to the manager'],
      pushOn: ['What would I have to stop or buy to try this in my plant?', 'You gave me a percentage. Of what, and measured how?', 'What would my operators do differently on Monday?'],
      hint: 'Think of what the manager is asked about every morning. Which of those numbers does your project move?',
    },
    {
      answer:
        'One real failure in their project: what was expected, what happened, how it was noticed, the cause and how it was confirmed, what it cost in time or parts, and what changed in the design or the checks afterwards. Strong answers say why it was missed: an assumption nobody tested, a load, temperature or material not considered, a supplier part, a person using it differently. A failure in a model or a calculation counts, such as a result that kept changing as the mesh got finer. If nothing failed, the closest call or the weakest assumption will do. Small and true beats dramatic.',
      judge: 'If nothing failed, ask for the closest call or the weakest assumption.',
      strong: ['Separates the symptom from the cause', 'Shows how the cause was confirmed: a test, a measurement, a repeat', 'Names the check that would catch it earlier next time'],
      mistakes: ['“Nothing really failed”', 'A management problem, such as late parts, in place of a technical failure', 'A guessed cause told as fact', 'Blaming a teammate or the lab', 'Stopping at the fix, with no lesson'],
      pushOn: ['How did you confirm that this was the cause, and not something else that changed at the same time?', 'What was the earliest sign, and who saw it?', 'Which check would have caught it before it happened?'],
      hint: 'Think of a day when the result or the part surprised you. What had you taken for granted?',
    },
  ],
  'k-hr': [
    {
      answer:
        'There is no right yes or no. Strong: a straight answer first, then a reason that shows the student knows what a plant posting is: likely away from a big city, shifts, heat and noise, safety rules, working with operators who know more than they do. Then what they want to learn there, and one fair question back, such as which plant, what shifts, or what comes after two years. A limit stated plainly is better than a false yes.',
      judge: 'Never ask about family, marriage, health, religion or gender, and never count a stated limit against them as a person.',
      strong: ['Answers in the first sentence', 'Something that shows it is meant: an internship, a plant visit, a hard field job', 'Links two years on the floor to what they want to do later'],
      mistakes: ['“Yes, anywhere, anything” with no reason', 'Dodging: “I am flexible” and no answer', 'Calling the plant a stepping stone to the head office', 'Not knowing what the work involves'],
      pushOn: ['What do you think an ordinary day there looks like?', 'It is a night shift and a line stops. What is your part in that?', 'What would make you leave before the two years are over?'],
      hint: 'Say your honest answer first. Then: what would you learn on a plant floor that you can’t learn in an office?',
    },
    {
      answer:
        'An honest personal reason tied to something done: a course, lab, project or internship they went further with than they had to, and what in the work itself they like. Then why this company or process. Strong answers admit what non-core offers, such as pay, and say why they still choose this. It is fine to say that they looked at other roles. If their resume is mostly software, they should explain it and not hide it. Two or three sentences with one real example are enough.',
      judge: 'Don’t argue for or against core, and don’t quote pay or placement figures.',
      strong: ['One moment or piece of work that shows the interest', 'Knows what the role does day to day', 'Fair about friends who chose otherwise'],
      mistakes: ['“Passion for core since childhood” with nothing behind it', 'Running down software or consulting jobs', '“Because it is my branch”', 'Admitting that it is only a backup, or claiming no other option when their resume shows one'],
      pushOn: ['Which piece of work made you sure of that?', 'You get a software offer at a higher salary next week. What do you do?', 'What about core work do you expect to dislike?'],
      hint: 'When did you last spend more time on something in your branch than you had to? What was it?',
    },
  ],
}
