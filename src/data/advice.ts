import type { RoleId } from './roles'

export type Advice = {
  text: string
  /** Who says so. */
  sources: { name: string; url: string }[]
  /** Left out when it helps everyone. */
  roles?: RoleId[]
}

const IITK = { name: 'IIT Kanpur placement office', url: 'https://spo.iitk.ac.in/insights' }
const ACCENTURE = {
  name: 'Accenture India',
  url: 'https://www.accenture.com/in-en/careers/explore-careers/area-of-interest/journey-to-accenture',
}

export const INTERVIEW_ADVICE: Advice[] = [
  {
    text: 'Interviewers spend much of their time on the resume, and mostly on its projects. Some students were asked about one for 30 minutes or more. Take out any line you can’t explain.',
    sources: [
      IITK,
      { name: 'IIT Bombay student mentors', url: 'https://ee-damp.github.io/Blog/Intern_Blogs/Software/Software' },
      { name: 'IIT Kharagpur student account', url: 'https://medium.com/p/5cce17459839' },
    ],
  },
  {
    text: 'Leave your phone number, email and address off an IIT Madras resume. Don’t round your CGPA. Mark course projects as course projects, and keep proof for most entries.',
    sources: [
      {
        name: 'IIT Madras resume guidelines, 2025-26',
        url: 'https://internship.iitm.ac.in/downloads/Internship_Resume_Guidelines_2025-26.pdf',
      },
    ],
  },
  {
    text: 'Say “I” for the work you did yourself, and give specific results.',
    sources: [{ name: 'Amazon', url: 'https://aboutamazon.com/news/workplace/amazon-interview-guide' }],
  },
  {
    text: 'Think aloud. These firms say they look at how you approach a problem as well as the answer, and students say interviewers give hints when you explain your thinking.',
    sources: [
      { name: 'IMC', url: 'https://www.imc.com/in/articles/a-unique-approach-to-hiring-in-conversation-with-alex-ten-brink' },
      { name: 'D. E. Shaw India', url: 'https://www.deshawindia.com/assets/articles/D_E_Shaw_Interviewing_Guide.pdf' },
      ACCENTURE,
      IITK,
    ],
  },
  {
    text: 'In a group discussion, observers look for listening, clear points, timekeeping and bringing others in. Talking the most isn’t on the list.',
    sources: [
      {
        name: 'University of York',
        url: 'https://www.york.ac.uk/students/work-volunteering-careers/apply-interview/assessment-centres/',
      },
      { name: 'LSE', url: 'https://blogs.lse.ac.uk/careers/2020/01/14/how-to-perform-well-in-group-exercises' },
    ],
    roles: ['consult', 'finance', 'fmcg', 'core'],
  },
  {
    text: 'Stay ready even if your name is missing from the first shortlist. In several accounts a second list came out on interview day or just before it.',
    sources: [IITK],
  },
]

export const TEST_ADVICE: Advice[] = [
  {
    text: 'Rules on AI tools differ. NVIDIA, Barclays and Accenture don’t allow outside ones, American Express bars them in live interviews unless it says otherwise, and Canva expects you to use them. Read the instructions each time.',
    sources: [
      { name: 'NVIDIA', url: 'https://www.nvidia.com/en-in/about-nvidia/careers/how-we-hire/' },
      { name: 'Barclays', url: 'https://search.jobs.barclays/internship-graduate-application' },
      ACCENTURE,
      { name: 'American Express', url: 'https://www.americanexpress.com/en-us/careers/ai-guidelines/' },
      { name: 'Canva', url: 'https://www.canva.dev/blog/engineering/yes-you-can-use-ai-in-our-interviews/' },
    ],
  },
  {
    text: 'Some HackerRank tests have an AI assistant built in. The evaluator can read everything you type to it, though it isn’t scored automatically.',
    sources: [
      { name: 'HackerRank', url: 'https://candidatesupport.hackerrank.com/articles/7634558376-ai-assistant-in-tests' },
    ],
  },
  {
    text: 'HackerRank flags leaving full screen and switching tabs. HackerEarth turns such flags into one score that recruiters can filter by.',
    sources: [
      { name: 'HackerRank', url: 'https://candidatesupport.hackerrank.com/articles/9579706989-malpractices-in-tests' },
      { name: 'HackerEarth', url: 'https://help.hackerearth.com/integrity-index' },
    ],
  },
  {
    text: 'Failing once can stop you trying again for months: 8 at Optiver in Europe, 12 for a P&G assessment, and 90 days for the same Accenture assessment.',
    sources: [
      {
        name: 'Optiver',
        url: 'https://www.optiver.com/join-us/careers-in-focus/getting-hired/optiver-europe-recruitment-faq/',
      },
      { name: 'P&G', url: 'https://www.pgcareers.com/global/en/hiring-faq' },
      ACCENTURE,
    ],
  },
]
