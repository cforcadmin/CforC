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
