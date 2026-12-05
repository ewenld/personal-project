// Round avatars (Discord-like style, Ewen 05/12): a photo, or the first letter on a colour drawn from the name.

/** Hue 0–359, always the same for a name. */
export const hueOf = (name: string): number => [...(name || '?')].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);

/** First letter, upper case (emoji and accents kept whole). */
export const initialOf = (name: string): string => ([...name.trim()][0] ?? '').toLocaleUpperCase('fr');
