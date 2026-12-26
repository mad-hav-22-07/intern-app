// The judge runs `schema + seed + query` as one SQLite script and ignores row order. Submit runs it
// again with `hiddenSeed` added, so a query that hardcodes the answer it can see fails.

export type SqlProblem = {
  /** `sq-<kebab>`. Students' ticks refer to it, so it never changes. */
  id: string
  title: string
  difficulty: 'Easy' | 'Medium' | 'Hard'
  topics: string[]
  /** Paragraphs, with the markup that `Inline` in `Statement.tsx` reads. */
  statement: string[]
  /** `CREATE TABLE ...;`, shown as it is. */
  schema: string
  /** `INSERT ...;`, shown as it is. */
  seed: string
  hiddenSeed: string
  /** The right answer against `schema + seed`. */
  expected: { columns: string[]; rows: string[][] }
  /** The right answer against `schema + seed + hiddenSeed`. */
  hiddenExpected: { columns: string[]; rows: string[][] }
  /** What the editor opens with: a query that runs but is wrong. */
  starter: string
  origin?: { source: string; title: string; url: string }
  /** Revealed one at a time, and only if asked for. */
  hints: string[]
}

const shortlistedCompanies: SqlProblem = {
  id: 'sq-shortlisted-companies',
  title: 'Shortlisted Companies',
  difficulty: 'Easy',
  topics: ['Joins'],
  statement: [
    'The placement cell keeps two tables: `students`, and `shortlists`, with one row for each company that has shortlisted a student for an interview.',
    'Return the name of every shortlisted student together with the company that shortlisted them, one row per (student, company) pair. A student shortlisted by two companies appears twice, once per company.',
    'Row order does not matter.',
  ],
  schema: `CREATE TABLE students(id INTEGER, name TEXT, branch TEXT, cgpa REAL);
CREATE TABLE shortlists(student_id INTEGER, company TEXT, role TEXT);`,
  seed: `INSERT INTO students VALUES
  (1,'Ananya','CSE',9.1),
  (2,'Bilal','ECE',8.4),
  (3,'Chitra','CSE',7.9),
  (4,'Devan','MECH',8.8);
INSERT INTO shortlists VALUES
  (1,'Athena Systems','SDE'),
  (2,'Vertex Robotics','Analog Design'),
  (4,'Athena Systems','Hardware');`,
  hiddenSeed: `INSERT INTO students VALUES (5,'Esha','CSE',8.0);
INSERT INTO shortlists VALUES (5,'Nimbus Cloud','SDE'), (3,'Athena Systems','SDE');`,
  expected: {
    columns: ['name', 'company'],
    rows: [
      ['Ananya', 'Athena Systems'],
      ['Bilal', 'Vertex Robotics'],
      ['Devan', 'Athena Systems'],
    ],
  },
  hiddenExpected: {
    columns: ['name', 'company'],
    rows: [
      ['Ananya', 'Athena Systems'],
      ['Bilal', 'Vertex Robotics'],
      ['Chitra', 'Athena Systems'],
      ['Devan', 'Athena Systems'],
      ['Esha', 'Nimbus Cloud'],
    ],
  },
  starter: `SELECT name FROM students;`,
  origin: {
    source: 'LeetCode',
    title: 'Combine Two Tables',
    url: 'https://leetcode.com/problems/combine-two-tables/',
  },
  hints: [
    'A student with no row in `shortlists` should not appear at all. An inner `JOIN` leaves them out.',
    '`JOIN shortlists sl ON sl.student_id = students.id`, then select the two columns you actually need.',
  ],
}

