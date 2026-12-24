import { useEffect, useState } from 'react'
import type { BlueBookEdition, Company } from '@shared/contracts/bluebook'
import { api } from '@/lib/api'

let loaded: Company[] | null = null
let request: Promise<Company[]> | null = null

function load(): Promise<Company[]> {
  request ??= api.get<Company[]>('/bluebook/companies').then(
    (companies) => (loaded = companies),
    (error) => {
      request = null
      throw error
    },
  )
  return request
}

/** Every Blue Book entry, fetched once and then shared by the list and the company pages. */
export function useCompanies() {
  const [companies, setCompanies] = useState(loaded)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let mounted = true
    load().then(
      (result) => mounted && setCompanies(result),
      (e: Error) => mounted && setError(e.message),
    )
    return () => {
      mounted = false
    }
  }, [attempt])

  const retry = () => {
    setError(null)
    setAttempt((n) => n + 1)
  }
  return { companies, error, retry }
}

/** Newest first. */
export const SEASONS: BlueBookEdition[] = ['IDDD 2026-27', '2025-26', '2024-25']

export const BRANCHES: Record<string, string> = {
  AE: 'Aerospace',
  BT: 'Biotechnology',
  CE: 'Civil',
  CH: 'Chemical',
  CS: 'Computer Science',
  CY: 'Chemistry',
  ED: 'Engineering Design',
  EE: 'Electrical',
  EP: 'Engineering Physics',
  MA: 'Mathematics',
  ME: 'Mechanical',
  MM: 'Metallurgy',
  NA: 'Naval Architecture',
  PH: 'Physics',
}
