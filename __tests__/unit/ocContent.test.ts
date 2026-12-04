/**
 * ΤΟ ΛΕΞΙΛΟΓΙΟ ΤΩΝ ΤΕΣΣΑΡΩΝ ΕΙΔΩΝ ΠΕΡΙΕΧΟΜΕΝΟΥ.
 *
 * Τα ονόματα των πεδίων ΔΕΝ είναι δική μας επιλογή: το Strapi έχει `Title`
 * στα Νέα και `title` στα Έργα. Μια «τακτοποίηση» εδώ θα έσπαγε κάθε
 * υπάρχουσα εγγραφή — γι' αυτό υπάρχει τεστ που τα καρφώνει.
 */
import { CONTENT_TYPES, type ContentTypeKey, slugify, validateContent, articleHtmlFor, toStrapiFields, greekDate, pageChromeHtml, cardPreviewHtml, contentRecord, textBodyBlocks } from '@/lib/ocContent'

describe('slugify', () => {
  it('μεταγράφει ελληνικά, αφού πρώτα βγάλει τους τόνους', () => {
    expect(slugify('Τεύχος Οκτωβρίου')).toBe('teyhos-oktovrioy')
    expect(slugify('Το CforC στο Bridge Makers')).toBe('to-cforc-sto-bridge-makers')
  })
  it('δεν αφήνει ποτέ κενό slug', () => {
    expect(slugify('')).toBe('arthro')
    expect(slugify('!!!')).toBe('arthro')
  })
  it('δεν τελειώνει σε παύλα όταν κόβεται', () => {
    expect(slugify('α'.repeat(200))).not.toMatch(/-$/)
  })
})

describe('CONTENT_TYPES', () => {
  it('τα ονόματα πεδίων είναι ΑΚΡΙΒΩΣ του Strapi, με τα κεφαλαία τους', () => {
    expect(CONTENT_TYPES.news.titleField).toBe('Title')
    expect(CONTENT_TYPES.news.slugField).toBe('Slug')
    expect(CONTENT_TYPES.projects.titleField).toBe('title')
    expect(CONTENT_TYPES.projects.slugField).toBe('slug')
    expect(CONTENT_TYPES.entries.path).toBe('project-entries')
    expect(CONTENT_TYPES.openCalls.path).toBe('open-calls')
    expect(CONTENT_TYPES.openCalls.titleField).toBe('Title')
    /* Οι Προσκλήσεις ΔΕΝ έχουν διεύθυνση: δεν αποκτούν ποτέ σελίδα. */
    expect(CONTENT_TYPES.openCalls.slugField).toBeUndefined()
  })

  it('κάθε είδος ΜΕ ΣΕΛΙΔΑ ζητά περίληψη — αλλιώς αδειάζουν κάρτα, Google και αναζήτηση', () => {
    for (const key of ['news', 'projects', 'entries'] as const) {
      const ex = CONTENT_TYPES[key].fields.find(f => f.name === 'Excerpt')
      expect(ex?.required).toBe(true)
    }
  })

  /* Η πρόσκληση δεν έχει περίληψη ΚΑΙ σώμα: έχει μόνο σώμα, και η κάρτα
     δείχνει τις τρεις πρώτες γραμμές του. Δεύτερο πεδίο θα ζητούσε από τη
     media@ να γράψει το ίδιο πράγμα δύο φορές — και το Strapi δεν έχει καν
     πεδίο Excerpt εκεί. */
  it('η πρόσκληση δεν ζητά περίληψη: η περιγραφή ΕΙΝΑΙ η περίληψη', () => {
    const names = CONTENT_TYPES.openCalls.fields.map(f => f.name)
    expect(names).not.toContain('Excerpt')
    expect(CONTENT_TYPES.openCalls.fields.find(f => f.name === 'Description')?.required).toBe(true)
  })

  it('αγγλικά μόνο στα Νέα — αλλού δεν υπάρχει αγγλική προβολή', () => {
    expect(CONTENT_TYPES.news.englishField).toBe(true)
    expect(CONTENT_TYPES.projects.englishField).toBeUndefined()
    expect(CONTENT_TYPES.entries.englishField).toBeUndefined()
    /* Μετρημένο 4/12/2026 στις 115 πραγματικές προσκλήσεις: EngTitle και
       EngDescription είναι ΠΑΝΤΟΥ κενά. Πεδίο που δεν συμπληρώνει κανείς
       είναι θόρυβος στη φόρμα. */
    expect(CONTENT_TYPES.openCalls.englishField).toBeUndefined()
  })

  it('η λίστα δεν κατεβάζει ποτέ Html ή Blocks', () => {
    for (const key of ['news', 'projects', 'entries', 'openCalls'] as const) {
      expect(CONTENT_TYPES[key].listFields).not.toContain('Html')
      expect(CONTENT_TYPES[key].listFields).not.toContain('Blocks')
    }
  })
})

