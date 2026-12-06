import {
  buildMatchIndex,
  findByDomain,
  findBySubcategory,
  unmatchedValues,
  findComplementary,
  scorePair,
  countDomains,
  __testing,
  type MatchableMember,
} from '@/lib/memberMatch'

/**
 * ΤΙ ΕΛΕΓΧΕΤΑΙ ΕΔΩ — ΚΑΙ ΓΙΑΤΙ ΔΕΝ ΦΑΙΝΕΤΑΙ ΜΕ ΤΟ ΜΑΤΙ.
 *
 * Μια λίστα προτάσεων ΔΕΝ σπάει θορυβωδώς: δείχνει ονόματα. Αν η
 * βαθμολογία γυρίσει ανάποδα, η οθόνη θα προτείνει τον πιο όμοιο αντί τον
 * συμπληρωματικό και κανένα σφάλμα δεν θα εμφανιστεί πουθενά. Τα τεστ
 * κλειδώνουν τις τρεις αποφάσεις που μετρήθηκαν στα αληθινά δεδομένα:
 * διαφορετική τέχνη > ίδια τέχνη, η απόδειξη πριν την υπόθεση, και η
 * σπανιότητα πάνω από τη συχνότητα.
 */

const member = (id: number, FieldsOfWork: string, extra: Partial<MatchableMember> = {}): MatchableMember =>
  ({ id, Name: `Μέλος ${id}`, Slug: `melos-${id}`, FieldsOfWork, ...extra })

/* Αληθινές ετικέτες της ταξινομίας — αλλιώς το τεστ ελέγχει φαντασία */
const ARCH = 'Αρχιτεκτονική & Χωρικές Πρακτικές'
const ARTS = 'Τέχνες & Πολιτισμός'
const CIVIC = 'Ενεργός Πολιτειότητα (Civic Engagement)'

describe('resolveValue — από τη δηλωμένη τιμή στην ταξινομία', () => {
  const { resolveValue } = __testing

  it('αναγνωρίζει υποκατηγορία', () => {
    expect(resolveValue('Placemaking')).toEqual({ cat: ARCH, subs: ['Placemaking'] })
  })

  it('αναγνωρίζει σκέτη κατηγορία — τομέας χωρίς τέχνη', () => {
    expect(resolveValue(ARTS)).toEqual({ cat: ARTS, subs: [] })
  })

  /**
   * Η ΔΙΟΡΘΩΣΗ ΠΟΥ ΕΣΩΣΕ 19 ΤΙΜΕΣ. Στα ζωντανά δεδομένα 35 από 76 τιμές
   * δεν ταίριαζαν με ετικέτα: ήταν ΜΕΡΗ σύνθετων ετικετών. Χωρίς αυτό,
   * ένα μέλος που δήλωσε «Θέατρο» ήταν αόρατο στο ταίριασμα.
   */
  it('αναγνωρίζει ΜΕΡΟΣ σύνθετης ετικέτας: «Θέατρο» → «Θέατρο / Χορός / Performing Arts»', () => {
    const r = __testing.resolveValue('Θέατρο')
    expect(r?.subs).toContain('Θέατρο / Χορός / Performing Arts')
  })

  it('αναγνωρίζει και σύνθετη τιμή γραμμένη αλλιώς: «Θέατρο / Performing Arts»', () => {
    expect(__testing.resolveValue('Θέατρο / Performing Arts')?.subs)
      .toContain('Θέατρο / Χορός / Performing Arts')
  })

  it('ο ρόλος «Διοίκηση CforC» ΔΕΝ είναι πεδίο πρακτικής', () => {
    expect(resolveValue('Διοίκηση CforC')).toBeNull()
  })

  it('άγνωστο ελεύθερο κείμενο δεν γίνεται τομέας', () => {
    expect(resolveValue('κάτι που δεν υπάρχει')).toBeNull()
  })
})

