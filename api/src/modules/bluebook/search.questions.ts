import type { Company } from '@shared/contracts/bluebook'

type Expected = string[] | ((c: Company) => boolean)

const takes = (dept: string) => (c: Company) => !!c.allBranches || c.depts.includes(dept)
const text = (c: Company) => [...c.rounds, ...c.feedback, ...(c.prepareTopics ?? [])].join('\n')

/**
 * What students ask, and the entries that answer it. Written before the search was built.
 * Add questions people really ask, but never reword one because the search gets it wrong.
 */
export const QUESTIONS: [question: string, expected: Expected][] = [
  ['which quant firms take mech students', (c) => c.profile === 'quant' && takes('ME')(c)],
  ['cgpa cutoff for goldman', (c) => c.name.startsWith('Goldman')],
  ['what does optiver ask in the interview', (c) => c.name.startsWith('Optiver')],
  ['how many rounds does jane street have', ['bb-2425-janestreet-quant', 'bb-2425-janestreet-software']],
  ['graviton stipend per month', ['bb-iddd-graviton-swe', 'bb-iddd-graviton-qr', 'bb-2425-graviton']],
  ['does mckinsey have a cgpa cutoff', ['bb-2526-mckinsey']],
  ['how to prepare for bcg case interviews', ['bb-2526-bcg', 'bb-2425-bcg']],
  ['jpmc quant research interview experience', ['bb-2526-jpmorgan-quant-research', 'bb-2425-jpmorgan-qr']],
  [
    'which companies have a group discussion round',
    (c) => c.rounds.some((r) => /group discussion|\bGD\b/i.test(r) && !/no GD/i.test(r)),
  ],
  ['core companies for chemical engineering', (c) => c.profile === 'core' && takes('CH')(c)],
  [
    'companies with no online test, only interviews',
    [
      'bb-iddd-algoquant',
      'bb-iddd-guna-solar-pv',
      'bb-iddd-guna-solar-storage',
      'bb-iddd-moodys',
      'bb-iddd-yms-financial',
      'bb-iddd-zanskar',
      'bb-2526-goedel-ai-foundation',
      'bb-2425-bain',
      'bb-2425-bcg',
      'bb-2425-nobroker-product',
      'bb-2425-nobroker-software',
    ],
  ],
  [
    'my cgpa is 6.8 where can i apply',
    ['bb-2526-atlassian', 'bb-2425-uber', 'bb-iddd-wd-analytics', 'bb-iddd-guna-solar-storage'],
  ],
  ['software roles open to civil students', (c) => c.profile === 'sde' && takes('CE')(c)],
  ['who pays in euros', (c) => /€/.test(c.stipend ?? '')],
  ['internships in singapore', ['bb-2425-quantbox-research']],
  ['fpga or hardware roles at trading firms', ['bb-iddd-optiver-fpga', 'bb-2425-apt-hardware']],
  [
    'which companies ask sql in the test',
    [
      'bb-iddd-winzo',
      'bb-2526-barclays',
      'bb-2526-wells-fargo-tech',
      'bb-2526-accenture-ai-decision-science',
      'bb-2526-appian-swe',
      'bb-2425-accenture-aae',
      'bb-2425-microsoft-ml',
    ],
  ],
  [
    'firms that ask probability puzzles in interviews',
    (c) => /probabilit.*puzzle|puzzle.*probabilit/i.test(text(c)),
  ],
  [
    'remote internships',
    [
      'bb-iddd-axtria',
      'bb-iddd-quantitative-brokers',
      'bb-iddd-skan-ai',
      'bb-iddd-yms-financial',
      'bb-2526-atlassian',
    ],
  ],
  ['de shaw resume shortlisting criteria', ['bb-2526-deshaw', 'bb-2425-de-shaw']],
  ['kaggle based selection', ['bb-iddd-celebal']],
  [
    'product management internships',
    ['bb-2526-appian-pm', 'bb-2425-microsoft-tpm', 'bb-2425-nobroker-product'],
  ],
  ['is leetcode enough for google', ['bb-iddd-google-swe', 'bb-2526-google', 'bb-2425-google']],
  [
    'hul ulip interview process',
    ['bb-2526-hul-sc-ulip', 'bb-2526-hul-data-analytics-ulip', 'bb-iddd-unilever'],
  ],
  ['p&g online test pattern', ['bb-2425-pg']],
  [
    'trading games in interviews',
    [
      'bb-iddd-alphagrep-quant-trading',
      'bb-iddd-optiver-quant-trading',
      'bb-2526-imc-trading-intern',
      'bb-2425-optiver-quant',
      'bb-2425-janestreet-quant',
    ],
  ],
  ['does quadeye give a ppo', ['bb-2526-quadeye-systems-engineer', 'bb-2526-quadeye-quant-strategist']],
  ['nvidia asic what to prepare', ['bb-2526-nvidia-asic']],
  [
    'vlsi and digital design roles for electrical students',
    ['bb-2526-nvidia-asic', 'bb-2425-apt-hardware', 'bb-2425-cisco-asic', 'bb-iddd-posha-electronics'],
  ],
  ['goldmann sachs quant rounds', ['bb-2526-goldman-sachs-quant', 'bb-2425-goldman-quant']],
  ['microsft intern stipend', (c) => c.name.startsWith('Microsoft')],
  [
    'what codeforces rating do i need for hft',
    [
      'bb-iddd-graviton-swe',
      'bb-iddd-graviton-qr',
      'bb-2526-tower-research',
      'bb-2526-alphagrep-quant-trading',
      'bb-2526-alphagrep-swd',
      'bb-2425-alphagrep',
      'bb-2425-nksecurities-quant',
    ],
  ],
  ['which companies can aerospace students sit for', takes('AE')],
  ['ui ux design internship', ['bb-2526-appian-ux']],
  ['barclays finance role what should i read', ['bb-iddd-barclays', 'bb-2526-barclays']],
  ['ml interviews that ask about transformers', ['bb-iddd-celebal', 'bb-iddd-fractal-analytics']],
  ['solar company in chennai', ['bb-iddd-guna-solar-storage', 'bb-iddd-guna-solar-pv']],
  [
    'guesstimates in interviews',
    [
      'bb-2526-accenture-imu-mc-delivery',
      'bb-2425-bain',
      'bb-2425-optiver-quant',
      'bb-2425-amex',
      'bb-2425-nobroker-product',
      'bb-2425-nomura-wholesale-strategy',
      'bb-2425-schneider-electric',
    ],
  ],
  [
    'amex data science vs amex software',
    ['bb-iddd-amex-ds', 'bb-iddd-amex-software', 'bb-2526-amex-data-science', 'bb-2526-amex-swe'],
  ],
  ['trexquant performance bonus', ['bb-2425-trexquant']],
  ['fmcg internships in manufacturing', (c) => c.profile === 'fmcg'],
]
