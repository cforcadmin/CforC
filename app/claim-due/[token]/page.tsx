import type { Metadata } from 'next'
import Navigation from '@/components/Navigation'
import Footer from '@/components/Footer'
import { verifyToken } from '@/lib/auth'
import ProofOfPaymentForm from '@/components/payments/ProofOfPaymentForm'

export const metadata: Metadata = {
  title: 'Εκκρεμές ποσό εξοδολογίου | Culture for Change',
  robots: { index: false, follow: false },
}

const STRAPI_URL = process.env.STRAPI_URL || process.env.NEXT_PUBLIC_STRAPI_URL
const STRAPI_API_TOKEN = process.env.STRAPI_API_TOKEN

interface Props {
  params: Promise<{ token: string }>
}

const money = (n: number) => n.toLocaleString('el-GR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

/**
 * Landing του συνδέσμου «ανέβασε το αποδεικτικό» για εξοδολόγιο που
 * εκκαθαρίστηκε ΑΝΑΠΟΔΑ — το μέλος οφείλει στο σωματείο.
 *
 * Η δήλωση ΔΕΝ γίνεται στο GET: οι mail scanners προ-επισκέπτονται τους
 * συνδέσμους και θα σημείωναν «πλήρωσα» χωρίς να το αγγίξει άνθρωπος.
 */
export default async function ClaimDuePage({ params }: Props) {
  const { token } = await params
  const decoded = verifyToken(decodeURIComponent(token))

  let view: 'confirm' | 'invalid' | 'already' | 'settled' = 'invalid'
  let firstName = ''
  let due = 0
  let claimNumber = ''
  let reason = ''

  if (decoded && decoded.type === 'claim-due' && STRAPI_URL && STRAPI_API_TOKEN) {
    const res = await fetch(
      `${STRAPI_URL}/api/expense-claims/${decoded.claimId}`,
      { headers: { Authorization: `Bearer ${STRAPI_API_TOKEN}` }, cache: 'no-store' },
    )
    const c = res.ok ? (await res.json())?.data : null
    if (c) {
      firstName = String(c.MemberName || '').trim().split(/\s+/)[0]
      due = Number(c.DueFromMember) || 0
      claimNumber = String(c.ClaimNumber || '')
      reason = String(c.PaymentNote || '').trim()
      if (due <= 0) view = 'invalid'
      else if (c.DueSettledAt) view = 'settled'
      else if (c.DueClaimedAt) view = 'already'
      else view = 'confirm'
    }
  }

  return (
    <div className="min-h-screen bg-[#F5F0EB] dark:bg-gray-900 flex flex-col">
      <Navigation />
      <main id="main-content" className="flex-1 pt-28 pb-16 flex items-center justify-center">
        <div className="max-w-lg mx-auto px-4 text-center">
          {view === 'invalid' && (
            <>
              <h1 className="text-2xl font-bold text-charcoal dark:text-coral mb-4">
                Ο σύνδεσμος δεν είναι έγκυρος
              </h1>
              <p className="text-gray-600 dark:text-gray-300">
                Ο σύνδεσμος έχει λήξει ή δεν αντιστοιχεί σε εκκρεμές ποσό. Αν πιστεύεις
                ότι πρόκειται για λάθος, γράψε μας στο{' '}
                <a href="mailto:finance@cultureforchange.net" className="text-coral hover:underline">
                  finance@cultureforchange.net
                </a>.
              </p>
            </>
          )}
          {view === 'settled' && (
            <>
              <h1 className="text-2xl font-bold text-charcoal dark:text-coral mb-4">
                Έχει τακτοποιηθεί{firstName ? `, ${firstName}` : ''}
              </h1>
              <p className="text-gray-600 dark:text-gray-300">
                Το ποσό του εξοδολογίου {claimNumber} έχει εισπραχθεί και το θέμα έκλεισε.
                Δεν χρειάζεται να κάνεις κάτι.
              </p>
            </>
          )}
          {view === 'already' && (
            <>
              <h1 className="text-2xl font-bold text-charcoal dark:text-coral mb-4">
                Το έχουμε λάβει{firstName ? `, ${firstName}` : ''}
              </h1>
              <p className="text-gray-600 dark:text-gray-300">
                Το αποδεικτικό σου έχει καταχωρηθεί. Η ομάδα οικονομικών θα το
                επιβεβαιώσει και το θέμα θα κλείσει — δεν χρειάζεται να ξαναστείλεις κάτι.
              </p>
            </>
          )}
          {view === 'confirm' && (
            <ProofOfPaymentForm
              token={decodeURIComponent(token)}
              endpoint="/api/claim-due"
              heading={`${firstName ? `${firstName}, ε` : 'Ε'}κκρεμεί ${money(due)} €`}
              intro={`Το εξοδολόγιο ${claimNumber} εκκαθαρίστηκε και προέκυψε ποσό προς το σωματείο, όχι προς εσένα.`}
              reason={reason}
              submitLabel="Το κατέθεσα — ανέβασε το αποδεικτικό"
            />
          )}
        </div>
      </main>
      <Footer />
    </div>
  )
}
