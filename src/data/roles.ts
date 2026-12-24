export type RoleId = 'sde' | 'quant' | 'consult' | 'finance' | 'aiml' | 'fmcg' | 'core'

export type ResourceKind =
  | 'sheet'
  | 'book'
  | 'course'
  | 'video'
  | 'platform'
  | 'doc'
  | 'alert'
  | 'project'

export type Resource = {
  id: string
  title: string
  by?: string
  kind: ResourceKind
  note?: string
  url?: string
  /** Roughly how long it takes. */
  effort?: string
  /** A `StudyTrack` id from `data/quant.ts`. The dashboard then shows progress through its items. */
  track?: string
}

export type Section = {
  id: string
  title: string
  hint?: string
  resources: Resource[]
}

export type Role = {
  id: RoleId
  label: string
  tagline: string
  /** Companies the Blue Book lists under this role. */
  companies: string[]
  sections: Section[]
}

/** Resource ids are what students' ticks refer to, so they never change. */
export const ROLES: Role[] = [
  {
    id: 'sde',
    label: 'SDE',
    tagline: 'Data structures and algorithms first, then operating systems, networks and databases.',
    companies: ['Google', 'Microsoft', 'Uber', 'Atlassian', 'Rubrik', 'Adobe'],
    sections: [
      {
        id: 'sde-dsa',
        title: 'Data structures and algorithms',
        hint: 'Start here. Pick one NeetCode list and finish it.',
        resources: [
          {
            id: 'r-blind75',
            title: 'NeetCode Blind 75',
            by: 'NeetCode',
            kind: 'sheet',
            note: 'Each pattern once. Come back to it in the last two weeks before a test.',
            url: 'https://neetcode.io/practice',
            effort: '4-6 weeks',
            track: 'neetcode-75',
          },
          {
            id: 'r-neetcode150',
            title: 'NeetCode 150',
            by: 'NeetCode',
            kind: 'sheet',
            note: 'The 75 plus more of each pattern. Fits in a semester.',
            url: 'https://neetcode.io/practice',
            effort: '10-12 weeks',
            track: 'neetcode-150',
          },
          {
            id: 'r-neetcode250',
            title: 'NeetCode 250',
            by: 'NeetCode',
            kind: 'sheet',
            note: 'More problems per pattern. Only after the 150.',
            url: 'https://neetcode.io/practice',
            effort: 'ongoing',
            track: 'neetcode-250',
          },
          {
            id: 'r-practice',
            title: 'Solve here, in the browser',
            kind: 'platform',
            note: 'Our own problems, judged in Python, C++, Java or JavaScript.',
            url: '/practice',
            effort: 'ongoing',
          },
          {
            id: 'r-cpcontest',
            title: 'One rated contest a week',
            kind: 'platform',
            note: 'Codeforces and LeetCode dates, ready to add to your calendar.',
            url: '/competitions',
            effort: 'ongoing',
          },
        ],
      },
      {
        id: 'sde-core',
        title: 'CS Fundamentals',
        hint: 'The technical rounds after the coding test.',
        resources: [
          {
            id: 'r-os',
            title: 'Operating Systems: Three Easy Pieces',
            by: 'Arpaci-Dusseau',
            kind: 'book',
            note: 'Free online. Read the chapters on processes, memory, locks and files first.',
            url: 'https://pages.cs.wisc.edu/~remzi/OSTEP/',
            effort: '3 weeks',
          },
          {
            id: 'r-cn',
            title: 'Computer networking lectures',
            by: 'Jim Kurose',
            kind: 'video',
            note: 'Short videos from the author of the standard textbook.',
            url: 'https://gaia.cs.umass.edu/kurose_ross/online_lectures.htm',
            effort: '2 weeks',
          },
          {
            id: 'r-sql',
            title: 'Intro to Database Systems (15-445)',
            by: 'Carnegie Mellon',
            kind: 'video',
            note: 'Joins, indexes, transactions and how a database runs your query.',
            url: 'https://www.youtube.com/playlist?list=PLSE8ODhjZXjYMAgsGH-GtY5rJYZ6zjsd5',
            effort: '4 weeks',
          },
          {
            id: 'r-sql-practice',
            title: 'SQL problems, in the browser',
            kind: 'platform',
            note: 'Write the query and run it against a real SQLite database.',
            url: '/practice',
            effort: 'ongoing',
          },
        ],
      },
      {
        id: 'sde-sysdes',
        title: 'System design',
        hint: 'Leave this until the coding problems are going well.',
        resources: [
          {
            id: 'r-lld',
            title: 'Design patterns',
            by: 'Refactoring.Guru',
            kind: 'doc',
            note: 'Each pattern with a diagram and code. Start with strategy, observer and factory method.',
            url: 'https://refactoring.guru/design-patterns',
            effort: '2 weeks',
          },
          {
            id: 'r-hld',
            title: 'System Design Primer',
            by: 'Donne Martin',
            kind: 'doc',
            note: 'Caching, load balancing, sharding and queues, with worked designs.',
            url: 'https://github.com/donnemartin/system-design-primer',
            effort: '3 weeks',
          },
        ],
      },
    ],
  },
  {
    id: 'quant',
    label: 'Quant',
    tagline: 'Probability, puzzles and mental maths, plus enough code for the online test.',
    companies: ['Optiver', 'Quadeye', 'Graviton', 'WorldQuant', 'AlphaGrep', 'Tower Research'],
    sections: [
      {
        id: 'quant-prob',
        title: 'Probability and statistics',
        hint: 'Theory first, then the two problem books.',
        resources: [
          {
            id: 'q-mit-prob',
            title: 'Introduction to Probability (MIT 6.041)',
            by: 'Bertsekas & Tsitsiklis',
            kind: 'course',
            note: 'The theory, free on OCW. Start here if you get stuck setting problems up.',
            url: 'https://ocw.mit.edu/courses/res-6-012-introduction-to-probability-spring-2018/',
            effort: '10-12 weeks',
            track: 'mit-prob',
          },
          {
            id: 'q-fifty',
            title: 'Fifty Challenging Problems in Probability',
            by: 'Mosteller',
            kind: 'book',
            note: '56 short problems with full solutions.',
            url: 'https://store.doverpublications.com/products/9780486653556',
            effort: '3 weeks',
            track: 'mosteller',
          },
          {
            id: 'q-heard',
            title: 'Heard on the Street',
            by: 'Timothy Crack',
            kind: 'book',
            note: 'Questions asked in finance interviews, with answers.',
            url: 'https://www.amazon.com/dp/1991155484',
            effort: '4-6 weeks',
            track: 'hots',
          },
          {
            id: 'q-stat110',
            title: 'Statistics 110: Probability',
            by: 'Joe Blitzstein · Harvard',
            kind: 'course',
            note: '34 lectures and practice sets. Covers the same ground as 6.041 at a gentler pace.',
            url: 'https://www.youtube.com/playlist?list=PL2SOU6wwxB0uwwH80KTQ6ht66KWxbzTIo',
            effort: '10 weeks',
            track: 'stat110',
          },
          {
            id: 'q-blitzstein',
            title: 'Introduction to Probability',
            by: 'Blitzstein & Hwang',
            kind: 'book',
            note: 'The Stat 110 textbook, free from the authors. Needs a full semester.',
            url: 'http://probabilitybook.net',
            effort: '8 weeks',
            track: 'blitzstein-hwang',
          },
          {
            id: 'q-ross',
            title: 'A First Course in Probability',
            by: 'Sheldon Ross',
            kind: 'book',
            note: 'A second explanation when a chapter in the others doesn’t make sense.',
            url: 'https://www.pearson.com/en-us/subject-catalog/p/Ross-First-Course-in-Probability-A-10th-Edition/P200000006334',
            effort: 'reference',
            track: 'ross-fcp',
          },
          {
            id: 'q-wasserman',
            title: 'All of Statistics',
            by: 'Larry Wasserman',
            kind: 'book',
            note: 'Inference, estimation and regression, once you know probability.',
            url: 'https://www.stat.cmu.edu/~larry/all-of-statistics/',
            effort: '8 weeks',
            track: 'wasserman-aos',
          },
        ],
      },
      {
        id: 'quant-puzzles',
        title: 'Puzzles',
        hint: 'Finish Brainstellar before paying for anything.',
        resources: [
          {
            id: 'q-brainstellar',
            title: 'Brainstellar puzzles',
            by: 'brainstellar.com',
            kind: 'platform',
            note: '101 puzzles with solutions, free.',
            url: 'https://brainstellar.com/',
            effort: 'ongoing',
            track: 'brainstellar',
          },
          {
            id: 'q-puzzledquant',
            title: 'PuzzledQuant',
            by: 'puzzledquant.com',
            kind: 'platform',
            note: 'Puzzles tagged by company. For after Brainstellar.',
            url: 'https://www.puzzledquant.com/',
            effort: 'ongoing',
            track: 'puzzledquant',
          },
          {
            id: 'q-dice',
            title: 'A Collection of Dice Problems',
            by: 'Matthew Conroy',
            kind: 'book',
            note: 'Free PDF with solutions. Good for expected value.',
            url: 'https://www.madandmoonly.com/doctormatt/mathematics/dice1.pdf',
            effort: '2 weeks',
          },
          {
            id: 'q-markets',
            title: 'Probability and Markets',
            by: 'Jane Street',
            kind: 'doc',
            note: 'A 13-page guide from the firm: expected value, making markets and what the interview is like.',
            url: 'https://www.janestreet.com/static/pdfs/trading-interview.pdf',
            effort: '1 day',
          },
        ],
      },
      {
        id: 'quant-mental',
        title: 'Mental maths',
        hint: 'Ten minutes a day, starting now rather than the week before the test.',
        resources: [
          {
            id: 'q-80in8',
            title: '80 in 8 arithmetic drill',
            kind: 'platform',
            note: '80 questions in 8 minutes, no calculator.',
            url: 'https://80in8.netlify.app/',
            effort: '10 min a day',
            track: 'mental-math',
          },
          {
            id: 'q-zetamac',
            title: 'Zetamac arithmetic game',
            kind: 'platform',
            note: 'A 120-second arithmetic drill.',
            url: 'https://arithmetic.zetamac.com/',
            effort: 'ongoing',
          },
        ],
      },
      {
        id: 'quant-cs',
        title: 'Coding and maths',
        resources: [
          { id: 'q-cf', title: 'Codeforces and quant contests', kind: 'alert', note: 'Dates for the next few weeks, ready to add to your calendar.', url: '/competitions' },
          {
            id: 'q-dsa',
            title: 'NeetCode Blind 75',
            by: 'NeetCode',
            kind: 'sheet',
            note: 'Quant coding rounds are mostly easy and medium problems, so this list is enough.',
            url: 'https://neetcode.io/practice',
            effort: '4-6 weeks',
            track: 'neetcode-75',
          },
          {
            id: 'q-linalg',
            title: 'Linear Algebra (18.06SC)',
            by: 'Gilbert Strang · MIT',
            kind: 'course',
            note: 'Lectures, problem sets and exams with solutions, free.',
            url: 'https://ocw.mit.edu/courses/18-06sc-linear-algebra-fall-2011/',
            effort: '6 weeks',
          },
        ],
      },
    ],
  },
  {
    id: 'consult',
    label: 'Consulting',
    tagline: 'Solve cases out loud with a partner. Frameworks come second.',
    companies: ['McKinsey', 'BCG', 'Bain', 'PwC', 'Accenture Strategy'],
    sections: [
      {
        id: 'con-case',
        title: 'Case preparation',
        resources: [
          {
            id: 'c-guide',
            title: 'Five practice cases with answers',
            by: 'McKinsey',
            kind: 'doc',
            note: 'What the interviews cover, then five cases to work through.',
            url: 'https://www.mckinsey.com/careers/interviewing',
            effort: '1 week',
          },
          {
            id: 'c-victor',
            title: 'Case interview frameworks',
            by: 'Victor Cheng',
            kind: 'doc',
            note: 'The profitability, business situation and merger frameworks.',
            url: 'https://caseinterview.com/case-interview-frameworks',
            effort: '1 week',
          },
          {
            id: 'c-casebook',
            title: 'Krack the Case',
            by: 'Consulting & Analytics Club, IIT Guwahati',
            kind: 'book',
            note: 'Free 138-page casebook with case transcripts from IIT students.',
            url: 'https://www.caciitg.com/ktc/Final%20Casebook.pdf',
            effort: '6 weeks',
          },
          {
            id: 'c-bcg',
            title: 'Case interview preparation',
            by: 'BCG',
            kind: 'doc',
            note: 'How BCG runs its case rounds and what it looks for.',
            url: 'https://careers.bcg.com/global/en/case-interview-preparation',
            effort: '1 day',
          },
        ],
      },
      {
        id: 'con-guess',
        title: 'Guesstimates',
        hint: 'Say your steps out loud. The structure matters more than the number.',
        resources: [
          {
            id: 'c-market',
            title: 'How to size a market',
            by: 'PrepLounge',
            kind: 'doc',
            note: 'Two frameworks, the usual mistakes and worked examples.',
            url: 'https://www.preplounge.com/en/case-interview-basics/market-sizing',
            effort: '1 day',
          },
          {
            id: 'c-guess',
            title: 'Guesstimate questions',
            kind: 'sheet',
            note: 'The ones in our question bank.',
            url: '/questions?role=consult&topic=Guesstimates',
            effort: '1 week',
          },
        ],
      },
      {
        id: 'con-comp',
        title: 'Case competitions',
        resources: [
          { id: 'c-alert', title: 'Open case competitions', kind: 'alert', note: 'With deadlines, team sizes and prizes.', url: '/competitions' },
          {
            id: 'c-deck',
            title: 'Real McKinsey presentations',
            by: 'Slideworks',
            kind: 'doc',
            note: 'More than 160 decks. Copy how they title slides and lay out charts.',
            url: 'https://slideworks.io/resources/47-real-mckinsey-presentations',
            effort: 'reference',
          },
        ],
      },
    ],
  },
  {
    id: 'finance',
    label: 'Finance',
    tagline: 'Fast aptitude, basic valuation, and an opinion on this week’s market news.',
    companies: ['JPMorganChase', 'Morgan Stanley', 'Barclays', 'Nomura', 'NatWest Group', 'Moody’s'],
    sections: [
      {
        id: 'fin-apt',
        title: 'Aptitude',
        resources: [
          {
            id: 'f-apt',
            title: 'Aptitude questions by topic',
            by: 'IndiaBIX',
            kind: 'sheet',
            note: 'Time yourself. Shortlisting tests are against the clock.',
            url: 'https://www.indiabix.com/aptitude/questions-and-answers/',
            effort: '4 weeks',
          },
          {
            id: 'f-di',
            title: 'Data interpretation sets',
            by: 'IndiaBIX',
            kind: 'sheet',
            note: 'Tables, bar charts, pie charts and line charts.',
            url: 'https://www.indiabix.com/data-interpretation/questions-and-answers/',
            effort: '2 weeks',
          },
        ],
      },
      {
        id: 'fin-books',
        title: 'Finance basics',
        resources: [
          {
            id: 'f-varsity',
            title: 'Varsity',
            by: 'Zerodha',
            kind: 'course',
            note: 'Free modules on markets, company analysis, futures and options, using Indian examples.',
            url: 'https://zerodha.com/varsity/modules/',
            effort: '6 weeks',
          },
          {
            id: 'f-valuation',
            title: 'Valuation online class',
            by: 'Aswath Damodaran · NYU Stern',
            kind: 'course',
            note: '25 short sessions, each with a test and solutions.',
            url: 'https://pages.stern.nyu.edu/~adamodar/New_Home_Page/webcastvalonline.htm',
            effort: '4 weeks',
          },
          {
            id: 'f-hull',
            title: 'Options, Futures, and Other Derivatives',
            by: 'John Hull',
            kind: 'book',
            note: 'The standard derivatives textbook. For trading and risk roles.',
            url: 'https://www.pearson.com/en-us/subject-catalog/p/options-futures-and-other-derivatives/P200000005938',
            effort: '8 weeks',
          },
          {
            id: 'f-news',
            title: 'Finshots',
            kind: 'doc',
            note: 'One Indian business story a day, about three minutes to read.',
            url: 'https://finshots.in/',
            effort: 'daily',
          },
        ],
      },
      {
        id: 'fin-proj',
        title: 'Projects',
        resources: [
          {
            id: 'f-p2',
            title: 'Model one listed company',
            by: 'Zerodha Varsity',
            kind: 'project',
            note: 'Build the three statements and a valuation in Excel, following this module.',
            url: 'https://zerodha.com/varsity/module/financial-modelling/',
            effort: '2 weeks',
          },
          {
            id: 'f-p1',
            title: 'Portfolio optimisation in Python',
            by: 'PyPortfolioOpt',
            kind: 'project',
            note: 'The library’s guide covers efficient frontiers and risk models. Use NSE prices.',
            url: 'https://pyportfolioopt.readthedocs.io/en/latest/',
            effort: '3 weeks',
          },
        ],
      },
    ],
  },
  {
    id: 'aiml',
    label: 'AI / ML & Data',
    tagline: 'Learn how the models work, then build two projects you can explain line by line.',
    companies: ['American Express', 'Adobe', 'LinkedIn', 'Flipkart', 'Mastercard', 'Fractal'],
    sections: [
      {
        id: 'ai-found',
        title: 'Foundations',
        resources: [
          {
            id: 'a-ml',
            title: 'An Introduction to Statistical Learning',
            by: 'James, Witten, Hastie, Tibshirani',
            kind: 'book',
            note: 'Regression, trees, boosting and evaluation. Free PDF, with labs in Python or R.',
            url: 'https://www.statlearning.com/',
            effort: '6 weeks',
          },
          {
            id: 'a-statquest',
            title: 'Machine learning videos',
            by: 'StatQuest',
            kind: 'video',
            note: 'One idea per video. Good for revising before an interview.',
            url: 'https://www.youtube.com/playlist?list=PLblh5JKOoLUICTaGLRoHQDuF_7q2GfuJF',
            effort: '2 weeks',
          },
          {
            id: 'a-3b1b',
            title: 'Neural networks',
            by: '3Blue1Brown',
            kind: 'video',
            note: 'What a network computes and how backpropagation works, in pictures.',
            url: 'https://www.3blue1brown.com/?topic=neural-networks',
            effort: '1 week',
          },
          {
            id: 'a-karpathy',
            title: 'Neural Networks: Zero to Hero',
            by: 'Andrej Karpathy',
            kind: 'video',
            note: 'Write backpropagation and a small GPT yourself. Do the exercises.',
            url: 'https://karpathy.ai/zero-to-hero.html',
            effort: '6 weeks',
          },
          {
            id: 'a-d2l',
            title: 'Dive into Deep Learning',
            by: 'Zhang, Lipton, Li, Smola',
            kind: 'book',
            note: 'Free book where every section is a notebook you can run.',
            url: 'https://d2l.ai/',
            effort: '8 weeks',
          },
        ],
      },
      {
        id: 'ai-code',
        title: 'Coding and data',
        resources: [
          {
            id: 'a-py',
            title: 'Python track',
            by: 'Exercism',
            kind: 'platform',
            note: 'Free exercises with tests, from basics to classes and generators.',
            url: 'https://exercism.org/tracks/python',
            effort: '4 weeks',
          },
          {
            id: 'a-sql',
            title: 'SQL problems, in the browser',
            kind: 'platform',
            note: 'Joins, aggregation, window functions and CTEs, run against a real SQLite database.',
            url: '/practice',
            effort: '2 weeks',
          },
          {
            id: 'a-pandas',
            title: '100 pandas puzzles',
            by: 'Alex Riley',
            kind: 'sheet',
            note: 'A notebook of short exercises, with solutions.',
            url: 'https://github.com/ajcr/100-pandas-puzzles',
            effort: '2 weeks',
          },
        ],
      },
      {
        id: 'ai-proj',
        title: 'Projects and hackathons',
        resources: [
          { id: 'a-hack', title: 'Open hackathons and Kaggle contests', kind: 'alert', note: 'With deadlines, team sizes and prizes.', url: '/competitions' },
          {
            id: 'a-p1',
            title: 'Machine Learning Zoomcamp',
            by: 'DataTalks.Club',
            kind: 'project',
            note: 'A free course that ends with a model you train and deploy yourself.',
            url: 'https://github.com/DataTalksClub/machine-learning-zoomcamp',
            effort: '4 months',
          },
        ],
      },
    ],
  },
  {
    id: 'fmcg',
    label: 'FMCG',
    tagline: 'Aptitude, clear English, and a group discussion you move forward without taking over.',
    companies: ['Hindustan Unilever', 'Procter & Gamble', 'ITC', 'Nestle'],
    sections: [
      {
        id: 'fm-apt',
        title: 'Aptitude and English',
        resources: [
          {
            id: 'm-apt',
            title: 'Aptitude questions by topic',
            by: 'IndiaBIX',
            kind: 'sheet',
            note: 'Start with percentages, ratios, and time and work.',
            url: 'https://www.indiabix.com/aptitude/questions-and-answers/',
            effort: '4 weeks',
          },
          {
            id: 'm-eng',
            title: 'Verbal ability',
            by: 'IndiaBIX',
            kind: 'sheet',
            note: 'Comprehension, sentence correction and paragraph ordering.',
            url: 'https://www.indiabix.com/verbal-ability/questions-and-answers/',
            effort: '3 weeks',
          },
          {
            id: 'm-pg',
            title: 'How P&G hires',
            by: 'Procter & Gamble',
            kind: 'doc',
            note: 'The steps from application to offer, including the online assessments.',
            url: 'https://www.pgcareers.com/global/en/hiring-process',
            effort: '1 hour',
          },
        ],
      },
      {
        id: 'fm-supply',
        title: 'Marketing and supply chain',
        resources: [
          {
            id: 'm-mkt',
            title: 'Principles of Marketing',
            by: 'OpenStax',
            kind: 'book',
            note: 'Free textbook. Read segmentation, pricing and distribution first.',
            url: 'https://openstax.org/details/books/principles-marketing',
            effort: '3 weeks',
          },
          {
            id: 'm-sc',
            title: 'Logistics and Supply Chain Management',
            by: 'MIT OpenCourseWare',
            kind: 'course',
            note: 'Lecture notes on forecasting, inventory and distribution.',
            url: 'https://ocw.mit.edu/courses/esd-273j-logistics-and-supply-chain-management-fall-2009/',
            effort: '3 weeks',
          },
          {
            id: 'm-case',
            title: 'Launching a sports drink',
            by: 'McKinsey',
            kind: 'doc',
            note: 'A practice case on a consumer product, with answers.',
            url: 'https://www.mckinsey.com/careers/interviewing/electrolight',
            effort: '2 hours',
          },
        ],
      },
      {
        id: 'fm-gd',
        title: 'Group discussion',
        hint: 'Practise in a group of six, with someone keeping time.',
        resources: [
          {
            id: 'm-gdg',
            title: 'What moderators score',
            by: 'FACE Prep',
            kind: 'doc',
            note: 'Six things they mark, and the habits that lose points.',
            url: 'https://faceprep.in/article/group-discussions-key-traits-moderators-look-for/',
            effort: '1 hour',
          },
          {
            id: 'm-gdq',
            title: 'Discussion topics with sample points',
            by: 'IndiaBIX',
            kind: 'sheet',
            note: 'Pick one, give yourselves 15 minutes, then compare points.',
            url: 'https://www.indiabix.com/group-discussion/topics-with-answers/',
            effort: 'ongoing',
          },
        ],
      },
    ],
  },
  {
    id: 'core',
    label: 'Core',
    tagline: 'Your department’s core subjects, plus one project you built.',
    companies: ['NVIDIA', 'Cisco', 'Applied Materials', 'Western Digital', 'Jaguar Land Rover', 'Dr Reddy’s'],
    sections: [
      {
        id: 'core-dept',
        title: 'Your department',
        resources: [
          {
            id: 'k-dept',
            title: 'NPTEL courses by department',
            by: 'IITs and IISc',
            kind: 'course',
            note: 'Lectures for almost every core subject. Revise the two or three your target companies ask about.',
            url: 'https://nptel.ac.in/courses',
            effort: '6 weeks',
          },
          {
            id: 'k-gate',
            title: 'GATE papers, 2007 to 2025',
            by: 'IIT Guwahati',
            kind: 'sheet',
            note: 'Every branch, with answer keys for 2025.',
            url: 'https://gate2026.iitg.ac.in/download.html',
            effort: '4 weeks',
          },
          {
            id: 'k-past',
            title: 'What core companies asked',
            kind: 'doc',
            note: 'Rounds and questions from earlier IIT Madras batches, in the Blue Book.',
            url: '/blue-book',
            effort: '2 days',
          },
        ],
      },
      {
        id: 'core-gen',
        title: 'By subject',
        resources: [
          {
            id: 'k-hdl',
            title: 'HDLBits',
            kind: 'platform',
            note: 'Electrical: write Verilog in the browser and see whether the circuit works.',
            url: 'https://hdlbits.01xz.net/wiki/Problem_sets',
            effort: '4 weeks',
          },
          {
            id: 'k-vid',
            title: 'The Efficient Engineer',
            kind: 'video',
            note: 'Mechanical and civil: short videos on stress, fluids and heat transfer.',
            url: 'https://www.youtube.com/@TheEfficientEngineer',
            effort: '1 week',
          },
          {
            id: 'k-chem',
            title: 'LearnChemE',
            by: 'University of Colorado Boulder',
            kind: 'video',
            note: 'Chemical: worked problems in thermodynamics, kinetics, and heat and mass transfer.',
            url: 'https://learncheme.com/',
            effort: '3 weeks',
          },
          {
            id: 'k-mat',
            title: 'DoITPoMS',
            by: 'University of Cambridge',
            kind: 'doc',
            note: 'Metallurgy and materials: short interactive lessons.',
            url: 'https://www.doitpoms.ac.uk/tlplib/index.php',
            effort: '2 weeks',
          },
        ],
      },
    ],
  },
]