describe('validateContent', () => {
  const blocks: any = [{ type: 'text', html: '<p>x</p>' }]

  it('ονομάζει ΠΟΙΟ πεδίο λείπει, όχι σκέτο «σφάλμα»', () => {
    const v = validateContent('news', { Title: 'Τίτλος' }, blocks)
    expect(v.ok).toBe(false)
    expect(v.errors.join(' ')).toContain('Περίληψη')
    expect(v.errors.join(' ')).toContain('Ημερομηνία')
  })

  it('περνά όταν υπάρχουν όλα τα υποχρεωτικά', () => {
    const v = validateContent('news', {
      Title: 'Τίτλος', Date: '2026-11-14', Excerpt: 'Περίληψη', ImageAltText: 'alt',
      Visuals: { mediaId: 1410, src: 'https://x/y.jpg' },
    }, blocks)
    expect(v).toEqual({ ok: true, errors: [] })
  })

  /**
   * Η εικόνα ταξιδεύει ως { mediaId, src } — η οθόνη θέλει το src για να τη
   * δείξει, το Strapi μόνο το id. Έλεγχος «δεν είναι κενό» θα δεχόταν ένα
   * αντικείμενο χωρίς αρχείο και θα έσκαγε στην αποθήκευση.
   */
  it('η εικόνα μετριέται από το αρχείο της, όχι από το αντικείμενο', () => {
    const base = { Title: 'Τ', Date: '2026-11-14', Excerpt: 'Π', ImageAltText: 'alt' }
    expect(validateContent('news', { ...base, Visuals: { src: 'blob:…' } }, blocks).ok).toBe(false)
    expect(validateContent('news', { ...base, Visuals: { mediaId: 7 } }, blocks).ok).toBe(true)
  })

  it('άρθρο χωρίς περιεχόμενο δεν αποθηκεύεται', () => {
    const v = validateContent('projects', { title: 'Τ', Excerpt: 'Π' }, [])
    expect(v.errors).toContain('Το άρθρο δεν έχει περιεχόμενο')
  })
})

describe('articleHtmlFor', () => {
  const blocks: any = [{ type: 'text', html: '<p>Το κείμενο</p>' }]

  /**
   * Και οι τρεις σελίδες λεπτομέρειας τυπώνουν ΗΔΗ δικό τους <h1>. Μια κοραλί
   * ζώνη με τον τίτλο θα τον έδειχνε δεύτερη φορά στην ίδια οθόνη.
   */
  it('ΠΡΟΕΠΙΛΟΓΗ: δεν ξαναγράφει τον τίτλο — τον έχει ήδη η σελίδα', () => {
    const html = articleHtmlFor({ title: 'Ο Τίτλος', blocks })
    expect(html).not.toContain('Ο Τίτλος')
    expect(html).toContain('Το κείμενο')
  })

  it('με ρητή επιλογή, η κοραλί ζώνη μπαίνει', () => {
    expect(articleHtmlFor({ title: 'Ο Τίτλος', blocks, headerStyle: 'coral' }))
      .toContain('Ο Τίτλος')
  })

  it('βγαίνει ντυμένο για σελίδα, ώστε να αλλάζει θέμα', () => {
    expect(articleHtmlFor({ title: 'Τ', blocks })).toContain('var(--cfc-')
  })
})

