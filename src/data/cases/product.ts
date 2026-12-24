import type { CaseText } from '.'

export const TEXTS: Record<string, CaseText> = {
  'pc-orders-fell': {
    prompt: 'Kadaiyil is a grocery delivery app. Completed orders fell from 1,00,000 to 88,000 in one week. The marketing head wants to send everyone a discount. You are the product manager. What do you do first?',
    tables: [
      {
        head: ['Completed orders', 'Last week', 'This week'],
        rows: [
          ['Android', '80,000', '66,000'],
          ['iPhone', '20,000', '22,000'],
        ],
      },
      {
        head: ['Android, step by step', 'Last week', 'This week'],
        rows: [
          ['Visits', '10,00,000', '10,00,000'],
          ['Baskets', '2,00,000', '2,00,000'],
          ['Arrivals at payment', '1,00,000', '1,00,000'],
        ],
      },
      {
        head: ['Android, by payment', 'Attempts each week', 'Completed last week', 'Completed this week'],
        rows: [
          ['UPI', '70,000', '57,400', '43,400'],
          ['Cards', '20,000', '15,000', '15,000'],
          ['Cash on delivery', '10,000', '7,600', '7,600'],
        ],
      },
      {
        head: ['Android UPI this week, by app version', 'Attempts', 'Paid'],
        rows: [
          ['Version 8.1', '35,000', '28,700'],
          ['Version 8.2, released on Monday', '35,000', '14,700'],
        ],
      },
      {
        rows: [
          ['Average order value', '₹450'],
        ],
      },
    ],
    followUps: [
      {
        question: 'What would you ask before looking for causes?',
        answer: 'Whether the way orders are counted has changed, whether the week had a holiday, and whether the fall is the same on every phone, city and payment method.',
      },
      {
        question: 'Where in the order process are people lost?',
        answer: 'At payment, on Android only. As many people reached the payment page as before, but 66% of them paid instead of 80%.',
      },
      {
        question: 'How narrow can you make the cause?',
        answer: 'UPI payments in app version 8.2. They succeed 42% of the time. On version 8.1 they still succeed 82% of the time, and cards and cash are unchanged.',
      },
      {
        question: 'What do you tell the marketing head?',
        answer: 'A discount would send more people to a payment page that fails. Fix the page first, then write to those whose payment failed.',
      },
    ],
    solution: [
      'Check the total: Android went from 80,000 to 66,000 and iPhone from 20,000 to 22,000. 66,000 + 22,000 = 88,000. The whole fall is on Android.',
      'Visits, baskets and arrivals at the payment page did not change on Android, so interest and prices are not the reason.',
      'Payment success last week: 80,000 ÷ 1,00,000 = 80%. This week: 66,000 ÷ 1,00,000 = 66%.',
      'By method: cards stayed at 15,000 and cash at 7,600. UPI fell from 57,400 to 43,400 out of 70,000 attempts. The loss is 57,400 − 43,400 = 14,000 orders, which is all of it.',
      'UPI success last week: 57,400 ÷ 70,000 = 82%. This week: 43,400 ÷ 70,000 = 62%.',
      'By version: 8.1 had 28,700 ÷ 35,000 = 82%, the same as before. 8.2 had 14,700 ÷ 35,000 = 42%.',
      'Cause: something in version 8.2 breaks the UPI step, for example the return from the payment app. Repeat it on a phone to be sure.',
      'Do now: stop the release of 8.2, switch the old payment step back on, and refund anyone who was charged without an order.',
      'Cost of a week: 14,000 × ₹450 = ₹63 lakh of orders.',
      'Later: add an alert on payment success for each app version, and release to 5% of users before everyone.',
    ],
    mistakes: [
      'Listing twenty possible causes before cutting the numbers by phone and payment method.',
      'Stopping at "Android is down" without finding which step and which version.',
      'Saying the total fell by 12,000 and missing that iPhone growth hid part of a 14,000 fall.',
    ],
  },
  'pc-time-spent-fell': {
    prompt: 'Seidhiyo is a news app. Average time per daily user fell from 10 minutes to about 8.6 after a campaign aimed at college students. The editor says the new layout, released in the same week, is to blame. Is it?',
    tables: [
      {
        head: ['Daily users', 'People', 'Minutes each'],
        rows: [
          ['Before the campaign', '1,00,000', '10'],
          ['Now, from before the campaign', '1,00,000', '10'],
          ['Now, from the campaign', '30,000', '4'],
        ],
      },
      {
        rows: [
          ['Campaign', '₹30 lakh for 2,00,000 installs'],
          ['Advertising income', '₹0.05 for each minute read'],
          ['New layout', 'Shown to all users'],
        ],
      },
    ],
    followUps: [
      {
        question: 'How would you tell the layout from the campaign?',
        answer: 'Look at old users and new users separately. Both see the new layout, but only the new ones came from the campaign.',
      },
      {
        question: 'What does the split show?',
        answer: 'Old users still spend 10 minutes. The 30,000 new daily users spend 4, which pulls the average down. Old users read as much as they did before.',
      },
      {
        question: 'Is a falling average bad here?',
        answer: 'Not by itself. Total reading rose by 12%, from 10 lakh to 11.2 lakh minutes a day. Report total minutes and time per user for each group, and stop using one average.',
      },
      {
        question: 'Was the campaign worth its ₹30 lakh?',
        answer: 'Not yet. It brings in about ₹1.8 lakh a month, so it needs nearly 17 months to pay back, and that assumes all 30,000 stay.',
      },
    ],
    solution: [
      'Daily users after the campaign: 1,00,000 + 30,000 = 1,30,000.',
      'Reading by old users: 1,00,000 × 10 = 10,00,000 minutes. By new users: 30,000 × 4 = 1,20,000 minutes.',
      'New average: 11,20,000 ÷ 1,30,000 ≈ 8.6 minutes. The change in who uses the app explains the whole fall.',
      'Old users have the new layout too and did not change, so there is no sign that the layout did harm. To be certain, show the old layout to a random tenth of users for two weeks.',
      'Total reading: 11,20,000 ÷ 10,00,000 = 112% of what it was.',
      'Campaign: 2,00,000 installs cost ₹30 lakh, so ₹30 lakh ÷ 2,00,000 = ₹15 each. Still reading daily: 30,000 ÷ 2,00,000 = 15%.',
      'Cost of each daily reader: ₹30 lakh ÷ 30,000 = ₹100.',
      'Income from a new reader: 4 × ₹0.05 = ₹0.20 a day, and 30 × ₹0.20 = ₹6 a month.',
      'All of them: 30,000 × ₹6 = ₹1.8 lakh a month. Time to pay back: ₹30 lakh ÷ ₹1.8 lakh ≈ 16.7 months.',
      'An old reader brings in 30 × 10 × ₹0.05 = ₹15 a month. If new readers reached 8 minutes, the payback would halve.',
      'Next step: pause the campaign, talk to twenty of the new readers about what they came for, and try a student section before spending more.',
    ],
    mistakes: [
      'Blaming the layout because it came out in the same week.',
      'Treating a lower average as proof that people read less.',
      'Judging the campaign by installs, when 85% of them did not become daily readers.',
    ],
  },
  'pc-study-reminders': {
    prompt: 'Padikkoot is an app where students study together in small online groups. The team tested reminders: half of 20,000 students, picked at random, got them for four weeks. Sessions went up 10%. Should the reminders go to everyone?',
    tables: [
      {
        head: ['', 'Without reminders', 'With reminders'],
        rows: [
          ['Students', '10,000', '10,000'],
          ['Sessions per student per week', '3.0', '3.3'],
          ['Turned off all notifications', '4%', '9%'],
          ['Active in week four', '30%', '29%'],
        ],
      },
    ],
    followUps: [
      {
        question: 'What single number would you use to judge this app, and why?',
        answer: 'Study sessions completed per student per week, counting only sessions of at least 20 minutes. It goes up only when students do what they came for. Time in the app or messages sent can rise without any studying.',
      },
      {
        question: 'Which numbers would you watch so that you do not do harm?',
        answer: 'The share who turn off notifications, the share still active in week four, and complaints. Turning off notifications is hard to undo.',
      },
      {
        question: 'Read the test for me.',
        answer: 'Sessions rose from 3.0 to 3.3 a week. Those who turned off notifications rose from 4% to 9%, which is 500 more students. Students active in week four went from 30% to 29%, too small a gap to be sure about.',
      },
      {
        question: 'So what do you decide?',
        answer: 'Do not send this version to everyone. Test a gentler one: a reminder only when the student has agreed a time with the group, and at most three a week.',
      },
    ],
    solution: [
      'Sessions per student: 3.3 ÷ 3.0 = 110%, a rise of 10%.',
      'Extra sessions in the test group: 10,000 × 0.3 = 3,000 a week.',
      'Turned off notifications: 10,000 × 9% = 900 with reminders, against 10,000 × 4% = 400 without. That is 900 − 400 = 500 more students who can no longer be reached.',
      'Extra sessions gained for each student who switched off: 3,000 ÷ 500 = 6 a week.',
      'Is the week-four gap real? The usual error on a difference between two groups of 10,000 at about 30% is the square root of 2 × 0.3 × 0.7 ÷ 10,000, which is about 0.65 points. A gap of 1 point is about 1.5 times that, so it could be chance.',
      'The same check on notifications gives an error of about 0.35 points against a gap of 5 points. That one is real.',
      'So the test shows a sure gain now and a sure loss of reach, with a hint of students leaving. Four weeks is too short to see where that ends.',
      'One flaw: students study in groups, so a reminder to one can bring in friends who got none, and the test may understate the effect. Next time, pick whole groups at random.',
      'Decision: hold the release. Run the gentler version for eight weeks with the same three numbers. Write down beforehand what result would make you release it, for example sessions up by at least 5% and notifications turned off by no more than 5%.',
    ],
    mistakes: [
      'Releasing because the main number went up.',
      'Calling the 1-point fall in week four proof, or ignoring it. Say how sure you are.',
      'Choosing daily opens as the main number for a study app.',
    ],
  },
  'pc-hospital-waiting': {
    prompt: 'A government hospital sees 900 outpatients a day. Most come before it opens at 9 am and wait for hours. Design something that shortens the wait. Many patients are older, some do not read, and not everyone has a smartphone.',
    tables: [
      {
        rows: [
          ['Outpatient hours', '9 am to 5 pm'],
          ['Doctors seeing patients at any time', '10'],
          ['Time per patient', '5 minutes'],
          ['Patients already waiting at 9 am', '600 of 900'],
          ['Patients with a smartphone in the family (hospital survey)', '55%'],
        ],
      },
    ],
    followUps: [
      {
        question: 'Is the hospital short of doctors?',
        answer: 'Not on these numbers, but only just. Ten doctors can see 120 patients an hour, so 900 take 7.5 hours of an 8-hour day. The wait comes from 600 people arriving at the start.',
      },
      {
        question: 'Who are you designing for first?',
        answer: 'Older patients who come from outside the city with a family member. If it works for someone with a basic phone who does not read much, it works for the rest.',
      },
      {
        question: 'What would you build?',
        answer: 'A token with a one-hour arrival time. Patients get it by phone call, at a village health centre, or at the counter at the end of the last visit. A screen and a spoken call in the hall show whose turn it is.',
      },
      {
        question: 'How will you know it works?',
        answer: 'The middle waiting time, and the time that nine in ten patients stay below. Also check patients without a phone separately, and how many tokens are not used.',
      },
    ],
    solution: [
      'Capacity: 10 doctors, 5 minutes each patient. 10 × 60 ÷ 5 = 120 patients an hour. Time needed: 900 ÷ 120 = 7.5 hours.',
      'Today: 600 people are waiting at 9 am. The last of them is seen after 600 ÷ 120 = 5 hours.',
      'So the thing to change is when people arrive. More doctors would cost far more, and the morning queue would still form.',
      'Give 100 tokens for each of the eight hours: 8 × 100 = 800. Keep 900 − 800 = 100 places for people who walk in.',
      'That leaves 120 − 100 = 20 places an hour for walk-ins and urgent cases.',
      'If patients come in their hour, most wait under an hour, compared with up to five hours now.',
      'How tokens are given: a phone line that speaks the local language and asks for a number to be pressed, staff at health centres, and the counter when a patient is told to come again.',
      "In the hall: large numbers in the colour of the doctor's room, read aloud. Staff can move a very sick patient ahead.",
      'What can go wrong: people arrive early anyway because they do not trust the time. In the first weeks, volunteers at the gate should tell them their hour, and it has to be kept.',
      'Start with one department for a month. Measure from arrival to seeing the doctor, not from the token time.',
      'Leave out for now: an app, medical records and online payment. None of them shortens the queue.',
    ],
    mistakes: [
      'Starting with an app when the prompt says many patients do not have a smartphone.',
      'Asking for more doctors without checking capacity.',
      'Shutting out people who arrive without a token.',
    ],
  },
  'pc-signed-up-never-saved': {
    prompt: 'Siruvest is an app for saving small amounts each month. Of 1,00,000 people who signed up, 18,000 have put in any money. You have one team for the next few weeks and three ideas. Which do you build first?',
    tables: [
      {
        head: ['Step', 'People'],
        rows: [
          ['Signed up', '1,00,000'],
          ['Finished the identity check', '60,000'],
          ['Linked a bank account', '45,000'],
          ['Put money in', '18,000'],
        ],
      },
      {
        head: ['Why they linked a bank but put nothing in', 'Share'],
        rows: [
          ['Did not know how much', '40%'],
          ['Feared the money would be locked', '35%'],
          ['Meant to do it later', '25%'],
        ],
      },
      {
        head: ['Idea', "Who would act (the team's guess)", 'Work needed'],
        rows: [
          ['A. Say clearly that money can be withdrawn any day, and let people start with ₹100', '30% of the people whose reason it answers', '2 weeks'],
          ['B. Suggest an amount to save, based on income', '20% of the people whose reason it answers', '3 weeks'],
          ['C. Let people retake a failed identity photo', '10% of those who stopped at the identity check', '6 weeks'],
        ],
      },
    ],
    followUps: [
      {
        question: 'Where do people stop?',
        answer: '40,000 do not finish the identity check, 15,000 of the rest do not link a bank account, and 27,000 of those who link one do not put money in.',
      },
      {
        question: 'The largest loss is at the identity check. Why not start there?',
        answer: 'Fixing it takes six weeks and brings about 1,200 more savers, because many who get through still stop later. The withdrawal message takes two weeks and may bring about 2,800.',
      },
      {
        question: 'How sure are you about those figures?',
        answer: 'Not very. The share who would act is a guess, so run each idea on a small group first. If idea A works only half as well as guessed, A and B come out level per week of work, so starting with A risks little.',
      },
      {
        question: 'What would you refuse to do here?',
        answer: 'Hide the risk, make withdrawal hard to find, or set a large amount as the default. People are trusting the app with their first savings.',
      },
    ],
    solution: [
      'Finish the identity check: 60,000 ÷ 1,00,000 = 60%. Link a bank: 45,000 ÷ 60,000 = 75%. Put money in: 18,000 ÷ 45,000 = 40%.',
      'People who linked a bank but put nothing in: 45,000 − 18,000 = 27,000.',
      'Idea A, say clearly that money can be withdrawn any day, and let people start with ₹100. It speaks to the 35% who fear their money will be locked. 27,000 × 35% = 9,450 people. If 30% act: 9,450 × 30% = 2,835 new savers.',
      'Idea B, suggest an amount from their income. It speaks to the 40% who do not know how much. 27,000 × 40% = 10,800 people. If 20% act: 10,800 × 20% = 2,160 new savers.',
      'Idea C, let people retake a failed identity photo. 40,000 stopped there. If 10% more finish: 40,000 × 10% = 4,000 people. After the later steps: 4,000 × 75% × 40% = 1,200 new savers.',
      'Per week of work: A gives 2,835 ÷ 2 ≈ 1,418. B gives 2,160 ÷ 3 = 720. C gives 1,200 ÷ 6 = 200.',
      'If A works half as well: 1,418 ÷ 2 = 709 a week, about the same as B. So A first and B next is a safe order.',
      'Measure: the share of people who put money in within seven days of linking a bank, and how many still have it there after 60 days.',
      'Do C later. It becomes worth more once the later steps lose fewer people.',
    ],
    mistakes: [
      'Going for the biggest drop without following those people through the later steps.',
      'Ignoring how long each idea takes.',
      'Celebrating first deposits when people take the money out the next week.',
    ],
  },
  'pc-hostel-laundry': {
    prompt: 'A hostel has 400 students and 12 washing machines, and on Sundays there is always a queue. The warden is ready to buy more machines. What would you design instead, if anything?',
    tables: [
      {
        rows: [
          ['Loads per student', '1.5 a week'],
          ['Share of loads done on Sunday', '40%'],
          ['Wash time', '45 minutes'],
          ['Average time before clothes are taken out', '15 minutes'],
          ['Laundry hours', '7 am to 11 pm, every day'],
        ],
      },
    ],
    followUps: [
      {
        question: 'Are there enough machines?',
        answer: 'For the week, yes: 600 loads against room for 1,344. For Sunday, no: 240 loads against 192.',
      },
      {
        question: 'What wastes the most time on a Sunday?',
        answer: 'Finished clothes sitting in the machine for about 15 minutes, a quarter of every hour, and people walking down only to find all the machines busy.',
      },
      {
        question: 'What would you build with one week and no money?',
        answer: 'A page that shows which machines are free, opened from a code stuck on each machine. A student scans it to start a 45-minute timer and gets a message when it ends.',
      },
      {
        question: 'How will you know whether it worked?',
        answer: 'Count Sunday loads, how long clothes stay in a finished machine, and how many students find a free one on the first try. Compare two Sundays before and after.',
      },
    ],
    solution: [
      'Loads in a week: 400 × 1.5 = 600.',
      'One machine: open 16 hours, and each load takes 45 + 15 = 60 minutes with the clothes left inside. That is 16 loads a day.',
      'All machines: 12 × 16 = 192 loads a day, and 7 × 192 = 1,344 a week. The week is less than half full.',
      'Sunday: 40% of 600 loads. 600 × 40% = 240, which is 240 − 192 = 48 more than the machines can take.',
      'If clothes are taken out within 5 minutes: 16 hours is 960 minutes, and 960 ÷ (45 + 5) = 19.2, so 19 full loads a machine. 12 × 19 = 228 loads. Better, but still 12 short.',
      "So also move some loads to other days. If one in four Sunday loads moves: 240 × 25% = 60 loads leave Sunday. 240 − 60 = 180, which fits even at today's pace.",
      'Design: a page with 12 boxes, each free, busy with minutes left, or finished. Scan to start, and a message when done. Show how full each evening usually is, so that Tuesday looks better than Sunday.',
      'Buying instead: to serve 240 loads at 16 a machine needs 240 ÷ 16 = 15 machines, so three more that would stand idle for most of the week.',
      'Keep a paper sheet by the door for anyone without a phone at hand.',
    ],
    mistakes: [
      'Agreeing to buy machines before counting loads.',
      'Designing a booking system with slots. People miss slots, and then machines stand empty.',
      'Forgetting the clothes left inside. That is the cheapest thing to fix.',
    ],
  },
}
