import type { TKey } from '../i18n';

export type JutsuId =
  | 'rasenshuriken'
  | 'throw'
  | 'chidori'
  | 'eiso'
  | 'kageBunshin'
  | 'taju'
  | 'kawarimi'
  | 'odama'
  | 'katon'
  | 'chakra';

/** Entries shown in the scroll: the 10 jutsu plus the clone combo. */
export type ScrollId = JutsuId | 'combo';

export const JUTSU_IDS: readonly JutsuId[] = [
  'rasenshuriken',
  'throw',
  'chidori',
  'eiso',
  'kageBunshin',
  'taju',
  'kawarimi',
  'odama',
  'katon',
  'chakra',
];

export type Requirement = 'segmentation';

export interface JutsuMeta {
  id: ScrollId;
  /** Simulator / scroll number: 1..10 or K. */
  num: string;
  kanji: string;
  romaji: string;
  /** Optional kanji shown before the main one (Rasengan → Rasenshuriken). */
  preKanji?: string;
  accent: string;
  requires: readonly Requirement[];
  nameKey: TKey;
  shortKey: TKey;
  gestureKey: TKey;
}

const meta = (m: Omit<JutsuMeta, 'nameKey' | 'shortKey' | 'gestureKey'>): JutsuMeta => ({
  ...m,
  nameKey: `jutsu.${m.id}.name` as TKey,
  shortKey: `jutsu.${m.id}.short` as TKey,
  gestureKey: `jutsu.${m.id}.gesture` as TKey,
});

export const JUTSU_META: readonly JutsuMeta[] = [
  meta({
    id: 'rasenshuriken',
    num: '1',
    kanji: '風遁・螺旋手裏剣',
    preKanji: '螺旋丸',
    romaji: 'Rasengan → Fūton: Rasenshuriken',
    accent: '#5cc8ff',
    requires: [],
  }),
  meta({
    id: 'throw',
    num: '2',
    kanji: '風遁・螺旋手裏剣',
    romaji: 'Fūton: Rasenshuriken',
    accent: '#9fe2ff',
    requires: [],
  }),
  meta({ id: 'chidori', num: '3', kanji: '千鳥', romaji: 'Chidori', accent: '#b9c6ff', requires: [] }),
  meta({ id: 'eiso', num: '4', kanji: '千鳥鋭槍', romaji: 'Chidori Eisō', accent: '#c9b9ff', requires: [] }),
  meta({
    id: 'kageBunshin',
    num: '5',
    kanji: '影分身の術',
    romaji: 'Kage Bunshin no Jutsu',
    accent: '#e8eef6',
    requires: ['segmentation'],
  }),
  meta({
    id: 'taju',
    num: '6',
    kanji: '多重影分身の術',
    romaji: 'Tajū Kage Bunshin no Jutsu',
    accent: '#d4dde8',
    requires: ['segmentation'],
  }),
  meta({
    id: 'kawarimi',
    num: '7',
    kanji: '変わり身の術',
    romaji: 'Kawarimi no Jutsu',
    accent: '#d8a46a',
    requires: ['segmentation'],
  }),
  meta({
    id: 'odama',
    num: '8',
    kanji: '大玉螺旋丸',
    romaji: 'Ōdama Rasengan',
    accent: '#5cc8ff',
    requires: [],
  }),
  meta({
    id: 'katon',
    num: '9',
    kanji: '火遁・豪火球の術',
    romaji: 'Katon: Gōkakyū no Jutsu',
    accent: '#ff7a1a',
    requires: [],
  }),
  meta({
    id: 'chakra',
    num: '10',
    kanji: '九尾チャクラモード',
    romaji: 'Kyūbi Chakura Mōdo',
    accent: '#ffc94d',
    requires: ['segmentation'],
  }),
  meta({
    id: 'combo',
    num: 'K',
    kanji: '影分身・連携',
    romaji: 'Kage Bunshin Renkei',
    accent: '#ffd35a',
    requires: ['segmentation'],
  }),
];

export function jutsuMeta(id: ScrollId): JutsuMeta {
  const m = JUTSU_META.find((j) => j.id === id);
  if (!m) throw new Error(`Unknown jutsu ${id}`);
  return m;
}

/** The two-fingers seal names used in hints (not translated). */
export const SEAL_KANJI = { ram: '未', tiger: '寅' } as const;
