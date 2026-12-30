// Marks where protected text was taken out. Private use characters do not occur in notes.
const MASK_START = '\uE000';
const MASK_END = '\uE001';

/** Text in which Markdown syntax must be left alone */
const PROTECTED_PATTERN = new RegExp([
	/(?<![\s\S])---[ \t]*\r?\n[\s\S]*?\n---[ \t]*(?:\r?\n|$)/.source, // frontmatter
	/^[ \t>]*(?:(?:[-*+]|\d+[.)])[ \t]+)*(`{3,}|~{3,})[^\n]*\n(?:[\s\S]*?\n)??[ \t>]*\1[`~]*[ \t]*\r?$/.source, // fenced code
	'(?<!`)(`+)(?!`)(?:(?!\\n\\s*\\n)[\\s\\S])*?(?<!`)\\2(?!`)', // inline code, whose group follows the one above
	/\$\$[\s\S]*?\$\$/.source,
	/(?<![\\$])\$(?=\S)[^$\n]*?(?<=[^\s\\])\$(?!\d)/.source, // inline math
	/<!--[\s\S]*?-->/.source,
	/(?<=\])\([^)\n]*\)/.source, // link targets
	/https?:\/\/[^\s)>\]]+/.source
].join('|'), 'gm');

const PUNCTUATION = new RegExp(`[\\p{P}\\p{S}${MASK_START}${MASK_END}]`, 'u');
const EMPHASIS_PATTERN = /(?<![\\*~])(\*{1,3}|~~)(?![\s*~])([^\n]*?)(?<![\s\\*~])\1(?![*~])/g;
const HIGHLIGHT_PATTERN = /(?<![\\=])==(?![\s=])([^\n]+?)(?<![\s=])==(?!=)/g;
const TABLE_DELIMITER_PATTERN = /^\s*\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)*\|?\s*$/;

/** Separates emphasis from adjoining text without being printed */
const SEPARATOR = '<!-- -->';

/**
 * Rewrites Obsidian syntax that Pandoc's CommonMark reader does not understand.
 */
export class ObsidianSyntaxProcessor {
	process(content: string): string {
		const protectedTexts: string[] = [];
		let text = content.replace(PROTECTED_PATTERN, match => {
			protectedTexts.push(match);
			return `${MASK_START}${protectedTexts.length - 1}${MASK_END}`;
		});

		text = this.separateTables(text);
		text = this.convertHtmlImages(text);
		text = this.separateEmphasis(text);
		text = text.replace(HIGHLIGHT_PATTERN, '[$1]{.mark}');

		return text.replace(new RegExp(`${MASK_START}(\\d+)${MASK_END}`, 'g'), (_match, index: string) => protectedTexts[Number(index)]);
	}

	/** Pandoc only recognizes a table after a blank line */
	private separateTables(text: string): string {
		const lines = text.split('\n');
		return lines.flatMap((line, i) => {
			const startsTable = line.includes('|')
				&& !line.trimStart().startsWith('>')
				&& i > 0 && lines[i - 1].trim() !== ''
				&& lines[i + 1]?.includes('|') && TABLE_DELIMITER_PATTERN.test(lines[i + 1]);
			return startsTable ? ['', line] : [line];
		}).join('\n');
	}

	/** Raw HTML is dropped from Typst output, so images need Markdown syntax */
	private convertHtmlImages(text: string): string {
		return text.replace(/<img\s[^>]*>/gi, tag => {
			const attribute = (name: string) => new RegExp(`\\s${name}\\s*=\\s*["']?([^"'>]*)["']`, 'i').exec(tag)?.[1]
				?? new RegExp(`\\s${name}\\s*=\\s*([^\\s"'>]+)`, 'i').exec(tag)?.[1];
			const source = attribute('src');
			return source ? formatImage(source, attribute('alt') ?? '', attribute('width'), attribute('height')) : tag;
		});
	}

	/**
	 * CommonMark ignores `**` between punctuation and a letter, as in `**「雪」**は`.
	 * This is common in Japanese and Chinese, which do not put spaces between words.
	 */
	private separateEmphasis(text: string): string {
		return text.replace(EMPHASIS_PATTERN, (match: string, _marker: string, inner: string, offset: number, whole: string) => {
			const isLetter = (character: string | undefined) => !!character && !/\s/.test(character) && !PUNCTUATION.test(character);
			const characters = Array.from(inner);
			const before = isLetter(whole[offset - 1]) && PUNCTUATION.test(characters[0]) ? SEPARATOR : '';
			const after = isLetter(whole[offset + match.length]) && PUNCTUATION.test(characters[characters.length - 1]) ? SEPARATOR : '';
			return before + match + after;
		});
	}
}

/** Formats a file path as a link target, which may contain spaces and Windows separators */
export function formatLinkTarget(filePath: string): string {
	return `<${filePath.replace(/\\/g, '/').replace(/[<>]/g, encodeURIComponent)}>`;
}

/** Formats an image with an optional size in pixels */
export function formatImage(source: string, alt: string, width?: string, height?: string): string {
	const size = [width && `width=${width}`, height && `height=${height}`].filter(Boolean).join(' ');
	return `![${alt.replace(/[[\]]/g, '\\$&')}](${formatLinkTarget(source)})${size && `{${size}}`}`;
}
