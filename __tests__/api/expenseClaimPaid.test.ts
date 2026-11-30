import { buildRequest } from '../helpers/mockStrapi'

/**
 * ΠΛΗΡΩΜΗ ΕΞΟΔΟΛΟΓΙΟΥ — ΤΟ ΠΟΣΟ ΠΟΥ ΑΠΟΘΗΚΕΥΕΤΑΙ.
 *
 * 30/11/2026: η υπερπληρωμή ήταν φραγμένη και στην οθόνη και στον server.
 * Ξεκλείδωσε, γιατί συμβαίνει στ' αλήθεια — τραπεζικά έξοδα που επιβαρύνουν
 * τον δικαιούχο, συμπλήρωμα προηγούμενης μερικής. Η κλειδαριά έμεινε με
 * κλειδί: `allowOver`, που το στέλνει ΜΟΝΟ το παράθυρο επιβεβαίωσης.
 *
 * Το επικίνδυνο σημείο δεν είναι το φράγμα αλλά η ΑΠΟΘΗΚΕΥΣΗ: το PaidAmount
 * γραφόταν μόνο σε μερική πληρωμή. Υπερπληρωμή χωρίς αυτό θα σημειωνόταν
 * «πληρωμένο» με το PaidAmount άδειο, το `paidOf` θα γύριζε πίσω στο Payable,
 * και ο λογαριασμός του μήνα θα έλεγε λιγότερα από όσα έφυγαν — σιωπηλά.
 */

jest.mock('next/headers', () => ({
  cookies: jest.fn(() => Promise.resolve({ get: jest.fn(() => undefined) })),
}))
const verifyToken = jest.fn()
jest.mock('@/lib/auth', () => ({ get verifyToken() { return verifyToken } }))
const resolveOcAccess = jest.fn()
const getSeatHolder = jest.fn()
jest.mock('@/lib/ocRoles', () => ({
  get resolveOcAccess() { return resolveOcAccess },
  get getSeatHolder() { return getSeatHolder },
}))
const sendOcEmail = jest.fn()
const expenseClaimPaidEmailHtml = jest.fn()
jest.mock('@/lib/ocEmails', () => ({
  get sendOcEmail() { return sendOcEmail },
  get expenseClaimPaidEmailHtml() { return expenseClaimPaidEmailHtml },
  FINANCE_FROM: 'finance@cultureforchange.net',
  FINANCE_EMAIL: 'finance@cultureforchange.net',
  ADMIN_EMAIL: 'hello@cultureforchange.net',
}))

import { POST } from '@/app/api/oc/expense-claims/route'
import { cookies } from 'next/headers'

const PAYABLE = 40

function signedInAsFinancer() {
  verifyToken.mockReturnValue({ type: 'session', memberId: 'me' })
  resolveOcAccess.mockResolvedValue({ isBoard: true, seats: ['financer'] })
  ;(cookies as jest.Mock).mockResolvedValue({
    get: (n: string) => (n === 'session' ? { value: 'tok' } : n === 'oc-last-seat' ? { value: 'financer' } : undefined),
  })
}

/** Κρατά ΟΤΙ γράφτηκε στο Strapi, ώστε οι δοκιμές να ελέγχουν το αποθηκευμένο ποσό */
function strapiWith(claim: any = {}) {
  const puts: any[] = []
  jest.spyOn(global, 'fetch').mockImplementation(async (input: any, init: any) => {
    const url = typeof input === 'string' ? input : input?.url ?? ''
    if (init?.method === 'PUT' && url.includes('/expense-claims/')) {
      puts.push(JSON.parse(init.body).data)
      return new Response(JSON.stringify({ data: { documentId: 'c1' } }), { status: 200 })
    }
    if (url.includes('/expense-claims/')) {
      return new Response(JSON.stringify({
        data: {
          documentId: 'c1', ClaimNumber: 'ΕΞ-2026-009', State: 'submitted', Payable: PAYABLE,
          MemberName: 'Νατάσα Χάντα-Μάρτιν', MemberEmail: 'n@x.gr',
          AccountHolder: 'Νατάσα Χάντα-Μάρτιν', BankName: 'Alpha Bank',
          Iban: 'GR7101401020102002340014609', ...claim,
        },
      }), { status: 200 })
    }
    return new Response(JSON.stringify({ data: [] }), { status: 200 })
  })
  return puts
}

