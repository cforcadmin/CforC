/**
 * ΣΤΙΓΜΙΟΤΥΠΟ ΤΟΥ ΠΡΟΦΙΛ — ΧΩΡΙΣ ΝΑ ΧΡΕΙΑΖΕΤΑΙ ΝΑ ΑΝΟΙΞΕΙ ΚΑΝΕΙΣ ΤΗ ΣΕΛΙΔΑ.
 *
 * ΓΙΑΤΙ ΥΠΑΡΧΕΙ: το /profile θέλει σύνδεση, άρα κάθε οπτική αλλαγή εκεί έμενε
 * αόρατη και διορθωνόταν μόνο αφού έστελνε ο Γιώργος στιγμιότυπο. Αδελφό του
 * scripts/oc-screenshot.js, που κάνει το ίδιο για το /oc.
 *
 * ΜΟΝΟ ΤΟΠΙΚΑ, ΚΑΙ ΜΟΝΟ ΜΕ ΤΟΝ ΔΟΚΙΜΑΣΤΙΚΟ ΛΟΓΑΡΙΑΣΜΟ: φτιάχνει διακριτικό
 * συνεδρίας για το «E2E Test Account» με το JWT_SECRET του .env.local. ΔΕΝ
 * χρησιμοποιεί λογαριασμό πραγματικού μέλους — τα στιγμιότυπα καταλήγουν σε
 * συνομιλίες, και τα προσωπικά στοιχεία κανενός δεν έχουν λόγο να βρεθούν εκεί.
 * Δεν τυπώνει ποτέ το διακριτικό και δεν αγγίζει την παραγωγή.
 *
 * ΧΡΗΣΗ (ο dev server πρέπει να τρέχει):
 *   NODE_PATH="$PWD/node_modules" node --env-file=.env.local \
 *     scripts/profile-screenshot.js <έξοδος.png> [ενότητα] [πλάτος] [ύψος]
 *
 *   ενότητα: το κλειδί του υπομενού, π.χ. elections
 *
 * Σημαίες: DARK=1 σκοτεινό θέμα · FULL=1 ολόκληρη η σελίδα αντί για το viewport.
 */
const { chromium } = require('playwright-core')
const jwt = require('jsonwebtoken')

const TEST_ACCOUNT_EMAIL = 'e2e-test@cultureforchange.net'
const [, , out, section, width = '1512', height = '1600'] = process.argv

if (!out) {
  console.error('ΧΡΗΣΗ: scripts/profile-screenshot.js <έξοδος.png> [ενότητα] [πλάτος] [ύψος]')
  process.exit(2)
}

;(async () => {
  const U = process.env.STRAPI_URL || process.env.NEXT_PUBLIC_STRAPI_URL
  const T = process.env.STRAPI_API_TOKEN
  if (!process.env.JWT_SECRET) { console.error('ΛΕΙΠΕΙ το JWT_SECRET'); process.exit(2) }

  /* Ο δοκιμαστικός λογαριασμός αναζητείται ΜΕ ΤΟ ΟΝΟΜΑ και όχι με σταθερό id:
     τα αριθμητικά id του Strapi μετατοπίζονται μετά από PUT. */
  const url = `${U}/api/members?filters[Name][$eq]=E2E Test Account&fields[0]=Name&fields[1]=Email`
  const j = await (await fetch(url, { headers: { Authorization: 'Bearer ' + T } })).json()
  const who = (j && j.data || [])[0]
  if (!who) {
    console.error('ΔΕΝ ΒΡΕΘΗΚΕ το «E2E Test Account» στο Μητρώο.')
    console.error('Χωρίς αυτό δεν γίνεται στιγμιότυπο — ΔΕΝ χρησιμοποιείται λογαριασμός πραγματικού μέλους.')
    process.exit(2)
  }
  console.log('λογαριασμός:', who.Name)

  const token = jwt.sign(
    { memberId: who.documentId, email: who.Email || TEST_ACCOUNT_EMAIL, type: 'session' },
    process.env.JWT_SECRET, { algorithm: 'HS256', expiresIn: '1d' })

  const browser = await chromium.launch({ channel: 'chrome' })
  const ctx = await browser.newContext({ viewport: { width: +width, height: +height } })
  await ctx.addCookies([{ name: 'session', value: token, domain: 'localhost', path: '/' }])
  if (process.env.DARK) {
    await ctx.addInitScript(() => {
      try { localStorage.setItem('theme', 'dark') } catch {}
      document.documentElement.classList.add('dark')
    })
  }

  const page = await ctx.newPage()
  page.on('console', m => { if (m.type() === 'error') console.log('[console]', m.text().slice(0, 160)) })

  const target = 'http://localhost:3000/profile' + (section ? `?section=${section}` : '')
  await page.goto(target, { waitUntil: 'networkidle', timeout: 90000 })
  await page.waitForTimeout(2500)
  console.log('url:', page.url())

  /* ΤΑ ΕΠΙΚΑΛΥΜΜΑΤΑ ΚΡΥΒΟΥΝ ΑΚΡΙΒΩΣ Ο,ΤΙ ΗΡΘΑ ΝΑ ΔΩ.
     Μετρημένο 7/12/2026: οι «Οδηγίες Συμπλήρωσης Προφίλ» και το «Μενού
     Προσβασιμότητας» έκαναν ένα πεδίο να φαίνεται αδιάκλικο και έφαγαν τρεις
     προσπάθειες. Φεύγουν ΠΡΙΝ το στιγμιότυπο, όχι αφού απορήσω. */
  const dismissed = await page.evaluate(() => {
    const hidden = []
    for (const el of document.querySelectorAll('div,aside,section')) {
      const cs = getComputedStyle(el)
      if (cs.position !== 'fixed' || cs.display === 'none') continue
      const t = (el.innerText || '').slice(0, 60)
      if (/Οδηγίες Συμπλήρωσης|Μενού Προσβασιμότητας|Προσβασιμότητα/.test(t)) {
        el.style.display = 'none'
        hidden.push(t.replace(/\s+/g, ' ').trim())
      }
    }
    return hidden
  })
  if (dismissed.length) console.log('κρύφτηκαν επικαλύμματα:', dismissed.join(' | '))

  await page.waitForTimeout(400)
  await page.screenshot({ path: out, fullPage: !!process.env.FULL })
  console.log('γράφτηκε:', out, process.env.FULL ? '(ολόκληρη σελίδα)' : `(${width}x${height})`)
  await browser.close()
})().catch(e => { console.error('ΣΦΑΛΜΑ:', e.message); process.exit(1) })
