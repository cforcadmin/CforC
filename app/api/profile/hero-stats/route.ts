import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { verifyToken } from '@/lib/auth'
import { strapiFetch } from '@/lib/strapiFetch'
import { MEMBERS_ISSUE_FILTER } from '@/lib/newsletterAudiences'
import { authorFingerprint } from '@/lib/electionSeal'

/**
 * Οι ζωντανοί δείκτες του hero των μελών — ένα ελαφρύ αίτημα στη σύνδεση.
 *
 * Κανόνας μέτρου (απόφαση 25/8): ΑΡΙΘΜΟΣ μόνο όπου περιμένει κάτι μετρήσιμο
 * (προσκλήσεις, νέα τεκμήρια, εκκρεμή του Βιβλιοθηκάριου), ΗΜΕΡΟΜΗΝΙΕΣ για
 * τις τελείες «κάτι νέο» (η σύγκριση με το «τελευταία είδα» γίνεται στον
 * client, όπου ζει το localStorage) — τίποτα στα στατικά.
 */

const STRAPI_URL = process.env.STRAPI_URL || process.env.NEXT_PUBLIC_STRAPI_URL
const STRAPI_API_TOKEN = process.env.STRAPI_API_TOKEN

const strapi = async (path: string) => {
  const r = await strapiFetch(`${STRAPI_URL}/api${path}`, {
    headers: { Authorization: `Bearer ${STRAPI_API_TOKEN}` },
    next: { revalidate: 300 },   // 5' — δείκτες είναι, όχι λογιστική
  })
  return r.ok ? r.json() : null
}

export async function GET() {
  const store = await cookies()
  const session = store.get('session')
  const decoded = session ? verifyToken(session.value) : null
  if (!decoded || decoded.type !== 'session') {
    return NextResponse.json({ error: 'Απαιτείται σύνδεση' }, { status: 401 })
  }

  const today = new Date().toISOString().slice(0, 10)
  const soon = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10)
  const monthAgo = new Date(Date.now() - 30 * 86400000).toISOString()

  const [calls, callsSoon, nl, wg, lib, me] = await Promise.all([
    strapi(`/open-calls?filters[Deadline][$gte]=${today}&pagination[pageSize]=1`),
    strapi(`/open-calls?filters[Deadline][$gte]=${today}&filters[Deadline][$lte]=${soon}&pagination[pageSize]=1`),
    /* Η τελεία «κάτι νέο» δείχνει στην ενότητα Newsletters του προφίλ, που
       δείχνει ΜΟΝΟ τα τεύχη των μελών. Χωρίς το ίδιο φίλτρο, ένα τεύχος του
       εξωτερικού κοινού άναβε τελεία για γράμμα που το μέλος δεν βρίσκει
       πουθενά. */
    strapi(`/newsletters?${MEMBERS_ISSUE_FILTER}&sort=Date:desc&fields[0]=Date&pagination[pageSize]=1`),
    strapi('/working-groups?sort=updatedAt:desc&fields[0]=updatedAt&pagination[pageSize]=1'),
    strapi(`/library-items?filters[State][$eq]=published&filters[createdAt][$gte]=${monthAgo}&pagination[pageSize]=1`),
    strapi(`/members/${decoded.memberId}?fields[0]=IsLibrarian`),
  ])

  /* ΕΚΛΟΓΕΣ 27 — πόσα μηνύματα σε περιμένουν αδιάβαστα.
     Τρεις όροι, και οι τρεις απαραίτητοι:
       Recipient  — μόνο τα δικά σου· η συλλογή ΔΕΝ είναι στη λίστα του
                    generic proxy ακριβώς γι' αυτό.
       DeliverAfter $lte τώρα — όσα έχει «ωριμάσει» η καθυστέρηση. Χωρίς
                    αυτό, το σήμα θα άναβε τη στιγμή που γράφεται το
                    μήνυμα και θα πρόδιδε τον συντάκτη.
       ReadAt $null — «δεν ρωτήθηκε ποτέ». Αρνητικός έλεγχος επίτηδες:
                    οι παλιές γραμμές δεν έχουν καν το πεδίο. */
  let electionsUnread = 0
  try {
    const now = new Date().toISOString()
    const n = await strapi(
      `/election-nudges?filters[Recipient][documentId][$eq]=${decoded.memberId}`
      + `&filters[DeliverAfter][$lte]=${encodeURIComponent(now)}`
      + `&filters[ReadAt][$null]=true&pagination[pageSize]=1`
    )
    electionsUnread = n?.meta?.pagination?.total ?? 0

    /* ΚΑΙ ΟΙ ΑΠΑΝΤΗΣΕΙΣ ΣΤΑ ΔΙΚΑ ΣΟΥ ΜΗΝΥΜΑΤΑ.
       Ο λόγος που μετριούνται ΕΔΩ και δεν στέλνονται με email: τη διεύθυνση
       του συντάκτη δεν την ξέρει κανείς — είναι σφραγισμένη. Το σήμα στο
       hero είναι ο ΜΟΝΟΣ δρόμος για να μάθει ότι του απάντησαν, άρα δεν
       είναι διακόσμηση εδώ: είναι η ειδοποίηση. */
    /* ΜΕΤΡΗΜΕΝΟ 7/12/2026: ο δείκτης αργεί ως 5 λεπτά, επειδή η `strapi()`
       εδώ πάνω κρατά απάντηση 300 δευτερόλεπτα (ανά χρήστη — το φίλτρο
       περιέχει το αποτύπωμα). ΔΕΝ είναι σφάλμα και δεν το κυνηγάμε: η ίδια
       η ενότητα διαβάζει ζωντανά (`no-store`), άρα το ΠΕΡΙΕΧΟΜΕΝΟ είναι
       πάντα σωστό· μόνο ο αριθμός στο hero ανεβαίνει με καθυστέρηση λεπτών
       σε μια λειτουργία όπου η παράδοση αργεί ώρες. */
    const fp = authorFingerprint(decoded.memberId)
    const rep = await strapi(
      `/election-nudges?filters[AuthorFingerprint][$eq]=${fp}`
      + '&filters[Reply][$notNull]=true&filters[ReplyDeliveredAt][$null]=true&pagination[pageSize]=1'
    )
    electionsUnread += rep?.meta?.pagination?.total ?? 0
  } catch {
    /* Αν η συλλογή δεν έχει δικαιώματα ή λείπει το μυστικό, το hero ΔΕΝ
       πέφτει μαζί της. ΔΕΝ μηδενίζεται ό,τι μετρήθηκε ΠΡΙΝ το σφάλμα: τα
       αδιάβαστα μηνύματα μετριούνται πρώτα, οι απαντήσεις μετά — ένα
       `= 0` εδώ θα έσβηνε έναν σωστό αριθμό εξαιτίας του δεύτερου βήματος. */
  }

  let libraryPending = 0
  if (me?.data?.IsLibrarian) {
    const p = await strapi('/library-items?filters[State][$eq]=pending&pagination[pageSize]=1')
    libraryPending = p?.meta?.pagination?.total ?? 0
  }

  return NextResponse.json({
    openCallsActive: calls?.meta?.pagination?.total ?? 0,
    openCallsExpiringSoon: callsSoon?.meta?.pagination?.total ?? 0,
    newsletterLatest: nl?.data?.[0]?.Date ?? null,
    workingGroupsUpdated: wg?.data?.[0]?.updatedAt ?? null,
    libraryNew30: lib?.meta?.pagination?.total ?? 0,
    libraryPending,
    electionsUnread,
  })
}
