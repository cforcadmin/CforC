import { cookies } from 'next/headers'
import { redirect, notFound } from 'next/navigation'
import type { Metadata } from 'next'
import Navigation from '@/components/Navigation'
import { verifyToken } from '@/lib/auth'
import { resolveOcAccess } from '@/lib/ocRoles'
import { canManageGroup } from '@/lib/workingGroupManage'
import GroupManageClient from '@/components/working-groups/GroupManageClient'

export const metadata: Metadata = {
  title: 'Διαχείριση Ομάδας Εργασίας | Culture for Change',
  robots: { index: false, follow: false },
}

const STRAPI_URL = process.env.STRAPI_URL || process.env.NEXT_PUBLIC_STRAPI_URL
const STRAPI_API_TOKEN = process.env.STRAPI_API_TOKEN

interface Props {
  params: Promise<{ slug: string }>
}

/**
 * Η ΣΕΛΙΔΑ ΤΟΥ ΣΥΝΤΟΝΙΣΤΗ — ΕΞΩ ΑΠΟ ΤΟ OC, ΧΩΡΙΣ ΕΔΡΑ.
 *
 * Μπαίνει ο συντονιστής ΤΗΣ ΟΜΑΔΑΣ (απλό μέλος — ο Στέλιος Βούλγαρης
 * συντονίζει τη Συνηγορία και δεν είναι στο ΔΣ) και το it@. Κανείς άλλος,
 * ούτε το υπόλοιπο ΔΣ.
 *
 * Το φράγμα είναι η διαδρομή API, που ξανακρίνει κάθε ενέργεια· εδώ ο
 * έλεγχος γίνεται για να μην ανοίξει καν οθόνη που δεν επιτρέπεται.
 */
export default async function GroupManagePage({ params }: Props) {
  const store = await cookies()
  const session = store.get('session')
  if (!session) redirect('/')
  const decoded = verifyToken(session.value)
  if (!decoded || decoded.type !== 'session') redirect('/')

  const { slug } = await params
  const safeSlug = decodeURIComponent(slug).replace(/[^a-z0-9-]/gi, '')
  if (!safeSlug || !STRAPI_URL || !STRAPI_API_TOKEN) notFound()

  const res = await fetch(
    `${STRAPI_URL}/api/working-groups?filters[Slug][$eq]=${encodeURIComponent(safeSlug)}`
    + '&pagination[limit]=1&fields[0]=Name&fields[1]=Slug'
    + '&populate[Coordinator][fields][0]=documentId',
    { headers: { Authorization: `Bearer ${STRAPI_API_TOKEN}` }, cache: 'no-store' })
  if (!res.ok) notFound()
  const group = (await res.json())?.data?.[0]
  if (!group) notFound()

  const access = await resolveOcAccess(decoded.memberId)
  const allowed = canManageGroup({
    viewerDocId: decoded.memberId,
    coordinatorDocId: group?.Coordinator?.documentId || null,
    isIt: access.seats.includes('it'),
  })
  /* ΟΧΙ «δεν επιτρέπεται»: η ύπαρξη της σελίδας δεν είναι πληροφορία για
     όποιον δεν τη διαχειρίζεται. Ίδια συμπεριφορά με το OC. */
  if (!allowed) notFound()

  return (
    <div className="min-h-screen bg-[#F5F0EB] dark:bg-gray-900">
      <Navigation />
      <main id="main-content" className="pt-28 pb-16">
        <GroupManageClient slug={safeSlug} />
      </main>
    </div>
  )
}
