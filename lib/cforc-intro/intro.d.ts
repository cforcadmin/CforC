export type IntroScene = 'scratchboard' | 'map' | 'shop' | 'random' | 'sequence';
export type IntroLang = 'el' | 'en';

export interface MountIntroOptions {
  /**
   * Ποια σκηνή. Προεπιλογή 'sequence': η σκηνή βγαίνει από τον μετρητή
   * φορτώσεων (1η→map, 2η→scratchboard, 3η→shop). Ρητό όνομα το παρακάμπτει.
   */
  scene?: IntroScene;
  /** Να σέβεται τον μετρητή των τριών φορτώσεων. Προεπιλογή true. */
  firstVisitOnly?: boolean;
  /** URL του λογοτύπου (σκούρο μελάνι, για ανοιχτό φόντο). */
  logoSrc?: string;
  /** Κείμενο κάτω από το λογότυπο. Αν λείπει, το κείμενο της γλώσσας. */
  tagline?: string;
  /** Αγνοεί μετρητή και reduced-motion (μόνο για δοκιμές/επιδείξεις). */
  force?: boolean;
  /** Πού μπαίνει το overlay. Προεπιλογή document.body. */
  container?: HTMLElement;
  /** Καλείται όταν το overlay έχει φύγει εντελώς. */
  onDone?: () => void;
}

export interface IntroHandle {
  skip(): void;
  destroy(): void;
}

/** Στήνει το overlay· null όταν δεν πρέπει να παίξει. */
export function mountIntro(options?: MountIntroOptions): IntroHandle | null;

/** Πόσες φορές έχει παίξει σε αυτόν τον browser (0 έως 3). */
export function introPlays(): number;
/** Έχει πατηθεί η «Παράλειψη πάντα»; */
export function introDisabled(): boolean;
/** Θα έπαιζε κάτι σε νέα φόρτωση; (χωρίς τους ελέγχους κίνησης) */
export function introPending(): boolean;
/** Παλιό όνομα: «έχουν παίξει και οι τρεις». */
export function hasSeenIntro(): boolean;
