/** @type {import('next').NextConfig} */
const nextConfig = {
  // VERIFY_BUILD=1 npm run build → χτίζει σε χωριστό φάκελο ώστε να μην
  // πατά το .next του dev server (που μετά σερβίρει μπαγιάτικο κώδικα).
  // Το hook του project μπλοκάρει το σκέτο build όσο τρέχει dev server
  // και δείχνει εδώ.
  distDir: process.env.VERIFY_BUILD ? '.next-verify' : '.next',

  /**
   * STRICT MODE ΑΝΑΜΜΕΝΟ ΞΑΝΑ (16/10/2026).
   *
   * Το είχα σβήσει το ίδιο πρωί για να μισέψουν οι κλήσεις προς το Strapi,
   * όταν το όριο φαινόταν σκληρό. Δεν είναι: η υπέρβαση ΧΡΕΩΝΕΙ $1,50 ανά
   * 25.000 κλήσεις και δεν μπλοκάρει — το μπλοκάρισμα που είχε ζήσει ο
   * Γιώργος ήταν στο ΔΩΡΕΑΝ πακέτο.
   *
   * Άρα ο λόγος εξαφανίστηκε, και το StrictMode είναι πραγματικό δίχτυ:
   * διπλή κλήση των effects στην ανάπτυξη ξεσκεπάζει ακάθαρτα effects που
   * αλλιώς φαίνονται μόνο στην παραγωγή.
   */
  reactStrictMode: true,
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
          { key: 'X-DNS-Prefetch-Control', value: 'on' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
        ],
      },
    ]
  },
  async redirects() {
    return [
      // Redirect old Webflow /en paths to new site
      {
        source: '/en',
        destination: '/',
        permanent: true,
      },
      {
        source: '/en/:path*',
        destination: '/:path*',
        permanent: true,
      },

      /* ΠΑΛΙΑ SLUG ΜΕΛΩΝ ΠΟΥ ΗΤΑΝ ΜΟΝΟ ΑΡΧΙΚΑ (7/12/2026).
         Δεκαπέντε μέλη είχαν slug σαν «b-t» γραμμένο στο χέρι στο Strapi —
         κανένας κώδικας δεν τα παράγει. Τα δύο παρακάτω ήταν τα ΜΟΝΑ με
         ορατό προφίλ, άρα οι μόνες διευθύνσεις που μπορεί να έχει δει ή
         καταγράψει κάποιος. Τα άλλα 13 είχαν κρυμμένο προφίλ.
         ΣΕΙΡΑ: αυτές οι γραμμές έχουν νόημα ΜΟΝΟ αφού τρέξει το
         `node scripts/populate-member-slugs.js --fix-initials --apply`,
         αλλιώς στέλνουν σε σελίδα που δεν υπάρχει ακόμη. */
      {
        source: '/members/b-t',
        destination: '/members/viky-triantafylloydi',
        permanent: true,
      },
      {
        source: '/members/s-m',
        destination: '/members/santy-makropoylou',
        permanent: true,
      },

      /* ΤΡΙΑ SLUG ΠΟΥ ΔΕΝ ΕΙΧΑΝ ΟΛΟ ΤΟ ΟΝΟΜΑ — έλειπε το μικρό ή το
         επίθετο. Τα δύο τελευταία ήταν ορατά προφίλ. */
      {
        source: '/members/char-ch',
        destination: '/members/charikleia-chari',
        permanent: true,
      },
      {
        source: '/members/tsouris',
        destination: '/members/ioannis-tsouris',
        permanent: true,
      },
      {
        source: '/members/Tsiliras',
        destination: '/members/andreas-tsiliras',
        permanent: true,
      },

      /* ΤΑ ΠΕΖΟΓΡΑΦΗΜΕΝΑ SLUG ΔΕΝ ΘΕΛΟΥΝ ΑΝΑΚΑΤΕΥΘΥΝΣΗ — και δεν ΕΠΙΤΡΕΠΕΤΑΙ
         να τη βάλεις. Το ταίριασμα διαδρομών του Next αγνοεί πεζά/κεφαλαία,
         οπότε ένας κανόνας «/members/Yoryos-styl → /members/yoryos-styl»
         πιάνει και τον ΠΡΟΟΡΙΣΜΟ του: μετρημένο στις 7/12/2026, ατέρμονος
         κύκλος 308 και σελίδα απρόσιτη. Για τον ίδιο λόγο δεν χρειάζεται:
         η παλιά κεφαλαία διεύθυνση λύνεται μόνη της στη νέα σελίδα.
         Αφορά: Sonia-ntova, Maro-lesioti, Katerina-protonotariou,
         Yoryos-styl. */
    ]
  },
  images: {
    unoptimized: true,
    remotePatterns: [
      {
        protocol: 'http',
        hostname: 'localhost',
        port: '1337',
        pathname: '/uploads/**',
      },
      {
        protocol: 'https',
        hostname: 'localhost',
        pathname: '/uploads/**',
      },
      {
        protocol: 'https',
        hostname: 'helpful-wealth-0a46a9eabb.strapiapp.com',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'helpful-wealth-0a46a9eabb.media.strapiapp.com',
        pathname: '/**',
      },
    ],
  },
}

module.exports = nextConfig
