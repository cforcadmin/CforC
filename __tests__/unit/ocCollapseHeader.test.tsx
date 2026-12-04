/** @jest-environment jsdom */

/**
 * OcCollapseHeader — η κεφαλίδα που ανοιγοκλείνει ενότητα του OC.
 *
 * Τα δύο που σπάνε σιωπηλά: (α) πατήσιμος είναι ΟΛΟΣ ο τίτλος, όχι το
 * βελάκι — ένας στόχος 12px δίπλα σε τίτλο που μοιάζει πατήσιμος φαίνεται
 * χαλασμένη ενότητα· (β) ο μετρητής `0` ΠΡΕΠΕΙ να φαίνεται. Ένα
 * `{count && …}` αντί για `typeof count === 'number'` εξαφανίζει το «(0)»
 * — που είναι ακριβώς η πληροφορία «μην την ανοίξεις, είναι άδεια».
 */

import '@testing-library/jest-dom'
import { render, screen, fireEvent } from '@testing-library/react'
import OcCollapseHeader from '@/components/oc/OcCollapseHeader'

describe('OcCollapseHeader', () => {
  it('λέει την κατάσταση με aria-expanded', () => {
    const { rerender } = render(
      <OcCollapseHeader open={false} onToggle={() => {}} title="Τεύχη άλλων δικτύων" />,
    )
    expect(screen.getByRole('button')).toHaveAttribute('aria-expanded', 'false')
    rerender(<OcCollapseHeader open onToggle={() => {}} title="Τεύχη άλλων δικτύων" />)
    expect(screen.getByRole('button')).toHaveAttribute('aria-expanded', 'true')
  })

  it('πατιέται ο ΤΙΤΛΟΣ, όχι μόνο το βελάκι', () => {
    const onToggle = jest.fn()
    render(<OcCollapseHeader open={false} onToggle={onToggle} title="Έγκριση/Απόρριψη Μελών" />)
    fireEvent.click(screen.getByText('Έγκριση/Απόρριψη Μελών'))
    expect(onToggle).toHaveBeenCalledTimes(1)
  })

  it('δείχνει τον μετρητή ΚΑΙ όταν είναι 0', () => {
    render(<OcCollapseHeader open={false} onToggle={() => {}} title="Αιτήσεις" count={0} />)
    expect(screen.getByText('(0)')).toBeInTheDocument()
  })

  it('χωρίς μετρητή δεν γράφει παρενθέσεις', () => {
    render(<OcCollapseHeader open={false} onToggle={() => {}} title="Αιτήσεις" />)
    expect(screen.getByRole('button').textContent).not.toMatch(/\(/)
  })

  it('η υπόδειξη φαίνεται κλειστό και κρύβεται ανοιχτό', () => {
    const { rerender } = render(
      <OcCollapseHeader open={false} onToggle={() => {}} title="Αιτήσεις" hint="3 σε εκκρεμότητα" />,
    )
    expect(screen.getByText('3 σε εκκρεμότητα')).toBeInTheDocument()
    rerender(<OcCollapseHeader open onToggle={() => {}} title="Αιτήσεις" hint="3 σε εκκρεμότητα" />)
    expect(screen.queryByText('3 σε εκκρεμότητα')).not.toBeInTheDocument()
  })

  it('το επίπεδο τίτλου ακολουθεί το level', () => {
    const { rerender } = render(
      <OcCollapseHeader open onToggle={() => {}} title="Ενότητα" />,
    )
    expect(screen.getByRole('heading', { level: 2, name: 'Ενότητα' })).toBeInTheDocument()
    rerender(<OcCollapseHeader open onToggle={() => {}} title="Ενότητα" level={3} />)
    expect(screen.getByRole('heading', { level: 3, name: 'Ενότητα' })).toBeInTheDocument()
  })

  it('το βελάκι δεν μπαίνει στο ακουστό όνομα', () => {
    render(<OcCollapseHeader open={false} onToggle={() => {}} title="Ενότητα" />)
    expect(screen.getByRole('button')).toHaveAccessibleName('Ενότητα')
  })
})
