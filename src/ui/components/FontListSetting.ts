/**
 * Editor for an ordered list of fonts, shared by the settings tab and the
 * export modal.
 */

import { AbstractInputSuggest, App, ExtraButtonComponent, Setting, TextComponent } from 'obsidian';
import { formatFontList, parseFontList } from '../../utils/fontList';

export interface FontListSettingOptions {
	name: string;
	desc: string;
	/** Current value, as a comma-separated font list */
	value: string;
	getAvailableFonts: () => Promise<string[]>;
	onChange: (value: string) => void | Promise<void>;
}

class FontSuggest extends AbstractInputSuggest<string> {
	constructor(
		app: App,
		inputEl: HTMLInputElement,
		private getAvailableFonts: () => Promise<string[]>,
		private onChoose: (font: string) => void
	) {
		super(app, inputEl);
	}

	async getSuggestions(query: string): Promise<string[]> {
		const needle = query.trim().toLowerCase();
		const fonts = await this.getAvailableFonts();
		return fonts.filter(font => font.toLowerCase().includes(needle));
	}

	renderSuggestion(font: string, el: HTMLElement): void {
		el.setText(font);
	}

	selectSuggestion(font: string): void {
		this.close();
		this.onChoose(font);
	}
}

export function createFontListSetting(app: App, containerEl: HTMLElement, options: FontListSettingOptions): void {
	let fonts = parseFontList(options.value);
	let input: TextComponent;

	const setting = new Setting(containerEl)
		.setName(options.name)
		.setDesc(options.desc);
	const listEl = containerEl.createDiv('typst-font-list');

	const update = (next: string[]) => {
		fonts = next;
		renderList();
		void options.onChange(formatFontList(fonts));
	};

	const add = (value: string) => {
		input.setValue('');
		const next = parseFontList(formatFontList([...fonts, value]));
		if (next.length !== fonts.length) {
			update(next);
		}
	};

	const move = (from: number, to: number) => {
		const next = [...fonts];
		next.splice(to, 0, ...next.splice(from, 1));
		update(next);
	};

	const renderList = () => {
		listEl.empty();
		if (fonts.length === 0) {
			listEl.createDiv({ cls: 'typst-font-list-empty', text: 'No fonts selected, the template decides.' });
		}
		fonts.forEach((font, index) => {
			const row = listEl.createDiv('typst-font-list-item');
			row.createSpan({ cls: 'typst-font-list-index', text: `${index + 1}.` });
			row.createSpan({ cls: 'typst-font-list-name', text: font });
			new ExtraButtonComponent(row)
				.setIcon('arrow-up')
				.setTooltip('Move up')
				.setDisabled(index === 0)
				.onClick(() => move(index, index - 1));
			new ExtraButtonComponent(row)
				.setIcon('arrow-down')
				.setTooltip('Move down')
				.setDisabled(index === fonts.length - 1)
				.onClick(() => move(index, index + 1));
			new ExtraButtonComponent(row)
				.setIcon('x')
				.setTooltip('Remove')
				.onClick(() => update(fonts.filter((_, i) => i !== index)));
		});
	};

	setting
		.addText(text => {
			input = text;
			text.setPlaceholder('Add a font');
			new FontSuggest(app, text.inputEl, options.getAvailableFonts, add);
		})
		.addButton(button => button
			.setButtonText('Add')
			.onClick(() => add(input.getValue())));

	renderList();
}