describe('toStrapiFields', () => {
  /** Το Strapi θέλει πίνακα όπου το πεδίο δέχεται πολλά, σκέτο id αλλού */
  it('η εικόνα γίνεται αναγνωριστικό — πίνακας ή σκέτο, ανά πεδίο', () => {
    expect(toStrapiFields('news', { Visuals: { mediaId: 1410, src: 'x' } }).Visuals).toEqual([1410])
    expect(toStrapiFields('projects', { cover_image: { mediaId: 22, src: 'x' } }).cover_image).toBe(22)
  })

  it('εικόνα χωρίς αρχείο δεν στέλνεται καθόλου', () => {
    expect('Visuals' in toStrapiFields('news', { Visuals: { src: 'blob:…' } })).toBe(false)
  })

  it('οι αριθμοί φεύγουν ως αριθμοί και τα κενά ως null', () => {
    expect(toStrapiFields('projects', { sort_order: '3' }).sort_order).toBe(3)
    expect(toStrapiFields('projects', { sort_order: '' }).sort_order).toBeNull()
    expect(toStrapiFields('projects', { category: '   ' }).category).toBeNull()
  })

  it('αγνοεί ό,τι δεν ανήκει στο είδος — καμία έκπληξη στο Strapi', () => {
    expect(toStrapiFields('projects', { title: 'Τ', Html: '<p>x</p>', ζιζάνιο: 1 }))
      .toEqual({ title: 'Τ' })
  })
})

describe('greekDate', () => {
  /**
   * ΤΟ ΠΕΡΙΣΤΑΤΙΚΟ (20/10/2026): γράφτηκε 14/11 και η προεπισκόπηση έδειχνε
   * «13 Νοεμβρίου». Το new Date('2026-11-14') είναι μεσάνυχτα UTC· σε μηχάνημα
   * πίσω από το UTC — το Mac είναι στο −03:00 — η τοπική μέρα είναι η
   * προηγούμενη. Ημερομηνία χωρίς ώρα δεν έχει ζώνη και δεν πρέπει να αποκτήσει.
   */
  it('κρατά τη μέρα που γράφτηκε, ό,τι ζώνη κι αν έχει το μηχάνημα', () => {
    expect(greekDate('2026-11-14')).toBe('14 Νοεμβρίου 2026')
    expect(greekDate('2026-01-01')).toBe('1 Ιανουαρίου 2026')
    expect(greekDate('2026-12-31')).toBe('31 Δεκεμβρίου 2026')
  })
  it('δέχεται και στιγμή, κρατώντας το ημερολογιακό της μέρος', () => {
    expect(greekDate('2026-05-09T21:30:00.000Z')).toBe('9 Μαΐου 2026')
  })
  it('δεν βγάζει τίποτα από σκουπίδια', () => {
    expect(greekDate('')).toBe('')
    expect(greekDate('αύριο')).toBe('')
  })
})

describe('pageChromeHtml', () => {
  it('δείχνει τίτλο, ημερομηνία, κατηγορία και ετικέτες — την κορυφή της σελίδας', () => {
    const html = pageChromeHtml('news', {
      Title: 'Ο τίτλος', Date: '2026-11-14', Category: 'Δράσεις', Tags: 'δικτύωση, Αθήνα',
    })
    expect(html).toContain('Ο τίτλος')
    expect(html).toContain('14 Νοεμβρίου 2026')
    expect(html).toContain('Δράσεις')
    expect(html).toContain('δικτύωση')
    expect(html).toContain('Αθήνα')
  })

  /**
   * Πλακίδιο με ΕΠΩΝΥΜΟ (ανοιχτό) φόντο κρατά σκούρα γράμματα πάντα. Με
   * var(--cfc-ink) γινόταν ανοιχτό σε ανοιχτό στο σκοτεινό θέμα — αόρατο.
   */
  it('το πλακίδιο κατηγορίας δεν εξαφανίζεται στο σκοτεινό θέμα', () => {
    const html = pageChromeHtml('news', { Title: 'Τ', Category: 'Δράσεις' })
    expect(html).toContain('background-color:#FFE7DF;color:#2D2D2D')
  })

  it('ξεφεύγει ό,τι γράφει ο συντάκτης', () => {
    expect(pageChromeHtml('news', { Title: '<script>alert(1)</script>' }))
      .not.toContain('<script>')
  })

  it('χωρίς τίτλο δεν βγάζει κενή κοραλί ζώνη χωρίς εξήγηση', () => {
    expect(pageChromeHtml('news', {})).toContain('χωρίς τίτλο')
  })
})