describe('findComplementary', () => {
  it('ΔΙΑΦΟΡΕΤΙΚΗ τέχνη στον ίδιο τομέα προηγείται της ΙΔΙΑΣ', () => {
    const me = member(1, 'Placemaking')
    const different = member(2, 'Αρχαιολογία')     // ίδιος τομέας, άλλη τέχνη
    const same = member(3, 'Placemaking')          // ίδιος τομέας, ίδια τέχνη
    const index = buildMatchIndex([me, different, same])
    const [first, second] = findComplementary(index, me)
    expect(first.member.id).toBe(2)
    expect(second.member.id).toBe(3)
    expect(first.score).toBeGreaterThan(second.score)
  })

  /** Η υπόθεση ΔΕΝ επιτρέπεται να προηγείται της απόδειξης */
  it('αποδεδειγμένα διαφορετική τέχνη προηγείται της σκέτης κατηγορίας', () => {
    const me = member(1, 'Placemaking')
    const proven = member(2, 'Αρχαιολογία')
    const bare = member(3, ARCH)                   // δήλωσε τομέα, καμία τέχνη
    const index = buildMatchIndex([me, proven, bare])
    const ranked = findComplementary(index, me)
    expect(ranked[0].member.id).toBe(2)
    expect(ranked[0].reasons[0].proven).toBe(true)
    expect(ranked[1].reasons[0].proven).toBe(false)
  })

  it('ο λόγος λέει ΤΙ έχει ο καθένας που δεν έχει ο άλλος', () => {
    const me = member(1, 'Placemaking, Χαρτογράφηση')
    const other = member(2, 'Αρχαιολογία, Χαρτογράφηση')
    const index = buildMatchIndex([me, other])
    const [match] = findComplementary(index, me)
    const reason = match.reasons[0]
    expect(reason.domain).toBe(ARCH)
    expect(reason.mine).toEqual(['Placemaking'])
    expect(reason.theirs).toEqual(['Αρχαιολογία'])
    expect(reason.shared).toEqual(['Χαρτογράφηση'])
  })

  /**
   * ΤΟ ΣΥΧΝΟ ΠΕΔΙΟ ΔΕΝ ΕΙΝΑΙ ΣΗΜΑ. Στα ζωντανά δεδομένα «Παραγωγή &
   * Οργάνωση» το έχουν 30 άτομα: κοινό σπάνιο πεδίο αξίζει περισσότερο
   * από κοινό πεδίο που έχουν όλοι.
   */
  it('ο κοινός ΣΠΑΝΙΟΣ τομέας βαραίνει πιο πολύ από τον κοινό ΣΥΧΝΟ', () => {
    const crowd = Array.from({ length: 12 }, (_, i) => member(100 + i, `Εικαστικά / Visual Arts`))
    const me = member(1, 'Εικαστικά / Visual Arts, Placemaking')
    const rareShare = member(2, 'Αρχαιολογία')               // μοιράζεται τον ΣΠΑΝΙΟ τομέα
    const commonShare = member(3, 'Μουσική / Ήχος')          // μοιράζεται τον ΠΟΛΥΣΥΧΝΑΣΤΟ
    const index = buildMatchIndex([me, rareShare, commonShare, ...crowd])
    const ranked = findComplementary(index, me)
    expect(ranked[0].member.id).toBe(2)
  })

  it('δεν προτείνει ποτέ τον εαυτό του', () => {
    const me = member(1, 'Placemaking')
    const index = buildMatchIndex([me, member(2, 'Αρχαιολογία')])
    expect(findComplementary(index, me).map(m => m.member.id)).not.toContain(1)
  })

  /** Κρυμμένο προφίλ δεν φαίνεται στο site — δεν φαίνεται ούτε εδώ */
  it('ΠΟΤΕ δεν προτείνει μέλος με HideProfile', () => {
    const me = member(1, 'Placemaking')
    const hidden = member(2, 'Αρχαιολογία', { HideProfile: true })
    const index = buildMatchIndex([me, hidden])
    expect(findComplementary(index, me)).toHaveLength(0)
  })

  it('δεν προτείνει μέλος χωρίς κανέναν κοινό τομέα', () => {
    const me = member(1, 'Placemaking')
    const unrelated = member(2, 'Ψυχική Υγεία')
    const index = buildMatchIndex([me, unrelated])
    expect(findComplementary(index, me)).toHaveLength(0)
  })

  it('μέλος χωρίς πεδία δεν παίρνει προτάσεις, και δεν σκάει', () => {
    const me = member(1, '')
    const index = buildMatchIndex([me, member(2, 'Placemaking')])
    expect(findComplementary(index, me)).toEqual([])
  })

  it('σέβεται το όριο και γυρίζει ταξινομημένα', () => {
    const me = member(1, 'Placemaking')
    const others = ['Αρχαιολογία', 'Αρχιτεκτονική', 'Χαρτογράφηση', 'Αστικό Περιβάλλον']
      .map((f, i) => member(10 + i, f))
    const index = buildMatchIndex([me, ...others])
    const ranked = findComplementary(index, me, 2)
    expect(ranked).toHaveLength(2)
    expect(ranked[0].score).toBeGreaterThanOrEqual(ranked[1].score)
  })

  it('ΔΥΟ κοινοί τομείς βαραίνουν πιο πολύ από έναν', () => {
    const me = member(1, 'Placemaking, Κοινοτική Τέχνη / Community Arts')
    const two = member(2, 'Αρχαιολογία, Συμμετοχικές Πρακτικές')
    const one = member(3, 'Αρχαιολογία')
    const index = buildMatchIndex([me, two, one])
    const ranked = findComplementary(index, me)
    expect(ranked[0].member.id).toBe(2)
    expect(ranked[0].reasons.map(r => r.domain).sort()).toEqual([ARCH, CIVIC].sort())
  })
})

