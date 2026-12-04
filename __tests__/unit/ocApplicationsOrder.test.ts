import { byNewestUndatedLast } from '@/lib/ocApplications'

/**
 * Η παγίδα δεν είναι η φθίνουσα σειρά — είναι το NULL, που στην SQL
 * βγαίνει ΠΡΩΤΟ και μοιάζει με «η πιο πρόσφατη αίτηση».
 */
describe('σειρά αιτήσεων', () => {
  const rows = [
    { name: 'κενή Α', submittedAt: null },
    { name: 'παλιά', submittedAt: '2022-01-15T14:49:17.000Z' },
    { name: 'κενή Β', submittedAt: null },
    { name: 'χθεσινή', submittedAt: '2026-11-25T21:14:14.867Z' },
    { name: 'μεσαία', submittedAt: '2024-05-02T10:00:00.000Z' },
  ]

  const sorted = [...rows].sort(byNewestUndatedLast).map(r => r.name)

  it('η πιο πρόσφατη πάει πρώτη', () => {
    expect(sorted[0]).toBe('χθεσινή')
  })

  it('οι χρονολογημένες είναι φθίνουσες', () => {
    expect(sorted.slice(0, 3)).toEqual(['χθεσινή', 'μεσαία', 'παλιά'])
  })

  it('οι αχρονολόγητες πάνε ΤΕΛΟΣ, όχι κορυφή', () => {
    expect(sorted.slice(-2)).toEqual(['κενή Α', 'κενή Β'])
  })

  it('διατηρεί τη σειρά μεταξύ των αχρονολόγητων (σταθερή ταξινόμηση)', () => {
    expect(sorted.indexOf('κενή Α')).toBeLessThan(sorted.indexOf('κενή Β'))
  })
})
