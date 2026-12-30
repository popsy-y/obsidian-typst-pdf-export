import { describe, it, expect } from 'vitest';
import { formatFontList, parseFontList } from '../src/utils/fontList';

describe('fontList', () => {
	it('should accept a single font from older settings', () => {
		expect(parseFontList('Concourse OT')).toEqual(['Concourse OT']);
	});

	it('should keep the order and drop quotes, blanks and duplicates', () => {
		expect(parseFontList(' Inter, "Noto Sans JP",, inter , 游ゴシック')).toEqual(['Inter', 'Noto Sans JP', '游ゴシック']);
	});

	it('should return an empty list for missing values', () => {
		expect(parseFontList(undefined)).toEqual([]);
		expect(parseFontList('')).toEqual([]);
	});

	it('should round-trip', () => {
		expect(parseFontList(formatFontList(['Inter', 'Noto Sans JP']))).toEqual(['Inter', 'Noto Sans JP']);
	});
});
