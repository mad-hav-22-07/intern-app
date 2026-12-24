import type { Finding } from './types'

/** What the pages in this folder add up to for one company. Read the sources before you change a line. */
export const FINDINGS: Finding[] = [
  {
    text: 'D. E. Shaw India looks at how you approach a problem as well as the answer.',
    from: 'company',
    companies: ['D. E. Shaw India', 'D. E. Shaw'],
    sources: ['https://www.deshawindia.com/assets/articles/D_E_Shaw_Interviewing_Guide.pdf'],
  },
  {
    text: 'Accenture looks at how you approach a problem as well as the answer. After a failed assessment you wait 90 days before you can take the same one again.',
    from: 'company',
    companies: [
      'Accenture Strategy & Consulting',
      'Accenture (Strategy & Consulting)',
      'Accenture (Advanced Application Engineering)',
    ],
    sources: [
      'https://www.accenture.com/in-en/careers/explore-careers/area-of-interest/journey-to-accenture',
    ],
  },
  {
    text: 'Accounts from several IITs describe recorded video answers before the final interview. The time they give runs from 1 to 3 minutes per answer.',
    from: 'students',
    companies: ['Hindustan Unilever'],
    sources: [
      'https://chemineers.com/Intern_Insights.pdf#page=6',
      'https://chemineers.com/Intern_Insights.pdf#page=13',
      'https://dampiitbche.wordpress.com/2023/08/10/dishita-vispute-3/',
      'https://dampiitbche.wordpress.com/2023/08/09/palak-vora/',
      'https://insightiitb.netlify.app/blog/tanirika',
      'https://spo.iitk.ac.in/insights/2024-intern-raghav-shukla-hindustan-unilever-limited',
      'https://summerblog.insightiitb.org/pranita-randive-hulrd/',
      'https://ee-damp.github.io/Blog/Intern_Blogs/Consult/Consult',
      'https://drive.google.com/file/d/1P5iaPuveC-xM3FrQ7g5RzxX6jEU2NjXj/view',
      'https://bswcareerportal.iitd.ac.in/static/Bluebook_BSW_IITD.pdf#page=54',
      'https://ee-damp.github.io/2026-09-06-Monica_S_Supply_Chain/',
      'https://medium.com/@swgiitkgp/foresight-2025-internship-at-hindustan-unilever-limited-dhruv-jain-265e7e261ec5',
    ],
  },
  {
    text: 'Three accounts put a group discussion between the test and the interview, and the 2021 and 2023 writers who describe it say the topic was chemical engineering.',
    from: 'students',
    companies: ["Dr Reddy's Laboratories (Technical Trainee)"],
    sources: [
      'https://chemineers.com/Intern_Insights.pdf#page=2',
      'https://chea-iitbombay.blogspot.com/2021/08/summer-intern-2021-dr-reddys.html',
      'https://dampiitbche.wordpress.com/2023/08/31/yashwant-singh/',
    ],
  },
  {
    text: 'Accounts from 2021 and 2023 agree on a reasoning test, then an unusual group discussion, then interview questions on both HR and technical topics.',
    from: 'students',
    companies: ['Piramal Pharma Limited', 'Piramal Pharma'],
    sources: [
      'https://chea-iitbombay.blogspot.com/2021/07/internship-at-piramal-pharma-solutions.html',
      'https://dampiitbche.wordpress.com/2023/08/26/anagha-bhangare/',
    ],
  },
  {
    text: 'Recent accounts agree on a puzzle-style online test, a group discussion and then interviews, sometimes the same evening; the Bombay and Roorkee accounts both say the test was new in their year.',
    from: 'students',
    companies: ['ITC Limited', 'ITC'],
    sources: [
      'https://watchout.iitr.ac.in/2025/07/intern-diary-ayush-p',
      'https://drive.google.com/file/d/14-3XFERByvev-WPRy9ZF7itbSCBwIt7j/view',
      'https://drive.google.com/file/d/1P5iaPuveC-xM3FrQ7g5RzxX6jEU2NjXj/view',
      'https://summerblog.insightiitb.org/bhavana-moningi-itc/',
    ],
  },
  {
    text: 'Three accounts agree on a test with questions from several engineering branches, a group discussion on an operations topic and an interview on the CV.',
    from: 'students',
    companies: ['Nestle India Limited'],
    sources: [
      'https://www.bspiitd.com/post/3rd-year-intern-series',
      'https://drive.google.com/file/d/1P5iaPuveC-xM3FrQ7g5RzxX6jEU2NjXj/view',
      'https://drive.google.com/file/d/1U5CXPScKEP5tWxuuIzeLgrNKC7bufzvm/view',
    ],
  },
  {
    text: 'Accounts for McKinsey, BCG and Bain agree on a CV shortlist, one to two weeks with assigned buddies, then one to four case rounds with fit questions.',
    from: 'students',
    companies: ['McKinsey & Company', 'BCG', 'Boston Consulting Group (India) Pvt. Ltd.', 'Bain & Company'],
    sources: [
      'https://drive.google.com/file/d/10poXfWUAYVeHfllpMde73dDmUHk_DHz9/view',
      'https://summerblog.insightiitb.org/gautam-khona-bain-company/',
      'https://spo.iitk.ac.in/assets/Roadmap_Consulting.pdf',
      'https://bswcareerportal.iitd.ac.in/static/Bluebook_BSW_IITD.pdf#page=35',
      'https://bswcareerportal.iitd.ac.in/static/Bluebook_BSW_IITD.pdf#page=36',
      'https://bswcareerportal.iitd.ac.in/static/Bluebook_BSW_IITD.pdf#page=37',
    ],
  },
  {
    text: 'Accounts conflict: one intern says buddy calls were not scored, while the IIT Delhi Blue Book says McKinsey watches how you improve across them.',
    from: 'students',
    companies: ['McKinsey & Company'],
    sources: [
      'https://drive.google.com/file/d/10poXfWUAYVeHfllpMde73dDmUHk_DHz9/view',
      'https://bswcareerportal.iitd.ac.in/static/Bluebook_BSW_IITD.pdf#page=35',
    ],
  },
  {
    text: 'Accounts agree on an MCQ test that includes machine learning, then rounds with close questions on projects and often a guesstimate. Software roles have a separate test.',
    from: 'students',
    companies: ['American Express'],
    sources: [
      'https://chemineers.com/Intern_Insights.pdf#page=19',
      'https://dampiitbche.wordpress.com/2023/08/11/sakshi-priya/',
      'https://bswcareerportal.iitd.ac.in/static/Bluebook_BSW_IITD.pdf#page=57',
      'https://drive.google.com/file/d/1y8pB3ekiXwM6EtzpJIo5y-0sjopLxVi1/view',
    ],
  },
  {
    text: 'Accounts agree on one test mixing coding with maths and then two to four rounds; quant rounds lean on puzzles and statistics, and the resume was grilled for some and ignored for others.',
    from: 'students',
    companies: ['Goldman Sachs', 'Goldman Sachs (Quant)'],
    sources: [
      'https://bswcareerportal.iitd.ac.in/static/Bluebook_BSW_IITD.pdf#page=23',
      'https://drive.google.com/file/d/1z6rRPSO21xBM-7f_U5JccaFPe6kYlzlz/view',
      'https://ee-damp.github.io/2025-08-03-Tanay_Bhat_QUANT/',
      'https://ee-damp.github.io/2025-08-03-Yashomati_Sarnaik_QUANT/',
      'https://drive.google.com/file/d/1S81YQAbmgZR5yfnaM3VP0lLCRnH8Pbak/view',
    ],
  },
  {
    text: 'For trading roles, two recent accounts agree on a number-sequence test, 90-second probability questions, a group problem, a betting or trading game and HR; a third confirms the sequence test.',
    from: 'students',
    companies: ['Optiver (Quantitative Trading)', 'Optiver'],
    sources: [
      'https://ee-damp.github.io/2026-09-06-Aminesh_Gogia_QUANT/',
      'https://bswcareerportal.iitd.ac.in/static/Bluebook_BSW_IITD.pdf#page=6',
      'https://drive.google.com/file/d/1UcdBCKurXQRLZbQR_vJXStpQSKcMHtx2/view',
    ],
  },
  {
    text: 'For trading roles, accounts from 2023 and 2024 describe reaction games and 80 sums in 8 minutes instead, so an older guide will prepare you for a different first round.',
    from: 'students',
    companies: ['Optiver (Quantitative Trading)', 'Optiver'],
    sources: [
      'https://spo.iitk.ac.in/insights/2024-intern-aniruddh-pramod-optiverquant-role',
      'https://github.com/ChinmayMittal/IITD-CSE/blob/main/3rd-year/internship-season/interview-experiences/Optiver/trading.md',
    ],
  },
  {
    text: 'For trading roles, two accounts agree that the group round analyses a trading strategy and then runs a market-making game; both describe interviews built on estimates.',
    from: 'students',
    companies: ['IMC Trading'],
    sources: [
      'https://bswcareerportal.iitd.ac.in/static/Bluebook_BSW_IITD.pdf#page=7',
      'https://drive.google.com/file/d/1bmn39A4RsqDDOktK9rnl6XHzSvICTYvX/view',
    ],
  },
  {
    text: 'For software roles, two accounts say the group round and interviews are about designing and coding a C++ system such as an order book, not trading games.',
    from: 'students',
    companies: ['IMC Trading'],
    sources: [
      'https://bswcareerportal.iitd.ac.in/static/Bluebook_BSW_IITD.pdf#page=7',
      'https://drive.google.com/file/d/1gpsCsO5uA4yb_k0Jj3xBMk0PTmtzK250/view',
    ],
  },
  {
    text: 'Four accounts agree on two or three technical rounds and a light HR round; they differ on the test, which Delhi reports as a written paper with proofs and digital logic.',
    from: 'students',
    companies: ['Graviton Research Capital'],
    sources: [
      'https://ee-damp.github.io/2026-09-06-Amrutanshu_Mohanty_QUANT/',
      'https://ee-damp.github.io/2026-09-06-Kruthi_QUANT/',
      'https://ee-damp.github.io/2024-07-21-IB24_QUANT_sameer/',
      'https://bswcareerportal.iitd.ac.in/static/Bluebook_BSW_IITD.pdf#page=10',
    ],
  },
  {
    text: 'Accounts contradict each other on length: five or six short interviews in two posts, three in one and two in another, all built on standard puzzles and probability.',
    from: 'students',
    companies: ['Quadeye'],
    sources: [
      'https://drive.google.com/file/d/17GiWcCvJAOil1pDYbhTvZvzEshyuXmNb/view',
      'https://ee-damp.github.io/2025-08-03-N_V_Navaneeth_Rajesh_QUANT/',
      'https://ee-damp.github.io/2024-07-21-IB24_QUANT_kunj/',
      'https://bswcareerportal.iitd.ac.in/static/Bluebook_BSW_IITD.pdf#page=14',
    ],
  },
  {
    text: 'The test differs by year, 40 questions in 3 hours in 2023 and 24 in 2 hours in 2026, but every account describes two or three rounds of puzzles and probability.',
    from: 'students',
    companies: ['WorldQuant'],
    sources: [
      'https://spo.iitk.ac.in/insights/2023-intern-muditt-khurana-world-quant',
      'https://bswcareerportal.iitd.ac.in/static/Bluebook_BSW_IITD.pdf#page=18',
      'https://www.bspiitd.com/post/anitej-khare-worldquant',
    ],
  },
  {
    text: 'Two accounts describe a take-home hangman program, but the newest one says it may have been dropped, so check before building one.',
    from: 'students',
    companies: ['Trexquant Investment LP', 'Trexquant'],
    sources: [
      'https://spo.iitk.ac.in/insights/2024-intern-arqam-patel-trexquant-investment-llp',
      'https://drive.google.com/file/d/1q8qe-F6WA2FP7acL1QGADHA1xwH7yuoc/view',
    ],
  },
  {
    text: 'Four accounts agree there is no online test: a resume shortlist with a high CGPA leads straight to coding rounds that extend one search or graph problem.',
    from: 'students',
    companies: ['Glean', 'Glean Search Technologies'],
    sources: [
      'https://bswcareerportal.iitd.ac.in/static/Bluebook_BSW_IITD.pdf#page=31',
      'https://drive.google.com/file/d/1fL95kdcBfG_us9MTFhYOi4Hzd6KbhWJ4/view',
      'https://spo.iitk.ac.in/insights/2024-intern-apoorva-gupta-glean',
      'https://medium.com/@swgiitkgp/foresight-2025-internship-at-glean-tuhin-mondal-4c3113e4c82f',
    ],
  },
  {
    text: 'Two accounts from 2025-26 say there was no online test and both coding rounds were graph problems with follow-ups; an older account did have a test, so this may change by year.',
    from: 'students',
    companies: ['Databricks (Domestic)'],
    sources: [
      'https://drive.google.com/file/d/1P2Tk4ge7qbAnSCftXAWRNTLTyL2yzg5H/view',
      'https://drive.google.com/file/d/1Py9ENuvd9CKYw6XjFlkcoj7So6Fl643d/view',
      'https://spo.iitk.ac.in/insights/2024-intern-maurya-aryan-databricks-sde',
    ],
  },
  {
    text: 'Most accounts agree on two coding questions online and then interviews on data structures and algorithms only. One 2024 account was also asked about projects in detail.',
    from: 'students',
    companies: ['Google', 'Google India'],
    sources: [
      'https://drive.google.com/file/d/1oIPmv9dGHaYatg7iCHiDEec5V_4VA_NS/view',
      'https://github.com/ChinmayMittal/IITD-CSE/blob/main/3rd-year/internship-season/interview-experiences/Google/software.md',
      'https://medium.com/@swgiitkgp/foresight-2025-internship-at-google-ekansha-harwani-0fba473aeae1',
      'https://spo.iitk.ac.in/insights',
    ],
  },
  {
    text: 'Two accounts describe an online test with a behaviour or work-style section and a single interview of about an hour; the number of questions in that hour ranges from two to four across three accounts.',
    from: 'students',
    companies: ['Amazon'],
    sources: [
      'https://drive.google.com/file/d/1-UrKh0OFighPls-BukwNI15hJQdK19EV/view',
      'https://spo.iitk.ac.in/insights/2024-intern-ruchit-rungta-amazon',
      'https://ee-damp.github.io/2024-07-21-IB24_Software_Swadhin/',
    ],
  },
  {
    text: 'Accounts agree on MCQs with two coding questions and one interview; product interviews are about data structures and research interviews about the maths behind your ML projects.',
    from: 'students',
    companies: ['Adobe', 'Adobe (Product)', 'Adobe (Research)', 'Adobe (Media and Data Science Research)'],
    sources: [
      'https://drive.google.com/file/d/1pH_yAGwOIOD1Trc6VITA5Qx_9kmDRFHU/view',
      'https://drive.google.com/file/d/1lc1T-gLd9vaKj3Wcm9SeREC1QFY-M1SB/view',
      'https://summerblog.insightiitb.org/vidit-khazanchi-adobe/',
      'https://ee-damp.github.io/2026-08-20-Manit_Jhajharia_AI/',
    ],
  },
  {
    text: 'Tests differ by campus, three coding questions at Kanpur and about 35 MCQs with one coding question at Kharagpur, but all describe several in-person rounds, often on paper.',
    from: 'students',
    companies: ['Oracle'],
    sources: [
      'https://spo.iitk.ac.in/insights/2024-intern-atharv-vibhas-jiwane-oracle',
      'https://medium.com/@swgiitkgp/foresight-2025-internship-at-oracle-mayukh-mukherjee-5937419681f1',
      'https://ee-damp.github.io/2026-08-20-Mradul_Kaushal_Software/',
    ],
  },
  {
    text: 'Most accounts describe one long problem in 3 to 4 hours with limited submissions, while one Bangalore account from 2025-26 had two easier graph questions.',
    from: 'students',
    companies: ['Samsung Research Bangalore', 'Samsung Research Institute India Delhi', 'Samsung'],
    sources: [
      'https://bswcareerportal.iitd.ac.in/static/Bluebook_BSW_IITD.pdf#page=29',
      'https://ee-damp.github.io/2025-08-03-Takshit_Aggarwal_Analytics/',
      'https://katerpillartalks.substack.com/p/internship-hiring-phase-part-ii',
      'https://www.geeksforgeeks.org/interview-experiences/samsung-r-d-institute-interview-experience-srid-sde-intern-6-months-ppo-2025/',
      'https://drive.google.com/file/d/1yywaCu7NMdF-7qwmh1YlPTBbruFl7sra/view',
    ],
  },
  {
    text: 'Hardware accounts agree on one short, fast test on digital logic, C and reasoning and one interview, whose length is reported as anything from 30 to 80 minutes.',
    from: 'students',
    companies: ['NVIDIA Graphics Pvt Ltd'],
    sources: [
      'https://bswcareerportal.iitd.ac.in/static/Bluebook_BSW_IITD.pdf#page=50',
      'https://www.bspiitd.com/post/3rd-year-intern-series-core-electrical',
      'https://summerblog.insightiitb.org/geetesh-kini-nvidia/',
      'https://ee-damp.github.io/2025-08-03-Dattaraj_Salunkhe/',
      'https://katerpillartalks.substack.com/p/the-internship-hiring-phase-part',
    ],
  },
  {
    text: 'Accounts agree on an aptitude test plus a coding or core section and one interview of 35 to 60 minutes; mechanical students are asked second-year core subjects.',
    from: 'students',
    companies: ['Jaguar Land Rover TBSI'],
    sources: [
      'https://bswcareerportal.iitd.ac.in/static/Bluebook_BSW_IITD.pdf#page=53',
      'https://drive.google.com/file/d/1XmvyzV4OvMjryRnqzr8V8PxXZC7Ak2AO/view',
      'https://mechdampiitb.github.io/priyanth_jaguar/',
      'https://drive.google.com/file/d/1QFoIntatYEPdOkBxhuKPJM-jR4gUUIMd/view',
    ],
  },
]
