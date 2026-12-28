import type { Thing } from './evening.ts'

const marks: Record<Thing, string> = {
  rice: 'M4 11h16a8 8 0 0 1-5 7.400V20H9v-1.600A8 8 0 0 1 4 11ZM8 7.500c-1-1.200 1-2 0-3.500M12.500 7.500c-1-1.200 1-2 0-3.500M17 7.500c-1-1.200 1-2 0-3.500',
  water: 'M12 3.500c4 4.800 6 7.700 6 10.500a6 6 0 0 1-12 0c0-2.800 2-5.700 6-10.500ZM9.500 14.500a2.600 2.600 0 0 0 2.500 2.500',
  phone: 'M8 3.500h8a1.500 1.500 0 0 1 1.500 1.500v14a1.500 1.500 0 0 1-1.500 1.500H8A1.500 1.500 0 0 1 6.500 19V5A1.500 1.500 0 0 1 8 3.500ZM12.500 7.500 10 12.200h4L11.500 17',
  homework: 'M12 6.500c-2-1.500-4.500-2-8-2v13c3.500 0 6 .5 8 2 2-1.500 4.500-2 8-2v-13c-3.500 0-6 .5-8 2ZM12 6.500v13',
  match: 'M12 20.500a8.500 8.500 0 1 0 0-17 8.500 8.500 0 0 0 0 17ZM12 8.200l3.700 2.700-1.400 4.300H9.700l-1.400-4.300ZM12 8.200V3.800M15.700 10.900l4.300-1.300M14.300 15.200l2.600 3.500M9.700 15.200l-2.600 3.500M8.300 10.900 4 9.600',
  computer: 'M4 5h16v10.500H4ZM12 15.500V19M8 19.500h8',
  fridge: 'M7.500 3.500h9A1.500 1.500 0 0 1 18 5v15.500H6V5a1.500 1.500 0 0 1 1.500-1.500ZM6 10h12M9 6v1.500M9 12.500V15',
  iron: 'M3.500 17.500c0-5 3.500-8 9-8h6l2 8ZM9 9.500C9 7 10.500 6 13 6h5.500l.5 3.500M9 14h6',
  battery: 'M4 8h16v10.500H4ZM7 8V5.500h2.500V8M14.500 8V5.500H17V8M7.500 13h3M15.500 11.500v3M14 13h3',
}

export function Mark({ of }: { of: Thing }) {
  return (
    <svg className="mark" viewBox="0 0 24 24" aria-hidden="true">
      <path d={marks[of]} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export function Lamp({ lit }: { lit: boolean }) {
  return (
    <svg viewBox="0 0 24 32" className={`lamp ${lit ? 'lit' : ''}`} aria-hidden="true">
      <path className="glass" d="M12 2a9.500 9.500 0 0 1 5.600 17.200c-1 .8-1.400 1.800-1.400 3H7.800c0-1.200-.4-2.200-1.400-3A9.500 9.500 0 0 1 12 2Z" />
      <path className="wire" d="M9 21.500 8.200 13l2.300 2 1.500-2.300 1.500 2.300 2.300-2-.8 8.500" />
      <path className="cap" d="M8 25h8M8.800 28h6.400" />
    </svg>
  )
}