/**
 * Η ΣΥΜΦΩΝΙΑ ΜΕ ΤΟ STRAPI, ΔΙΑΒΑΣΜΕΝΗ ΑΠΟ ΤΟ ΙΔΙΟ ΤΟ ΣΧΗΜΑ.
 *
 * 20/10/2026: κάθε δημοσίευση Νέου γύριζε 400. Το `Description` είναι
 * `required: true` στο activity και ο συνθέτης δεν το έστελνε ποτέ — γράφει
 * `Html`. Ένα τεστ με καρφωμένη λίστα πεδίων δεν θα το έπιανε, γιατί θα
 * ήταν καρφωμένο από τον ίδιο που έκανε την παράλειψη. Αυτό διαβάζει το
 * schema.json και σπάει μόνο του όταν προστεθεί νέο υποχρεωτικό πεδίο.
 */
describe('contentRecord — συμφωνία με το σχήμα του Strapi', () => {
  const fs = require('fs') as typeof import('fs')
  const path = require('path') as typeof import('path')

  const SCHEMAS: Record<ContentTypeKey, string> = {
    news: 'activity',
    projects: 'project',
    entries: 'project-entry',
    openCalls: 'open-call',
  }

  const requiredOf = (api: string): string[] => {
    const file = path.join(process.cwd(),
      'StrapiDBforCforC/src/api', api, 'content-types', api, 'schema.json')
    const attrs = JSON.parse(fs.readFileSync(file, 'utf8')).attributes as Record<string, any>
    return Object.entries(attrs).filter(([, v]) => v?.required).map(([k]) => k)
  }

  /** Μια πλήρης εγγραφή, όπως θα την έστελνε ο συντάκτης */
  const draftFor = (key: ContentTypeKey): Record<string, any> => {
    const out: Record<string, any> = {}
    for (const f of CONTENT_TYPES[key].fields) {
      if (!f.required) continue
      out[f.name] = f.kind === 'media' ? { mediaId: 7, src: '/uploads/a.jpg' }
        : f.kind === 'date' ? '2026-11-14'
          : f.kind === 'select' ? (f.options?.[0]?.value ?? 'κείμενο')
            : 'κείμενο'
    }
    return out
  }

  const blocks = [{ type: 'text', html: '<p>Το σώμα του άρθρου.</p>' }] as any

  it.each(Object.keys(SCHEMAS) as ContentTypeKey[])(
    '%s: η νέα εγγραφή έχει ΚΑΘΕ υποχρεωτικό πεδίο του Strapi', key => {
      const record = contentRecord({ key, fields: draftFor(key), blocks, isNew: true })
      for (const name of requiredOf(SCHEMAS[key])) {
        expect(record[name]).toBeDefined()
        expect(record[name]).not.toBeNull()
      }
    })

  it('το υποχρεωτικό Description γεμίζει με το ΚΕΙΜΕΝΟ του άρθρου, όχι με γέμισμα', () => {
    const record = contentRecord({ key: 'news', fields: draftFor('news'), blocks, isNew: true })
    expect(record.Description).toEqual([
      { type: 'paragraph', children: [{ type: 'text', text: 'Το σώμα του άρθρου.' }] },
    ])
  })

  it('άρθρο μόνο με εικόνες δεν αφήνει το Description κενό', () => {
    const record = contentRecord({
      key: 'news', fields: { ...draftFor('news'), Excerpt: 'Η περίληψη' },
      blocks: [{ type: 'image', src: 'x.jpg', alt: '' }] as any, isNew: true,
    })
    expect(record.Description?.[0]?.children?.[0]?.text).toBe('Η περίληψη')
  })

  /** Το παλιό κείμενο ανήκει σε όποιον το έγραψε στο Strapi. */
  it('η ΕΝΗΜΕΡΩΣΗ δεν ακουμπά το παλιό πεδίο κειμένου', () => {
    const record = contentRecord({ key: 'news', fields: draftFor('news'), blocks, isNew: false })
    expect('Description' in record).toBe(false)
  })
})