const popularBranches: SqlProblem = {
  id: 'sq-popular-branches',
  title: 'Popular Branches',
  difficulty: 'Easy',
  topics: ['Aggregation', 'Group by', 'Having'],
  statement: [
    '`students` has one row per student; `offers` has one row per offer made, pointing back at `students.id`.',
    'Return every branch that has received **more than one** offer in total, along with how many. A branch with zero or one offer should not appear.',
    'This needs a filter on the *grouped* count, which is what `HAVING` is for. `WHERE` only sees one row at a time, before the grouping happens.',
  ],
  schema: `CREATE TABLE students(id INTEGER, name TEXT, branch TEXT, cgpa REAL);
CREATE TABLE offers(id INTEGER, student_id INTEGER, company TEXT, package_lpa REAL);`,
  seed: `INSERT INTO students VALUES
 (1,'Ananya','CSE',9.1),
 (2,'Bilal','ECE',8.4),
 (3,'Chitra','CSE',7.9),
 (4,'Devan','MECH',8.8),
 (5,'Esha','ECE',8.0),
 (6,'Farhan','CSE',9.3);
INSERT INTO offers VALUES
 (1,1,'Athena Systems',24.0),
 (2,3,'Vertex Robotics',18.5),
 (3,2,'Nimbus Cloud',21.0),
 (4,5,'Quanta Systems',19.0),
 (5,6,'Falcon Analytics',22.0);`,
  hiddenSeed: `INSERT INTO students VALUES (7,'Gita','MECH',7.5), (8,'Hari','CIVIL',8.1);
INSERT INTO offers VALUES (6,4,'Orion Devices',15.0), (7,7,'Titan Robotics',16.0), (8,6,'Nimbus Cloud',25.0), (9,8,'Titan Robotics',14.0);`,
  expected: {
    columns: ['branch', 'offers'],
    rows: [
      ['CSE', '3'],
      ['ECE', '2'],
    ],
  },
  hiddenExpected: {
    columns: ['branch', 'offers'],
    rows: [
      ['CSE', '4'],
      ['ECE', '2'],
      ['MECH', '2'],
    ],
  },
  starter: `SELECT branch, COUNT(*) FROM students GROUP BY branch;`,
  origin: {
    source: 'LeetCode',
    title: 'Big Countries / grouped-count pattern',
    url: 'https://leetcode.com/problems/classes-more-than-5-students/',
  },
  hints: [
    'Join `offers` to `students` first so each offer carries its branch, then `GROUP BY branch`.',
    '`HAVING COUNT(*) > 1` goes after the `GROUP BY`, not in a `WHERE`. `WHERE` works on single rows, before there is a count.',
  ],
}

const studentsWithoutOffers: SqlProblem = {
  id: 'sq-students-without-offers',
  title: 'Students Without Offers',
  difficulty: 'Medium',
  topics: ['Joins', 'NULL handling'],
  statement: [
    '`offers` has one row per offer, and its `student_id` points at `students.id`. A student with no offer has no row in `offers` at all.',
    'Return the name of every student who has **not** received any offer.',
    'An inner join keeps only the rows that match on both sides, so it never returns a student with no offer. A `LEFT JOIN` keeps every student and fills the offer columns with `NULL` where nothing matched. You can then ask for those rows with `IS NULL`.',
  ],
  schema: `CREATE TABLE students(id INTEGER, name TEXT, branch TEXT);
CREATE TABLE offers(id INTEGER, student_id INTEGER, company TEXT);`,
  seed: `INSERT INTO students VALUES (1,'Ananya','CSE'), (2,'Bilal','ECE'), (3,'Chitra','CSE'), (4,'Devan','MECH');
INSERT INTO offers VALUES (1,1,'Athena Systems'), (2,3,'Vertex Robotics');`,
  hiddenSeed: `INSERT INTO students VALUES (5,'Esha','ECE');
INSERT INTO offers VALUES (3,4,'Nimbus Cloud');`,
  expected: {
    columns: ['name'],
    rows: [['Bilal'], ['Devan']],
  },
  hiddenExpected: {
    columns: ['name'],
    rows: [['Bilal'], ['Esha']],
  },
  starter: `SELECT name FROM students;`,
  origin: {
    source: 'LeetCode',
    title: 'Customers Who Never Order',
    url: 'https://leetcode.com/problems/customers-who-never-order/',
  },
  hints: [
    '`SELECT s.name FROM students s LEFT JOIN offers o ON o.student_id = s.id` keeps every student, with `o.*` all `NULL` when nothing matched.',
    'Add `WHERE o.id IS NULL`. Comparing a `NULL` with `=` is neither true nor false, and `WHERE` drops the row.',
  ],
}

