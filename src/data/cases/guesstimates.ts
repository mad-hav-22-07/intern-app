import type { CaseText } from '.'

export const TEXTS: Record<string, CaseText> = {
  'pc-chai-on-campus': {
    prompt: 'A residential college campus has about 10,000 students and 2,000 staff. How many cups of tea and coffee are sold there on a normal weekday? Leave out what the mess serves with meals.',
    followUps: [
      {
        question: 'Who is buying? Split them before you give a number.',
        answer: 'Students, staff, and people who come in for the day such as contract workers and visitors. Each group buys a different amount, so one average for everybody hides the answer.',
      },
      {
        question: 'How would you check your total without using the same numbers?',
        answer: "Count from the seller's side: number of outlets, busy and quiet hours, and cups an hour in each.",
      },
      {
        question: 'What changes on a Sunday?',
        answer: 'Most staff and day workers are away, and students get up late. Cut those two groups first, then lower the student figure a little.',
      },
    ],
    solution: [
      'Split the buyers into students, staff, and people who come in for the day.',
      'Students: the mess already gives tea twice a day, so assume 40% buy outside, and those who do buy 1.5 cups. 10,000 × 40% × 1.5 = 6,000 cups.',
      'Staff: they have no mess tea, so assume 60% buy, at 2 cups each. 2,000 × 60% × 2 = 2,400 cups.',
      'Contract workers and visitors: assume 1,000 people at one cup each. 1,000 × 1 = 1,000 cups.',
      'Total: 6,000 + 2,400 + 1,000 = 9,400 cups.',
      "Check from the seller's side. Say there are 10 outlets, each with 4 busy hours at 120 cups an hour (one every 30 seconds) and 10 quiet hours at 40. One outlet: 4 × 120 + 10 × 40 = 880 cups. All outlets: 10 × 880 = 8,800 cups.",
      'The two methods are about 6% apart, so answer "about 9,000 cups a day".',
    ],
    mistakes: [
      'Counting the tea that the mess serves, after being told to leave it out.',
      'Giving 9,400 as if it were exact. Round it and say which assumption matters most (the 40%).',
      'Stopping without a second method.',
    ],
  },
  'pc-auto-trips-chennai': {
    prompt: 'How many trips do auto-rickshaws make in Chennai in a day?',
    followUps: [
      {
        question: 'Will you start from the drivers or from the passengers?',
        answer: "Either works. Starting from the drivers is easier, because one driver's day is simple to picture. Keep the passenger side for the check.",
      },
      {
        question: "Does the driver's income look right under your numbers?",
        answer: '15 trips at about ₹80 each is ₹1,200 a day before fuel and rent, which is believable. If it had come to ₹5,000, the trip count would be wrong.',
      },
      {
        question: 'Your two answers differ. Which one do you trust?',
        answer: 'The driver side, since hours and trip length are easier to judge than the share of all travel that goes by auto. Give a range rather than hiding the gap.',
      },
    ],
    solution: [
      'Population: take greater Chennai as 1.2 crore people.',
      'Autos: assume one for every 120 people. 1.2 crore ÷ 120 = 1 lakh autos.',
      'On the road: some are under repair or resting, so assume 80%. 1 lakh × 80% = 80,000 autos.',
      "One driver's day: 10 hours out, with a passenger half of that time. 10 × 60 × 50% = 300 minutes.",
      'A trip of about 5 km in city traffic takes 20 minutes. 300 ÷ 20 = 15 trips.',
      'City total: 80,000 × 15 = 12 lakh trips.',
      'Check from passengers: assume 1.5 motorised trips per person per day and an 8% share for autos. 1.2 crore × 1.5 × 8% = 14.4 lakh passenger trips.',
      'With 1.5 passengers in an auto on average: 14.4 lakh ÷ 1.5 = 9.6 lakh auto trips.',
      'Answer: roughly 10 to 12 lakh trips a day.',
    ],
    mistakes: [
      'Forgetting the time spent empty. That doubles the answer.',
      'Treating passenger trips and auto trips as the same thing.',
      'Using all registered autos as if every one is out every day.',
    ],
  },
  'pc-washing-machines-a-year': {
    prompt: 'How many washing machines are sold to homes in India in a year?',
    followUps: [
      {
        question: 'What are the reasons somebody buys one?',
        answer: 'To replace an old machine, or because the home never had one. Those are two separate sums.',
      },
      {
        question: 'Which assumption moves your answer the most?',
        answer: 'How long a machine lasts. At 10 years instead of 12, replacements alone rise from about 51 lakh to about 61 lakh.',
      },
      {
        question: 'A manufacturer wants to use this figure. What would you find out first?',
        answer: 'The share of homes that own one today, split by city and village, because surveys publish it. That replaces the weakest guess.',
      },
    ],
    solution: [
      'Homes: 144 crore people at 4.5 to a home. 144 crore ÷ 4.5 = 32 crore homes.',
      'City and village: assume 35% of homes are in cities. 32 crore × 35% = 11.2 crore city homes, which leaves 20.8 crore in villages.',
      'Owners in cities: assume 40%, since it needs steady water, power and space. 11.2 crore × 40% = 4.48 crore.',
      'Owners in villages: assume 8%. 20.8 crore × 8% = 1.664 crore.',
      'Machines in use: 4.48 crore + 1.664 crore = 6.144 crore, or about one home in five.',
      'Replacement: a machine lasts about 12 years. 6.144 crore ÷ 12 = 51.2 lakh a year.',
      'First machines: assume ownership rises by 0.8 percentage points a year as incomes grow. 32 crore × 0.8% = 25.6 lakh a year.',
      'Total: 51.2 lakh + 25.6 lakh = 76.8 lakh, so say 75 to 80 lakh a year.',
      'Check from the shops: India has about 780 districts, and 76.8 lakh ÷ 780 ≈ 9,846 machines a year in each. 9,846 ÷ 365 ≈ 27 a day, or about one a day from each of 27 appliance shops, which is believable for a district.',
    ],
    mistakes: [
      'Counting every machine in use as a sale this year.',
      'Using one ownership figure for cities and villages.',
      'Leaving out first-time buyers, who are a third of the total here.',
    ],
  },
  'pc-metro-exit-gates': {
    prompt: 'A metro station next to an office district is being planned. How many exit gates does it need at the busiest time of day?',
    followUps: [
      {
        question: 'What does a gate have to cope with: the average flow or the worst few minutes?',
        answer: 'The worst few minutes. People leave a train together, so the crowd comes in bursts.',
      },
      {
        question: 'What waiting time are you designing for?',
        answer: 'Pick one and say it. Two minutes is reasonable: people accept it, and the hall is clear well before the next trains, five minutes later.',
      },
      {
        question: 'The budget allows only 8 gates. What would you do?',
        answer: 'Work out the new wait: 500 people at 200 a minute take 2.5 minutes. Then make some gates two-way in the evening, or keep an attendant at an open gate for the peak.',
      },
    ],
    solution: [
      'Passengers: assume 40,000 people get off here in a day. That is one of the busier stations in a large city, which fits an office district.',
      'Busiest hour: assume 15% of the day, because office hours are similar for everyone. 40,000 × 15% = 6,000 people.',
      'Trains: one every 5 minutes in each of two directions. 2 × 60 ÷ 5 = 24 trains an hour.',
      'People per train: 6,000 ÷ 24 = 250.',
      'Worst case: trains from both directions arrive together. 2 × 250 = 500 people.',
      'To clear them in 2 minutes: 500 ÷ 2 = 250 people a minute.',
      'One gate: about 2.4 seconds a person with a card. 60 ÷ 2.4 = 25 people a minute.',
      'Gates: 250 ÷ 25 = 10.',
      'Add one spare for breakdowns and one wide gate for wheelchairs and luggage. 10 + 1 + 1 = 12 gates.',
      'Compare with the hourly average: 6,000 ÷ 60 = 100 people a minute, which needs only 4 gates. A station built on the average would have a queue after every train.',
    ],
    mistakes: [
      'Dividing the hour evenly and stopping at 4 gates.',
      'Forgetting that trains come from two directions.',
      'Leaving out breakdowns and people who cannot use a narrow gate.',
    ],
  },
  'pc-water-tankers': {
    prompt: 'How many tanker loads of water are delivered in Bengaluru on a hot day in April?',
    followUps: [
      {
        question: 'Who needs a tanker at all?',
        answer: 'Homes outside the piped network, piped homes on days when supply is short, and businesses such as hotels, offices and building sites.',
      },
      {
        question: 'What could push the number up sharply?',
        answer: "Borewells failing. If they covered 20% of the need in unpiped areas instead of 60%, that group's tanker water would double from 14 crore to 28 crore litres, and the total would rise by about 70%.",
      },
      {
        question: 'How could the city measure this for real?',
        answer: 'Count loads at the filling points, or fit meters or trackers to registered tankers. Asking households would miss the businesses.',
      },
    ],
    solution: [
      'Population: take 1.4 crore people.',
      'Outside the piped network: assume 25%, mostly newer areas at the edge. 1.4 crore × 25% = 35 lakh people.',
      'Their need: assume 100 litres each a day, below the usual planning figure of 135 because people save when water is short. 35 lakh × 100 = 35 crore litres.',
      'Borewells still cover 60% of this in April, so tankers bring 40%. 35 crore × 40% = 14 crore litres.',
      'Piped homes: the other 1.05 crore people, short by about 5% on a hot day. 1.05 crore × 100 × 5% = 5.25 crore litres.',
      'Businesses and building sites: assume 20% on top of homes. (14 crore + 5.25 crore) × 20% = 3.85 crore litres.',
      'Total: 14 crore + 5.25 crore + 3.85 crore = 23.1 crore litres.',
      'Load size: tankers carry about 6,000 to 12,000 litres, so take 8,000 since small ones are more common. 23.1 crore ÷ 8,000 = 28,875 loads.',
      'Check with trucks: at 8 trips a day each, 28,875 ÷ 8 ≈ 3,609 trucks. A few thousand trucks for a city this size is believable.',
      'Answer: roughly 25,000 to 30,000 loads.',
    ],
    mistakes: [
      'Assuming the whole city depends on tankers.',
      'Mixing up litres, thousands of litres and crores. Write the unit on every line.',
      'Forgetting that one truck makes several trips.',
    ],
  },
  'pc-wedding-cards': {
    prompt: 'How many wedding invitation cards are printed in Tamil Nadu in a year?',
    followUps: [
      {
        question: 'How will you get the number of weddings without looking it up?',
        answer: 'From the population. If people live about 75 years and most marry once, then one seventy-fifth of the population reaches that point in a year.',
      },
      {
        question: 'How is this changing?',
        answer: 'Many families send most invitations by phone and print fewer cards. The number of weddings barely moves, so the count of cards per wedding is what to watch.',
      },
      {
        question: 'What is the printing business worth?',
        answer: 'At about ₹12 a card, 13.95 crore cards come to about ₹167 crore a year.',
      },
    ],
    solution: [
      'Population: take 7.5 crore, and a life of about 75 years. 7.5 crore ÷ 75 = 10 lakh people reach any given age in a year.',
      'Assume 90% marry. 10 lakh × 90% = 9 lakh people.',
      'Two people to a wedding: 9 lakh ÷ 2 = 4.5 lakh weddings.',
      'Cards per wedding, both families together: assume 40% of weddings are large (500 cards), 40% medium (250) and 20% small (50). 40% × 500 + 40% × 250 + 20% × 50 = 310 cards.',
      'Total: 4.5 lakh × 310 = 13.95 crore cards, so about 14 crore.',
      'Check from the receiving end: at 3.75 people to a home there are 7.5 crore ÷ 3.75 = 2 crore homes.',
      '13.95 crore ÷ 2 crore ≈ 7 cards per home in a year. Most families would agree with that.',
    ],
    mistakes: [
      'Counting people who marry as weddings, which doubles the answer.',
      'Printing one card per guest. A card goes to a family.',
      'Using the number for one big wedding as the average.',
    ],
  },
  'pc-highway-food-court': {
    prompt: "Estimate one day's sales at a large food court on the highway between Chennai and Bengaluru.",
    followUps: [
      {
        question: 'Which vehicles matter?',
        answer: 'Cars and buses. Trucks pass in large numbers but mostly stop at smaller places with parking for them, so say that you are leaving them out.',
      },
      {
        question: 'Does the place have enough seats for your answer?',
        answer: '3,480 customers a day with 12% in the busiest hour is about 418 people. At 25 minutes each that needs about 174 seats, which fits a large food court.',
      },
      {
        question: 'The owner wants 20% more sales. Where would you look?',
        answer: 'Buses first. One agreement with an operator brings 40 people at a time. Then raise what each car spends, for example with snacks to take away.',
      },
    ],
    solution: [
      'Traffic: assume 40,000 vehicles a day in both directions, so 20,000 pass on this side.',
      'Cars: assume 60% of them. 20,000 × 60% = 12,000 cars.',
      'Some are on short local trips. Assume 70% are on a drive long enough to stop once to eat. 12,000 × 70% = 8,400 cars.',
      'There may be 30 places to stop. A large, well-known one gets more than an equal share, so assume 10%. 8,400 × 10% = 840 cars.',
      'Check: 840 of the 12,000 passing cars is 7%, or about one in 14, which is believable for a well-known stop.',
      'At 3 people a car: 840 × 3 = 2,520 people.',
      'At ₹180 each for a meal or a snack and a drink: 2,520 × ₹180 = ₹4,53,600.',
      'Buses: assume 8% of vehicles. 20,000 × 8% = 1,600 buses.',
      'Half stop for food, and 5% of those stop here. 1,600 × 50% × 5% = 40 buses.',
      '40 people a bus, 60% of whom buy something. 40 × 40 × 60% = 960 people.',
      'They have less time, so ₹80 each. 960 × ₹80 = ₹76,800.',
      'Total: ₹4,53,600 + ₹76,800 = ₹5,30,400, so about ₹5.3 lakh a day.',
    ],
    mistakes: [
      'Using traffic from both directions when most drivers cannot cross the highway.',
      'Giving this food court every car that stops.',
      'Skipping the seat check, which catches answers that are ten times too large.',
    ],
  },
  'pc-hostel-internet': {
    prompt: 'A hostel with 400 students is getting a new internet line. How much bandwidth does it need at 10 pm?',
    followUps: [
      {
        question: 'Why 10 pm and not the daily average?',
        answer: 'Because a line is judged when it is slowest. The average over a day includes hours when everyone is asleep or in class.',
      },
      {
        question: 'Which group decides the answer?',
        answer: 'People watching video. They are about a third of users and more than half of the total.',
      },
      {
        question: 'The college can only afford half of this. What would you suggest?',
        answer: 'Slow down large downloads in the evening, since they can run overnight. Then limit video quality a little for everyone instead of letting calls break up.',
      },
    ],
    solution: [
      'Online at 10 pm: assume 80% of 400. 400 × 80% = 320 students.',
      'Watching video: assume 35%, at 5 Mbps for a clear picture on a laptop. 320 × 35% × 5 = 560 Mbps.',
      'Calls and games: assume 20%, at 2 Mbps. 320 × 20% × 2 = 128 Mbps.',
      'Browsing and messages: the remaining 45%, at 0.5 Mbps on average. 320 × 45% × 0.5 = 72 Mbps.',
      'Large downloads: assume 5 at any moment, held to 50 Mbps each. 5 × 50 = 250 Mbps.',
      'Total: 560 + 128 + 72 + 250 = 1,010 Mbps.',
      'Add 25% for exam nights and match days. 1,010 × 1.25 = 1,262.5 Mbps, so ask for a line of about 1.25 Gbps.',
      'Check: 1,010 ÷ 400 ≈ 2.5 Mbps per student, which is far below a home line. That is right for a shared line, because not everyone uses it at once.',
    ],
    mistakes: [
      'Multiplying 400 students by the speed of a home connection.',
      'Confusing megabits (line speed) with megabytes (file size).',
      'Forgetting the few people downloading large files.',
    ],
  },
}
