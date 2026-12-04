/**
 * Το γυάλινο χειριστήριο — ΜΙΑ πηγή για OC και δημόσιο site.
 *
 * Γεννήθηκε στο `OcCampaigns` ως `CONTROL` («αναζήτηση, επιλογείς, φίλτρα
 * παντού στο OC»). Όταν το ίδιο ύφος χρειάστηκε και στο αρχείο τευχών του
 * προφίλ, η συμβολοσειρά ΔΕΝ αντιγράφηκε: μετακόμισε εδώ και το OcCampaigns
 * την ξαναεξάγει, ώστε να μη σπάσει κανένας από τους υπάρχοντες καλούντες.
 * Δεύτερο αντίγραφο θα απέκλινε στην πρώτη διόρθωση ύψους ή ακτίνας.
 *
 * Το ίδιο το γυαλί (θόλωση, φόντο, σκούρο θέμα, βελάκι του select) ζει στο
 * `globals.css` ως `.glass-control` / `.glass-control-on`.
 */
export const CONTROL = 'h-11 rounded-full px-4 text-sm glass-control'

/** Καρτέλα-φίλτρο: επιλεγμένη = κοραλί απόχρωση, όχι γεμάτο χρώμα */
export const glassTabCls = (selected: boolean) =>
  `${CONTROL} font-bold whitespace-nowrap ${selected ? 'glass-control-on' : ''}`

/**
 * ΠΕΔΙΑ ΦΟΡΜΑΣ ΤΟΥ OC — τρία μεγέθη, μία πηγή το καθένα.
 *
 * Οι τρεις συμβολοσειρές ήταν γραμμένες ΟΛΟΙΔΙΕΣ σε οκτώ αρχεία
 * (μετρημένο 4/12/2026: 3 + 3 + 2). Δεν ενοποιήθηκαν σε ΕΝΑ μέγεθος
 * επίτηδες: το `xs` ζει μέσα σε πυκνούς πίνακες καταχώρησης (τραπεζικές
 * κινήσεις, εξοδολόγια), όπου ύψος 44px θα τετραπλασίαζε τη γραμμή. Η
 * σύγκλιση σε ένα μέγεθος είναι οπτική απόφαση, όχι καθάρισμα.
 */
const FIELD_BASE = 'w-full rounded-xl border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-charcoal dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-coral'

/** Κανονικό πεδίο φόρμας */
export const OC_FIELD = `${FIELD_BASE} px-3 py-2 text-base`
/** Πυκνότερο — φόρμες με πολλά πεδία δίπλα-δίπλα */
export const OC_FIELD_SM = `${FIELD_BASE} px-3 py-2 text-sm`
/** Κελί πίνακα — μαζική καταχώρηση γραμμή-γραμμή */
export const OC_FIELD_XS = 'w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 px-2.5 py-1.5 text-xs text-charcoal dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-coral'

/**
 * ΤΟ ΚΟΥΜΠΙ «ΕΞΑΓΩΓΗ CSV» ΤΟΥ OC.
 *
 * Ήταν γραμμένο ΟΛΟΙΔΙΟ σε OcEvents και OcEventProposals. Είναι μικρό
 * επίτηδες: κάθεται στη γραμμή κεφαλίδας ενός πίνακα, δίπλα σε φίλτρα και
 * μετρητές, και δεν διεκδικεί την προσοχή που διεκδικεί μια κύρια πράξη.
 * (4/12/2026: η πρώτη εκδοχή της εξαγωγής στα Μέλη χρησιμοποίησε το
 * `CONTROL` — 44px αντί για 26px, και ξεχώριζε σαν λάθος.)
 */
export const OC_EXPORT_BTN =
  'text-xs font-bold px-3 py-1.5 rounded-full border border-gray-300 dark:border-gray-600 text-gray-600 dark:text-gray-400 hover:border-coral'
