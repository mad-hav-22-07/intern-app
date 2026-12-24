export type ProjectQuestion = {
  q: string
  /** Harder, and asked once the first answer is in. */
  followUp: string
  /** What a good answer to `q` contains. */
  listeningFor: string
}

export type ProjectGroup = 'any' | 'software' | 'ml' | 'data' | 'research' | 'hardware' | 'people'

export const GROUP_LABEL: Record<ProjectGroup, string> = {
  any: 'Any project',
  software: 'Software',
  ml: 'Machine learning',
  data: 'Data analysis',
  research: 'Research',
  hardware: 'Hardware and core',
  people: 'Team and motivation',
}

export const PROJECT_QUESTIONS: Record<ProjectGroup, ProjectQuestion[]> = {
  any: [
    {
      q: 'Explain this project to me as if I work in a different department. You have two minutes.',
      followUp: 'Now give me the same two minutes as if I had worked on it with you.',
      listeningFor: 'The problem, who had it, what was built and what came out of it, with no unexplained terms.',
    },
    {
      q: 'Which single decision in this project changed the outcome most?',
      followUp: 'What would the project look like today if you had gone the other way?',
      listeningFor: 'One decision, the options that were open at the time, and what happened because of the choice.',
    },
    {
      q: 'Pick a number on your resume from this project and tell me how you got it.',
      followUp: 'If I repeated your measurement tomorrow, how far off could my number be?',
      listeningFor: 'What was measured, against what baseline, on how much data, and who measured it.',
    },
    {
      q: 'Which part of this project did you not build yourself?',
      followUp: 'Pick one of those borrowed parts and explain how it works inside.',
      listeningFor: 'A clear line between own work, teammates’ work, libraries and borrowed code.',
    },
    {
      q: 'What was already available that did something similar, and why did you not use it?',
      followUp: 'For a real user, would you now recommend yours or the existing one?',
      listeningFor: 'Names the existing option, tried or read about it, and gives an honest reason, even if the reason was learning.',
    },
    {
      q: 'Tell me about something in this project that you got wrong and had to undo.',
      followUp: 'What was the earliest sign, and why did you not act on it then?',
      listeningFor: 'A specific mistake, how it was noticed, what it cost, and the change that fixed it.',
    },
    {
      q: 'How did you decide the project was finished?',
      followUp: 'What is the first thing that would fail if someone relied on it for a month?',
      listeningFor: 'A target or test set in advance, or an honest account of stopping because time ran out.',
    },
    {
      q: 'If I gave you two more weeks on this, what would you do on the first day?',
      followUp: 'Why did you not do that in the time you had?',
      listeningFor: 'One priority tied to the weakest part of the project, not a list of new features.',
    },
    {
      q: 'Someone new has to take over this project tomorrow. What do they need to know that is not written down?',
      followUp: 'Why is it not written down?',
      listeningFor: 'The fragile parts, the odd choices and the reasons behind them.',
    },
  ],
  software: [
    {
      q: 'Take one user action in your app and follow it from the click to the database and back.',
      followUp: 'At which of those steps would a slow network cause the worst behaviour?',
      listeningFor: 'Each step in order, including the request, checks on the server, the query and what the user sees.',
    },
    {
      q: 'Which tables did you use, and why is the data split that way?',
      followUp: 'Which query in your app is the most expensive, and what would you change for it?',
      listeningFor: 'Main tables, keys and relations, with a reason linked to how the data is read and written.',
    },
    {
      q: 'Two users press the same button at the same moment. What does your project do?',
      followUp: 'How would you write a test that proves it?',
      listeningFor: 'Knows whether a double booking or lost update can happen, and how a transaction or constraint prevents it.',
    },
    {
      q: 'Why did you choose this framework or database over the obvious alternative?',
      followUp: 'What would have to change about the project for you to switch?',
      listeningFor: 'A reason from this project’s needs, plus one real drawback of the choice.',
    },
    {
      q: 'How do you stop one logged-in user from reading another user’s data?',
      followUp: 'Where in your code could someone forget that check, and how would you find out?',
      listeningFor: 'A check on the server for every request that ties the row to the signed-in user.',
    },
    {
      q: 'Tell me about the bug in this project that took you longest to find.',
      followUp: 'What did you add so that the same kind of bug shows up sooner?',
      listeningFor: 'Symptoms, the guesses that were ruled out, the actual cause and the fix.',
    },
    {
      q: 'Your project has a hundred times more users next week. What breaks first?',
      followUp: 'How would you confirm that is the bottleneck before changing anything?',
      listeningFor: 'One named bottleneck with a rough calculation, then the smallest change that relieves it.',
    },
    {
      q: 'Think of a file you wrote for this project. What would you change if you were reviewing it?',
      followUp: 'If an AI tool wrote part of this file, which lines did you check and how?',
      listeningFor: 'A real weakness such as an unclear name, a missing error case or a function doing too much.',
    },
    {
      q: 'A service your project depends on is down for an hour. What does the user see?',
      followUp: 'How would a retry make things worse?',
      listeningFor: 'What fails, what still works, and how errors, timeouts and retries are handled.',
    },
  ],
  ml: [
    {
      q: 'What did your model have to beat, and by how much did it beat it?',
      followUp: 'How would you check that the gap is not luck from one split?',
      listeningFor: 'A simple baseline scored on the same data with the same metric, and the size of the gap.',
    },
    {
      q: 'Why is this a machine learning problem at all? Could a few rules have done it?',
      followUp: 'At what accuracy would you give up the model and ship the rules?',
      listeningFor: 'What rules would miss, or an honest admission that rules would have been enough.',
    },
    {
      q: 'How did you split the data, and how could information from the test set have leaked into training?',
      followUp: 'Your test score drops sharply after you fix a leak. What do you put on your resume?',
      listeningFor: 'A split that matches how the model would be used, and checks for duplicates, time order and preprocessing.',
    },
    {
      q: 'Why did you report that metric? Tell me a case where it would mislead me.',
      followUp: 'Which threshold would you choose if a missed case costs ten times a false alarm?',
      listeningFor: 'Links the metric to the cost of each kind of error, and knows its blind spot.',
    },
    {
      q: 'Describe an example your model gets wrong. Why does it fail there?',
      followUp: 'Would more data fix that group of errors, or something else?',
      listeningFor: 'Has looked at individual errors, grouped them, and has a tested or testable cause.',
    },
    {
      q: 'Write down the loss your model minimises and explain each term.',
      followUp: 'What happens to training if I double the weight of the last term?',
      listeningFor: 'The correct expression, what each term punishes, and why it suits the task.',
    },
    {
      q: 'Which part of your model could you remove without hurting the result?',
      followUp: 'Then why is that part still there?',
      listeningFor: 'An ablation, or a clear description of how one would be run and what is expected.',
    },
    {
      q: 'If you started from a pretrained model, what did you change, and what did it already know?',
      followUp: 'How do you know your test examples were not in its original training data?',
      listeningFor: 'Which layers or prompts were changed, on what data, and how the untouched model scored.',
    },
    {
      q: 'Suppose your model is in daily use and its results slowly get worse. How would you find out, and what would you check first?',
      followUp: 'What would you monitor if true labels only arrive after three months?',
      listeningFor: 'A signal to watch, how fresh labels are collected, and a comparison of new inputs with training inputs.',
    },
  ],
  data: [
    {
      q: 'Where did this data come from, and who is missing from it?',
      followUp: 'How would your conclusion change if the missing group behaved in the opposite way?',
      listeningFor: 'The source, how it was collected, and which groups or periods are under-represented.',
    },
    {
      q: 'What did you do with missing values and outliers, and what else did you consider?',
      followUp: 'How would the result move if you had dropped those rows instead?',
      listeningFor: 'A choice based on why values were missing, and a check of how much it affected the result.',
    },
    {
      q: 'What decision could someone make from your analysis that they could not make before?',
      followUp: 'What would make you tell them not to act on it?',
      listeningFor: 'A named person, a decision, and the finding that supports it.',
    },
    {
      q: 'You found that two things move together. What else could explain it?',
      followUp: 'You cannot run an experiment. What is your next best option?',
      listeningFor: 'At least one confounder or reverse cause, and what data or test would separate them.',
    },
    {
      q: 'Which chart from this project would you show me first, and what should I notice?',
      followUp: 'How could the same data be drawn to suggest the opposite?',
      listeningFor: 'One chart with a single point, clear axes, and awareness of what it hides.',
    },
    {
      q: 'How did you check that your numbers were right before you shared them?',
      followUp: 'What error would all of those checks still miss?',
      listeningFor: 'Row counts after joins, totals compared with another source, and a few cases checked by hand.',
    },
  ],
  research: [
    {
      q: 'What was not known before your project, and what is known now?',
      followUp: 'Which earlier paper comes closest, and what does yours add?',
      listeningFor: 'A narrow question and a modest, exact claim about what the work showed.',
    },
    {
      q: 'Which part of this was your professor’s idea and which part was yours?',
      followUp: 'Tell me about a suggestion from your guide that you argued against.',
      listeningFor: 'Credits the guide fairly and points to specific choices or experiments of their own.',
    },
    {
      q: 'Is there a published result to compare yours with? If the two differed, how did you find out why?',
      followUp: 'At what point would you conclude that the paper is wrong?',
      listeningFor: 'A systematic comparison of settings, data and assumptions, changing one thing at a time.',
    },
    {
      q: 'What is the weakest link in your argument?',
      followUp: 'What single experiment would strengthen it most, and why has it not been done?',
      listeningFor: 'Names a real limit, such as sample size, an assumption or a missing control, and its effect.',
    },
    {
      q: 'Explain the main equation or method in your project in plain words, without naming it.',
      followUp: 'Now derive the simplest special case.',
      listeningFor: 'The idea in plain words, what goes in, what comes out, and when it stops being valid.',
    },
    {
      q: 'If your project ended without a positive result, why should I count it as work?',
      followUp: 'How do you know the idea failed and not your implementation?',
      listeningFor: 'What was ruled out, how carefully, and what the next person can skip because of it.',
    },
    {
      q: 'Why should a company that will never publish papers care about this project?',
      followUp: 'What would you have done differently with a three-month deadline and a paying customer?',
      listeningFor: 'A skill or finding that carries over, stated without overselling the research.',
    },
  ],
  hardware: [
    {
      q: 'What were the target numbers for this design, and which did you miss?',
      followUp: 'Which target would you relax first to save cost, and who has to agree?',
      listeningFor: 'Specifications with units, measured values beside them, and the reason for any miss.',
    },
    {
      q: 'Work out the main load, flow or current in your design by hand, and take me through the steps.',
      followUp: 'Your simulation gives twice that value. Which one do you trust, and why?',
      listeningFor: 'A free-body, balance or circuit sketch, stated assumptions and an answer of the right order.',
    },
    {
      q: 'How do you know your simulation is right?',
      followUp: 'Which boundary condition were you least sure of, and how much does it matter?',
      listeningFor: 'Boundary conditions, a mesh or time-step check, and a comparison with a hand calculation or test.',
    },
    {
      q: 'Why this material or component and not a cheaper one?',
      followUp: 'The supplier stops making it. What do you change in the rest of the design?',
      listeningFor: 'The property that decided it, the options compared, and cost or availability.',
    },
    {
      q: 'Your prototype has just failed on the bench. Walk me through the first hour.',
      followUp: 'You cannot reproduce the fault. What do you do next?',
      listeningFor: 'Checks power, connections and simple faults first, measures at known points, and changes one thing at a time.',
    },
    {
      q: 'Your controller works in the lab. What happens when a sensor gives a wrong reading?',
      followUp: 'How would you tell a wrong reading from a real sudden change?',
      listeningFor: 'How the fault is detected, the safe state, and what the system does until it clears.',
    },
    {
      q: 'A digital design works in simulation but not on the board. What do you suspect first?',
      followUp: 'Which of those would your testbench never have caught?',
      listeningFor: 'Timing, clock crossing, reset and pin constraints, with a way to check each one.',
    },
    {
      q: 'If you ran this process at lab scale, what changes when it is a thousand times bigger?',
      followUp: 'Which of these would you test in a pilot plant first?',
      listeningFor: 'Heat removal, mixing, mass transfer or handling, with the reason it does not scale evenly.',
    },
    {
      q: 'How would your part actually be made, and how would you inspect it?',
      followUp: 'Which dimension have you made tighter than it needs to be?',
      listeningFor: 'A suitable process, the tolerances that matter, and one measurement that would reject a bad part.',
    },
  ],
  people: [
    {
      q: 'One person on your team stopped doing their share. What did you do?',
      followUp: 'What would that person say about how you handled it?',
      listeningFor: 'Asked them directly and early, found the cause, changed the plan, and kept the facts fair.',
    },
    {
      q: 'Describe a technical disagreement in your team that you lost.',
      followUp: 'Looking back, who was right?',
      listeningFor: 'States the other view fairly, how it was settled, and that the decision was then supported.',
    },
    {
      q: 'Tell me about work you had to hand over or take over in the middle of a project.',
      followUp: 'What would you insist on in the next handover?',
      listeningFor: 'What was passed on, what got lost, and what was done to recover it.',
    },
    {
      q: 'When you led a team that did not report to you, how did you get people to deliver?',
      followUp: 'Tell me about one person this did not work on.',
      listeningFor: 'Specific actions such as smaller tasks, visible deadlines and helping with blockers, with the result.',
    },
    {
      q: 'Your projects point to one field and this role is in another. Why are you here?',
      followUp: 'If you had an offer in your own branch today, what would you do?',
      listeningFor: 'An honest reason, one step already taken towards this role, and something from the old field that helps.',
    },
    {
      q: 'Think of a team you want to join. Which of your projects is closest to what it does, and where does the similarity end?',
      followUp: 'What would you need to learn in your first two weeks to close that gap?',
      listeningFor: 'Has read about the team’s work, makes one real link and admits the differences.',
    },
  ],
}
