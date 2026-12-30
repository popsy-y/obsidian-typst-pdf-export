/**
 * Font lists are stored as one comma-separated string, like CSS `font-family`:
 * the first font is preferred, later ones supply the glyphs it lacks. A single
 * font name is a valid list, so settings from older versions keep working.
 */

/** Split a font list into names, in priority order and without duplicates. */
export function parseFontList(value: string | null | undefined): string[] {
	const seen = new Set<string>();
	const fonts: string[] = [];

	for (const part of (value ?? '').split(',')) {
		const name = part.trim().replace(/^(["'])(.*)\1$/, '$2').trim();
		// Typst matches font families case-insensitively
		const key = name.toLowerCase();
		if (name && !seen.has(key)) {
			seen.add(key);
			fonts.push(name);
		}
	}

	return fonts;
}

/** Join font names into the stored representation. */
export function formatFontList(fonts: string[]): string {
	return fonts.join(', ');
}