const aboveAverageCgpa: SqlProblem = {
  id: 'sq-above-average-cgpa',
  title: 'Above Average CGPA',
  difficulty: 'Medium',
  topics: ['Subqueries', 'Aggregation'],
  statement: [
    '`students` holds every registered student and their `cgpa`.',
    'Return the name and CGPA of every student whose CGPA is strictly greater than the **average CGPA across all students** in the table.',
    'The average covers the whole table, whichever row is being filtered. That is a job for a subquery in the `WHERE` clause, not a `GROUP BY`.',
  ],
  schema: `CREATE TABLE students(id INTEGER, name TEXT, branch TEXT, cgpa REAL);`,
  seed: `INSERT INTO students VALUES
 (1,'Ananya','CSE',9.1),
 (2,'Bilal','ECE',8.4),
 (3,'Chitra','CSE',7.9),
 (4,'Devan','MECH',8.8),
 (5,'Esha','ECE',7.5);`,
  hiddenSeed: `INSERT INTO students VALUES (6,'Farhan','CSE',9.5), (7,'Gita','MECH',9.6);`,
  expected: {
    columns: ['name', 'cgpa'],
    rows: [
      ['Ananya', '9.1'],
      ['Bilal', '8.4'],
      ['Devan', '8.8'],
    ],
  },
  hiddenExpected: {
    columns: ['name', 'cgpa'],
    rows: [
      ['Ananya', '9.1'],
      ['Devan', '8.8'],
      ['Farhan', '9.5'],
      ['Gita', '9.6'],
    ],
  },
  starter: `SELECT name, cgpa FROM students;`,
  origin: {
    source: 'HackerRank',
    title: 'Weather Observation Station-style subquery filters',
    url: 'https://www.hackerrank.com/domains/sql',
  },
  hints: [
    '`(SELECT AVG(cgpa) FROM students)` is a single number, so you can use it in `WHERE cgpa > (...)`.',
    'The hidden rows change the average, and so who is above it. A cutoff you worked out by hand will fail.',
  ],
}

const sameCompanyBatchmates: SqlProblem = {
  id: 'sq-same-company-batchmates',
  title: 'Same-Company Batchmates',
  difficulty: 'Medium',
  topics: ['Self-joins'],
  statement: [
    '`offers` has one row per student who has an offer: `student_id`, `name`, `company`.',
    'Return every pair of *different* students who hold an offer from the **same** company, one row per pair: the alphabetically-earlier name, the alphabetically-later name, and the company. A company with only one offer contributes no pairs, and a pair must not be listed twice in reverse.',
    'There is only one table, so pairing its rows with each other means joining `offers` to itself. Comparing `a.name < b.name` in the join condition, instead of `!=`, gives each pair exactly once, with the names in a fixed order.',
  ],
  schema: `CREATE TABLE offers(student_id INTEGER, name TEXT, company TEXT);`,
  seed: `INSERT INTO offers VALUES
 (1,'Ananya','Athena Systems'),
 (2,'Bilal','Athena Systems'),
 (3,'Chitra','Vertex Robotics'),
 (4,'Devan','Nimbus Cloud'),
 (5,'Esha','Vertex Robotics');`,
  hiddenSeed: `INSERT INTO offers VALUES (6,'Aditi','Athena Systems'), (7,'Gita','Vertex Robotics');`,
  expected: {
    columns: ['name_a', 'name_b', 'company'],
    rows: [
      ['Ananya', 'Bilal', 'Athena Systems'],
      ['Chitra', 'Esha', 'Vertex Robotics'],
    ],
  },
  hiddenExpected: {
    columns: ['name_a', 'name_b', 'company'],
    rows: [
      ['Aditi', 'Ananya', 'Athena Systems'],
      ['Aditi', 'Bilal', 'Athena Systems'],
      ['Ananya', 'Bilal', 'Athena Systems'],
      ['Chitra', 'Esha', 'Vertex Robotics'],
      ['Chitra', 'Gita', 'Vertex Robotics'],
      ['Esha', 'Gita', 'Vertex Robotics'],
    ],
  },
  starter: `SELECT name, company FROM offers;`,
  origin: {
    source: 'LeetCode',
    title: 'Rising Temperature-style self-join over one table',
    url: 'https://leetcode.com/problems/rising-temperature/',
  },
  hints: [
    '`FROM offers a JOIN offers b ON a.company = b.company` pairs every offer with every offer at the same company, including itself. You need one more condition to fix that.',
    '`AND a.name < b.name` throws out `a` paired with itself (names are never `<` themselves) and keeps only one direction of every pair, instead of both `(Ananya, Bilal)` and `(Bilal, Ananya)`.',
  ],
}

