import { useState } from 'react'
import { Card } from '@/components/ui/Card'
import { SectionTitle } from '@/components/ui/Page'
import { Tabs } from '@/components/ui/Tabs'
import { GROUP_LABEL, PROJECT_QUESTIONS, type ProjectGroup } from '@/data/projectQuestions'

const GROUPS = Object.keys(PROJECT_QUESTIONS) as ProjectGroup[]

export function ProjectQuestionList() {
  const [group, setGroup] = useState<ProjectGroup>('any')

  return (
    <section>
      <SectionTitle>All project questions</SectionTitle>
      <Tabs
        label="Kind of project"
        value={group}
        onChange={setGroup}
        items={GROUPS.map((g) => ({ value: g, label: GROUP_LABEL[g], count: PROJECT_QUESTIONS[g].length }))}
        className="mb-3"
      />
      <Card className="overflow-hidden">
        <table className="w-full table-fixed text-left text-sm">
          <thead className="bg-surface-2 text-xs text-muted">
            <tr>
              <th scope="col" className="py-2 pl-5 pr-6 font-medium">Question</th>
              <th scope="col" className="py-2 pr-6 font-medium">Harder follow-up</th>
              <th scope="col" className="py-2 pr-5 font-medium">What a good answer contains</th>
            </tr>
          </thead>
          <tbody>
            {PROJECT_QUESTIONS[group].map(({ q, followUp, listeningFor }) => (
              <tr key={q} className="border-t border-line align-top">
                <td className="py-3 pl-5 pr-6 font-medium">{q}</td>
                <td className="py-3 pr-6">{followUp}</td>
                <td className="py-3 pr-5 text-muted">{listeningFor}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </section>
  )
}