const pay = async (body: any) => {
  const res = await POST(buildRequest('/api/oc/expense-claims', {
    method: 'POST', body: { id: 'c1', action: 'paid', ...body },
  }))
  return { status: res.status, json: await res.json() }
}

beforeEach(() => {
  signedInAsFinancer()
  getSeatHolder.mockResolvedValue({ name: 'Ταμίας', email: 'finance@cultureforchange.net' })
  sendOcEmail.mockResolvedValue(true)
  expenseClaimPaidEmailHtml.mockReturnValue({ subject: 'θέμα', html: '<p>σώμα</p>' })
})
afterEach(() => { jest.restoreAllMocks(); jest.clearAllMocks() })

describe('πληρωμή ολόκληρη και μερική', () => {
  it('χωρίς ποσό πληρώνεται ολόκληρο και ΔΕΝ γράφεται PaidAmount', async () => {
    const puts = strapiWith()
    const r = await pay({})
    expect(r.status).toBe(200)
    expect(r.json.partial).toBe(false)
    expect(r.json.over).toBe(false)
    expect(puts[0].State).toBe('paid')
    expect(puts[0]).not.toHaveProperty('PaidAmount')
  })

  it('ακριβώς το ποσό του εξοδολογίου δεν είναι ούτε μερική ούτε υπερπληρωμή', async () => {
    const puts = strapiWith()
    const r = await pay({ amount: PAYABLE })
    expect(r.status).toBe(200)
    expect(r.json.partial).toBe(false)
    expect(r.json.over).toBe(false)
    expect(puts[0]).not.toHaveProperty('PaidAmount')
  })

  it('μερική πληρωμή: γράφεται το PaidAmount και το email λέει το ζητούμενο', async () => {
    const puts = strapiWith()
    const r = await pay({ amount: 25, note: 'Δεν καλύπτεται το γεύμα.' })
    expect(r.status).toBe(200)
    expect(r.json.partial).toBe(true)
    expect(r.json.paidAmount).toBe(25)
    expect(puts[0].PaidAmount).toBe(25)
    const opts = expenseClaimPaidEmailHtml.mock.calls[0][0]
    expect(opts.overpaid).toBe(false)
    expect(opts.claimed).toContain('40,00')
    expect(opts.differenceNote).toBe('Δεν καλύπτεται το γεύμα.')
  })
})

describe('υπερπληρωμή — η κλειδαριά και το κλειδί της', () => {
  it('ΧΩΡΙΣ allowOver απορρίπτεται και ΤΙΠΟΤΑ δεν γράφεται', async () => {
    const puts = strapiWith()
    const r = await pay({ amount: 68.8 })
    expect(r.status).toBe(400)
    expect(r.json.error).toMatch(/ξεπερνά το εξοδολόγιο/)
    expect(puts).toHaveLength(0)
    expect(sendOcEmail).not.toHaveBeenCalled()
  })

  it('ΜΕ allowOver περνά και αποθηκεύεται ΤΟ ΠΡΑΓΜΑΤΙΚΟ ποσό, όχι το Payable', async () => {
    const puts = strapiWith()
    const r = await pay({ amount: 68.8, allowOver: true })
    expect(r.status).toBe(200)
    expect(r.json.over).toBe(true)
    expect(r.json.partial).toBe(false)
    expect(r.json.paidAmount).toBe(68.8)
    // Η καρδιά της αλλαγής: χωρίς αυτή τη γραμμή ο μήνας έχανε 28,80 €
    expect(puts[0].PaidAmount).toBe(68.8)
  })

  it('το email της υπερπληρωμής λέει ΜΕΓΑΛΥΤΕΡΟ και κρατά τον λόγο', async () => {
    strapiWith()
    await pay({ amount: 68.8, allowOver: true, note: 'Τραπεζικά έξοδα.' })
    const opts = expenseClaimPaidEmailHtml.mock.calls[0][0]
    expect(opts.overpaid).toBe(true)
    expect(opts.claimed).toContain('40,00')
    expect(opts.payable).toContain('68,80')
    expect(opts.differenceNote).toBe('Τραπεζικά έξοδα.')
  })

  it('το allowOver δεν νομιμοποιεί άκυρο ποσό — αρνητικό ή μη-αριθμός', async () => {
    const puts = strapiWith()
    expect((await pay({ amount: -5, allowOver: true })).status).toBe(400)
    expect((await pay({ amount: 'όχι αριθμός', allowOver: true })).status).toBe(400)
    expect(puts).toHaveLength(0)
  })

  it('αρνητικό ποσό απορρίπτεται ακόμη κι ως «μερική»', async () => {
    const puts = strapiWith()
    expect((await pay({ amount: -1 })).status).toBe(400)
    expect(puts).toHaveLength(0)
  })

  it('ήδη πληρωμένο δεν ξαναπληρώνεται ούτε με allowOver', async () => {
    const puts = strapiWith({ State: 'paid' })
    const r = await pay({ amount: 68.8, allowOver: true })
    expect(r.json.alreadyPaid).toBe(true)
    expect(puts).toHaveLength(0)
  })
})

