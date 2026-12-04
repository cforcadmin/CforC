'use client'

import { useEffect, useMemo, useState } from 'react'
import Image from 'next/image'
import { getNewsletters, getExternalNewsletters } from '@/lib/strapi'
import { formatDateOnly } from '@/lib/dateOnly'
import type { StrapiResponse, Newsletter, ExternalNewsletter, StrapiMediaObject, StrapiMediaArray } from '@/lib/types'
import LoadingIndicator from '@/components/LoadingIndicator'
import ViewToggle from '@/components/shared/ViewToggle'
import LocalizedText from '@/components/LocalizedText'
import { useNavMode } from '@/components/nav/useNavMode'
import { isMembersIssue } from '@/lib/newsletterAudiences'
import { NETWORKS } from '@/lib/externalNewsletters'
import PillTabs from '@/components/shared/PillTabs'

/** Κάρτα αρχείου — δικό μας τεύχος ή ξένος σύνδεσμος, ίδια μορφή. */
interface ArchiveItem {
  key: string
  Title: string
  Date: string
  imageUrl: string | null
  href: string
  external: boolean
  Network?: string
}

function newsletterImageUrl(newsletter: { Image?: StrapiMediaObject | StrapiMediaArray }): string | null {
  if (!newsletter.Image) return null
  if (Array.isArray(newsletter.Image) && newsletter.Image.length > 0) {
    const url = newsletter.Image[0].url
    return url.startsWith('http') ? url : `${process.env.NEXT_PUBLIC_STRAPI_URL}${url}`
  }
  if (typeof newsletter.Image === 'object' && !Array.isArray(newsletter.Image) && 'url' in newsletter.Image) {
    const url = newsletter.Image.url
    return url.startsWith('http') ? url : `${process.env.NEXT_PUBLIC_STRAPI_URL}${url}`
  }
  return null
}

