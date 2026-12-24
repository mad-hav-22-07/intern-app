import type { StudyTrack } from './quant'
import { trackGroups } from './trackGroups'

const quantGuide: StudyTrack = {
  id: 'quantguide',
  title: 'QuantGuide starter lists',
  by: 'quantguide.io',
  kind: 'platform',
  blurb:
    'The 68 free problems from QuantGuide’s own two lists, Top 50 and Quant Trader 75. The ones it locks are left out.',
  effort: '3 weeks',
  links: [
    { label: 'Top 50', url: 'https://www.quantguide.io/playlist/top50', kind: 'official', note: 'Some problems on the site are paid.' },
    { label: 'All questions', url: 'https://www.quantguide.io/questions', kind: 'official', note: 'Filter by topic. About 60% are free.' },
  ],
  groups: trackGroups('qg-list', (page) => `https://www.quantguide.io/questions/${page}`, [
    {
      title: 'Top 50: combinatorics',
      rows: [
        ['couple-handshakes', 'Couple Handshakes'],
        ['theater-seating', 'Theater Seating'],
        ['number-50', 'Number 50'],
        ['picture-day', 'Picture Day'],
      ],
    },
    {
      title: 'Top 50: probability',
      rows: [
        ['colorful-socks-i', 'Colorful Socks I'],
        ['poker-hands-i', 'Poker Hands I'],
        ['probability-of-unfair-coin-i', 'Probability of Unfair Coin I'],
        ['chess-tournament-i', 'Chess Tournament I'],
        ['comparing-flips-ii', 'Comparing Flips II'],
        ['dice-order-i', 'Dice Order I'],
        ['odd-coin-flips', 'Odd Coin Flips'],
        ['forming-a-triangle', 'Forming a Triangle'],
        ['free-sundae', 'Free Sundae'],
        ['random-subsets', 'Random Subsets'],
        ['soccer-practice', 'Soccer Practice'],
      ],
    },
    {
      title: 'Top 50: expected value',
      rows: [
        ['basic-dice-game-i', 'Basic Dice Game I'],
        ['magic-doors', 'Magic Doors'],
        ['collecting-toys-i', 'Collecting Toys I'],
        ['heads-and-tails-i', 'Heads and Tails I'],
        ['repetitious-game-ii', 'Repetitious Game II'],
        ['six-card-sum', 'Six Card Sum'],
        ['expected-chord-length', 'Expected Chord Length'],
        ['marble-runs', 'Marble Runs'],
        ['ramen-bowl', 'Ramen Bowl'],
        ['sum-exceedance-i', 'Sum Exceedance I'],
      ],
    },
    {
      title: 'Top 50: brainteasers',
      rows: [
        ['bridge-crossing', 'Bridge Crossing'],
        ['least-multiple-of-15', 'Least Multiple of 15'],
        ['100-lights', '100 Lights'],
        ['digit-sum', 'Digit Sum'],
      ],
    },
    {
      title: 'Top 50: statistics',
      rows: [
        ['defining-regression', 'Defining Regression'],
        ['double-data-trouble-i', 'Double Data Trouble I'],
        ['ols-review-i', 'OLS Review I'],
      ],
    },
    {
      title: 'Quant Trader 75: combinatorics',
      rows: [
        ['circular-charlie', 'Circular Charlie'],
        ['modified-deck-pair', 'Modified Deck Pair'],
        ['unfriendly', 'Unfriendly'],
        ['2d-paths-iii', '2D Paths III'],
        ['9-sum-ii', '9 Sum II'],
      ],
    },
    {
      title: 'Quant Trader 75: conditional probability',
      rows: [
        ['matching-die-pair', 'Matching Die Pair'],
        ['red-blue-equality', 'Red Blue Equality'],
        ['rainbow-selection', 'Rainbow Selection'],
        ['secrets', 'Secrets'],
      ],
    },
    {
      title: 'Quant Trader 75: discrete random variables',
      rows: [
        ['couples-reunited', 'Couples Reunited'],
        ['even-doubles', 'Even Doubles'],
        ['median-roll', 'Median Roll'],
        ['combinatorial-electrician', 'Combinatorial Electrician'],
        ['local-maxima', 'Local Maxima'],
        ['minimax-box', 'Minimax Box'],
      ],
    },
    {
      title: 'Quant Trader 75: continuous random variables',
      rows: [
        ['beta-difference', 'Beta Difference'],
        ['random-angle-ii', 'Random Angle II'],
        ['last-lightbulb', 'Last Lightbulb'],
        ['overlapping-segments', 'Overlapping Segments'],
        ['the-sum-is-right', 'The Sum Is Right'],
      ],
    },
    {
      title: 'Quant Trader 75: conditional expectation and covariance',
      rows: [
        ['high-or-die', 'High or Die'],
        ['matrix-editor', 'Matrix Editor'],
        ['unlucky-seven-i', 'Unlucky Seven I'],
        ['overlapping-data', 'Overlapping Data'],
      ],
    },
    {
      title: 'Quant Trader 75: games',
      rows: [
        ['careful-side-choice', 'Careful Side Choice'],
        ['king-activity', 'King Activity'],
        ['take-and-roll-i', 'Take and Roll I'],
        ['optimal-marbles-i', 'Optimal Marbles I'],
        ['optimal-marbles-ii', 'Optimal Marbles II'],
        ['place-or-take', 'Place or Take'],
        ['rng-on-rng', 'RNG on RNG'],
      ],
    },
    {
      title: 'Quant Trader 75: brainteasers',
      rows: [
        ['18-sides', '18 Sides'],
        ['multiple-divisors-i', 'Multiple Divisors I'],
        ['cat-dog-line', 'Cat Dog Line'],
        ['repeated-flipper', 'Repeated Flipper'],
        ['stack-double', 'Stack Double'],
      ],
    },
  ]),
}

