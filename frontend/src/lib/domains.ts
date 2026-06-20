import type { Entry } from '../types'
import { currentMonth } from './finance'

export interface Domain {
  id: string
  label: string
  tagline: string
  accent: string
  placeholder: string
  unitHint: string
}

export const FINANCE_ID = 'finance'

export const DOMAINS: Domain[] = [
  {
    id: FINANCE_ID,
    label: 'Finance',
    tagline: 'Money in, money out, and where it really goes.',
    accent: '#e8b24a',
    placeholder: 'Log a spend or income, like coffee 4 or salary 5200',
    unitHint: '',
  },
  {
    id: 'health',
    label: 'Health',
    tagline: 'Readings, symptoms, meals, and meds, all in one place.',
    accent: '#6fa8ff',
    placeholder: 'Log a reading or how you feel, like blood pressure 120 over 80',
    unitHint: '',
  },
  {
    id: 'fitness',
    label: 'Fitness',
    tagline: 'Every run, lift, and personal best you put in.',
    accent: '#5fd08a',
    placeholder: 'Log a workout, like ran 5 km or bench 80',
    unitHint: 'km',
  },
  {
    id: 'mind',
    label: 'Mind',
    tagline: 'Mood, focus, and the thoughts worth keeping.',
    accent: '#c08cf5',
    placeholder: 'How is your head today, or a thought to keep',
    unitHint: '',
  },
  {
    id: 'notes',
    label: 'Notes',
    tagline: 'Anything you want Sage to remember for you.',
    accent: '#4fd0c0',
    placeholder: 'Jot anything, Sage will keep it with the rest',
    unitHint: '',
  },
]

export function findDomain(id: string): Domain {
  return DOMAINS.find((d) => d.id === id) ?? DOMAINS[DOMAINS.length - 1]
}

export function entriesFor(entries: Entry[], domain: string): Entry[] {
  return entries
    .filter((e) => e.domain === domain)
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
}

export interface DomainSummary {
  total: number
  thisMonth: number
  lastDate: string | null
  lastText: string | null
}

export function summarizeDomain(entries: Entry[], domain: string): DomainSummary {
  const list = entriesFor(entries, domain)
  const month = currentMonth()
  return {
    total: list.length,
    thisMonth: list.filter((e) => e.date.startsWith(month)).length,
    lastDate: list[0]?.date ?? null,
    lastText: list[0]?.text ?? null,
  }
}
