export type IntroLang = 'el' | 'en';

export interface IntroStrings {
  regions: string[];
  words: string[];
  graffiti: string[];
  dormant: string;
  join: string;
  tagline: string;
  aria: string;
  skip: string;
  skipAlways: string;
  skipTitle: string;
  skipAlwaysTitle: string;
  other: string;
  otherTitle: string;
}

export const STRINGS: Record<IntroLang, IntroStrings>;
export function lang(): IntroLang;
export function S(): IntroStrings;
export function setLang(l: IntroLang): IntroLang;
export function initLang(): IntroLang;