describe('toStrapiFields — το άλμπουμ εικόνων', () => {
  it('κρατά ΟΛΕΣ τις εικόνες όταν η πρώτη δεν άλλαξε', () => {
    const out = toStrapiFields('news', { Visuals: { mediaId: 3, mediaIds: [3, 9, 12] } })
    expect(out.Visuals).toEqual([3, 9, 12])
  })
  it('αντικατάσταση της εικόνας αντικαθιστά το άλμπουμ', () => {
    const out = toStrapiFields('news', { Visuals: { mediaId: 55, mediaIds: [3, 9, 12] } })
    expect(out.Visuals).toEqual([55])
  })
  it('χωρίς άλμπουμ, μία εικόνα σε πίνακα', () => {
    expect(toStrapiFields('news', { Visuals: { mediaId: 3 } }).Visuals).toEqual([3])
  })
})

describe('pageChromeHtml — η εικόνα της σελίδας', () => {
  it('δείχνει την εικόνα κάρτας, που έλειπε εντελώς από την προεπισκόπηση', () => {
    const html = pageChromeHtml('news', {
      Title: 'Τ', ImageAltText: 'Μια περιγραφή',
      Visuals: { mediaId: 1, src: 'https://cdn.example/a.jpg' },
    })
    expect(html).toContain('https://cdn.example/a.jpg')
    expect(html).toContain('alt="Μια περιγραφή"')
  })
  it('τα Έργα λένε το πεδίο αλλιώς — και φαίνεται κι εκεί', () => {
    expect(pageChromeHtml('projects', { title: 'Τ', cover_image: { mediaId: 1, src: 'https://cdn.example/b.jpg' } }))
      .toContain('https://cdn.example/b.jpg')
  })
  it('χωρίς εικόνα δεν βγάζει σπασμένο <img>', () => {
    expect(pageChromeHtml('news', { Title: 'Τ' })).not.toContain('<img')
  })
})

describe('οι ελληνικοί τύποι των τριών ειδών', () => {
  it('η γενική δεν είναι η ονομαστική — «Δημοσίευση άρθρου», όχι «άρθρο»', () => {
    expect(CONTENT_TYPES.news.forms.genitive).toBe('άρθρου')
    expect(CONTENT_TYPES.projects.forms.genitive).toBe('έργου')
    expect(CONTENT_TYPES.entries.forms.genitive).toBe('καταχώρησης')
  })
  it('η καταχώρηση είναι θηλυκή — «Καμία», όχι «Κανένα»', () => {
    expect(CONTENT_TYPES.entries.forms.none).toBe('Καμία καταχώρηση')
    expect(CONTENT_TYPES.entries.forms.nominative).toBe('Η καταχώρηση')
    expect(CONTENT_TYPES.entries.forms.demonstrative).toBe('Αυτή η καταχώρηση')
  })
})

/**
 * ΜΙΑ ΚΑΤΑΧΩΡΗΣΗ ΧΩΡΙΣ ΕΡΓΟ ΕΙΝΑΙ ΑΟΡΑΤΗ.
 *
 * Δεν έχει δική της σελίδα: η διεύθυνσή της είναι
 * `/projects/<έργο>/entries/<καταχώρηση>` και το site τη φτάνει μόνο μέσα
 * από το έργο της. Αποθηκευόταν κανονικά και δεν την έβλεπε κανείς.
 */
