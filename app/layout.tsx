import type { Metadata } from 'next'
import { Roboto_Flex } from 'next/font/google'
import Script from 'next/script'
import './globals.css'

/**
 * ΓΡΑΜΜΑΤΟΣΕΙΡΑ ΤΟΥ SITE — Roboto Flex (25/8/2026, εκκρεμεί επικύρωση Επικοινωνίας).
 *
 * Αντικατέστησε την Test Founders Grotesk για δύο λόγους: (α) δεν είχε
 * ΚΑΘΟΛΟΥ ελληνικές γλυφές — τα ελληνικά έπεφταν σε Arial και οι έντονοι
 * τίτλοι δεν «χόντραιναν» (αναφορά βιβλιοθηκάριων)· (β) τα αρχεία ήταν η
 * ΔΟΚΙΜΑΣΤΙΚΗ έκδοση της Klim, χωρίς άδεια παραγωγής.
 *
 * Η CSS μεταβλητή μένει --font-founders ΕΠΙΤΗΔΕΣ: globals.css και
 * tailwind.config.js δεν αγγίχτηκαν, οπότε η επαναφορά είναι μόνο αυτό το
 * μπλοκ. ΕΠΑΝΑΦΟΡΑ: docs/Font-Rollback.md (τα παλιά OTF μένουν στο fonts/).
 * Το next/font κατεβάζει τη γραμματοσειρά στο build και τη σερβίρουμε
 * εμείς — ο επισκέπτης δεν μιλά ποτέ με την Google.
 */
const foundersGrotesk = Roboto_Flex({
  subsets: ['latin', 'greek'],
  variable: '--font-founders',
  display: 'swap',
})
import { ThemeProvider } from '@/components/ThemeProvider'
import { TextSizeProvider } from '@/components/TextSizeProvider'
import { AuthProvider } from '@/components/AuthProvider'
import { AnnouncerProvider } from '@/components/Announcer'
import { AccessibilityProvider } from '@/components/AccessibilityProvider'
import TranslationProvider from '@/components/TranslationProvider'
import { NavModeProvider } from '@/components/nav/NavModeProvider'
import AccessibilityMenu from '@/components/AccessibilityMenu'
import ReadingAids from '@/components/ReadingAids'
import Sa11yDevChecker from '@/components/Sa11yDevChecker'
import FeedbackButton from '@/components/FeedbackButton'

const BASE_URL = 'https://cultureforchange.net'

