import { mockFetch, buildRequest } from '../helpers/mockStrapi'
import { generateSessionToken, generateMagicLinkToken } from '@/lib/auth'

jest.mock('next/headers', () => ({
  cookies: jest.fn(() => Promise.resolve({ get: jest.fn(), set: jest.fn(), delete: jest.fn() })),
}))

import { POST } from '@/app/api/members/ban-joined/route'

/**
 * «Το έκανα!» στην πρόσκληση του Bosch Alumni Network.
 *
 * Δύο πράγματα κρατούν αυτή τη διαδρομή ασφαλή και πρέπει να ελέγχονται:
 * ότι γράφει ΜΟΝΟ στο μέλος της συνεδρίας (το id δεν έρχεται ποτέ από το
 * σώμα), και ότι χρησιμοποιεί ΑΡΙΘΜΗΤΙΚΟ id — η συλλογή `members` έχει δικό
 * της controller και με documentId απαντά γενικό 500 που μοιάζει με πεσμένο
 * Strapi (CLAUDE.md, παγίδα 1b· κόστισε 97 μέλη στις 6/12/2026).
 */
describe('POST /api/members/ban-joined', () => {
  let fetchMock: jest.SpyInstance

  afterEach(() => {
    jest.clearAllMocks()
    fetchMock?.mockRestore()
  })

  it('αρνείται χωρίς cookie συνεδρίας', async () => {
    const res = await POST(buildRequest('/api/members/ban-joined', { method: 'POST' }))
    expect(res.status).toBe(401)
  })

  it('αρνείται με άκυρο διακριτικό', async () => {
    const res = await POST(buildRequest('/api/members/ban-joined', {
      method: 'POST', cookies: { session: 'bad-token' },
    }))
    expect(res.status).toBe(401)
  })

  it('αρνείται διακριτικό ΛΑΘΟΣ ΤΥΠΟΥ (magic link αντί για συνεδρία)', async () => {
    const res = await POST(buildRequest('/api/members/ban-joined', {
      method: 'POST', cookies: { session: generateMagicLinkToken('doc-1', 'a@b.com') },
    }))
    expect(res.status).toBe(401)
  })

  it('αρνείται αίτημα από ξένη προέλευση (CSRF)', async () => {
    const res = await POST(buildRequest('/api/members/ban-joined', {
      method: 'POST',
      headers: { origin: 'https://evil.com' },
      cookies: { session: generateSessionToken('doc-1', 'a@b.com') },
    }))
    expect(res.status).toBe(403)
  })

  it('γράφει BAN = Ναι με ΑΡΙΘΜΗΤΙΚΟ id, όχι με documentId', async () => {
    fetchMock = mockFetch({
      'filters[documentId]': { ok: true, data: { data: [{ id: 42, BAN: 'Όχι' }] } },
      '/api/members/42': { ok: true, data: { data: { id: 42 } } },
    })

    const res = await POST(buildRequest('/api/members/ban-joined', {
      method: 'POST', cookies: { session: generateSessionToken('doc-abc', 'a@b.com') },
    }))
    expect(res.status).toBe(200)

    const put = fetchMock.mock.calls.find(c => (c[1] as any)?.method === 'PUT')
    expect(put).toBeDefined()
    /* Η ουσία: το id της διεύθυνσης είναι το 42, ΟΧΙ το doc-abc. */
    expect(String(put![0])).toContain('/api/members/42')
    expect(String(put![0])).not.toContain('doc-abc')
    expect(JSON.parse((put![1] as any).body)).toEqual({ data: { BAN: 'Ναι' } })
  })

  it('το id γράφεται από τη ΣΥΝΕΔΡΙΑ, όχι από το σώμα του αιτήματος', async () => {
    fetchMock = mockFetch({
      'filters[documentId]': { ok: true, data: { data: [{ id: 7, BAN: null }] } },
      '/api/members/7': { ok: true, data: { data: { id: 7 } } },
    })

    await POST(buildRequest('/api/members/ban-joined', {
      method: 'POST',
      body: { memberId: 999, BAN: 'Όχι' },
      cookies: { session: generateSessionToken('doc-mine', 'a@b.com') },
    }))

    const lookup = fetchMock.mock.calls.find(c => String(c[0]).includes('filters[documentId]'))
    expect(String(lookup![0])).toContain('doc-mine')
    const put = fetchMock.mock.calls.find(c => (c[1] as any)?.method === 'PUT')
    expect(String(put![0])).toContain('/api/members/7')
    expect(String(put![0])).not.toContain('999')
  })

  it('αν είναι ήδη «Ναι» δεν ξαναγράφει', async () => {
    fetchMock = mockFetch({
      'filters[documentId]': { ok: true, data: { data: [{ id: 5, BAN: 'Ναι' }] } },
    })

    const res = await POST(buildRequest('/api/members/ban-joined', {
      method: 'POST', cookies: { session: generateSessionToken('doc-1', 'a@b.com') },
    }))
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ success: true, alreadySet: true })
    expect(fetchMock.mock.calls.some(c => (c[1] as any)?.method === 'PUT')).toBe(false)
  })

  it('404 όταν το μέλος δεν βρεθεί', async () => {
    fetchMock = mockFetch({ 'filters[documentId]': { ok: true, data: { data: [] } } })
    const res = await POST(buildRequest('/api/members/ban-joined', {
      method: 'POST', cookies: { session: generateSessionToken('doc-ghost', 'a@b.com') },
    }))
    expect(res.status).toBe(404)
  })
})
