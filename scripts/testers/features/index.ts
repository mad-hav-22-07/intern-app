import { INTERVIEWS_OPEN } from '@shared/interviewsOpen'
import type { Feature } from '../visit'
import { admin } from './admin'
import { assistant } from './assistant'
import { blueBook } from './blueBook'
import { caseFeedback } from './caseFeedback'
import { cases } from './cases'
import { challenge } from './challenge'
import { challengeStart } from './challengeStart'
import { closedInterviews } from './closedInterviews'
import { codingRound } from './codingRound'
import { competitions } from './competitions'
import { daily } from './daily'
import { forum } from './forum'
import { friends } from './friends'
import { interviewer } from './interviewer'
import { keyboard } from './keyboard'
import { missingFiles } from './missingFiles'
import { mockExam } from './mockExam'
import { mockInterview } from './mockInterview'
import { phone } from './phone'
import { phoneKeyboard } from './phoneKeyboard'
import { phonePeople } from './phonePeople'
import { phoneStudy } from './phoneStudy'
import { practice } from './practice'
import { privacy } from './privacy'
import { profile } from './profile'
import { python } from './python'
import { questionBank } from './questionBank'
import { signIn } from './signIn'
import { theme } from './theme'
import { tour } from './tour'
import { tracker } from './tracker'
import { twoTabs } from './twoTabs'

/** To check something new, add a file beside this one and list it here. */
export const features: Feature[] = [
  signIn,
  tour,
  profile,
  theme,
  daily,
  questionBank,
  tracker,
  practice,
  cases,
  caseFeedback,
  mockExam,
  twoTabs,
  codingRound,
  python,
  ...(INTERVIEWS_OPEN ? [mockInterview, interviewer] : [closedInterviews]),
  blueBook,
  assistant,
  competitions,
  forum,
  friends,
  challenge,
  challengeStart,
  admin,
  privacy,
  missingFiles,
  phone,
  phoneStudy,
  phoneKeyboard,
  phonePeople,
  keyboard,
]
