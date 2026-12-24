import type { CaseText } from '.'

export const TEXTS: Record<string, CaseText> = {
  'pc-more-orders-less-profit': {
    prompt: 'Vadaikko runs six snack shops in Chennai. Orders rose from 1.2 lakh to 1.4 lakh this year, but profit fell. The owner blames the delivery apps and wants to leave them. Is she right?',
    tables: [
      {
        rows: [
          ['Average order value, both channels', '₹300'],
          ['Ingredients per order', '₹105'],
          ['App commission per delivery order', '₹75'],
          ['Packaging per delivery order', '₹15'],
        ],
      },
      {
        head: ['', 'Last year', 'This year'],
        rows: [
          ['Shop orders', '1,00,000', '85,000'],
          ['Delivery orders', '20,000', '55,000'],
          ['Fixed costs', '₹1.5 crore', '₹1.7 crore'],
        ],
      },
    ],
    followUps: [
      {
        question: 'Before the numbers, what could make profit fall while orders rise?',
        answer: 'A lower price, higher cost per order, a shift towards orders that earn less, or higher fixed costs. Check each one against the table.',
      },
      {
        question: 'What does one shop order earn, and one delivery order?',
        answer: '₹195 in the shop and ₹105 on delivery, after ingredients, commission and packaging.',
      },
      {
        question: 'So what caused the fall?',
        answer: 'Three things together: 15,000 fewer shop orders took away ₹29.25 lakh, 35,000 more delivery orders added ₹36.75 lakh, and fixed costs rose by ₹20 lakh. The fixed costs are what tipped it.',
      },
      {
        question: 'What would you tell her to do?',
        answer: 'No, she should stay on the apps, because every delivery order still earns ₹105. Find out what the extra ₹20 lakh bought, and offer regular delivery customers a pick-up order at a small discount.',
      },
    ],
    solution: [
      'Contribution of a shop order: ₹300 − ₹105 = ₹195.',
      'Contribution of a delivery order: ₹300 − ₹105 − ₹75 − ₹15 = ₹105.',
      'Last year, shop: 1,00,000 × ₹195 = ₹1.95 crore. Delivery: 20,000 × ₹105 = ₹21 lakh. Profit: ₹1.95 crore + ₹21 lakh − ₹1.5 crore = ₹66 lakh.',
      'This year, shop: 85,000 × ₹195 = ₹165.75 lakh. Delivery: 55,000 × ₹105 = ₹57.75 lakh. Profit: ₹165.75 lakh + ₹57.75 lakh − ₹1.7 crore = ₹53.5 lakh.',
      'Fall in profit: ₹66 lakh − ₹53.5 lakh = ₹12.5 lakh, although sales grew from ₹3.6 crore to ₹4.2 crore.',
      'Lost shop orders: 15,000 × ₹195 = ₹29.25 lakh. Added delivery orders: 35,000 × ₹105 = ₹36.75 lakh. Together they are worth ₹36.75 lakh − ₹29.25 lakh = ₹7.5 lakh more than last year.',
      'Fixed costs rose by ₹1.7 crore − ₹1.5 crore = ₹20 lakh. Net effect: ₹20 lakh − ₹7.5 lakh = ₹12.5 lakh, which matches the fall.',
      'If she leaves the apps and none of those customers come to the shop, she loses ₹57.75 lakh and the business makes a loss: ₹165.75 lakh − ₹170 lakh = −₹4.25 lakh.',
      'Leaving pays only if enough of those customers come to the shop instead: ₹57.75 lakh ÷ ₹195 ≈ 29,615 orders, or about 54% of the 55,000.',
      'Pick-up idea: a ₹20 discount, still packed, no commission. One order earns ₹300 − ₹20 − ₹105 − ₹15 = ₹160, which is ₹55 more than delivery.',
      'If 20% of delivery orders switch: 55,000 × 20% × ₹55 = ₹6.05 lakh, about half of the fall.',
    ],
    mistakes: [
      'Agreeing with the owner before working out what one order earns.',
      'Comparing commission with sales and ignoring that delivery still adds money.',
      'Forgetting to ask whether the 15,000 lost shop orders moved to delivery. Each one that did earns ₹90 less.',
    ],
  },
  'pc-loss-making-centre': {
    prompt: 'Skanora runs three diagnostic centres. The accounts show that Centre C lost ₹3 lakh last year, and the board wants to close it. Head office costs are shared out between the centres by size and would not change. Should they close it?',
    tables: [
      {
        head: ['', 'Centre A', 'Centre B', 'Centre C'],
        rows: [
          ['Revenue', '₹90 lakh', '₹60 lakh', '₹40 lakh'],
          ['Variable cost', '₹36 lakh', '₹24 lakh', '₹18 lakh'],
          ['Own fixed cost', '₹30 lakh', '₹22 lakh', '₹19 lakh'],
          ['Head office share', '₹12 lakh', '₹8 lakh', '₹6 lakh'],
        ],
      },
      {
        rows: [
          ['Patients at Centre C', '4,000 a year'],
        ],
      },
    ],
    followUps: [
      {
        question: 'Which costs disappear if Centre C closes?',
        answer: 'Its variable costs and its own fixed costs. The head office share does not disappear. It moves to the other two centres.',
      },
      {
        question: 'How does total profit change?',
        answer: 'It falls by ₹3 lakh, from ₹15 lakh to ₹12 lakh, because Centre C was paying ₹3 lakh towards head office.',
      },
      {
        question: 'How many more patients does Centre C need to cover its full share?',
        answer: 'About 546 a year, which is 14% more than now.',
      },
      {
        question: 'When would closing be right?',
        answer: 'If head office could cut more than ₹3 lakh with one centre fewer, if the space could be let for more than that, or if the money tied up there could earn more elsewhere.',
      },
    ],
    solution: [
      'Profit as the accounts show it, Centre A: ₹90 lakh − ₹36 lakh − ₹30 lakh − ₹12 lakh = ₹12 lakh.',
      'Centre B: ₹60 lakh − ₹24 lakh − ₹22 lakh − ₹8 lakh = ₹6 lakh.',
      'Centre C: ₹40 lakh − ₹18 lakh − ₹19 lakh − ₹6 lakh = −₹3 lakh.',
      'Total today: ₹12 lakh + ₹6 lakh − ₹3 lakh = ₹15 lakh.',
      'Centre C before head office costs: ₹40 lakh − ₹18 lakh − ₹19 lakh = ₹3 lakh. This is what the company would lose.',
      'After closing, A and B earn ₹24 lakh and ₹14 lakh before head office, and must carry all ₹26 lakh of it. ₹24 lakh + ₹14 lakh − ₹26 lakh = ₹12 lakh.',
      'So closing makes the company ₹3 lakh worse off. Keep it open, and set a target.',
      'Centre C sees 4,000 patients. Revenue per patient: ₹40 lakh ÷ 4,000 = ₹1,000. Variable cost per patient: ₹18 lakh ÷ 4,000 = ₹450.',
      'Each extra patient adds ₹1,000 − ₹450 = ₹550. Patients needed: ₹3 lakh ÷ ₹550 ≈ 546, and 546 ÷ 4,000 ≈ 13.7%.',
    ],
    mistakes: [
      'Reading "loss of ₹3 lakh" as "closing saves ₹3 lakh".',
      'Forgetting to give the head office cost to the other centres.',
      'Saying "never close it". Name what would change your answer.',
    ],
  },
  'pc-mill-new-loom': {
    prompt: 'Loomvari makes cotton fabric. It has orders for 1,500 metres a day and cannot keep up. The plant manager wants a new loom for ₹40 lakh. The mill runs two shifts, 16 hours a day, 300 days a year. What would you advise?',
    tables: [
      {
        head: ['Step', 'Capacity, metres an hour'],
        rows: [
          ['Warping', '120'],
          ['Weaving, 8 looms together', '96'],
          ['Dyeing', '80'],
          ['Finishing', '110'],
        ],
      },
      {
        rows: [
          ['Contribution per metre sold', '₹60'],
          ['Night shift in dyeing (8 more hours)', '₹6,000 a day'],
          ['Outside dyer', '₹12 a metre more than dyeing in the mill'],
        ],
      },
    ],
    followUps: [
      {
        question: 'How do you find out what is holding the mill back?',
        answer: 'Write down the capacity of each step in metres an hour. The slowest one sets the output of the whole mill.',
      },
      {
        question: 'What does the new loom add?',
        answer: 'Nothing today. Weaving can already do 96 metres an hour and dyeing only 80, so extra fabric would wait in front of the dyeing machine.',
      },
      {
        question: 'Compare a night shift in dyeing with sending the extra fabric out.',
        answer: 'Sending 220 metres out earns ₹10,560 a day against ₹7,200 for the night shift. The night shift costs the same however little it dyes.',
      },
      {
        question: 'When would the night shift be the better choice?',
        answer: 'Above 500 extra metres a day. Weaving would limit the mill well before that, so the looms would have to run longer too, or the mill would need more of them.',
      },
    ],
    solution: [
      'The slowest step is dyeing at 80 metres an hour. Output today: 80 × 16 = 1,280 metres a day.',
      'Shortfall: 1,500 − 1,280 = 220 metres a day.',
      'Weaving can make 96 × 16 = 1,536 metres a day, which is already enough for the orders. The new loom would not add a metre.',
      'Night shift: dyeing can do 80 × 24 = 1,920 metres a day, so the shortfall is covered. Gain: 220 × ₹60 − ₹6,000 = ₹7,200 a day.',
      'Sending it out: each metre earns ₹60 − ₹12 = ₹48. Gain: 220 × ₹48 = ₹10,560 a day.',
      'Over a year: 300 × ₹10,560 = ₹31.68 lakh, against 300 × ₹7,200 = ₹21.6 lakh for the night shift.',
      'The two cost the same when the outside charge reaches the cost of the shift: ₹6,000 ÷ ₹12 = 500 metres a day.',
      'Advice: do not buy the loom. Send 220 metres a day out for dyeing, start with a small batch to check the colour, and look again if orders pass what weaving can make, 1,536 metres a day.',
    ],
    mistakes: [
      'Discussing the price of the loom before checking whether weaving is the problem.',
      'Forgetting that after dyeing is fixed, weaving becomes the next limit.',
      'Ignoring quality and delivery time at the outside dyer.',
    ],
  },
  'pc-half-litre-milk': {
    prompt: 'Paalvandi delivers milk to 15,000 homes before 7 am every day. It loses money each month. The founder suggests dropping every customer who orders only half a litre. What would you do? Use a 30-day month.',
    tables: [
      {
        head: ['Daily order', 'Homes'],
        rows: [
          ['Half a litre', '8,000'],
          ['One litre', '5,000'],
          ['Two litres', '2,000'],
        ],
      },
      {
        rows: [
          ['Margin on milk', '₹6 a litre'],
          ['Cost of one visit today', '₹5'],
          ['Cost of one visit if half-litre homes are dropped', '₹6'],
          ['Fixed costs', '₹2 lakh a month'],
        ],
      },
    ],
    followUps: [
      {
        question: 'What does the company earn from each type of customer?',
        answer: 'Half a litre loses ₹2 a day, one litre earns ₹1 and two litres earn ₹7, because the visit costs ₹5 whatever is delivered.',
      },
      {
        question: 'What happens if the half-litre customers are dropped?',
        answer: 'Routes become thinner and each visit costs ₹6, so one-litre customers earn nothing. The month still turns to a profit of ₹1.6 lakh, but better choices exist.',
      },
      {
        question: 'Can you keep them and still make money?',
        answer: 'Yes. Charge ₹2 a visit on small orders, or deliver one litre every other day. Both remove the loss on that group and keep those homes on the route.',
      },
      {
        question: 'How would you test this before changing it for everyone?',
        answer: 'Try each option in one area for a month. Count how many small customers stay, and whether larger ones complain or leave.',
      },
    ],
    solution: [
      'Half-litre customer: ₹6 × 0.5 − ₹5 = −₹2 a day. One litre: ₹6 × 1 − ₹5 = ₹1. Two litres: ₹6 × 2 − ₹5 = ₹7.',
      'Per day: 8,000 × −₹2 + 5,000 × ₹1 + 2,000 × ₹7 = ₹3,000.',
      'Per month: 30 × ₹3,000 − ₹2,00,000 = −₹1.1 lakh.',
      'Drop the small customers: a visit now costs ₹6. One litre: ₹6 − ₹6 = ₹0. Two litres: ₹12 − ₹6 = ₹6.',
      'Per month: 30 × 2,000 × ₹6 − ₹2,00,000 = ₹1.6 lakh.',
      'Charge ₹2 a visit on half-litre orders: they now break even. Suppose a quarter leave. The rest earn ₹0 and the others earn 5,000 × ₹1 + 2,000 × ₹7 = ₹19,000 a day.',
      'Per month: 30 × ₹19,000 − ₹2,00,000 = ₹3.7 lakh.',
      'One litre every other day: the same milk with half the visits. Per small customer per day: ₹6 × 0.5 − ₹5 × 0.5 = ₹0.5.',
      'If everyone accepts: 8,000 × ₹0.5 + ₹19,000 = ₹23,000 a day. Per month: 30 × ₹23,000 − ₹2,00,000 = ₹4.9 lakh.',
      'Advice: offer every-other-day delivery first, and the ₹2 charge to those who want milk daily. Do not drop them.',
      'This assumes a visit still costs ₹5 with fewer stops a day. If it rose to ₹6, small customers would earn ₹3 − ₹3 = ₹0 and the month would come to ₹1.6 lakh, the same as dropping them. So the plan is no worse even then.',
    ],
    mistakes: [
      'Averaging all customers together. The average hides that one group pays for another.',
      'Assuming the cost of a visit stays the same after 8,000 homes leave the route.',
      'Forgetting that milk has to stay fresh for two days in the every-other-day plan.',
    ],
  },
  'pc-purifier-growth': {
    prompt: 'Neerojet sells water purifiers. Revenue is ₹100 crore, and the owners want ₹150 crore in three years without lowering total profit. The team has three ideas. Which would you choose?',
    tables: [
      {
        head: ['', 'Number', 'Price', 'Contribution margin'],
        rows: [
          ['Machines sold a year', '80,000', '₹10,000', '20%'],
          ['Homes with a service plan', '50,000', '₹4,000 a year', '50%'],
        ],
      },
      {
        rows: [
          ['Homes with a Neerojet machine', '2,50,000 (keep this fixed)'],
          ['Idea 1', 'Raise the share of homes with a plan to 45%'],
          ['Idea 2', 'Ten new cities, 3,000 machines a year in each, ₹4 crore a year of extra fixed cost in total'],
          ['Idea 3', 'A ₹6,000 model at a 10% contribution margin: 40,000 sold a year, of which 15,000 buyers would have bought the main one'],
        ],
      },
    ],
    followUps: [
      {
        question: 'Where does the ₹100 crore come from?',
        answer: '₹80 crore from selling 80,000 machines, and ₹20 crore from yearly service plans held by 50,000 of the 2.5 lakh homes with a Neerojet machine.',
      },
      {
        question: 'Which idea adds the most profit?',
        answer: 'Service plans. They add ₹25 crore of revenue and ₹12.5 crore of contribution, because half of each plan is margin.',
      },
      {
        question: 'Why not the cheaper model? It also adds revenue.',
        answer: 'It adds ₹9 crore of revenue but lowers contribution by ₹0.6 crore, since some buyers would have paid for the main model.',
      },
      {
        question: 'What could go wrong with your plan?',
        answer: 'Enough trained technicians. Going from 50,000 to 1,12,500 plans more than doubles the visits, and a late visit loses the customer.',
      },
    ],
    solution: [
      'Today: 80,000 × ₹10,000 = ₹80 crore from machines. Service: 50,000 × ₹4,000 = ₹20 crore.',
      'Share of homes with a plan: 50,000 ÷ 2,50,000 = 20%.',
      'Idea 1, raise that share to 45%: 2,50,000 × 45% = 1,12,500 plans. Revenue: 1,12,500 × ₹4,000 = ₹45 crore, which is ₹25 crore more. Contribution: ₹25 crore × 50% = ₹12.5 crore.',
      'Idea 2, ten new cities: 10 × 3,000 × ₹10,000 = ₹30 crore. Contribution: ₹30 crore × 20% − ₹4 crore = ₹2 crore.',
      'Idea 3, a cheaper model: 40,000 × ₹6,000 = ₹24 crore. Lost sales of the main model: 15,000 × ₹10,000 = ₹15 crore. Net revenue: ₹24 crore − ₹15 crore = ₹9 crore.',
      'Contribution of idea 3: ₹24 crore × 10% − ₹15 crore × 20% = −₹0.6 crore.',
      'Ideas 1 and 2 together: ₹100 crore + ₹25 crore + ₹30 crore = ₹155 crore, which passes the target. Added contribution: ₹12.5 crore + ₹2 crore = ₹14.5 crore.',
      'Order: start with service plans, because the homes are already customers. Open cities in small groups, and train technicians before each one.',
      'The number of homes with a machine will also grow over three years, so the service figure is on the low side.',
    ],
    mistakes: [
      'Ranking the ideas by revenue only. That puts new cities first.',
      'Missing that a cheaper model takes sales from the main one.',
      'Proposing a fourth idea before working through the three you were given.',
    ],
  },
  'pc-biggest-customer-discount': {
    prompt: 'Autovaa makes brake shoes. One vehicle maker buys half of its output and has asked for an 8% price cut, or it will look for another supplier. What should Autovaa do?',
    tables: [
      {
        rows: [
          ['Pieces sold a year', '10 lakh, of which 5 lakh to this customer'],
          ['Price', '₹200'],
          ['Variable cost', '₹140'],
          ['Fixed costs', '₹4 crore a year'],
          ['Capacity', '11.5 lakh pieces a year'],
        ],
      },
    ],
    followUps: [
      {
        question: 'What is Autovaa worth today, and what if it agrees?',
        answer: '₹2 crore of profit today. ₹1.2 crore if it agrees and nobody else asks.',
      },
      {
        question: 'And if it refuses?',
        answer: 'If the customer stays, profit remains ₹2 crore. If the customer leaves, Autovaa loses ₹1 crore a year. Refusing is better only while the chance of losing them is below about 27%.',
      },
      {
        question: 'What if the other customers hear about the discount?',
        answer: 'At ₹184 for everyone, profit falls to ₹0.4 crore. That is a strong reason to tie any discount to something the others cannot claim, such as volume.',
      },
      {
        question: 'What would you offer instead?',
        answer: '4% off in return for 20% more volume, in a two-year contract. Profit becomes ₹2.12 crore, a little above today, and it fits within capacity.',
      },
    ],
    solution: [
      'Contribution per piece today: ₹200 − ₹140 = ₹60. Profit: 10 lakh × ₹60 − ₹4 crore = ₹2 crore.',
      'New price: ₹200 × 92% = ₹184. Contribution: ₹184 − ₹140 = ₹44.',
      'Agree: 5 lakh × ₹44 + 5 lakh × ₹60 − ₹4 crore = ₹1.2 crore. An 8% cut on half the sales removes 40% of the profit.',
      'Refuse and lose them: 5 lakh × ₹60 − ₹4 crore = −₹1 crore.',
      'When is refusing worth the risk? If p is the chance of losing them, the expected profit is ₹2 crore less ₹3 crore times p. Setting that equal to ₹1.2 crore gives p: (2 − 1.2) ÷ 3 ≈ 27%.',
      'If all customers get ₹184: 10 lakh × ₹44 − ₹4 crore = ₹0.4 crore.',
      'Counter-offer: 4% off is ₹200 × 96% = ₹192. Contribution: ₹192 − ₹140 = ₹52. Volume: 5 lakh × 1.2 = 6 lakh.',
      'Profit: 6 lakh × ₹52 + 5 lakh × ₹60 − ₹4 crore = ₹2.12 crore. Total output is 11 lakh, within the 11.5 lakh capacity.',
      'Advice: make the counter-offer. At the same time, begin winning other customers, since one buyer with half the volume can ask again next year.',
    ],
    mistakes: [
      'Saying 8% off price means 8% less profit.',
      'Treating "they might leave" as certain, or as impossible.',
      'Offering more volume without checking capacity.',
    ],
  },
  'pc-lunch-boxes-new-city': {
    prompt: 'Dabbazo delivers lunch boxes to offices in Chennai and wants to start in Coimbatore. There are 2 lakh office workers in the areas it can reach. It can build its own kitchen or rent space in a shared one. Should it go, and how? Count 22 working days a month.',
    tables: [
      {
        rows: [
          ['Office workers who buy lunch outside', '40%'],
          ['Of those, would take a box regularly (survey)', '25%'],
          ['Price of a box', '₹120'],
          ['Food per box', '₹60'],
          ['Delivery per box', '₹18'],
          ['Packaging per box', '₹7'],
        ],
      },
      {
        head: ['', 'Own kitchen', 'Shared kitchen'],
        rows: [
          ['Set-up cost', '₹60 lakh', '₹0'],
          ['Cost to run a month', '₹12 lakh', '₹5 lakh'],
          ['Extra cost per box', '₹0', '₹8'],
        ],
      },
    ],
    followUps: [
      {
        question: 'How big is the market?',
        answer: 'About 20,000 boxes a day: 40% of 2 lakh workers buy lunch outside, and a quarter of those said they would take a box regularly.',
      },
      {
        question: 'What must be true for its own kitchen to break even?',
        answer: '1,559 boxes a day, which is 7.8% of that market.',
      },
      {
        question: 'The team expects 10% in the first year. Would you build?',
        answer: 'No. At 10% a rented kitchen earns more, ₹6.88 lakh a month against ₹3.4 lakh. At 5% its own kitchen loses ₹4.3 lakh a month while the rented one still makes a little.',
      },
      {
        question: 'What would make you move from renting to building?',
        answer: 'Demand that stays above the level where the two earn the same, about 3,980 boxes a day, or a rent increase. Quality problems in the shared kitchen would be a reason to move earlier.',
      },
    ],
    solution: [
      'Market, if each of them takes one box every working day: 2 lakh × 40% × 25% = 20,000 boxes a day.',
      'Own kitchen, contribution per box: ₹120 − ₹60 − ₹18 − ₹7 = ₹35.',
      'At 10% share: 20,000 × 10% = 2,000 boxes a day. Profit: 2,000 × ₹35 × 22 − ₹12 lakh = ₹3.4 lakh a month.',
      'Time to recover the ₹60 lakh set-up: ₹60 lakh ÷ ₹3.4 lakh ≈ 17.6 months.',
      'Break-even: ₹12 lakh ÷ (₹35 × 22) ≈ 1,559 boxes a day, and 1,559 ÷ 20,000 ≈ 7.8% of the market.',
      'At 5% share: 1,000 × ₹35 × 22 − ₹12 lakh = −₹4.3 lakh a month.',
      'Shared kitchen, contribution per box: ₹35 − ₹8 = ₹27. Break-even: ₹5 lakh ÷ (₹27 × 22) ≈ 842 boxes a day.',
      'At 10% share, renting earns 2,000 × ₹27 × 22 − ₹5 lakh = ₹6.88 lakh a month, more than its own kitchen, with nothing to build. At 5% it still earns 1,000 × ₹27 × 22 − ₹5 lakh = ₹0.94 lakh.',
      'The two earn the same when the ₹8 saved per box covers the extra ₹7 lakh of fixed cost: ₹7 lakh ÷ (₹8 × 22) ≈ 3,980 boxes a day, or about 20% of the market.',
      'Advice: enter with a shared kitchen for six months, starting with the office parks closest to it.',
    ],
    mistakes: [
      'Taking 2 lakh workers as the market.',
      'Giving a yes or no on the 10% guess alone, without the break-even.',
      'Comparing its own kitchen with doing nothing. Compare it with renting.',
    ],
  },
  'pc-small-town-pharmacies': {
    prompt: 'Marundhi runs 80 pharmacies in large cities. It wants 60 stores in small towns within two years and has ₹12 crore to spend. It can open its own stores, sign franchise partners, or buy a chain of 40 small-town stores that is for sale at ₹14 crore. What do you recommend?',
    tables: [
      {
        head: ['', 'Own store', 'Franchise store', 'Chain for sale'],
        rows: [
          ['Marundhi pays to open or buy', '₹18 lakh', '₹2 lakh', '₹14 crore for all 40'],
          ['Sales a year, per store', '₹1.2 crore', '₹1.2 crore', '₹90 lakh'],
          ['Marundhi keeps', '20% gross margin', '4% of sales', '18% gross margin'],
          ['Marundhi spends a year, per store', '₹15 lakh to run', '₹1 lakh on support', '₹11.2 lakh to run'],
          ['Most it can open in a year', '15', '30', 'Already open'],
        ],
      },
    ],
    followUps: [
      {
        question: 'What does one store earn under each route?',
        answer: '₹9 lakh a year for an own store, ₹3.8 lakh for a franchise and ₹5 lakh for a store in the chain on sale.',
      },
      {
        question: 'Own stores earn the most. Why not open 60?',
        answer: 'The money would be enough, at ₹10.8 crore, but the team can open only 15 a year. That gives 30 in two years, half of the goal.',
      },
      {
        question: 'What about buying the chain?',
        answer: 'It costs more than the budget, takes seven years to pay back and brings only 40 stores. It is worth another look only at a much lower price.',
      },
      {
        question: 'How would you decide which towns get which kind of store?',
        answer: 'Own stores where sales are likely to be highest and a manager can visit easily. Franchise in smaller or more distant towns, where a local owner knows the doctors.',
      },
    ],
    solution: [
      'Own store, per year: ₹120 lakh × 20% − ₹15 lakh = ₹9 lakh. Payback: ₹18 lakh ÷ ₹9 lakh = 2 years.',
      'Franchise store, per year: ₹120 lakh × 4% − ₹1 lakh = ₹3.8 lakh. Payback on ₹2 lakh is about half a year.',
      'Store in the chain, per year: ₹90 lakh × 18% − ₹11.2 lakh = ₹5 lakh. For 40 stores: 40 × ₹5 lakh = ₹2 crore. Payback: ₹14 crore ÷ ₹2 crore = 7 years.',
      'All own: 60 × ₹18 lakh = ₹10.8 crore, within budget, but 2 × 15 = 30 stores is the most the team can open.',
      'Fill the other 30 with franchises. Cost: 30 × ₹18 lakh + 30 × ₹2 lakh = ₹6 crore, half of the budget.',
      'Yearly profit once all are open: 30 × ₹9 lakh + 30 × ₹3.8 lakh = ₹3.84 crore.',
      'Compare with all franchise: 60 × ₹3.8 lakh = ₹2.28 crore. The mix earns more and still reaches 60.',
      'Keep part of the unspent ₹6 crore for a slow first year. New stores rarely reach full sales at once, so plan on less than ₹3.84 crore early on.',
      'Main risk: a franchise store that sells expired or wrong medicine harms the whole name. Use one stock system in every store and inspect without notice.',
    ],
    mistakes: [
      'Choosing the route with the best profit per store and missing the limit of 15 a year.',
      "Comparing the chain's ₹2 crore a year with the others without looking at its ₹14 crore price.",
      'Using full-year profit for stores that open halfway through.',
    ],
  },
  'pc-tyre-sensor-price': {
    prompt: 'Chakrasense has a sensor kit that warns truck owners when tyre pressure is low. Tyres at the right pressure save fuel and last longer. It plans to charge a yearly fee per truck. What should the fee be?',
    tables: [
      {
        rows: [
          ['Distance a truck covers in a year', '1,00,000 km'],
          ['Fuel use', '4 km a litre'],
          ['Price of fuel', '₹90 a litre'],
          ['Fuel saved with correct pressure', '1.5%'],
          ['Tyre spending a year', '₹2,40,000'],
          ['Share of tyre spending saved', '5%'],
          ['Kit cost', '₹9,000'],
          ['Kit life', '3 years'],
          ['Data cost per truck', '₹1,200 a year'],
        ],
      },
      {
        head: ['Yearly fee in the trial', 'Trucks signed up, of 2,000'],
        rows: [
          ['₹12,000', '1,200'],
          ['₹18,000', '900'],
          ['₹24,000', '500'],
        ],
      },
    ],
    followUps: [
      {
        question: 'What is the lowest fee that makes sense, and the highest?',
        answer: 'The lowest is the cost, ₹4,200 a year. The highest is what it saves an owner, ₹45,750 a year. The answer lies between them.',
      },
      {
        question: 'Which of the three tested fees would you pick?',
        answer: '₹18,000. It earns ₹1.242 crore a year from the 2,000 trucks in the test, more than ₹93.6 lakh at ₹12,000 or ₹99 lakh at ₹24,000.',
      },
      {
        question: 'An owner says ₹18,000 is too much. What do you say?',
        answer: 'That it saves about ₹45,750, so the owner keeps ₹27,750. Offer to fit two trucks for three months and compare their fuel bills with the others.',
      },
      {
        question: 'Would you use the same fee for a truck that runs half as much?',
        answer: 'No. Its savings are about half, so ₹18,000 would take most of them. A lower fee for low-mileage trucks would bring in owners who say no today.',
      },
    ],
    solution: [
      'Fuel in a year: 1,00,000 ÷ 4 = 25,000 litres. Cost: 25,000 × ₹90 = ₹22.5 lakh.',
      'Fuel saved: ₹22.5 lakh × 1.5% = ₹33,750.',
      'Tyre money saved: ₹2,40,000 × 5% = ₹12,000.',
      'Value to the owner: ₹33,750 + ₹12,000 = ₹45,750 a year.',
      'Cost to Chakrasense: ₹9,000 ÷ 3 + ₹1,200 = ₹4,200 a year.',
      'At ₹12,000: 1,200 × (₹12,000 − ₹4,200) = ₹93.6 lakh.',
      'At ₹18,000: 900 × (₹18,000 − ₹4,200) = ₹1.242 crore.',
      'At ₹24,000: 500 × (₹24,000 − ₹4,200) = ₹99 lakh.',
      'Choose ₹18,000. The owner keeps ₹45,750 − ₹18,000 = ₹27,750, so the fee is about 39% of the savings.',
      'Before fixing it, test ₹15,000 and ₹21,000 as well. The best fee may lie between the points tried.',
    ],
    mistakes: [
      'Adding a margin to the cost and stopping. That gives perhaps ₹6,000 and gives away most of the value.',
      'Picking the highest fee, or the one that signs up the most trucks, instead of the one with the most profit.',
      'Trusting the 1.5% saving without asking how it was measured.',
    ],
  },
  'pc-campus-cycles-pricing': {
    prompt: 'Midhivo rents cycles on a college campus at ₹5 a ride. The team wants to earn more and is choosing between raising the price to ₹8 a ride and adding a monthly pass. What would you suggest?',
    tables: [
      {
        head: ['', 'Daily riders', 'Occasional riders'],
        rows: [
          ['Students', '800', '2,000'],
          ['Rides each, a month', '50, and need them all', '6'],
          ['Would pay up to', '₹250 a month', '₹8 a ride'],
        ],
      },
      {
        rows: [
          ['Repairs', '₹1.5 a ride'],
          ['Fixed costs', '₹1,60,000 a month'],
        ],
      },
    ],
    followUps: [
      {
        question: 'Who are the customers?',
        answer: '800 daily riders who take 50 rides a month, and 2,000 occasional riders who take 6. They value the service in different ways.',
      },
      {
        question: 'What happens at ₹8 a ride for everyone?',
        answer: 'Daily riders would pay ₹400 a month against a limit of ₹250, so they leave. Midhivo goes from a ₹22,000 profit to an ₹82,000 loss.',
      },
      {
        question: 'How does a pass help?',
        answer: 'Daily riders buy it and stay, while occasional riders pay ₹8 a ride. Profit becomes ₹57,200 a month.',
      },
      {
        question: 'With a pass, daily riders may ride more. Does that spoil it?',
        answer: 'If they go from 50 rides to 70, repairs cost ₹24,000 more and profit is ₹33,200. That is still better than today.',
      },
    ],
    solution: [
      'Today, daily riders: 800 × 50 × ₹5 = ₹2,00,000. Occasional riders: 2,000 × 6 × ₹5 = ₹60,000.',
      'Rides: 800 × 50 + 2,000 × 6 = 52,000. Repairs: 52,000 × ₹1.5 = ₹78,000.',
      'Profit today: ₹2,00,000 + ₹60,000 − ₹78,000 − ₹1,60,000 = ₹22,000 a month.',
      'At ₹8 a ride, a daily rider would pay 50 × ₹8 = ₹400, above the ₹250 limit, so that group leaves. Occasional riders pay 2,000 × 6 × ₹8 = ₹96,000.',
      'Their repairs: 2,000 × 6 × ₹1.5 = ₹18,000. Profit: ₹96,000 − ₹18,000 − ₹1,60,000 = −₹82,000.',
      'With a ₹249 pass and ₹8 a ride: daily riders pay 800 × ₹249 = ₹1,99,200. An occasional rider spends 6 × ₹8 = ₹48, so has no reason to buy the pass.',
      'Profit: ₹1,99,200 + ₹96,000 − ₹78,000 − ₹1,60,000 = ₹57,200 a month.',
      'If pass holders ride 70 times: 800 × 20 × ₹1.5 = ₹24,000 more in repairs. Profit: ₹57,200 − ₹24,000 = ₹33,200.',
      "Suggest the pass with the ₹8 ride. Try it for one month before the semester's busy weeks, to see whether ₹250 and ₹8 really are the limits.",
    ],
    mistakes: [
      'Looking for one price that suits both groups.',
      'Forgetting the cost of extra rides under a pass.',
      'Trusting what people say they would pay without a trial.',
    ],
  },
}
