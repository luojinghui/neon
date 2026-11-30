export interface CueStyle {
  id: string;
  name: string;
  subtitle: string;
  shaft: string;
  shaftMid: string;
  butt: string;
  wrap: string;
  ferrule: string;
  tip: string;
  ring: string;
}

export interface ClothTheme {
  id: string;
  name: string;
  feltCenter: string;
  feltEdge: string;
  cushion: string;
  railLight: string;
  railDark: string;
  trim: string;
  pocket: string;
  line: string;
}

export const CUE_STYLES: CueStyle[];
export const CLOTH_THEMES: ClothTheme[];
export const BALL_PALETTE: string[];
export function cueStyle(id: string): CueStyle;
export function clothTheme(id: string): ClothTheme;
export function ballColor(id: number): string;