/**
 * ΚΛΕΙΣΙΜΟ ΧΩΡΙΣ ΠΛΗΡΩΜΗ. Η προκαταβολή κάλυπτε τα πάντα, ή δεν
 * αναγνωρίστηκε κανένα έξοδο: το εξοδολόγιο πρέπει να κλείνει, αλλιώς μένει
 * ανοιχτό και οι υπενθυμίσεις συνεχίζουν για χρήματα που δεν οφείλονται.
 */
describe('μηδενική πληρωμή', () => {
  it('το 0 γίνεται δεκτό και ΑΠΟΘΗΚΕΥΕΤΑΙ ως 0 — όχι ως «ολόκληρο»', async () => {
    const puts = strapiWith()
    const r = await pay({ amount: 0, note: 'Η προκαταβολή κάλυψε όλα τα έξοδα.' })
    expect(r.status).toBe(200)
    expect(r.json.paidAmount).toBe(0)
    expect(r.json.partial).toBe(true)
    expect(r.json.over).toBe(false)
    // Αν έλειπε, το paidAmountOf θα γύριζε 40 και ο μήνας θα μετρούσε 40 € που δεν έφυγαν
    expect(puts[0]).toHaveProperty('PaidAmount', 0)
    expect(puts[0].State).toBe('paid')
  })

  it('ΧΩΡΙΣ αιτιολόγηση το μηδέν απορρίπτεται — και τίποτα δεν γράφεται', async () => {
    const puts = strapiWith()
    const r = await pay({ amount: 0 })
    expect(r.status).toBe(400)
    expect(r.json.error).toMatch(/αιτιολόγηση είναι υποχρεωτική/)
    expect(puts).toHaveLength(0)
    expect(sendOcEmail).not.toHaveBeenCalled()
  })

  it('κενή/μόνο-κενά αιτιολόγηση μετράει ως απούσα', async () => {
    const puts = strapiWith()
    expect((await pay({ amount: 0, note: '   ' })).status).toBe(400)
    expect((await pay({ amount: 0, note: '' })).status).toBe(400)
    expect(puts).toHaveLength(0)
  })

  it('η υποχρέωση ισχύει ΜΟΝΟ στο μηδέν — τα άλλα ποσά περνούν χωρίς λόγο', async () => {
    strapiWith()
    expect((await pay({})).status).toBe(200)
    expect((await pay({ amount: 25 })).status).toBe(200)
    expect((await pay({ amount: 68.8, allowOver: true })).status).toBe(200)
  })

  it('το email του μηδενός λέει το πραγματικό ποσό και τον λόγο', async () => {
    strapiWith()
    await pay({ amount: 0, note: 'Η προκαταβολή κάλυψε όλα τα έξοδα.' })
    const opts = expenseClaimPaidEmailHtml.mock.calls[0][0]
    expect(opts.payable).toContain('0,00')
    expect(opts.claimed).toContain('40,00')
    expect(opts.overpaid).toBe(false)
    expect(opts.differenceNote).toBe('Η προκαταβολή κάλυψε όλα τα έξοδα.')
  })
})