const puzzledQuant: StudyTrack = {
  id: 'puzzledquant',
  title: 'PuzzledQuant',
  by: 'puzzledquant.com',
  kind: 'platform',
  blurb:
    'Interview puzzles under 19 topics, about half of them free. Start it after Brainstellar.',
  effort: 'ongoing',
  links: [
    { label: 'PuzzledQuant', url: 'https://www.puzzledquant.com/', kind: 'official', note: 'The locked puzzles need a paid plan.' },
    { label: 'Free weekly puzzle (Substack)', url: 'https://puzzledquant.substack.com/', kind: 'free' },
  ],
  groups: trackGroups('pq-topic', (page) => `https://www.puzzledquant.com/topics/${page}`, [
    {
      title: 'Probability and counting',
      note: 'Each row opens a topic. Tick it after ten puzzles, or after all the free ones if there are fewer.',
      rows: [
        ['probability', 'Probability'],
        ['expected-value', 'Expected value'],
        ['combinatorics', 'Combinatorics'],
        ['markov-chains', 'Markov chains'],
        ['statistics', 'Statistics'],
      ],
    },
    {
      title: 'Games and markets',
      rows: [
        ['game-theory', 'Game theory'],
        ['strategy-game', 'Strategy game'],
        ['kelly-criterion-and-betting', 'Kelly criterion and betting'],
        ['market-making', 'Market making'],
        ['options', 'Options'],
      ],
    },
    {
      title: 'Puzzles and maths',
      rows: [
        ['puzzles', 'Puzzles'],
        ['brain-teasers', 'Brain teasers'],
        ['discrete-maths', 'Discrete maths'],
        ['number-theory', 'Number theory'],
        ['geometry', 'Geometry'],
      ],
    },
    {
      title: 'Coding and models',
      rows: [
        ['algorithms', 'Algorithms'],
        ['cpp', 'C++'],
        ['linear-regression', 'Linear regression'],
        ['machine-learning', 'Machine learning'],
      ],
    },
  ]),
}

export const QUANT_TRACKS = [quantGuide, puzzledQuant]