describe('λέξεις-κλειδιά βιογραφικού (μηνιαίο πέρασμα AI)', () => {
  /**
   * ΤΟ ΝΕΟ ΠΕΔΙΟ ΔΕΝ ΕΠΙΤΡΕΠΕΤΑΙ ΝΑ ΑΛΛΑΞΕΙ ΤΟ ΠΑΡΕΛΘΟΝ. Όσο το πέρασμα
   * δεν έχει τρέξει, όλα τα `MatchKeywords` είναι κενά — και η κατάταξη
   * οφείλει να είναι ΙΔΙΑ με πριν υπάρξει το πεδίο.
   */
  it('κενό πεδίο δεν αλλάζει τίποτα', () => {
    const me = member(1, 'Placemaking')
    const other = member(2, 'Αρχαιολογία')
    const plain = buildMatchIndex([me, other])
    const withEmpty = buildMatchIndex([
      { ...me, MatchKeywords: '' }, { ...other, MatchKeywords: null },
    ])
    expect(scorePair(withEmpty, { ...me, MatchKeywords: '' }, { ...other, MatchKeywords: null }).score)
      .toBeCloseTo(scorePair(plain, me, other).score, 10)
  })

  it('κοινή λέξη-κλειδί ανεβάζει μέλος πάνω από ισόβαθμο χωρίς καμία', () => {
    const me = member(1, 'Placemaking', { MatchKeywords: 'αρχεία, νεολαία' })
    const withKw = member(2, 'Αρχαιολογία', { MatchKeywords: 'αρχεία' })
    const without = member(3, 'Αρχαιολογία', { MatchKeywords: 'ποδόσφαιρο' })
    const index = buildMatchIndex([me, withKw, without])
    const ranked = findComplementary(index, me)
    expect(ranked[0].member.id).toBe(2)
    expect(ranked[0].keywords).toEqual(['αρχεία'])
    expect(ranked[1].keywords).toEqual([])
  })

  it('οι λέξεις συγκρίνονται χωρίς να μετράει πεζό/κεφαλαίο', () => {
    const me = member(1, 'Placemaking', { MatchKeywords: 'Αρχεία' })
    const other = member(2, 'Αρχαιολογία', { MatchKeywords: 'αρχεία' })
    const index = buildMatchIndex([me, other])
    expect(findComplementary(index, me)[0].keywords).toEqual(['αρχεία'])
  })

  /** Μια λέξη δεν αρκεί για πρόταση: χωρίς κοινό τομέα, δεν υπάρχει πρόταση */
  it('κοινή λέξη ΧΩΡΙΣ κοινό τομέα δεν δημιουργεί πρόταση', () => {
    const me = member(1, 'Placemaking', { MatchKeywords: 'αρχεία' })
    const other = member(2, 'Ψυχική Υγεία', { MatchKeywords: 'αρχεία' })
    const index = buildMatchIndex([me, other])
    expect(findComplementary(index, me)).toHaveLength(0)
  })
})

describe('countDomains — για το κενό μήνυμα', () => {
  it('μετρά τους τομείς που αναγνωρίζει η ταξινομία', () => {
    expect(countDomains(member(1, 'Placemaking, Αρχαιολογία'))).toBe(1)
    expect(countDomains(member(1, 'Placemaking, Μουσική / Ήχος'))).toBe(2)
    expect(countDomains(member(1, ''))).toBe(0)
    expect(countDomains(member(1, 'Διοίκηση CforC'))).toBe(0)
  })
})