export const COMMON_SECTION: Section = {
  id: 'common',
  title: 'For every role',
  hint: 'Useful whichever role you want.',
  resources: [
    {
      id: 'x-guide',
      title: 'Answering with the STAR method',
      by: 'MIT Career Advising',
      kind: 'doc',
      note: 'Situation, task, action, result, with a worksheet for your own stories.',
      url: 'https://capd.mit.edu/resources/the-star-method-for-behavioral-interviews/',
      effort: '1 day',
    },
    {
      id: 'x-hr',
      title: '30 common behavioural questions',
      by: 'Tech Interview Handbook',
      kind: 'sheet',
      note: 'Written for software engineers, but most apply to any role.',
      url: 'https://www.techinterviewhandbook.org/behavioral-interview-questions/',
      effort: '3 days',
    },
    {
      id: 'x-resume',
      title: 'Create a strong resume',
      by: 'Harvard College',
      kind: 'doc',
      note: 'How to word a bullet, with examples. Keep to the institute’s own format.',
      url: 'https://careerservices.fas.harvard.edu/resources/create-a-strong-resume/',
      effort: '1 day',
    },
    {
      id: 'x-sl',
      title: 'Placement rules, 2026–27',
      by: 'IIT Madras placement office',
      kind: 'doc',
      note: 'Eligibility, resume checks, applying to companies and accepting offers.',
      url: 'https://placement.iitm.ac.in/downloads/Student_Guidelines_Policies_Placements_2026-27.pdf',
      effort: '1 hour',
    },
  ],
}

export const ROLE_MAP = Object.fromEntries(ROLES.map((r) => [r.id, r])) as Record<RoleId, Role>