const rankByPackage: SqlProblem = {
  id: 'sq-rank-by-package',
  title: 'Top Package per Branch',
  difficulty: 'Hard',
  topics: ['Window functions', 'CTEs', 'Ranking'],
  statement: [
    '`students` has one row per student; `offers` has one row per student who has an offer, with `package_lpa`.',
    'Within each branch, rank its students by package, highest first. Two students on the same package **share** the same rank, and the rank right after a tie skips ahead by the size of the tie (this is the standard `RANK()` rule, not `DENSE_RANK()`).',
    'Return the name, branch and package of every student who ranks **1** in their own branch. Two rank-1 finishes in the same branch is possible and correct when they are tied on package.',
    'This is naturally a window function: `RANK() OVER (PARTITION BY branch ORDER BY package_lpa DESC)` computes the rank per branch in one pass, without a self-join or a correlated subquery. Wrap it in a CTE (or a subquery) so you can then filter on the computed rank. A window function cannot be used directly inside `WHERE`.',
  ],
  schema: `CREATE TABLE students(id INTEGER, name TEXT, branch TEXT);
CREATE TABLE offers(student_id INTEGER, company TEXT, package_lpa REAL);`,
  seed: `INSERT INTO students VALUES
 (1,'Ananya','CSE'),(2,'Bilal','ECE'),(3,'Chitra','CSE'),(4,'Devan','MECH'),(5,'Esha','ECE'),(6,'Farhan','CSE');
INSERT INTO offers VALUES
 (1,'Athena Systems',24.0),
 (2,'Nimbus Cloud',21.0),
 (3,'Vertex Robotics',18.5),
 (4,'Falcon Analytics',15.0),
 (5,'Quanta Systems',19.0),
 (6,'Athena Systems',24.0);`,
  hiddenSeed: `INSERT INTO students VALUES (7,'Gita','MECH'), (8,'Hari','CSE');
INSERT INTO offers VALUES (7,'Orion Devices',20.0), (8,'Quanta Systems',20.0);`,
  expected: {
    columns: ['name', 'branch', 'package_lpa'],
    rows: [
      ['Ananya', 'CSE', '24.0'],
      ['Farhan', 'CSE', '24.0'],
      ['Bilal', 'ECE', '21.0'],
      ['Devan', 'MECH', '15.0'],
    ],
  },
  hiddenExpected: {
    columns: ['name', 'branch', 'package_lpa'],
    rows: [
      ['Ananya', 'CSE', '24.0'],
      ['Farhan', 'CSE', '24.0'],
      ['Bilal', 'ECE', '21.0'],
      ['Gita', 'MECH', '20.0'],
    ],
  },
  starter: `SELECT s.name, s.branch, o.package_lpa FROM students s JOIN offers o ON o.student_id = s.id;`,
  origin: {
    source: 'LeetCode',
    title: 'Department Top Three Salaries / RANK() over a partition',
    url: 'https://leetcode.com/problems/department-top-three-salaries/',
  },
  hints: [
    'A CTE keeps this readable: `WITH ranked AS (SELECT ..., RANK() OVER (PARTITION BY branch ORDER BY package_lpa DESC) AS rnk FROM students JOIN offers ...) SELECT ... FROM ranked WHERE rnk = 1`.',
    'Compute the rank in one query and filter on it in the next. A CTE lets you write both as one statement.',
    'If Devan (MECH, alone) is missing from your output, you filtered on a fixed number instead of the computed rank. A branch of one still has a rank 1.',
  ],
}

export const SQL_PROBLEMS: SqlProblem[] = [
  shortlistedCompanies,
  popularBranches,
  studentsWithoutOffers,
  aboveAverageCgpa,
  sameCompanyBatchmates,
  rankByPackage,
]

export const SQL_PROBLEM_MAP: Record<string, SqlProblem> = Object.fromEntries(
  SQL_PROBLEMS.map((p) => [p.id, p]),
)