describe('Το «Έργο» των Καταχωρήσεων', () => {
  const projectField = CONTENT_TYPES.entries.fields.find(f => f.name === 'project')!

  it('είναι σχέση προς τα Έργα, και υποχρεωτικό', () => {
    expect(projectField.kind).toBe('relation')
    expect(projectField.required).toBe(true)
    expect(projectField.relation?.path).toBe('projects')
  })

  it('φεύγει στο Strapi ως documentId', () => {
    expect(toStrapiFields('entries', { project: 'abc123' }).project).toBe('abc123')
  })

  it('κενή επιλογή φεύγει ως null, όχι ως κενό κείμενο', () => {
    expect(toStrapiFields('entries', { project: '' }).project).toBeNull()
  })

  it('η αποθήκευση σταματά όταν δεν έχει επιλεγεί έργο', () => {
    const v = validateContent('entries',
      { title: 'Τ', Excerpt: 'Π' }, [{ type: 'text', html: '<p>x</p>' }] as any)
    expect(v.ok).toBe(false)
    expect(v.errors).toContain('Λείπει: Έργο')
  })

  it('με έργο, περνά', () => {
    const v = validateContent('entries',
      { title: 'Τ', Excerpt: 'Π', project: 'abc123' }, [{ type: 'text', html: '<p>x</p>' }] as any)
    expect(v.ok).toBe(true)
  })
})

/**
 * ΟΙ ΠΡΟΣΚΛΗΣΕΙΣ — ΤΟ ΕΙΔΟΣ ΧΩΡΙΣ ΣΕΛΙΔΑ.
 *
 * 4/12/2026: η συλλογή δεν δέχεται τα πεδία του συνθέτη. Μια δοκιμαστική
 * εγγραφή με `Html` γύρισε ΟΝΟΜΑΣΤΙΚΑ «Invalid key Html» — δεν αγνοείται,
 * απορρίπτεται ολόκληρη η αποθήκευση. Τα παρακάτω κρατούν τη διαφορά ζωντανή
 * όταν κάποιος προσθέσει αύριο πέμπτο είδος αντιγράφοντας τα Νέα.
 */
describe('openCalls — σκέτο κείμενο, όχι άρθρο', () => {
  const fs = require('fs') as typeof import('fs')
  const path = require('path') as typeof import('path')

  const fields = {
    Title: 'Residency στην Τήνο',
    Link: 'https://example.org/call',
    Category: 'Καλλιτεχνικές Προσκλήσεις',
    Description: 'Πρώτη παράγραφος.\n\nΔεύτερη παράγραφος.',
    Image: { mediaId: 7, src: '/uploads/a.jpg' },
    ImageAltText: 'αφίσα',
  }

  it('ΔΕΝ στέλνει Html, Blocks ή slug — το Strapi τα απορρίπτει ονομαστικά', () => {
    const record = contentRecord({ key: 'openCalls', fields, blocks: [], isNew: true })
    expect('Html' in record).toBe(false)
    expect('HtmlEn' in record).toBe(false)
    expect('Blocks' in record).toBe(false)
    expect('Slug' in record).toBe(false)
    expect('slug' in record).toBe(false)
  })

  /**
   * Ο ΠΙΟ ΕΠΙΚΙΝΔΥΝΟΣ ΚΑΝΟΝΑΣ ΤΟΥ ΑΡΧΕΙΟΥ, ΑΝΑΠΟΔΑ.
   *
   * Στα Νέα το `Description` δεν ακουμπιέται σε ενημέρωση — το αληθινό σώμα
   * ζει στο `Html`. Εδώ ΔΕΝ υπάρχει `Html`: αν η ενημέρωση το προσπερνούσε,
   * η media@ θα διόρθωνε κείμενο, θα έβλεπε «αποθηκεύτηκε», και η κάρτα θα
   * έδειχνε το παλιό. Αποτυχία που μοιάζει με επιτυχία.
   */
  it('το σώμα γράφεται ΚΑΙ στην ενημέρωση, αλλιώς η διόρθωση χάνεται σιωπηλά', () => {
    const record = contentRecord({ key: 'openCalls', fields, blocks: [], isNew: false })
    expect(record.Description).toEqual([
      { type: 'paragraph', children: [{ type: 'text', text: 'Πρώτη παράγραφος.' }] },
      { type: 'paragraph', children: [{ type: 'text', text: 'Δεύτερη παράγραφος.' }] },
    ])
  })

  it('η περιγραφή δεν φεύγει ποτέ ως συμβολοσειρά — το πεδίο είναι blocks', () => {
    const record = contentRecord({ key: 'openCalls', fields, blocks: [], isNew: true })
    expect(Array.isArray(record.Description)).toBe(true)
  })

  /** Το enumeration δεν συγχωρεί: οτιδήποτε εκτός λίστας γυρίζει 400. */
  it('οι κατηγορίες είναι ΑΚΡΙΒΩΣ το enum του schema.json', () => {
    const file = path.join(process.cwd(),
      'StrapiDBforCforC/src/api/open-call/content-types/open-call/schema.json')
    const schema = JSON.parse(fs.readFileSync(file, 'utf8'))
    const fromSchema: string[] = schema.attributes.Category.enum
    const fromCode = CONTENT_TYPES.openCalls.fields
      .find(f => f.name === 'Category')?.options?.map(o => o.value)
    expect(fromCode).toEqual(fromSchema)
  })

  it('χωρίς μπλοκ ο έλεγχος περνά — ο συνθέτης δεν υπάρχει εδώ', () => {
    expect(validateContent('openCalls', fields, []).ok).toBe(true)
  })

  it('ονομάζει το πεδίο που λείπει, όπως και τα άλλα είδη', () => {
    const v = validateContent('openCalls', { ...fields, Link: '' }, [])
    expect(v.ok).toBe(false)
    expect(v.errors.join(' ')).toContain('Σύνδεσμος')
  })
})

