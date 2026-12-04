/** @jest-environment jsdom */

/**
 * PillTabs — το κοινό χειριστήριο καρτελών (προφίλ#τεύχη + OC).
 *
 * Φυλάει ό,τι χάνεται στο δεύτερο αντίγραφο: το `aria-selected` σε ΜΙΑ
 * καρτέλα, το `notranslate` στα ακρωνύμια και τις χρονιές, και το ότι το
 * ύφος το δίνει ο καλών (`itemCls`) — αν κάποιος «απλοποιήσει» το
 * component σε σταθερές κλάσεις, το OC χάνει το γυάλινο ύφος σιωπηλά.
 */

import '@testing-library/jest-dom'
// `fireEvent` και όχι `user-event`: δεν προστίθεται πακέτο για ένα κλικ.
import { render, screen, fireEvent } from '@testing-library/react'
import PillTabs, { pillCls } from '@/components/shared/PillTabs'
import { trackTabCls, trackTabClsSm } from '@/components/shared/controlTokens'

const ITEMS = [
  { id: 'all', label: 'Όλα' },
  { id: 'encc', label: 'ENCC', title: 'European Network of Cultural Centres', notranslate: true },
  { id: '2026', label: 2026, notranslate: true },
]

describe('PillTabs', () => {
  it('είναι tablist με ακουστή ετικέτα', () => {
    render(<PillTabs items={ITEMS} active="all" onChange={() => {}} label="Δίκτυο" />)
    expect(screen.getByRole('tablist', { name: 'Δίκτυο' })).toBeInTheDocument()
  })

  it('σημειώνει ΜΟΝΟ την ενεργή καρτέλα', () => {
    render(<PillTabs items={ITEMS} active="encc" onChange={() => {}} label="Δίκτυο" />)
    const selected = screen.getAllByRole('tab').filter(t => t.getAttribute('aria-selected') === 'true')
    expect(selected).toHaveLength(1)
    expect(selected[0]).toHaveAccessibleName('European Network of Cultural Centres')
  })

  it('επιστρέφει το id της καρτέλας που πατήθηκε, όχι τη θέση της', () => {
    const onChange = jest.fn()
    render(<PillTabs items={ITEMS} active="all" onChange={onChange} label="Δίκτυο" />)
    fireEvent.click(screen.getByRole('tab', { name: '2026' }))
    expect(onChange).toHaveBeenCalledWith('2026')
    expect(onChange).toHaveBeenCalledTimes(1)
  })

  it('βάζει notranslate στα ακρωνύμια και τις χρονιές, όχι στο «Όλα»', () => {
    render(<PillTabs items={ITEMS} active="all" onChange={() => {}} label="Δίκτυο" />)
    expect(screen.getByRole('tab', { name: 'Όλα' })).not.toHaveClass('notranslate')
    expect(screen.getByRole('tab', { name: '2026' })).toHaveClass('notranslate')
  })

  it('το πλήρες όνομα γίνεται και tooltip και ακουστό όνομα', () => {
    render(<PillTabs items={ITEMS} active="all" onChange={() => {}} label="Δίκτυο" />)
    const tab = screen.getByRole('tab', { name: 'European Network of Cultural Centres' })
    expect(tab).toHaveAttribute('title', 'European Network of Cultural Centres')
    expect(tab).toHaveTextContent('ENCC')
  })

  it('το ύφος το δίνει ο καλών — το itemCls παίρνει την κατάσταση', () => {
    const itemCls = jest.fn((selected: boolean) => (selected ? 'glass-control-on' : 'glass-control'))
    render(<PillTabs items={ITEMS} active="encc" onChange={() => {}} label="Δίκτυο" itemCls={itemCls} />)
    expect(itemCls.mock.calls.map(c => c[0])).toEqual([false, true, false])
    expect(screen.getByRole('tab', { name: 'European Network of Cultural Centres' })).toHaveClass('glass-control-on')
  })

  it('χωρίς itemCls κρατά τα γκρι χάπια του προφίλ', () => {
    render(<PillTabs items={ITEMS} active="all" onChange={() => {}} label="Δίκτυο" />)
    expect(screen.getByRole('tab', { name: 'Όλα' })).toHaveClass('bg-coral')
    expect(pillCls(true)).toContain('bg-coral')
    expect(pillCls(false)).not.toContain('bg-coral')
  })

  /**
   * Η ΑΥΛΑΚΑ. Δύο πράγματα σπάνε αθόρυβα εδώ και δεν τα πιάνει το μάτι σε
   * στιγμιότυπο: (α) αν η καρτέλα κρατήσει το `glass-control`, βγαίνει
   * γυαλί μέσα σε γυαλί — φαίνεται «κάπως βαρύ» και κανείς δεν ξέρει γιατί·
   * (β) η αυλάκα είναι ΔΙΑΤΑΞΗ, άρα δεν επιτρέπεται να αλλάξει το ακουστό
   * αποτέλεσμα: δύο ομάδες = δύο tablist, όπως και χωρίς αυλάκα.
   */
  describe('αυλάκα (track)', () => {
    it('βάζει την ομάδα σε δικό της γυάλινο πλαίσιο', () => {
      render(<PillTabs items={ITEMS} active="all" onChange={() => {}} label="Έτος" track />)
      expect(screen.getByRole('tablist', { name: 'Έτος' })).toHaveClass('glass-track')
    })

    it('η καρτέλα μέσα ΔΕΝ κρατά δικό της γυαλί', () => {
      render(<PillTabs items={ITEMS} active="encc" onChange={() => {}} label="Δίκτυο" track />)
      const on = screen.getByRole('tab', { name: 'European Network of Cultural Centres' })
      expect(on).toHaveClass('glass-track-item')
      expect(on).toHaveClass('glass-control-on')
      expect(on).not.toHaveClass('glass-control')
      expect(screen.getByRole('tab', { name: 'Όλα' })).not.toHaveClass('glass-control-on')
    })

    it('το itemCls του καλούντα εξακολουθεί να κερδίζει', () => {
      render(<PillTabs items={ITEMS} active="all" onChange={() => {}} label="Έτος" track
        itemCls={() => 'δικό-μου'} />)
      expect(screen.getByRole('tab', { name: 'Όλα' })).toHaveClass('δικό-μου')
      expect(screen.getByRole('tab', { name: 'Όλα' })).not.toHaveClass('glass-track-item')
    })

    /**
     * Δύο μεγέθη, ΜΙΑ αυλάκα. Αν κάποιος «ενοποιήσει» τα μεγέθη, η σειρά των
     * Εργασιών ξαναγίνεται ανομοιόμορφη — και κανένα τεστ δεν θα το έλεγε.
     */
    it('το πυκνό μέγεθος αλλάζει ΜΟΝΟ το ύψος της καρτέλας', () => {
      expect(trackTabCls(false)).toContain('min-h-9')
      expect(trackTabClsSm(false)).toContain('min-h-7')
      for (const cls of [trackTabCls, trackTabClsSm]) {
        expect(cls(false)).toContain('glass-track-item')
        expect(cls(true)).toContain('glass-control-on')
        expect(cls(false)).not.toContain('glass-control-on')
      }
    })

    it('η αυλάκα δεν αλλάζει τίποτα από όσα ακούγονται', () => {
      const onChange = jest.fn()
      render(<PillTabs items={ITEMS} active="all" onChange={onChange} label="Έτος" track />)
      expect(screen.getAllByRole('tab')).toHaveLength(3)
      expect(screen.getByRole('tab', { name: '2026' })).toHaveClass('notranslate')
      fireEvent.click(screen.getByRole('tab', { name: '2026' }))
      expect(onChange).toHaveBeenCalledWith('2026')
    })
  })
})
