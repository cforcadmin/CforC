import HomeVariantSwitch from '@/components/home-cool/HomeVariantSwitch'
import IntroOverlay from '@/lib/cforc-intro/react/IntroOverlay'

// Η αρχική διαφέρει ανά στυλ μενού (Cool = σκηνή Α1, Classic/Modern = η
// υπάρχουσα) — η διακλάδωση ζει στο client switch.
//
// Η εισαγωγή μπαίνει ΕΔΩ και όχι στο layout: στο layout θα έπαιζε σε κάθε
// σελίδα του site. Δεν ζωγραφίζει τίποτα μέσα στη σελίδα — στηρίζει δικό
// της overlay στο <body> και το ξηλώνει όταν τελειώσει.
export default function Home() {
  return (
    <>
      <IntroOverlay />
      <HomeVariantSwitch />
    </>
  )
}