describe('textBodyBlocks', () => {
  it('ο γύρος κειμένου είναι συμμετρικός με το extractTextFromBlocks', () => {
    const blocks = textBodyBlocks('Μία.\n\nΔύο.')
    expect(blocks.map(b => (b as any).children[0].text)).toEqual(['Μία.', 'Δύο.'])
  })

  it('κενό σώμα δεν αφήνει το υποχρεωτικό πεδίο άδειο', () => {
    expect(textBodyBlocks('', 'Ο τίτλος')[0].children[0].text).toBe('Ο τίτλος')
  })
})

describe('cardPreviewHtml', () => {
  const fields = {
    Title: 'Residency στην Τήνο',
    Link: 'https://example.org/call',
    Category: 'Καλλιτεχνικές Προσκλήσεις',
    Description: 'Η περιγραφή.',
    Deadline: '2026-12-04',
    ImageAltText: 'αφίσα',
  }

  it('κόβει τίτλο στις 2 και περιγραφή στις 3 γραμμές, όπως η αληθινή κάρτα', () => {
    const html = cardPreviewHtml('openCalls', fields)
    expect(html).toContain('-webkit-line-clamp:2')
    expect(html).toContain('-webkit-line-clamp:3')
  })

  /** Ο ίδιος κανόνας με το greekDate: το Date() θα γύριζε την προηγούμενη. */
  it('κρατά τη μέρα που γράφτηκε, ό,τι ζώνη κι αν έχει το μηχάνημα', () => {
    expect(cardPreviewHtml('openCalls', fields)).toContain('4/12/2026')
  })

  it('χωρίς προθεσμία η κάρτα λέει «Ανοιχτή», όχι κενό πλακίδιο', () => {
    const html = cardPreviewHtml('openCalls', { ...fields, Deadline: '' })
    expect(html).toContain('Ανοιχτή')
  })

  /** Ο σύνδεσμος ΕΙΝΑΙ ο προορισμός της κάρτας — η απουσία του δεν σιωπά. */
  it('λέει πού οδηγεί η κάρτα, και φωνάζει όταν λείπει', () => {
    expect(cardPreviewHtml('openCalls', fields)).toContain('https://example.org/call')
    expect(cardPreviewHtml('openCalls', { ...fields, Link: '' })).toContain('λείπει ο σύνδεσμος')
  })

  it('ξεφεύγει ό,τι γράφει ο συντάκτης', () => {
    const html = cardPreviewHtml('openCalls', { ...fields, Title: '<script>x</script>' })
    expect(html).not.toContain('<script>')
  })
})
