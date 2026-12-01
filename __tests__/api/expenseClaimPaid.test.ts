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
jest.mock('@/lib/auth', () => ({
  get verifyToken() { return verifyToken },
  generateExpenseClaimDueToken: (id: string) => `tok-${id}`,
}))
const resolveOcAccess = jest.fn()
const getSeatHolder = jest.fn()
jest.mock('@/lib/ocRoles', () => ({
  get resolveOcAccess() { return resolveOcAccess },
  get getSeatHolder() { return getSeatHolder },
}))
const sendOcEmail = jest.fn()
const expenseClaimPaidEmailHtml = jest.fn()
const expenseClaimDueEmailHtml = jest.fn()
const expenseClaimDueCorrectedEmailHtml = jest.fn()
jest.mock('@/lib/ocEmails', () => ({
  get sendOcEmail() { return sendOcEmail },
  get expenseClaimPaidEmailHtml() { return expenseClaimPaidEmailHtml },
  get expenseClaimDueEmailHtml() { return expenseClaimDueEmailHtml },
  get expenseClaimDueCorrectedEmailHtml() { return expenseClaimDueCorrectedEmailHtml },
  expenseClaimDueUrl: (t: string) => `https://cultureforchange.net/claim-due/${t}`,
  CFORC_IBAN: 'GR71 0140 1420 1420 0232 0005 140',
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
  expenseClaimDueEmailHtml.mockReturnValue({ subject: 'οφειλή', html: '<p>σώμα</p>' })
  expenseClaimDueCorrectedEmailHtml.mockReturnValue({ subject: 'διόρθωση', html: '<p>σώμα</p>' })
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

/**
 * ΑΝΤΙΣΤΡΟΦΗ ΕΚΚΑΘΑΡΙΣΗ — το μέλος οφείλει.
 *
 * Αρνητικό έξοδο δεν υπάρχει: αν γραφόταν −30 ως γραμμή εξόδου θα αφαιρούσε
 * από τα ΕΞΟΔΑ του μήνα (τα έξοδα δεν μειώθηκαν — αποκτήσαμε απαίτηση) και
 * δεν θα ταίριαζε ΠΟΤΕ με τράπεζα, γιατί τα 30 θα έρθουν ως ΠΙΣΤΩΣΗ.
 * Χωρίζεται: πληρώθηκε 0, οφείλει 30.
 */
describe('αντίστροφη εκκαθάριση — οφειλή μέλους', () => {
  it('ΧΩΡΙΣ allowDue απορρίπτεται και τίποτα δεν γράφεται', async () => {
    const puts = strapiWith()
    const r = await pay({ amount: -30, note: 'Είχες λάβει 70 € μετρητά.' })
    expect(r.status).toBe(400)
    expect(r.json.error).toMatch(/δεν επιβεβαιώθηκε/)
    expect(puts).toHaveLength(0)
  })

  it('ΜΕ allowDue: πληρώνεται 0 και αποθηκεύεται η οφειλή — ποτέ αρνητικό ποσό', async () => {
    const puts = strapiWith()
    const r = await pay({ amount: -30, allowDue: true, note: 'Είχες λάβει 70 € μετρητά.' })
    expect(r.status).toBe(200)
    expect(r.json.due).toBe(30)
    expect(r.json.paidAmount).toBe(0)
    expect(r.json.partial).toBe(false)
    expect(puts[0].DueFromMember).toBe(30)
    expect(puts[0].PaidAmount).toBe(0)
    // Καμία άθροιση εξόδων δεν πρέπει να δει μείον
    expect(puts[0].DueFromMember).toBeGreaterThan(0)
  })

  it('η αιτιολόγηση είναι υποχρεωτική και εδώ', async () => {
    const puts = strapiWith()
    const r = await pay({ amount: -30, allowDue: true })
    expect(r.status).toBe(400)
    expect(r.json.error).toMatch(/υποχρεωτική/)
    expect(puts).toHaveLength(0)
  })

  it('στέλνεται το γράμμα της ΟΦΕΙΛΗΣ, όχι το «η πληρωμή σου στάλθηκε»', async () => {
    strapiWith()
    await pay({ amount: -30, allowDue: true, note: 'Συμψηφισμός μετρητών.' })
    expect(expenseClaimPaidEmailHtml).not.toHaveBeenCalled()
    expect(expenseClaimDueEmailHtml).toHaveBeenCalled()
    const opts = expenseClaimDueEmailHtml.mock.calls[0][0]
    expect(opts.due).toContain('30,00')
    expect(opts.claimed).toContain('40,00')
    expect(opts.reason).toBe('Συμψηφισμός μετρητών.')
    expect(opts.link).toContain('/claim-due/')
  })

  it('το αρνητικό δεν ξεφεύγει ως υπερπληρωμή με allowOver', async () => {
    const puts = strapiWith()
    expect((await pay({ amount: -30, allowOver: true, note: 'x' })).status).toBe(400)
    expect(puts).toHaveLength(0)
  })
})

/**
 * ΔΙΟΡΘΩΣΗ ΟΦΕΙΛΗΣ. Η εκκαθάριση ήταν μονόδρομη: `paid` σήμαινε «μην
 * ξαναγγίξεις». Ένα λάθος ποσό απαιτούσε επέμβαση στη βάση με script.
 */
describe('διόρθωση οφειλής', () => {
  const fix = async (body: any) => {
    const res = await POST(buildRequest('/api/oc/expense-claims', {
      method: 'POST', body: { id: 'c1', action: 'correct-due', ...body },
    }))
    return { status: res.status, json: await res.json() }
  }

  it('αλλάζει το ποσό και αντικαθιστά την αιτιολόγηση', async () => {
    const puts = strapiWith({ State: 'paid', DueFromMember: 35, PaymentNote: 'παλιό σκεπτικό' })
    const r = await fix({ amount: 10, note: 'Λάθος υπολογισμός διαμονής.' })
    expect(r.status).toBe(200)
    expect(r.json.previousDue).toBe(35)
    expect(r.json.due).toBe(10)
    expect(puts[0].DueFromMember).toBe(10)
    // Η παλιά αιτιολόγηση εξηγούσε ΛΑΘΟΣ ποσό — δεν επιβιώνει
    expect(puts[0].PaymentNote).toBe('Λάθος υπολογισμός διαμονής.')
  })

  it('ποσό 0 σβήνει την οφειλή', async () => {
    const puts = strapiWith({ State: 'paid', DueFromMember: 35 })
    const r = await fix({ amount: 0, note: 'Τελικά δεν οφείλει.' })
    expect(r.status).toBe(200)
    expect(puts[0].DueFromMember).toBeNull()
  })

  it('ΔΕΝ στέλνει email χωρίς ρητό notify', async () => {
    strapiWith({ State: 'paid', DueFromMember: 35 })
    const r = await fix({ amount: 10, note: 'x' })
    expect(r.json.emailSent).toBeNull()
    expect(sendOcEmail).not.toHaveBeenCalled()
  })

  it('με notify στέλνει το ΔΙΟΡΘΩΤΙΚΟ γράμμα, με το παλιό ποσό μέσα', async () => {
    strapiWith({ State: 'paid', DueFromMember: 35 })
    await fix({ amount: 10, note: 'Λάθος διαμονής.', notify: true })
    expect(expenseClaimDueCorrectedEmailHtml).toHaveBeenCalled()
    const o = expenseClaimDueCorrectedEmailHtml.mock.calls[0][0]
    expect(o.previousDue).toContain('35,00')
    expect(o.due).toContain('10,00')
    expect(o.reason).toBe('Λάθος διαμονής.')
  })

  it('αιτιολόγηση υποχρεωτική, ίδιο ποσό απορρίπτεται, αρνητικό απορρίπτεται', async () => {
    const puts = strapiWith({ State: 'paid', DueFromMember: 35 })
    expect((await fix({ amount: 10 })).status).toBe(400)
    expect((await fix({ amount: 35, note: 'x' })).status).toBe(400)
    expect((await fix({ amount: -5, note: 'x' })).status).toBe(400)
    expect(puts).toHaveLength(0)
  })

  it('ΔΕΝ διορθώνεται αφού το μέλος δήλωσε κατάθεση', async () => {
    const puts = strapiWith({ State: 'paid', DueFromMember: 35, DueClaimedAt: '2026-12-01T10:00:00Z' })
    const r = await fix({ amount: 10, note: 'x' })
    expect(r.status).toBe(409)
    expect(r.json.error).toMatch(/μίλα μαζί του/)
    expect(puts).toHaveLength(0)
  })

  it('ΔΕΝ διορθώνεται αφού εισπράχθηκε', async () => {
    const puts = strapiWith({ State: 'paid', DueFromMember: 35, DueSettledAt: '2026-12-01T10:00:00Z' })
    expect((await fix({ amount: 10, note: 'x' })).status).toBe(409)
    expect(puts).toHaveLength(0)
  })

  it('εξοδολόγιο χωρίς οφειλή δεν «διορθώνεται»', async () => {
    const puts = strapiWith({ State: 'paid' })
    expect((await fix({ amount: 10, note: 'x' })).status).toBe(409)
    expect(puts).toHaveLength(0)
  })
})
