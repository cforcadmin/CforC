/* CforC intro — ΟΛΑ ΤΑ ΚΕΙΜΕΝΑ, ΣΕ ΕΝΑ ΣΗΜΕΙΟ.
 *
 * Τα κείμενα ήταν σκορπισμένα μέσα στις τρεις σκηνές ως σταθερές: 13
 * περιφέρειες στον χάρτη, 13 λέξεις στο scratchboard, 6 συνθήματα + 2
 * επιγραφές στη βιτρίνα, και το tagline στο intro. Για να υπάρχει
 * αγγλική εκδοχή έπρεπε ή να διπλασιαστούν τα αρχεία των σκηνών — τρία
 * αντίγραφα που αποκλίνουν στην πρώτη διόρθωση — ή να βγει το κείμενο
 * από τη ζωγραφική. Εδώ είναι η δεύτερη λύση: οι σκηνές ζητούν κείμενο
 * ΤΗΝ ΩΡΑ ΠΟΥ ΖΩΓΡΑΦΙΖΟΥΝ, οπότε η αλλαγή γλώσσας φαίνεται αμέσως —
 * χωρίς να ξαναρχίσει η εισαγωγή από την αρχή.
 *
 * Η σειρά των πινάκων ΕΙΝΑΙ η αντιστοίχιση: η σκηνή κρατά τη θέση
 * (συντεταγμένες, μέγεθος, στοίχιση) και ζητά τη λέξη με τον δείκτη της.
 * Μην αναδιατάξεις έναν πίνακα χωρίς τον άλλο.
 */

var KEY = 'cforc-intro-lang';
var current = 'el';

export var STRINGS = {
  el: {
    /* χάρτης — οι 13 περιφέρειες, με τη σειρά του REGIONS στο map.js */
    regions: [
      'ΗΠΕΙΡΟΣ', 'ΙΟΝΙΑ ΝΗΣΙΑ', 'ΔΥΤΙΚΗ ΕΛΛΑΔΑ', 'ΠΕΛΟΠΟΝΝΗΣΟΣ', 'ΑΤΤΙΚΗ',
      'ΣΤΕΡΕΑ ΕΛΛΑΔΑ', 'ΘΕΣΣΑΛΙΑ', 'ΔΥΤΙΚΗ ΜΑΚΕΔΟΝΙΑ', 'ΚΕΝΤΡΙΚΗ ΜΑΚΕΔΟΝΙΑ',
      'ΑΝ. ΜΑΚΕΔΟΝΙΑ ΚΑΙ ΘΡΑΚΗ', 'ΒΟΡΕΙΟ ΑΙΓΑΙΟ', 'ΝΟΤΙΟ ΑΙΓΑΙΟ', 'ΚΡΗΤΗ',
    ],
    /* scratchboard — μία λέξη για κάθε νησί που πατάει η κλωστή */
    words: [
      'ΔΙΚΤΥΩΣΗ', 'ΣΥΝΕΡΓΑΣΙΑ', 'ΓΝΩΣΗ', 'ΚΑΙΝΟΤΟΜΙΑ', 'ΑΝΤΙΠΡΟΣΩΠΕΥΣΗ',
      'ΣΥΜΠΕΡΙΛΗΨΗ', 'ΑΛΛΗΛΕΓΓΥΗ', 'ΣΥΜΜΕΤΟΧΗ', 'ΕΝΔΥΝΑΜΩΣΗ', 'ΒΙΩΣΙΜΟΤΗΤΑ',
      'ΑΝΑΠΤΥΞΗ', 'ΚΟΙΝΟΤΗΤΑ', 'ΑΛΛΑΓΗ',
    ],
    /* βιτρίνα — τα συνθήματα στο τζάμι, μετά οι δύο επιγραφές */
    graffiti: ['Αδιέξοδο', 'Μπλοκάρισμα', 'Έλλειψη γνώσης', 'Δικτύωση; μπααα…', 'Γραφειοκρατία', 'Απομόνωση'],
    dormant: 'ΑΔΡΑΝΕΙΑ',
    join: 'ΕΛΑ ΚΙ ΕΣΥ!',
    /* η ίδια η εισαγωγή */
    tagline: 'Το πρώτο ελληνικό δίκτυο κοινωνικής καινοτομίας για πολιτιστική και κοινωνική αλλαγή',
    aria: 'Εισαγωγή — Culture for Change',
    skip: 'Παράλειψη εισαγωγής',
    skipAlways: 'Παράλειψη πάντα',
    skipTitle: 'Παράλειψη αυτής της εισαγωγής',
    skipAlwaysTitle: 'Να μην ξαναεμφανιστεί καμία εισαγωγή',
    /* το κουμπί δείχνει ΤΗΝ ΑΛΛΗ γλώσσα, όχι την τρέχουσα */
    other: 'EN',
    otherTitle: 'Switch the intro to English',
  },

  en: {
    regions: [
      'EPIRUS', 'IONIAN ISLANDS', 'WESTERN GREECE', 'PELOPONNESE', 'ATTICA',
      'CENTRAL GREECE', 'THESSALY', 'WESTERN MACEDONIA', 'CENTRAL MACEDONIA',
      'E. MACEDONIA & THRACE', 'NORTH AEGEAN', 'SOUTH AEGEAN', 'CRETE',
    ],
    words: [
      'NETWORKING', 'COLLABORATION', 'KNOWLEDGE', 'INNOVATION', 'REPRESENTATION',
      'INCLUSION', 'SOLIDARITY', 'PARTICIPATION', 'EMPOWERMENT', 'SUSTAINABILITY',
      'GROWTH', 'COMMUNITY', 'CHANGE',
    ],
    graffiti: ['Dead end', 'Stuck', 'No know-how', 'Networking? nah…', 'Red tape', 'Isolation'],
    dormant: 'DORMANT',
    join: 'JOIN US!',
    tagline: 'The first Greek network of social innovation for cultural and social change',
    aria: 'Intro — Culture for Change',
    skip: 'Skip intro',
    skipAlways: 'Always skip',
    skipTitle: 'Skip this intro',
    skipAlwaysTitle: 'Never show any intro again',
    other: 'ΕΛ',
    otherTitle: 'Η εισαγωγή στα ελληνικά',
  },
};

/** Η τρέχουσα γλώσσα — 'el' ή 'en'. */
export function lang() { return current; }

/** Οι συμβολοσειρές της τρέχουσας γλώσσας. Οι σκηνές το καλούν ΣΕ ΚΑΘΕ ΚΑΡΕ. */
export function S() { return STRINGS[current] || STRINGS.el; }

/** Αλλαγή γλώσσας· θυμάται την επιλογή για τις επόμενες φορτώσεις. */
export function setLang(l) {
  current = l === 'en' ? 'en' : 'el';
  try { localStorage.setItem(KEY, current); } catch (e) {}
  return current;
}

/** Διαβάζει την αποθηκευμένη επιλογή. Προεπιλογή: ελληνικά. */
export function initLang() {
  try { var v = localStorage.getItem(KEY); if (v === 'en' || v === 'el') current = v; } catch (e) {}
  return current;
}
