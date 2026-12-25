import { Table, Td, Th } from '@/components/ui/Table'
import { TopicNav } from '@/components/ui/TopicNav'
import { GROUP_LABEL, PROJECT_QUESTIONS, type ProjectGroup } from '@/data/projectQuestions'
import type { Role } from '@/data/roles'
import { slotsFor } from '@/lib/projectRound'

const ALL = Object.keys(PROJECT_QUESTIONS) as ProjectGroup[]

/** Every project question by kind, with the kinds this role is asked first. */
export function ProjectQuestionList({ role, kind }: { role: Role; kind: string | null }) {
  const asked = new Set(slotsFor(role.id).flat())
  const current = ALL.find((g) => g === kind) ?? 'any'
  const topics = (groups: ProjectGroup[]) =>
    groups.map((g) => ({
      id: g,
      title: GROUP_LABEL[g],
      to: `?tab=questions&kind=${g}`,
      done: 0,
      total: PROJECT_QUESTIONS[g].length,
    }))

  return (
    <div className="lg:grid lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-x-10">
      <TopicNav
        current={current}
        groups={[
          { title: `In the ${role.label} round`, topics: topics(ALL.filter((g) => asked.has(g))) },
          { title: 'Other projects', topics: topics(ALL.filter((g) => !asked.has(g))) },
        ]}
      />
      <section>
        <h2 className="mb-4 text-xl font-semibold">{GROUP_LABEL[current]}</h2>
        <Table>
          <thead>
            <tr>
              <Th>Question, then a harder follow-up</Th>
              <Th className="w-[42%]">What a good answer contains</Th>
            </tr>
          </thead>
          <tbody>
            {PROJECT_QUESTIONS[current].map(({ q, followUp, listeningFor }) => (
              <tr key={q} className="align-top">
                <Td main>
                  <p className="font-medium">{q}</p>
                  <p className="mt-1.5">{followUp}</p>
                </Td>
                <Td label="What a good answer contains" className="text-muted max-lg:flex-col">{listeningFor}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      </section>
    </div>
  )
}
