import type { QuestionNotes } from './types'

export const NOTES: Record<string, QuestionNotes[]> = {
  'sde-dsa': [
    {
      answer:
        'One pass with a hash map from value to index. For each x, look up target − x, return both indices if it is there, otherwise store x. O(n) time on average and O(n) space. Checking every pair is O(n²). If the array is sorted: one pointer at each end. Sum too small, move the left one up. Too big, move the right one down. O(n) time, O(1) space. It is safe because, if left plus the largest number remaining is too small, left can’t be in any pair.',
      strong: [
        'Starts with every pair and says why it is slow',
        'Looks up before storing',
        'Asks about duplicates, no answer, or more than one answer',
        'Explains why moving a pointer never skips the answer',
      ],
      mistakes: [
        'Stores x before looking up, so [3, 1] with target 6 uses the 3 twice',
        'Sorts first and returns the new positions, not the original indices',
        'Uses two pointers on an unsorted array',
        'Sorted: binary search for each number is correct with O(1) space, but O(n log n)',
        'Returns the values, not the indices',
      ],
      pushOn: [
        'Now suppose the array is sorted. Can you do it without extra space?',
        'Run it on [3, 1] with target 6. What does it return?',
        'When the sum is too small, why is it safe to drop the left number for good?',
      ],
      hint: 'When you are at one number, you know exactly which other number you need. How could you know at once whether you have seen it?',
    },
    {
      answer:
        'A growable array of the values, plus a hash map from value to its index in the array. Insert: append and store the index. getRandom: pick a random index from 0 to size − 1. Delete: find the index in the map, copy the last value into that place, update the last value’s index in the map, drop the end of the array, then remove the deleted value from the map. If duplicates are allowed, map each value to a set of indices.',
      strong: [
        'The map finds, the array picks at random',
        'Swaps with the last value and updates its index',
        'Covers deleting the last value, a missing value, and getRandom when empty',
      ],
      mistakes: [
        'A hash map or set alone. It can’t pick a random element evenly in O(1)',
        'Removes from the middle and shifts the rest: O(n)',
        'Moves the last value but forgets its index in the map, so later deletes hit the wrong one',
        'Removes the value from the map first, then writes the moved value’s index. Deleting the last value brings it back',
      ],
      pushOn: [
        'Take me through one delete, step by step. What keeps it O(1), whichever value goes?',
        'If they use an array: How many values have to move when you delete one from the middle?',
        'After that delete, is everything in your map still true?',
        'What happens if the element you delete is the last one?',
        'Now the same value can be inserted twice. What changes?',
      ],
      hint: 'Which structure finds a value at once, and which lets you jump to a random position? You may use two.',
    },
    {
      answer:
        'About the insert, delete and getRandom structure: all three are O(1) on average. Insert is amortised: when the array or map is full, that one insert copies everything, O(n). Bad hashing can make a lookup O(n) in the worst case. Space is O(n), with each value held twice. In production: a resize is a pause (in our test with 20 million values, the average insert took about a microsecond and the worst over a second). Delete changes two structures, so threads need a lock. It lives in the memory of one machine, so it is lost on a restart and two servers disagree. For 100 million 8-byte values the array alone is 800 MB, and the map several times that.',
      strong: [
        'Says "average" and "amortised", and what each means here',
        'Names one real way it degrades, and what they would do: reserve the size, lock, or split the data',
        'Counts the memory',
      ],
      mistakes: [
        'Says O(1) with no "average", or can’t say when it is not',
        'Says O(1) space',
        '"Add more servers", without saying how they share the data',
      ],
      pushOn: [
        'Most inserts are instant, but one takes a second. What happened?',
        'Two threads delete at the same time. What can go wrong?',
        'Roughly how much memory do 100 million values take?',
        'What would you do about the problem you just named?',
      ],
      hint: 'I asked for O(1). Is that for every single call, or on average? Think of the call where something runs out of room.',
    },
  ],
  'sde-tech': [
    {
      answer:
        'A full path: email and password over HTTPS, a load balancer or proxy, input checks and a limit on attempts, look up the user by indexed email, compare with a slow salted hash (bcrypt or Argon2), create a session or signed token, return it in an HttpOnly, Secure cookie. Later requests carry it. Two instances: if sessions are in one server’s memory, a request that lands on the other looks signed out. Keep sessions in a shared store such as Redis or the database. Signed tokens need no store, but both servers need the same key, and signing out early is hard.',
      judge: 'Judge the design they describe, not this one.',
      strong: [
        'Follows one request in order and says what fails at each step',
        'Knows why the password hash is slow',
        'Says where the session lives and what the choice costs',
      ],
      mistakes: [
        'Passwords "encrypted", or hashed with plain SHA-256 or MD5',
        'Says that a JWT is encrypted. A normal one is only signed, and can be read',
        'Sticky sessions as the whole fix: they still die when that server restarts',
        'Different errors for an unknown email and a wrong password: that shows who has an account',
      ],
      pushOn: [
        'Where exactly does the session live, and what breaks if you run two instances of that server?',
        'What exactly is stored for the password, and what do you compare?',
        'I want to sign a stolen laptop out right now. Can you?',
      ],
      hint: 'Follow one request. What leaves the browser, who receives it first, and what must come back?',
    },
    {
      answer:
        'A process has its own memory. Threads of one process share its heap, globals and open files, but each has its own stack and registers. Threads are cheaper to create and to switch, and share data easily, but need locks. A crash such as a segfault in one thread ends the whole process. Choose processes for isolation (browser tabs, untrusted code) or for heavy calculation in standard Python, where the GIL lets one thread run Python code at a time. Choose threads for work that shares a lot of data or mostly waits on the network or disk.',
      strong: [
        'Says what is shared and what is not',
        'Gives a real case for each choice, with the reason',
        'Mentions the price: races and locks, or passing data between processes',
      ],
      mistakes: [
        'Says that threads share a stack',
        '"A thread is a lightweight process", and stops there',
        'Expects Python threads to speed up heavy calculation. In standard Python they don’t',
        'Says that processes can’t share memory. They can, if they set it up',
      ],
      pushOn: [
        'When would you deliberately pick processes? Give me a real program.',
        'Two threads each add one to the same counter a million times, with no lock. What do you end up with?',
        'One thread crashes with a segfault. What happens to the others?',
        'Your Python service spends its time on heavy calculation. Threads or processes?',
      ],
      hint: 'Start with memory. If one of them writes to a variable, who else can see it? Then ask what happens when one crashes.',
    },
    {
      answer:
        'Read the query plan first. If it scans the table, add one index on both columns. The column tested with = goes first, the one with a range (dates) second. We tried it on 2 million rows in Postgres: 223 ms with no index, 5 ms with the range column first, under 0.1 ms with the = column first. Costs: about 1.5 GB for 50 million rows (a number and a date), slower writes because every insert also updates the index, and the build itself. In Postgres a plain CREATE INDEX blocks writes, and CONCURRENTLY avoids that. If a large share of the rows match, an index helps little.',
      strong: [
        'Asks how many rows match',
        'One index on both columns, and a reason for the order',
        'Names the cost to writes and disk',
        'Checks with EXPLAIN',
      ],
      mistakes: [
        '"Add an index", without saying on what',
        'Ignores the order. An index on (a, b) serves a alone, but not b alone',
        'Two separate indexes, as if that were as good',
        'Sharding or caching before trying an index',
        'Says that an index costs nothing, or puts one on every column',
      ],
      pushOn: [
        'Which column goes first in the index, and why?',
        'What does that index cost you on every insert?',
        'How would you check that the database really uses it?',
        'The site is live. How do you add the index without stopping writes?',
      ],
      hint: 'Why is it quick to find a surname in a printed phone book? What if you knew only the first name?',
    },
  ],
  'sde-hr': [
    {
      answer:
        'A strong answer is about 200 words, or 90 seconds aloud: who they are now, one or two things they built or did with a detail that proves it, and why this role is next. For the follow-up: a real problem, what this student did about it, how it ended and what they do differently now.',
      judge: 'We can’t check their facts, so ask for detail and never call them untrue. If they have had no team project, any work with other people will do.',
      strong: [
        'One thread that leads to this role',
        'A concrete detail: what they built, for whom, what changed',
        'Says "I" for their own part and owns a mistake',
      ],
      mistakes: [
        'Reads out the CV from school marks onwards',
        'Adjectives with no evidence: hardworking, passionate, quick learner',
        'Says "we" throughout, so nobody knows what they did',
        'Blames teammates, or gives a problem that is no problem: "we cared too much"',
        'Ends without saying why they are here',
      ],
      pushOn: [
        'Now take one project you did in a team. What went wrong on it, and what did you personally do about it?',
        'Which part of that did you do yourself?',
        'What changed because of what you did?',
        'If they called themselves a quick learner: When did that last show?',
      ],
      hint: 'Pick the one thing you most want me to remember. Say who you are now, then that, then why you are here.',
    },
    {
      answer:
        'The company is the student’s choice. A strong answer names something particular about its product, engineering or users, how they came to know it, and links the daily work of a software role to something they have done and liked. It would not still be true with another company’s name in it.',
      judge: 'If they name no company, ask which one. We can’t check claims about a company, so ask how they know and don’t confirm or deny them.',
      strong: [
        'One specific fact, and why it matters to this student',
        'Answers both halves: the company and the role',
        'Evidence that they already do this kind of work',
      ],
      mistakes: [
        'Praise that fits any company: great culture, market leader, learning opportunity',
        'Only what they will get: brand, pay, exposure',
        'Answers "why that company" and skips "why a software role"',
        'Repeats the company’s own slogan',
      ],
      pushOn: [
        'What do you think you would do in your first week there?',
        'Your answer would fit three of its competitors. What is different about this one?',
        'If they named no company: Which company are we talking about?',
        'What have you done already that is like this work?',
      ],
      hint: 'Think of one thing about the company that you would tell a friend. Then one part of the job that you have already tried.',
    },
    {
      answer:
        'A strong answer names one or two real gaps that matter for this role, such as never having run code for real users, no tests, or little system design. It says how they know, what they are doing about it now and how far they have got. It is honest without saying that they can’t do the job.',
      strong: [
        'A specific gap that this role would really test',
        'How they found out: a project, a review, a failed attempt',
        'A step already taken, not only a plan',
      ],
      mistakes: [
        'A strength dressed up as a gap: "I am a perfectionist"',
        '"No gap", or "I will learn on the job"',
        'A gap too vague to act on: "communication", "more experience"',
        'A long list of everything they don’t know',
        'A plan with no first step and no date',
      ],
      pushOn: [
        'How did you find out that this is a gap?',
        'What have you done about it so far?',
        'In which week of the internship would it hurt you first?',
        'That is quite broad. Which one skill inside it?',
      ],
      hint: 'Picture your first real task in this role. At which point would you have to ask for help?',
    },
  ],
}