export const metadata: Metadata = {
  metadataBase: new URL(BASE_URL),
  title: {
    default: 'Culture for Change',
    template: '%s | Culture for Change',
  },
  description: 'Το πρώτο ελληνικό δίκτυο κοινωνικής καινοτομίας για πολιτιστική και πολιτική αλλαγή.',
  openGraph: {
    type: 'website',
    locale: 'el_GR',
    url: BASE_URL,
    siteName: 'Culture for Change',
    title: 'Culture for Change',
    description: 'Το πρώτο ελληνικό δίκτυο κοινωνικής καινοτομίας για πολιτιστική και πολιτική αλλαγή.',
    images: [{ url: '/Homepage_Block1.jpg', width: 1200, height: 630, alt: 'Culture for Change' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Culture for Change',
    description: 'Το πρώτο ελληνικό δίκτυο κοινωνικής καινοτομίας για πολιτιστική και πολιτική αλλαγή.',
    images: ['/Homepage_Block1.jpg'],
  },
  alternates: {
    canonical: BASE_URL,
    languages: { 'el': BASE_URL },
  },
  robots: {
    index: true,
    follow: true,
  },
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    /* suppressHydrationWarning ΜΟΝΟ εδώ, και για συγκεκριμένο λόγο: το
       inline script πιο κάτω προσθέτει την κλάση `cforc-intro-pending`
       στο <html> ΠΡΙΝ ενυδατώσει η React — αυτό είναι το νόημά του, να
       προλάβει τη ζωγραφική. Η React βλέπει className που δεν έστειλε ο
       server και το αναφέρει ως ασυμφωνία. Ισχύει για τα γνωρίσματα
       ΑΥΤΟΥ του στοιχείου μόνο, όχι για τα παιδιά του. */
    <html lang="el" className={foundersGrotesk.variable} suppressHydrationWarning>
      <body>
        {/* ΑΠΟΦΥΓΗ ΑΝΑΛΑΜΠΗΣ ΤΗΣ ΑΡΧΙΚΗΣ.
            Η ενυδάτωση αργεί λίγο, οπότε ο επισκέπτης προλαβαίνει να δει
            την αρχική πριν την καλύψει η εισαγωγή. Αυτό το script τρέχει
            ΣΥΓΧΡΟΝΑ κατά την ανάγνωση του HTML — πριν ζωγραφιστεί
            οτιδήποτε — και βάφει την οθόνη κρεμ αν πρόκειται να παίξει.
            ΔΕΝ είναι <Script> του Next: εκείνο εκτελείται αργότερα, που
            είναι ακριβώς το πρόβλημα που λύνουμε εδώ.
            Οι τρεις έλεγχοι είναι οι ΙΔΙΟΙ με του mountIntro — αν
            αποκλίνουν, η οθόνη μένει κρεμ πάνω σε εισαγωγή που δεν ήρθε
            ποτέ. Το ίδιο το mountIntro σβήνει την κλάση μόλις αποφασίσει. */}
        <script
          dangerouslySetInnerHTML={{
            __html:
              "try{if(location.pathname==='/'" +
              "&&localStorage.getItem('cforc-intro-off')!=='1'" +
              "&&(parseInt(localStorage.getItem('cforc-intro-plays')||'0',10)||0)<3" +
              "&&!matchMedia('(prefers-reduced-motion: reduce)').matches" +
              "&&!document.documentElement.classList.contains('accessibility-pause-animations')" +
              "){document.documentElement.classList.add('cforc-intro-pending')}}catch(e){}",
          }}
        />
        <Script
          id="organization-jsonld"
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              '@context': 'https://schema.org',
              '@type': 'Organization',
              name: 'Culture for Change',
              url: BASE_URL,
              logo: `${BASE_URL}/cforc_logo_small.svg`,
              description: 'Το πρώτο ελληνικό δίκτυο κοινωνικής καινοτομίας για πολιτιστική και πολιτική αλλαγή.',
              sameAs: [
                'https://www.instagram.com/cultureforchange/',
                'https://www.facebook.com/cultureforchange',
              ],
            }),
          }}
        />
        {/* Skip to main content link for keyboard users */}
        <a href="#main-content" className="skip-link">
          Μετάβαση στο κύριο περιεχόμενο
        </a>
        <NavModeProvider>
        <ThemeProvider>
          <TextSizeProvider>
            <AccessibilityProvider>
              <TranslationProvider>
              <AuthProvider>
                <AnnouncerProvider>
                  {children}
                  <AccessibilityMenu />
                  <FeedbackButton />
                  <ReadingAids />
                  <Sa11yDevChecker />
                </AnnouncerProvider>
              </AuthProvider>
              </TranslationProvider>
            </AccessibilityProvider>
          </TextSizeProvider>
        </ThemeProvider>
        </NavModeProvider>
        <Script
          src="https://www.googletagmanager.com/gtag/js?id=G-42JX4R6R4F"
          strategy="afterInteractive"
        />
        <Script
          id="google-analytics"
          strategy="afterInteractive"
          dangerouslySetInnerHTML={{
            __html: `
              window.dataLayer = window.dataLayer || [];
              function gtag(){dataLayer.push(arguments);}
              gtag('js', new Date());
              gtag('config', 'G-42JX4R6R4F');
            `,
          }}
        />
        <Script
          id="google-translate-init"
          strategy="afterInteractive"
          dangerouslySetInnerHTML={{
            __html: `
              function googleTranslateElementInit() {
                new google.translate.TranslateElement({
                  pageLanguage: 'el',
                  includedLanguages: 'en,de,es,pt,fr,it,ru,zh-CN,ja,ar,tr,nl,pl,sv,no,da,fi,cs,ro,hu,el',
                  layout: google.translate.TranslateElement.InlineLayout.SIMPLE,
                  autoDisplay: false
                }, 'google_translate_element');

                // Hide Google Translate widget elements from accessibility tree
                // We use our own custom LanguageSwitcher for language selection
                function hideGoogleTranslateA11y() {
                  // Hide main containers — exclude <font> elements which hold translated page text
                  var sel = '#google_translate_element, .goog-te-menu-frame, .goog-te-banner-frame, ' +
                    '.skiptranslate, .goog-te-gadget, .goog-te-combo';
                  var containers = document.querySelectorAll(sel);
                  containers.forEach(function(el) {
                    el.setAttribute('aria-hidden', 'true');
                    el.setAttribute('role', 'presentation');
                    el.setAttribute('tabindex', '-1');
                  });
                  // Also hide VIpgJd elements but NOT <font> tags (those contain translated text)
                  document.querySelectorAll('[class*="VIpgJd"]').forEach(function(el) {
                    if (el.tagName !== 'FONT') {
                      el.setAttribute('aria-hidden', 'true');
                      el.setAttribute('role', 'presentation');
                      el.setAttribute('tabindex', '-1');
                    }
                  });

                  // Fix href="#" links - add role and remove from tab order
                  var links = document.querySelectorAll(
                    '[class*="VIpgJd"]:not(font) a[href="#"], ' +
                    '.goog-te-menu-value a[href="#"], ' +
                    '.goog-te-gadget a[href="#"]'
                  );
                  links.forEach(function(link) {
                    link.setAttribute('role', 'presentation');
                    link.setAttribute('tabindex', '-1');
                    link.setAttribute('aria-hidden', 'true');
                  });
                }

                // Run immediately and after delays to catch dynamically created elements
                hideGoogleTranslateA11y();
                setTimeout(hideGoogleTranslateA11y, 500);
                setTimeout(hideGoogleTranslateA11y, 1000);
                setTimeout(hideGoogleTranslateA11y, 2000);

                // Also use MutationObserver to catch any new elements
                var observer = new MutationObserver(function(mutations) {
                  hideGoogleTranslateA11y();
                });
                observer.observe(document.body, { childList: true, subtree: true });

                // Stop observing after 10 seconds to prevent performance issues
                setTimeout(function() { observer.disconnect(); }, 10000);
              }
            `,
          }}
        />
        <Script
          src="//translate.google.com/translate_a/element.js?cb=googleTranslateElementInit"
          strategy="afterInteractive"
        />
      </body>
    </html>
  )
}
