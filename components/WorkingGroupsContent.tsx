'use client'

import { useEffect, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { useRouter, usePathname } from 'next/navigation'
import { useAuth } from '@/components/AuthProvider'
import { getWorkingGroups } from '@/lib/strapi'
import { isNewGroup, sortGroupsNewFirst } from '@/lib/newGroup'
import type { StrapiResponse, WorkingGroup, WorkingGroupMemberRef } from '@/lib/types'
import LocalizedText from '@/components/LocalizedText'
import LoadingIndicator from '@/components/LoadingIndicator'
import ViewToggle from '@/components/shared/ViewToggle'
import { useNavMode } from '@/components/nav/useNavMode'
import WorkingGroupProposalModal from '@/components/WorkingGroupProposalModal'


function getImageUrl(image: WorkingGroupMemberRef['Image'] | WorkingGroup['Image']): string | null {
  if (!image) return null
  if (Array.isArray(image) && image.length > 0) {
    const url = image[0].url
    return url.startsWith('http') ? url : `${process.env.NEXT_PUBLIC_STRAPI_URL}${url}`
  }
  if (typeof image === 'object' && !Array.isArray(image) && 'url' in image) {
    const url = (image as { url: string }).url
    return url.startsWith('http') ? url : `${process.env.NEXT_PUBLIC_STRAPI_URL}${url}`
  }
  return null
}

// Filter out hidden-profile members
function visibleMembers(members?: WorkingGroupMemberRef[]): WorkingGroupMemberRef[] {
  if (!members) return []
  return members.filter(m => !m.HideProfile)
}

export default function WorkingGroupsContent() {
  const { user } = useAuth()
  const router = useRouter()
  const pathname = usePathname()
  const [groups, setGroups] = useState<WorkingGroup[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Join modal state
  const [joinModalGroup, setJoinModalGroup] = useState<WorkingGroup | null>(null)
  const [proposeOpen, setProposeOpen] = useState(false)
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid')
  const { mode } = useNavMode()
  const cool = mode === 'cool'
  const [activeWG, setActiveWG] = useState<string>('all')
  /* ΠΟΙΕΣ ΟΜΑΔΕΣ ΔΙΑΧΕΙΡΙΖΕΤΑΙ: ο κατάλογος των ομάδων έρχεται από τον γενικό
     proxy ανάγνωσης, που δεν ξέρει ποιος κοιτάζει — και δεν πρέπει να μάθει.
     Το κουμπί «Διαχείριση» το αποφασίζει ο server, σε ξεχωριστή κλήση. */
  const [manageable, setManageable] = useState<Set<string>>(new Set())

  const tabCls = (selected: boolean) =>
    `inline-flex items-center gap-1.5 min-h-11 px-4 text-xs font-bold tracking-widest whitespace-nowrap border-b-2 transition-colors duration-200 ${
      selected ? 'text-white border-coral' : 'text-white/70 border-transparent hover:text-white'
    }`

  useEffect(() => {
    async function fetchGroups() {
      try {
        setLoading(true)
        const response: StrapiResponse<WorkingGroup[]> = await getWorkingGroups()
        /* Αλφαβητικά, με τις νέες πρώτες. Μπαίνει ΕΔΩ και όχι μέσα στις δύο
           όψεις, ώστε πλέγμα και λίστα να μην μπορούν να διαφωνήσουν. */
        setGroups(sortGroupsNewFirst(response.data || []))
      } catch (err) {
        setError('Αποτυχία φόρτωσης ομάδων εργασίας')
        console.error('Error fetching working groups:', err)
      } finally {
        setLoading(false)
      }
    }
    fetchGroups()
  }, [])


  useEffect(() => {
    if (!user) return
    let alive = true
    fetch('/api/working-groups/manage', { cache: 'no-store' })
      .then(r => (r.ok ? r.json() : null))
      .then(j => { if (alive && j?.manageable) setManageable(new Set(j.manageable as string[])) })
      .catch(() => { /* χωρίς κουμπί· η σελίδα δεν σπάει γι' αυτό */ })
    return () => { alive = false }
  }, [user])

  const groupsGridView = (
    <>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {groups.map((group) => (
                  <WorkingGroupCard
                    key={group.id}
                    group={group}
                    cool={cool}
                    onJoinClick={() => setJoinModalGroup(group)}
                    manageHref={group.Slug && manageable.has(group.Slug) ? `/working-groups/${group.Slug}/manage` : null}
                    viewerDocId={user?.documentId || null}
                  />
                ))}
              </div>
    </>
  )

  const groupsListView = (
    <>
              <div className="flex flex-col gap-4">
                {groups.map((group) => {
                  const groupImageUrl = getImageUrl(group.Image)
                  const coordinator = group.Coordinator
                  const members = visibleMembers(group.Members)
                  const isNew = isNewGroup(group.createdAt)

                  return (
                    <div
                      key={group.id}
                      className={`${cool
                        ? 'menu-glass rounded-3xl shadow-sm hover:shadow-lg transition-all duration-300 flex items-center gap-5 p-4 border-l-4 border-transparent hover:border-coral dark:hover:border-coral-light'
                        : 'bg-white dark:bg-gray-800 rounded-3xl shadow-sm hover:shadow-lg transition-all duration-300 flex items-center gap-5 p-4 border-l-4 border-transparent hover:border-coral dark:hover:border-coral-light'}${isNew ? ' relative wg-new' : ''}`}
                    >
                      {isNew && <span className="wg-new-beam" aria-hidden="true" />}
                      {groupImageUrl ? (
                        <div className="w-20 h-14 relative rounded-xl overflow-hidden flex-shrink-0">
                          <Image src={groupImageUrl} alt={group.ImageAltText || group.Name} fill className="object-cover" />
                        </div>
                      ) : (
                        <div className="w-20 h-14 bg-gray-200 dark:bg-gray-600 rounded-xl flex items-center justify-center flex-shrink-0">
                          <span className="text-gray-400 dark:text-gray-300 text-lg font-bold">{group.Name.charAt(0)}</span>
                        </div>
                      )}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <h3 className="text-base font-bold text-charcoal dark:text-gray-100 line-clamp-1">
                            <LocalizedText text={group.Name} engText={group.EngName} />
                          </h3>
                          {isNew && (
                            <span className="bg-charcoal text-white ring-2 ring-coral px-2.5 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap flex-shrink-0">
                              Νέα ομάδα!
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-3 mt-1">
                          {coordinator && !coordinator.HideProfile && (
                            <span className="text-xs text-gray-500 dark:text-gray-400">
                              Συντ: <Link href={`/members/${coordinator.Slug}`} className="hover:text-coral dark:hover:text-coral-light transition-colors">{coordinator.Name}</Link>
                            </span>
                          )}
                          {members.length > 0 && (
                            <span className="text-xs text-gray-500 dark:text-gray-400">Μέλη: {members.length}</span>
                          )}
                        </div>
                      </div>
                      <div className="flex gap-2 flex-shrink-0">
                        {group.MaterialUrl && (
                          <a
                            href={group.MaterialUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="bg-coral/10 dark:bg-coral/20 text-charcoal dark:text-gray-100 border border-charcoal dark:border-gray-400 px-3 py-1 rounded-full text-xs font-medium whitespace-nowrap transition-colors hover:bg-coral/20 dark:hover:bg-coral/30 flex items-center gap-1.5"
                          >
                            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z" />
                            </svg>
                            Υλικό
                          </a>
                        )}
                        {coordinator?.Email && (
                          <button
                            onClick={() => setJoinModalGroup(group)}
                            className="bg-charcoal dark:bg-gray-600 text-white px-3 py-1 rounded-full text-xs font-medium whitespace-nowrap transition-colors hover:bg-charcoal/90 dark:hover:bg-gray-500"
                          >
                            Αίτημα
                          </button>
                        )}
                        {group.Slug && manageable.has(group.Slug) && (
                          <a
                            href={`/working-groups/${group.Slug}/manage`}
                            className="bg-coral text-charcoal px-3 py-1 rounded-full text-xs font-bold whitespace-nowrap transition-colors hover:bg-coral/90"
                          >
                            Διαχείριση
                          </a>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
    </>
  )

  const proposeCta = (
    <>
        {/* Propose New Group CTA */}
        <div className="mt-10">
          <button
            type="button"
            onClick={() => {
              // Μη συνδεδεμένος: το modal δεν θα εμφανιζόταν ΠΟΤΕ (ο user είναι
              // null), οπότε το κλικ θα έμοιαζε χαλασμένο. Πάει στη σύνδεση
              // και γυρίζει εδώ.
              if (user) setProposeOpen(true)
              else router.push(`/login?returnTo=${encodeURIComponent(pathname || '/working-groups')}`)
            }}
            className={cool
              ? 'group flex items-center gap-4 menu-glass rounded-2xl border-2 border-coral dark:border-coral-light hover:shadow-lg transition-all duration-200 p-6'
              : 'group flex items-center gap-4 bg-coral/10 dark:bg-coral/20 rounded-2xl border-2 border-coral dark:border-coral-light hover:shadow-lg transition-all duration-200 p-6'}
          >
            <div className="w-12 h-12 rounded-xl bg-coral dark:bg-coral-light flex items-center justify-center flex-shrink-0">
              <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
              </svg>
            </div>
            <div className="flex-1">
              <h3 className="font-semibold text-charcoal dark:text-gray-100 text-sm mb-1">
                <LocalizedText
                  text="Πρότεινε νέα ομάδα εργασίας"
                  engText="Propose a new working group"
                />
              </h3>
              <p className="text-gray-600 dark:text-gray-300 text-xs">
                {user ? (
                  <LocalizedText
                    text="Συμπλήρωσε τη φόρμα πρότασης"
                    engText="Fill in the proposal form"
                  />
                ) : (
                  <LocalizedText
                    text="Συνδέσου για να υποβάλεις πρόταση"
                    engText="Sign in to submit a proposal"
                  />
                )}
              </p>
            </div>
            <svg
              className="w-5 h-5 text-coral dark:text-coral-light flex-shrink-0 group-hover:translate-x-1 transition-transform"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
            </svg>
          </button>
        </div>
    </>
  )

  const proposeModal = (
    <>
      {proposeOpen && user && (
        <WorkingGroupProposalModal
          userName={user.Name}
          userEmail={user.Email}
          userPhone={user.Phone}
          onClose={() => setProposeOpen(false)}
        />
      )}
    </>
  )

  const joinModal = (
    <>
      {/* Join Modal */}
      {joinModalGroup && user && (
        <JoinGroupModal
          group={joinModalGroup}
          userName={user.Name}
          userEmail={user.Email}
          userSlug={user.Slug}
          onClose={() => setJoinModalGroup(null)}
        />
      )}
    </>
  )

  // Cool: κουτί-επιλογέας με τη γλώσσα της κάρτας-σκηνής — tab ανά ομάδα
  // συν «Όλες» (με το grid/list toggle)· το classic μένει ως είχε
  if (cool) {
    const selectedGroup = activeWG === 'all' ? null : groups.find(g => String(g.id) === activeWG) ?? null
    return (
      <div className="pt-20">
        <div className="max-w-5xl mx-auto px-4 pb-24">
          <div className="relative overflow-hidden rounded-3xl mb-8" style={{ backgroundColor: '#1B2438' }}>
            <div className="px-6 pt-6 pb-5 md:px-8">
              <p className="text-[11px] font-bold tracking-[.14em] uppercase text-coral">
                <LocalizedText text="Ομάδες Εργασίας" engText="Working groups" />
              </p>
              <h2 className="text-white text-2xl font-bold mt-1">
                {selectedGroup
                  ? <LocalizedText text={selectedGroup.Name} engText={selectedGroup.EngName} />
                  : <LocalizedText text="Όλες οι ομάδες" engText="All groups" />}
              </h2>
              <p className="text-white/60 text-sm mt-1">
                {selectedGroup ? (
                  <>
                    {selectedGroup.Coordinator && !selectedGroup.Coordinator.HideProfile && (
                      <>Συντ.: {selectedGroup.Coordinator.Name} · </>
                    )}
                    <span className="notranslate">{visibleMembers(selectedGroup.Members).length}</span>{' '}
                    <LocalizedText text="μέλη" engText="members" />
                  </>
                ) : (
                  <>
                    <span className="notranslate">{groups.length}</span>{' '}
                    <LocalizedText text="ενεργές ομάδες" engText="active groups" />
                  </>
                )}
              </p>
            </div>
            <div style={{ backgroundColor: 'rgba(10, 14, 24, .45)', backdropFilter: 'blur(16px) saturate(170%)', WebkitBackdropFilter: 'blur(16px) saturate(170%)', boxShadow: 'inset 0 1px 0 rgba(255,255,255,.12)' }}>
              <div className="flex overflow-x-auto" style={{ scrollbarWidth: 'none' }} role="tablist" aria-label="Ομάδες εργασίας">
                <button type="button" role="tab" aria-selected={activeWG === 'all'} onClick={() => setActiveWG('all')} className={tabCls(activeWG === 'all')}>
                  <LocalizedText text="Όλες" engText="All" />
                </button>
                {groups.map(group => (
                  <button
                    key={group.id}
                    type="button"
                    role="tab"
                    aria-selected={activeWG === String(group.id)}
                    onClick={() => setActiveWG(String(group.id))}
                    className={tabCls(activeWG === String(group.id))}
                  >
                    <LocalizedText text={group.Name} engText={group.EngName} />
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Περιεχόμενο επιλογής σε γυάλινο πάνελ */}
          <div className="relative menu-glass glass-rim rounded-3xl p-6 md:p-8">
            <span className="logo-reveal rounded-3xl overflow-hidden" aria-hidden="true" />
            <div className="relative">
              {loading && <LoadingIndicator />}
              {error && !loading && (
                <p className="text-center text-orange-600 dark:text-orange-400 font-medium">{error}</p>
              )}
              {!loading && !error && groups.length === 0 && (
                <p className="text-center text-gray-600 dark:text-gray-300 font-medium">Δεν βρέθηκαν ομάδες εργασίας</p>
              )}
              {!loading && !error && groups.length > 0 && (
                selectedGroup ? (
                  <div className="max-w-2xl mx-auto">
                    <WorkingGroupCard group={selectedGroup} cool
                      onJoinClick={() => setJoinModalGroup(selectedGroup)}
                      manageHref={selectedGroup.Slug && manageable.has(selectedGroup.Slug) ? `/working-groups/${selectedGroup.Slug}/manage` : null}
                      viewerDocId={user?.documentId || null} />
                  </div>
                ) : (
                  <>
                    <div className="flex justify-end mb-4">
                      <ViewToggle view={viewMode} onViewChange={setViewMode} />
                    </div>
                    {viewMode === 'grid' ? groupsGridView : groupsListView}
                  </>
                )
              )}
            </div>
          </div>

          {proposeCta}
        </div>
        {joinModal}
        {proposeModal}
      </div>
    )
  }

  return (
    <div className="pt-20">
      <div className="max-w-5xl mx-auto px-4 pb-24">
        {loading && <LoadingIndicator />}

        {error && !loading && (
          <div className="bg-orange-50 dark:bg-gray-700 border border-orange-200 dark:border-gray-600 rounded-lg p-6 text-center">
            <p className="text-orange-600 dark:text-orange-400 font-medium">{error}</p>
          </div>
        )}

        {!loading && !error && groups.length === 0 && (
          <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-600 rounded-lg p-6 text-center">
            <p className="text-gray-600 dark:text-gray-400 font-medium">
              Δεν βρέθηκαν ομάδες εργασίας
            </p>
          </div>
        )}

        {/* Groups Grid/List */}
        {!loading && !error && groups.length > 0 && (
          <>
            <div className="flex justify-end mb-4">
              <ViewToggle view={viewMode} onViewChange={setViewMode} />
            </div>

            {viewMode === 'grid' ? groupsGridView : groupsListView}
          </>
        )}

        {proposeCta}
      </div>

      {joinModal}
      {proposeModal}
    </div>
  )
}

// ── Working Group Card ──

function WorkingGroupCard({
  group,
  onJoinClick,
  cool,
  manageHref,
  viewerDocId,
}: {
  group: WorkingGroup
  onJoinClick: () => void
  cool?: boolean
  /** Σύνδεσμος διαχείρισης — ΜΟΝΟ για τον συντονιστή της ομάδας και το it@ */
  manageHref?: string | null
  /** Ποιος κοιτάζει — για να μην ζητά συμμετοχή σε ομάδα που είναι ήδη μέλος */
  viewerDocId?: string | null
}) {
  const [expanded, setExpanded] = useState(false)
  const groupImageUrl = getImageUrl(group.Image)
  const coordinator = group.Coordinator
  const members = visibleMembers(group.Members)
  /* Μέλος της ομάδας (ή ο συντονιστής της) δεν κάνει αίτημα στον εαυτό του:
     ως τις 2/12/2026 το κουμπί φαινόταν σε όλους και απλώς έστελνε email —
     τώρα θα έγραφε και εκκρεμές αίτημα από κάποιον που είναι ήδη μέσα. */
  const alreadyIn = !!viewerDocId && (
    coordinator?.documentId === viewerDocId
    || (group.Members || []).some(m => m?.documentId === viewerDocId)
  )
  const coordinatorImageUrl = coordinator ? getImageUrl(coordinator.Image) : null
  const isNew = isNewGroup(group.createdAt)
  const VISIBLE_LIMIT = 5
  const showToggle = members.length > VISIBLE_LIMIT
  const displayedMembers = expanded ? members : members.slice(0, VISIBLE_LIMIT)

  return (
    <div className={`${cool
      ? 'menu-glass rounded-3xl shadow-sm hover:shadow-lg transition-all duration-200 overflow-hidden flex flex-col border-l-4 border-transparent hover:border-coral dark:hover:border-coral-light'
      : 'bg-white dark:bg-gray-800 rounded-3xl shadow-sm hover:shadow-lg transition-all duration-200 overflow-hidden flex flex-col border-l-4 border-transparent hover:border-coral dark:hover:border-coral-light'}${isNew ? ' relative wg-new' : ''}`}>
      {isNew && <span className="wg-new-beam" aria-hidden="true" />}
      {/* Group Image */}
      {groupImageUrl && (
        <div className="aspect-video relative overflow-hidden">
          <Image
            src={groupImageUrl}
            alt={group.ImageAltText || group.Name}
            fill
            className="object-cover"
            sizes="(max-width: 768px) 100vw, 50vw"
          />
          {isNew && (
            <span className="absolute top-3 right-3 z-10 bg-charcoal text-white ring-2 ring-coral px-3 py-1 rounded-full text-xs font-bold shadow-md whitespace-nowrap">
              Νέα ομάδα!
            </span>
          )}
        </div>
      )}

      {/* Card Body */}
      <div className="p-5 flex flex-col flex-1">
        {/* Title + Action buttons */}
        <div className="flex items-start justify-between gap-3 mb-2">
          <h3 className="text-lg font-bold text-charcoal dark:text-gray-100 leading-snug">
            <LocalizedText text={group.Name} engText={group.EngName} />
          </h3>
          <div className="flex gap-2 flex-shrink-0">
            {isNew && !groupImageUrl && (
              <span className="bg-charcoal text-white ring-2 ring-coral px-3 py-1 rounded-full text-xs font-bold whitespace-nowrap">
                Νέα ομάδα!
              </span>
            )}
            {group.MaterialUrl && (
              <a
                href={group.MaterialUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="bg-coral/10 dark:bg-coral/20 text-charcoal dark:text-gray-100 border border-charcoal dark:border-gray-400 px-3 py-1 rounded-full text-xs font-medium whitespace-nowrap transition-colors hover:bg-coral/20 dark:hover:bg-coral/30 flex items-center gap-1.5"
              >
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z" />
                </svg>
                Υλικό
              </a>
            )}
            {coordinator?.Email && !alreadyIn && (
              <button
                onClick={onJoinClick}
                className="bg-charcoal dark:bg-gray-600 text-white px-3 py-1 rounded-full text-xs font-medium whitespace-nowrap transition-colors hover:bg-charcoal/90 dark:hover:bg-gray-500"
              >
                Αίτημα Συμμετοχής
              </button>
            )}
            {manageHref && (
              <a
                href={manageHref}
                className="bg-coral text-charcoal px-3 py-1 rounded-full text-xs font-bold whitespace-nowrap transition-colors hover:bg-coral/90"
              >
                Διαχείριση
              </a>
            )}
          </div>
        </div>

        {/* Description */}
        <p className="text-sm text-gray-600 dark:text-gray-300 leading-relaxed mb-4">
          <LocalizedText text={group.Description} engText={group.EngDescription} />
        </p>

        {/* Coordinator */}
        {coordinator && !coordinator.HideProfile && (
          <div className="mb-3">
            <span className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide">
              Συντονίστρια/Συντονιστής
            </span>
            <div className="flex items-center gap-2 mt-1">
              {coordinatorImageUrl ? (
                <Image
                  src={coordinatorImageUrl}
                  alt={coordinator.ProfileImageAltText || coordinator.Name}
                  width={32}
                  height={32}
                  className="w-8 h-8 rounded-full object-cover border border-gray-300 dark:border-gray-500"
                />
              ) : (
                <div className="w-8 h-8 rounded-full bg-coral/20 dark:bg-coral/30 flex items-center justify-center text-coral dark:text-coral-light text-xs font-bold">
                  {coordinator.Name.charAt(0)}
                </div>
              )}
              <Link
                href={`/members/${coordinator.Slug}`}
                className="text-sm font-medium text-charcoal dark:text-gray-200 hover:text-coral dark:hover:text-coral-light transition-colors"
              >
                {coordinator.Name}
              </Link>
            </div>
          </div>
        )}

        {/* Members */}
        {members.length > 0 && (
          <div className="mt-auto pt-3 border-t border-gray-200 dark:border-gray-600">
            <span className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide">
              Μέλη ({members.length})
            </span>
            <div className="flex flex-wrap gap-1 mt-2">
              {displayedMembers.map((member, idx) => (
                <span key={member.id}>
                  <Link
                    href={`/members/${member.Slug}`}
                    className="text-xs text-charcoal dark:text-gray-300 hover:text-coral dark:hover:text-coral-light transition-colors"
                  >
                    {member.Name}
                  </Link>
                  {idx < displayedMembers.length - 1 && (
                    <span className="text-gray-400 dark:text-gray-500">, </span>
                  )}
                </span>
              ))}
              {showToggle && !expanded && (
                <button
                  onClick={() => setExpanded(true)}
                  className="text-xs text-coral dark:text-coral-light hover:underline ml-1"
                >
                  ...και {members.length - VISIBLE_LIMIT} ακόμη
                </button>
              )}
              {showToggle && expanded && (
                <button
                  onClick={() => setExpanded(false)}
                  className="text-xs text-coral dark:text-coral-light hover:underline ml-1"
                >
                  Λιγότερα
                </button>
              )}
            </div>
          </div>
        )}

        {/* Operations */}
        {(group.Admin || group.Comms || group.IT) && (
          <div className="pt-3 border-t border-gray-200 dark:border-gray-600 mt-3">
            <span className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide">
              Διοικητική Υποστήριξη
            </span>
            <div className="flex flex-wrap gap-x-4 gap-y-1 mt-2">
              {group.Admin && !group.Admin.HideProfile && (
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] font-medium text-gray-400 dark:text-gray-500 uppercase">Admin</span>
                  <Link
                    href={`/members/${group.Admin.Slug}`}
                    className="text-xs text-charcoal dark:text-gray-300 hover:text-coral dark:hover:text-coral-light transition-colors"
                  >
                    {group.Admin.Name}
                  </Link>
                </div>
              )}
              {group.Comms && !group.Comms.HideProfile && (
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] font-medium text-gray-400 dark:text-gray-500 uppercase">Comms</span>
                  <Link
                    href={`/members/${group.Comms.Slug}`}
                    className="text-xs text-charcoal dark:text-gray-300 hover:text-coral dark:hover:text-coral-light transition-colors"
                  >
                    {group.Comms.Name}
                  </Link>
                </div>
              )}
              {group.IT && !group.IT.HideProfile && (
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] font-medium text-gray-400 dark:text-gray-500 uppercase">IT</span>
                  <Link
                    href={`/members/${group.IT.Slug}`}
                    className="text-xs text-charcoal dark:text-gray-300 hover:text-coral dark:hover:text-coral-light transition-colors"
                  >
                    {group.IT.Name}
                  </Link>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

// ── Join Group Modal ──

function JoinGroupModal({
  group,
  userName,
  userEmail,
  userSlug,
  onClose,
}: {
  group: WorkingGroup
  userName: string
  userEmail: string
  userSlug?: string
  onClose: () => void
}) {
  const coordinatorName = group.Coordinator?.Name || ''
  const coordinatorEmail = group.Coordinator?.Email || ''
  const profileUrl = userSlug
    ? `https://cultureforchange.net/members/${userSlug}`
    : ''

  const defaultBody = `Αγαπητέ/ή ${coordinatorName},\n\nΟνομάζομαι ${userName} και θα ήθελα να εκδηλώσω το ενδιαφέρον μου για συμμετοχή στην Ομάδα Εργασίας «${group.Name}».\n\nΜπορείς να δεις το προφίλ μου εδώ: ${profileUrl}\n\nΜε εκτίμηση,\n${userName}`

  const [messageBody, setMessageBody] = useState(defaultBody)
  const [sending, setSending] = useState(false)
  const [result, setResult] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  // Close on Escape
  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', handleEscape)
    return () => document.removeEventListener('keydown', handleEscape)
  }, [onClose])

  // Prevent body scroll
  useEffect(() => {
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = 'unset' }
  }, [])

  const handleSend = async () => {
    setSending(true)
    setResult(null)

    try {
      const res = await fetch('/api/working-groups/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          coordinatorEmail,
          groupName: group.Name,
          // Η ομάδα ταυτοποιείται από το slug: το αίτημα γράφεται πλέον ως
          // εγγραφή, ώστε να μην ζει μόνο στο inbox του συντονιστή.
          groupSlug: group.Slug,
          messageBody,
          userName,
          userEmail,
          userProfileUrl: profileUrl,
        }),
      })

      const data = await res.json()

      if (res.ok) {
        /* Το γράμμα έφυγε. Αν ΔΕΝ γράφτηκε και η εγγραφή, το αίτημα δεν θα
           φαίνεται στη σελίδα της ομάδας — σιωπή εδώ θα το έκρυβε. */
        setResult({
          type: 'success',
          text: data?.recorded === false
            ? 'Το αίτημά σου στάλθηκε στον/στη συντονιστή/τρια, αλλά δεν καταγράφηκε στη σελίδα της ομάδας — ενημέρωσε το it@cultureforchange.net.'
            : 'Το αίτημά σου στάλθηκε επιτυχώς!',
        })
      } else {
        setResult({ type: 'error', text: data.error || 'Αποτυχία αποστολής' })
      }
    } catch {
      setResult({ type: 'error', text: 'Σφάλμα δικτύου. Δοκίμασε ξανά.' })
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="join-modal-title">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/50 dark:bg-black/70 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Modal */}
      <div className="relative menu-glass rounded-3xl max-w-lg w-full p-8 max-h-[90vh] overflow-y-auto">
        {/* Close button */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 transition-colors"
          aria-label="Κλείσιμο"
        >
          <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>

        {/* Title */}
        <h3 id="join-modal-title" className="text-xl font-bold text-charcoal dark:text-gray-100 mb-1">
          Αίτημα Συμμετοχής
        </h3>
        <p className="text-sm text-gray-500 dark:text-gray-400 mb-6">
          Ομάδα Εργασίας: <span className="font-medium text-charcoal dark:text-gray-200">{group.Name}</span>
        </p>

        {/* Email preview fields */}
        <div className="space-y-3 mb-4 text-sm">
          <div className="flex gap-2">
            <span className="font-medium text-gray-500 dark:text-gray-400 min-w-[60px]">Προς:</span>
            <span className="text-charcoal dark:text-gray-200">{coordinatorName} &lt;{coordinatorEmail}&gt;</span>
          </div>
          <div className="flex gap-2">
            <span className="font-medium text-gray-500 dark:text-gray-400 min-w-[60px]">CC:</span>
            <span className="text-charcoal dark:text-gray-200 break-all">hello@cultureforchange.net, {userEmail}</span>
          </div>
          <div className="flex gap-2">
            <span className="font-medium text-gray-500 dark:text-gray-400 min-w-[60px]">Από:</span>
            <span className="text-charcoal dark:text-gray-200">{userName} (μέσω Culture for Change)</span>
          </div>
        </div>

        {/* Editable body */}
        <label htmlFor="join-message" className="block text-sm font-medium text-charcoal dark:text-gray-200 mb-2">
          Μήνυμα
        </label>
        <textarea
          id="join-message"
          value={messageBody}
          onChange={(e) => setMessageBody(e.target.value)}
          rows={8}
          disabled={sending || result?.type === 'success'}
          className="w-full px-4 py-3 border border-gray-300 dark:border-gray-600 rounded-xl focus:ring-2 focus:ring-coral focus:border-transparent dark:bg-gray-700 dark:text-gray-200 text-sm leading-relaxed resize-none disabled:opacity-60"
        />

        {/* Result message */}
        {result && (
          <div
            className={`mt-4 p-3 rounded-xl text-sm ${
              result.type === 'success'
                ? 'bg-green-50 dark:bg-green-900/20 text-green-800 dark:text-green-200 border border-green-200 dark:border-green-800'
                : 'bg-red-50 dark:bg-red-900/20 text-red-800 dark:text-red-200 border border-red-200 dark:border-red-800'
            }`}
          >
            {result.text}
          </div>
        )}

        {/* Actions */}
        <div className="flex gap-3 mt-6">
          <button
            onClick={onClose}
            className="flex-1 px-6 py-3 border-2 border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200 rounded-full font-medium hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors text-sm"
          >
            {result?.type === 'success' ? 'Κλείσιμο' : 'Ακύρωση'}
          </button>
          {result?.type !== 'success' && (
            <button
              onClick={handleSend}
              disabled={sending || !messageBody.trim()}
              className="flex-1 px-6 py-3 bg-coral hover:bg-coral/90 dark:bg-coral-light dark:hover:bg-coral-light/90 text-white rounded-full font-medium transition-colors text-sm disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {sending ? (
                <>
                  <svg className="animate-spin h-4 w-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                  Αποστολή...
                </>
              ) : (
                'Αποστολή'
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