export default function NewslettersContent() {
  const { mode } = useNavMode()
  const cool = mode === 'cool'
  const [newsletters, setNewsletters] = useState<Newsletter[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [external, setExternal] = useState<ExternalNewsletter[]>([])
  /** Η ανάγνωση των ξένων τευχών ΑΠΕΤΥΧΕ — άλλο πράγμα από «δεν υπάρχουν» */
  const [externalFailed, setExternalFailed] = useState(false)
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid')
  const [activeYear, setActiveYear] = useState<string>('all')
  /** 'cforc' = το αρχείο ΜΑΣ — πάντα η αρχική καρτέλα */
  const [activeNetwork, setActiveNetwork] = useState<string>('cforc')

  useEffect(() => {
    async function fetchNewsletters() {
      try {
        setLoading(true)
        const [response, ext]: [StrapiResponse<Newsletter[]>, any] =
          await Promise.all([getNewsletters(), getExternalNewsletters()])
        /**
         * ΑΥΤΗ Η ΟΘΟΝΗ ΕΙΝΑΙ ΤΟ ΑΡΧΕΙΟ ΤΟΥ ΜΕΛΟΥΣ, ΟΧΙ ΟΛΩΝ ΤΩΝ ΤΕΥΧΩΝ.
         *
         * Το φιλτράρισμα γίνεται ΕΔΩ και όχι στην `getNewsletters`: εκείνη
         * είναι γενική ανάγνωση, και η `getNewsletterBySlug` πρέπει να
         * συνεχίσει να βρίσκει ΚΑΙ τα δημόσια τεύχη — ο σύνδεσμος «δες το
         * στον browser» μέσα στο γράμμα του εξωτερικού κοινού οδηγεί εκεί.
         */
        setNewsletters(response.data.filter(isMembersIssue))
        /**
         * ΤΑ ΞΕΝΑ ΤΕΥΧΗ ΔΕΝ ΠΕΡΝΟΥΝ ΑΠΟ ΤΟ `isMembersIssue`: δεν έχουν
         * `Audience` και δεν είναι δικά μας γράμματα. Ζουν σε δική τους
         * συλλογή και σε δικές τους καρτέλες.
         */
        setExternal(Array.isArray(ext?.data) ? ext.data : [])
        setExternalFailed(Boolean(ext?.readFailed))
      } catch (err) {
        setError('Δεν ήταν δυνατή η φόρτωση των newsletters')
        console.error('Error fetching newsletters:', err)
      } finally {
        setLoading(false)
      }
    }

    fetchNewsletters()
  }, [])

  const tabCls = (selected: boolean) =>
    `inline-flex items-center gap-1.5 min-h-11 px-4 text-xs font-bold tracking-widest whitespace-nowrap border-b-2 transition-colors duration-200 ${
      selected ? 'text-white border-coral' : 'text-white/70 border-transparent hover:text-white'
    }`

  /**
   * Πού οδηγεί ένα τεύχος.
   *
   * Όσα στάλθηκαν από το OC κρατούν το ίδιο το γράμμα και ανοίγουν ΣΤΗ ΣΕΛΙΔΑ
   * ΜΑΣ. Τα παλιά είναι PDF στο Drive και συνεχίζουν να ανοίγουν εκεί, σε νέα
   * καρτέλα. Χωρίς αυτόν τον διαχωρισμό, ένα τεύχος του OC θα είχε κενό href.
   */
  const linkOf = (n: any) => (n.Html && n.Slug)
    ? { href: `/newsletters/${n.Slug}`, external: false }
    : { href: n.DriveLink || '#', external: true }

  /**
   * ΚΟΙΝΗ ΜΟΡΦΗ ΓΙΑ ΤΙΣ ΙΔΙΕΣ ΚΑΡΤΕΣ.
   *
   * Η κάρτα δεν ξαναγράφεται για τα ξένα τεύχη: οι δύο πηγές γίνονται
   * το ΙΔΙΟ σχήμα και το gridView/listView μένει ένα.
   */
  const cforcItems: ArchiveItem[] = useMemo(() => newsletters.map(n => {
    const l = linkOf(n)
    return { key: `n-${n.id}`, Title: n.Title, Date: n.Date,
      imageUrl: newsletterImageUrl(n), href: l.href, external: l.external }
  }), [newsletters])

  const externalItems: ArchiveItem[] = useMemo(() => external.map(x => ({
    key: `x-${x.id}`, Title: x.Title, Date: x.Date,
    imageUrl: newsletterImageUrl(x), href: x.Url, external: true, Network: x.Network,
  })), [external])

  const pool = activeNetwork === 'cforc'
    ? cforcItems
    : externalItems.filter(i => i.Network === activeNetwork)

  /** Τα έτη είναι της ΕΝΕΡΓΗΣ καρτέλας, ώστε να μην υπάρχουν κενά έτη */
  const years = useMemo(() => {
    const set = new Set<number>()
    pool.forEach(n => { if (n.Date) set.add(new Date(n.Date).getFullYear()) })
    return Array.from(set).sort((a, b) => b - a)
  }, [pool])

  /**
   * Αλλάζοντας δίκτυο, ένα έτος που δεν υπάρχει εκεί θα έδειχνε άδεια
   * οθόνη με επιλεγμένο φίλτρο — μοιάζει με χαλασμένη σελίδα. Τα άλλα
   * δίκτυα έχουν προς το παρόν μόνο 2026.
   */
  useEffect(() => {
    if (activeYear !== 'all' && !years.includes(Number(activeYear))) setActiveYear('all')
  }, [activeNetwork, years, activeYear])

  /**
   * ΤΟ ΑΔΕΙΟ ΚΑΙ ΤΟ ΧΑΛΑΣΜΕΝΟ ΔΕΝ ΓΡΑΦΟΝΤΑΙ ΙΔΙΑ.
   * Σε καρτέλα δικτύου όπου η ανάγνωση απέτυχε, το «δεν υπάρχουν τεύχη»
   * θα ήταν ψέμα: χρεώνει στο δίκτυο κενό που είναι δικό μας σφάλμα.
   */
  const emptyMessage = (activeNetwork !== 'cforc' && externalFailed)
    ? 'Δεν ήταν δυνατή η ανάγνωση των τευχών αυτού του δικτύου'
    : 'Δεν υπάρχουν διαθέσιμα newsletters ακόμα'

  const filtered = activeYear === 'all'
    ? pool
    : pool.filter(n => n.Date && String(new Date(n.Date).getFullYear()) === activeYear)

  const gridView = (
    <div className="grid md:grid-cols-3 gap-10">
      {filtered.map((newsletter) => {
        const imageUrl = newsletter.imageUrl

        const link = { href: newsletter.href, external: newsletter.external }

        return (
          <a
            key={newsletter.key}
            href={link.href}
            {...(link.external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
            className={cool
              ? 'menu-glass rounded-3xl overflow-hidden shadow-sm hover:shadow-lg transition-shadow transform hover:scale-105 border-l-4 border-transparent hover:border-coral dark:hover:border-coral-light'
              : 'bg-white dark:bg-gray-800 rounded-3xl overflow-hidden shadow-sm hover:shadow-lg transition-shadow transform hover:scale-105 border-l-4 border-transparent hover:border-coral dark:hover:border-coral-light'}
          >
            {imageUrl ? (
              <div className="aspect-video overflow-hidden">
                <Image
                  src={imageUrl}
                  alt={newsletter.Title}
                  width={400}
                  height={225}
                  className="w-full h-full object-cover"
                />
              </div>
            ) : (
              <div className="aspect-video bg-gray-200 dark:bg-gray-700 flex items-center justify-center">
                <svg className="w-12 h-12 text-gray-400 dark:text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" />
                </svg>
              </div>
            )}

            <div className="p-5 flex flex-col flex-1">
              <div className="flex items-center gap-2 mb-3">
                <time
                  dateTime={newsletter.Date}
                  className="inline-block bg-charcoal dark:bg-gray-600 text-white px-3 py-1 rounded-full text-xs font-medium"
                >
                  {formatDateOnly(newsletter.Date, 'el-GR', { month: 'long', year: 'numeric' })}
                </time>
                <span className="inline-block bg-coral/10 dark:bg-coral/20 text-charcoal dark:text-gray-100 border border-charcoal dark:border-gray-400 text-xs px-3 py-1 rounded-full">
                  Newsletter
                </span>
              </div>

              <h3 className="text-lg font-bold mb-2 text-charcoal dark:text-gray-100 line-clamp-2">
                {newsletter.Title}
              </h3>

              <div className="flex-1" />
              <div className="flex items-center justify-end pt-2">
                <svg className="w-5 h-5 text-gray-400 dark:text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                </svg>
              </div>
            </div>
          </a>
        )
      })}
    </div>
  )

  const listView = (
    <div className="flex flex-col gap-3">
      {filtered.map((newsletter) => {
        const imageUrl = newsletter.imageUrl

        const link = { href: newsletter.href, external: newsletter.external }

        return (
          <a
            key={newsletter.key}
            href={link.href}
            {...(link.external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
            className={cool
              ? 'menu-glass rounded-3xl overflow-hidden shadow-sm hover:shadow-lg transition-all duration-300 flex items-center gap-5 p-4 group border-l-4 border-transparent hover:border-coral dark:hover:border-coral-light'
              : 'bg-white dark:bg-gray-800 rounded-3xl overflow-hidden shadow-sm hover:shadow-lg transition-all duration-300 flex items-center gap-5 p-4 group border-l-4 border-transparent hover:border-coral dark:hover:border-coral-light'}
          >
            {imageUrl ? (
              <div className="w-20 h-14 relative rounded-xl overflow-hidden flex-shrink-0">
                <Image src={imageUrl} alt={newsletter.Title} fill className="object-cover" />
              </div>
            ) : (
              <div className="w-20 h-14 bg-gray-200 dark:bg-gray-600 rounded-xl flex items-center justify-center flex-shrink-0">
                <svg className="w-6 h-6 text-gray-400 dark:text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" />
                </svg>
              </div>
            )}
            <div className="flex-1 min-w-0">
              <h3 className="text-base font-bold text-charcoal dark:text-gray-100 line-clamp-1 group-hover:text-coral dark:group-hover:text-coral-light transition-colors">{newsletter.Title}</h3>
              <span className="text-xs text-gray-500 dark:text-gray-400">
                {formatDateOnly(newsletter.Date, 'el-GR', { month: 'long', year: 'numeric' })}
              </span>
            </div>
            <svg className="w-4 h-4 text-gray-400 dark:text-gray-500 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
            </svg>
          </a>
        )
      })}
    </div>
  )

  /** Η σειρά των καρτελών μένει ΞΕΧΩΡΙΣΤΑ από το περιεχόμενο:
   *  κρυμμένη όταν μια καρτέλα είναι άδεια, δεν θα υπήρχε τρόπος επιστροφής.
   *  Το ίδιο χειριστήριο δουλεύει και στο OC — γι' αυτό ζει στο PillTabs. */
  const netTabs = (
    <PillTabs
      label="Δίκτυο"
      active={activeNetwork}
      onChange={setActiveNetwork}
      track
      items={[
        { id: 'cforc', label: 'CforC', notranslate: true },
        ...NETWORKS.map(n => ({ id: n.id, label: n.label, title: n.name, notranslate: true })),
      ]}
    />
  )

  /** Ίδιο ζευγάρι με το OC: έτος και δίκτυο, καθένα σε δική του αυλάκα.
   *  ΔΥΟ tablist και όχι ένα: διαλέγουν ΑΛΛΟ πράγμα το καθένα, και ένα
   *  κοινό `role="tablist"` θα έλεγε στον αναγνώστη οθόνης ότι οι 11
   *  καρτέλες είναι εναλλακτικές μεταξύ τους — ενώ το «2024» και το
   *  «ENCC» ισχύουν ΜΑΖΙ. Το σύνορο το κάνει πλέον το γυαλί της αυλάκας
   *  και όχι ένα «|», που σε στενή οθόνη έπεφτε μόνο του σε άλλη γραμμή
   *  — εκεί ακριβώς που χρειαζόταν (απόφαση 4/12/2026, πρόταση «Αύλακες»). */
  const yearTabs = (
    <PillTabs
      label="Έτος"
      active={activeYear}
      onChange={setActiveYear}
      track
      items={[
        { id: 'all', label: 'Όλα' },
        ...years.map(y => ({ id: String(y), label: y, notranslate: true })),
      ]}
    />
  )

  if (cool) {
    return (
      <div className="pt-20">
        <div className="max-w-5xl mx-auto px-4 pb-24">
          {/* Κουτί-επιλογέας έτους — ίδια γλώσσα με την κάρτα-σκηνή */}
          <div className="relative overflow-hidden rounded-3xl mb-8" style={{ backgroundColor: '#1B2438' }}>
            <div className="px-6 pt-6 pb-5 md:px-8">
              <p className="text-[11px] font-bold tracking-[.14em] uppercase text-coral">Newsletters</p>
              <h2 className="text-white text-2xl font-bold mt-1">
                {activeYear === 'all'
                  ? <LocalizedText text="Όλα τα τεύχη" engText="All issues" />
                  : <span className="notranslate">{activeYear}</span>}
              </h2>
              <p className="text-white/60 text-sm mt-1">
                <span className="notranslate">{filtered.length}</span>{' '}
                <LocalizedText text="τεύχη" engText="issues" />
              </p>
            </div>
            <div style={{ backgroundColor: 'rgba(10, 14, 24, .45)', backdropFilter: 'blur(16px) saturate(170%)', WebkitBackdropFilter: 'blur(16px) saturate(170%)', boxShadow: 'inset 0 1px 0 rgba(255,255,255,.12)' }}>
              <div className="flex overflow-x-auto" style={{ scrollbarWidth: 'none' }} role="tablist" aria-label="Έτος και δίκτυο">
                <button type="button" role="tab" aria-selected={activeYear === 'all'} onClick={() => setActiveYear('all')} className={tabCls(activeYear === 'all')}>
                  <LocalizedText text="Όλα" engText="All" />
                </button>
                {years.map(year => (
                  <button
                    key={year}
                    type="button"
                    role="tab"
                    aria-selected={activeYear === String(year)}
                    onClick={() => setActiveYear(String(year))}
                    className={`notranslate ${tabCls(activeYear === String(year))}`}
                  >
                    {year}
                  </button>
                ))}
                <span aria-hidden="true" className="self-center px-2 text-white/30 select-none">|</span>
                <button type="button" role="tab" aria-selected={activeNetwork === 'cforc'}
                  onClick={() => setActiveNetwork('cforc')} className={tabCls(activeNetwork === 'cforc')}>
                  CforC
                </button>
                {NETWORKS.map(n => (
                  <button
                    key={n.id}
                    type="button"
                    role="tab"
                    aria-selected={activeNetwork === n.id}
                    title={n.name}
                    aria-label={n.name}
                    onClick={() => setActiveNetwork(n.id)}
                    className={`notranslate ${tabCls(activeNetwork === n.id)}`}
                  >
                    {n.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Περιεχόμενο σε γυάλινο πάνελ */}
          <div className="relative menu-glass glass-rim rounded-3xl p-6 md:p-8">
            <span className="logo-reveal rounded-3xl overflow-hidden" aria-hidden="true" />
            <div className="relative">
              {loading && <LoadingIndicator />}
              {error && !loading && (
                <p className="text-center text-orange-600 dark:text-orange-400 font-medium">{error}</p>
              )}
              {!loading && !error && filtered.length === 0 && (
                <p className={`text-center font-medium ${
                  activeNetwork !== 'cforc' && externalFailed
                    ? 'text-orange-600 dark:text-orange-400'
                    : 'text-gray-600 dark:text-gray-300'}`}>
                  {emptyMessage}
                </p>
              )}
              {!loading && !error && filtered.length > 0 && (
                <>
                  <div className="flex justify-end mb-6">
                    <ViewToggle view={viewMode} onViewChange={setViewMode} />
                  </div>
                  {viewMode === 'grid' ? gridView : listView}
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    )
  }

  return (
    <section className="py-24">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {loading && <LoadingIndicator />}

        {error && !loading && (
          <div className="bg-orange-50 dark:bg-gray-700 border border-orange-200 dark:border-gray-600 rounded-lg p-6 text-center">
            <p className="text-orange-600 dark:text-orange-400 font-medium">{error}</p>
          </div>
        )}

        {!loading && !error && (
          <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
            <div className="flex flex-wrap items-center gap-3">
              {yearTabs}
              {netTabs}
            </div>
            <ViewToggle view={viewMode} onViewChange={setViewMode} />
          </div>
        )}

        {!loading && !error && filtered.length === 0 && (
          <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-600 rounded-lg p-6 text-center">
            <p className={`font-medium ${
              activeNetwork !== 'cforc' && externalFailed
                ? 'text-orange-600 dark:text-orange-400'
                : 'text-gray-600 dark:text-gray-400'}`}>
              {emptyMessage}
            </p>
          </div>
        )}

        {!loading && !error && filtered.length > 0 && (viewMode === 'grid' ? gridView : listView)}
      </div>
    </section>
  )
}
