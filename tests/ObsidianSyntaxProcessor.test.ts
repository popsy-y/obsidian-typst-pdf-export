import { describe, it, expect } from 'vitest';
import { ObsidianSyntaxProcessor, formatImage } from '../src/converters/preprocessors/ObsidianSyntaxProcessor';

const convert = (text: string) => new ObsidianSyntaxProcessor().process(text);

describe('ObsidianSyntaxProcessor', () => {
	it('should convert highlights', () => {
		expect(convert('これは==大事==です')).toBe('これは[大事]{.mark}です');
	});

	it('should separate emphasis that CommonMark would ignore', () => {
		expect(convert('本文**「雪」**は')).toBe('本文<!-- -->**「雪」**<!-- -->は');
		expect(convert('x**`a`**は')).toBe('x<!-- -->**`a`**<!-- -->は');
	});

	it('should leave emphasis that already works', () => {
		for (const text of ['本文**雪**は', '> **📝 Note**', '* a\n* 「b」c', '**「a」** b **「c」**', '2 * 3 * 4']) {
			expect(convert(text)).toBe(text);
		}
	});

	it('should leave code, math, links and frontmatter alone', () => {
		for (const text of [
			'---\ntitle: a==b==c\n---\ntext',
			'```js\na ==b== c\nx**「y」**z\n```',
			'- ```\n  a ==b== c\n  ```',
			'`a ==b== c`',
			'$a ==b== c$',
			'$$\na ==b== c\n$$',
			'[x](https://a.b/?q==c==d)',
			'https://a.b/?q==c==d'
		]) {
			expect(convert(text)).toBe(text);
		}
		expect(convert('---\na: b\n---\n==x==')).toBe('---\na: b\n---\n[x]{.mark}');
		expect(convert('```\na\n```\n==x==\n```\nb\n```')).toBe('```\na\n```\n[x]{.mark}\n```\nb\n```');
	});

	it('should add a blank line before a table', () => {
		expect(convert('前\n| a | b |\n|---|---|\n| 1 | 2 |')).toBe('前\n\n| a | b |\n|---|---|\n| 1 | 2 |');
		expect(convert('前\n\n| a |\n|---|\n| 1 |')).toBe('前\n\n| a |\n|---|\n| 1 |');
	});

	it('should convert HTML images', () => {
		expect(convert('<img src="a b.png" width="100" alt="z" />')).toBe('![z](<a b.png>){width=100}');
	});

	it('should format image paths with spaces and backslashes', () => {
		expect(formatImage('dir\\写真 1.png', 'x', '10', '20')).toBe('![x](<dir/写真 1.png>){width=10 height=20}');
	});
});