describe('findByDomain — τρεις προτάσεις για ΚΑΘΕ πεδίο', () => {
  /* Αναζητών με ΤΡΕΙΣ τομείς. Ο ARCH είναι ο σπανιότερος (ένας άλλος τον
     δηλώνει), ο ARTS ο συχνότερος. */
  const me = member(1, `${ARCH} / Placemaking, ${ARTS} / Φωτογραφία, ${CIVIC} / Συνηγορία`)
  const pool = [
    me,
    member(2, `${ARTS} / Εικαστικά / Visual Arts`),
    member(3, `${ARTS} / Θέατρο / Χορός / Performing Arts`),
    member(4, `${ARTS} / Ψηφιακός Πολιτισμός`),
    member(5, `${ARTS} / Λογοτεχνία / Βιβλίο / Εκδόσεις / Ποίηση / Συγγραφή`),
    member(6, `${ARCH} / Αρχιτεκτονική`),
    member(7, `${CIVIC} / Εθελοντισμός`),  // «Ακτιβισμός» ΔΕΝ υπάρχει στην ταξινομία — η ετικέτα είναι «Activism»
  ]
  const index = buildMatchIndex(pool)

  it('δεν πνίγεται η λίστα από τον ΕΝΑΝ τομέα — κάθε πεδίο παίρνει δική του ομάδα', () => {
    const groups = findByDomain(index, me, 3)
    expect(groups.map(g => g.domain).sort()).toEqual([ARCH, ARTS, CIVIC].sort())
  })

  it('το όριο ανά τομέα τηρείται — τέσσερις υποψήφιοι στον ARTS δίνουν τρεις', () => {
    const arts = findByDomain(index, me, 3).find(g => g.domain === ARTS)!
    expect(arts.matches).toHaveLength(3)
  })

  it('ο σπανιότερος τομέας μπαίνει ΠΡΩΤΟΣ — εκεί η πρόταση λέει περισσότερα', () => {
    const groups = findByDomain(index, me, 3)
    const rarity = groups.map(g => index.idfCat(g.domain))
    expect([...rarity].sort((a, b) => b - a)).toEqual(rarity)
  })

  it('ΚΑΝΕΝΑ μέλος δεν εμφανίζεται σε δύο ομάδες', () => {
    const both = member(8, `${ARCH} / Αστικός Σχεδιασμός, ${ARTS} / Γλυπτική`)
    const idx = buildMatchIndex([...pool, both])
    const ids = findByDomain(idx, me, 3).flatMap(g => g.matches.map(m => m.member.id))
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('ο λόγος της κάρτας ΑΝΗΚΕΙ στην ομάδα της, όχι στον συνολικά ισχυρότερο τομέα', () => {
    const both = member(9, `${ARCH} / Αστικός Σχεδιασμός, ${ARTS} / Γλυπτική`)
    const idx = buildMatchIndex([...pool, both])
    for (const g of findByDomain(idx, me, 3)) {
      for (const m of g.matches) expect(m.reasons[0].domain).toBe(g.domain)
    }
  })

  it('χωρίς δηλωμένα πεδία δεν γυρίζει ομάδες', () => {
    const empty = member(99, '')
    expect(findByDomain(buildMatchIndex([...pool, empty]), empty, 3)).toEqual([])
  })

  it('τομέας χωρίς κανέναν υποψήφιο ΔΕΝ γίνεται άδεια ομάδα', () => {
    const lonely = member(10, `${ARCH} / Placemaking, Τεχνολογία & Καινοτομία / Τεχνητή Νοημοσύνη`)
    const groups = findByDomain(buildMatchIndex([...pool, lonely]), lonely, 3)
    expect(groups.every(g => g.matches.length > 0)).toBe(true)
    expect(groups.map(g => g.domain)).not.toContain('Τεχνολογία & Καινοτομία')
  })
})

describe('η ποσόστωση μετράει ΠΕΔΙΑ, όχι τομείς', () => {
  /* Το αληθινό προφίλ που το αποκάλυψε (6/12/2026): πέντε δηλωμένα πεδία,
     τρία από αυτά κάτω από ΕΝΑΝ τομέα. Με σταθερό όριο ανά τομέα έπαιρνε
     τρεις προτάσεις εκεί που η δεξαμενή είχε 49 υποψήφιους. */
  const me = member(1, `${ARTS} / Φωτογραφία, ${ARTS} / Ψηφιακές Πλατφόρμες, ${ARTS} / Ψηφιακός Πολιτισμός, Υγεία / Ψυχική Υγεία`)
  const pool = [
    me,
    ...Array.from({ length: 10 }, (_, i) =>
      member(10 + i, `${ARTS} / ${['Εικαστικά / Visual Arts', 'Μουσική / Ήχος', 'Χειροτεχνία', 'Φωτογραφία', 'Νέες τεχνολογίες'][i % 5]}`)),
    member(90, 'Υγεία / Ευεξία'),
    member(91, 'Υγεία / Θεραπευτικές Πρακτικές'),
  ]
  const index = buildMatchIndex(pool)

  it('τρία πεδία σε έναν τομέα δίνουν εννιά προτάσεις, όχι τρεις', () => {
    const arts = findByDomain(index, me, 3).find(g => g.domain === ARTS)!
    expect(arts.matches).toHaveLength(9)
  })

  it('ένα πεδίο σε άλλον τομέα κρατά το όριο στις τρεις', () => {
    const health = findByDomain(index, me, 3).find(g => g.domain === 'Υγεία')!
    expect(health.matches.length).toBeLessThanOrEqual(3)
  })

  it('η ομάδα κουβαλάει ΤΑ ΔΙΚΑ ΜΟΥ πεδία, για να τα δείξει η οθόνη', () => {
    const arts = findByDomain(index, me, 3).find(g => g.domain === ARTS)!
    expect(arts.myFields).toHaveLength(3)
    expect(arts.myFields).toContain('Φωτογραφία')
  })

  it('η σειρά ΜΕΣΑ στον τομέα δεν είναι αλφαβητική — κρίνει η σπανιότητα όσων φέρνουν', () => {
    const arts = findByDomain(index, me, 3).find(g => g.domain === ARTS)!
    const names = arts.matches.map(m => m.member.Name || '')
    const alphabetical = [...names].sort((a, b) => a.localeCompare(b, 'el'))
    expect(names).not.toEqual(alphabetical)
  })
})

describe('unmatchedValues — τα πεδία που δεν μετράνε λέγονται', () => {
  it('πιάνει το ελεύθερο κείμενο και αφήνει ό,τι αναγνωρίζει η ταξινομία', () => {
    const me = member(1, `${ARTS} / Φωτογραφία, Σχεδιασμός Διαμεσικών Εμπειριών, Θέατρο`)
    expect(unmatchedValues(me)).toEqual(['Σχεδιασμός Διαμεσικών Εμπειριών'])
  })

  it('προφίλ χωρίς πεδία δεν παράγει ψεύτικη προειδοποίηση', () => {
    expect(unmatchedValues(member(2, ''))).toEqual([])
  })
})

describe('findBySubcategory — οι ομότεχνοι, μία γραμμή ανά πρακτική', () => {
  const me = member(1, `${ARTS} / Φωτογραφία, ${ARTS} / Χειροτεχνία`)
  const pool = [
    me,
    member(2, `${ARTS} / Φωτογραφία, ${ARTS} / Μουσική / Ήχος`),
    member(3, `${ARTS} / Φωτογραφία`),
    member(4, `${ARTS} / Χειροτεχνία`),
    member(5, `${ARTS} / Εικαστικά / Visual Arts`),
  ]
  const index = buildMatchIndex(pool)

  it('δείχνει ΜΟΝΟ όσους έχουν την ΙΔΙΑ ακριβώς πρακτική', () => {
    const row = findBySubcategory(index, me).find(r => r.sub === 'Φωτογραφία')!
    expect(row.matches.map(m => m.member.id).sort()).toEqual([2, 3])
  })

  it('μία γραμμή για κάθε δική μου πρακτική', () => {
    expect(findBySubcategory(index, me).map(r => r.sub).sort())
      .toEqual(['Φωτογραφία', 'Χειροτεχνία'].sort())
  })

  it('το exclude κρατά την οθόνη χωρίς διπλοεμφανίσεις', () => {
    const rows = findBySubcategory(index, me, 3, new Set([2, 3]))
    expect(rows.map(r => r.sub)).not.toContain('Φωτογραφία')
  })

  it('κανείς δεν εμφανίζεται σε δύο γραμμές', () => {
    const ids = findBySubcategory(index, me).flatMap(r => r.matches.map(m => m.member.id))
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('προηγείται όποιος φέρνει τα πιο ασυνήθιστα ΑΛΛΑ — όχι το αλφάβητο', () => {
    const row = findBySubcategory(index, me).find(r => r.sub === 'Φωτογραφία')!
    /* Το 2 έχει και «Μουσική / Ήχος», το 3 μόνο τη φωτογραφία */
    expect(row.matches[0].member.id).toBe(2)
  })

  it('πρακτική χωρίς ομότεχνο ΔΕΝ γίνεται άδεια γραμμή', () => {
    const lonely = member(9, `${ARTS} / Νέες τεχνολογίες`)
    const rows = findBySubcategory(buildMatchIndex([...pool, lonely]), lonely)
    expect(rows).toEqual([])
  })
})
