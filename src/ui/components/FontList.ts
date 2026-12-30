/**
 * Font list editor modelled on Obsidian's own Appearance > Font pages: the
 * chosen fonts on top, a searchable list of all fonts below.
 */

import { App, Modal, Setting, SettingGroup, SettingPage, setIcon } from 'obsidian';
import { formatFontList, parseFontList } from '../../utils/fontList';

export interface FontListOptions {
	title: string;
	/** Current value, as a comma-separated font list */
	value: string;
	getAvailableFonts: () => Promise<string[]>;
	onChange: (value: string) => void | Promise<void>;
}

/** Sub-page of the settings tab */
export class FontListPage extends SettingPage {
	constructor(private options: FontListOptions, private onHide: () => void) {
		super();
		this.title = options.title;
	}

	display(): void {
		this.containerEl.empty();
		renderFontList(this.containerEl, this.options);
	}

	hide(): void {
		super.hide();
		this.onHide();
	}
}

class FontListModal extends Modal {
	constructor(app: App, private options: FontListOptions) {
		super(app);
		this.setTitle(options.title);
	}

	onOpen(): void {
		renderFontList(this.contentEl, this.options);
	}

	onClose(): void {
		this.contentEl.empty();
	}
}

/** Row for dialogs that shows the current fonts and opens the editor in a nested dialog */
export function addFontListRow(app: App, containerEl: HTMLElement, options: FontListOptions & { desc: string }): void {
	let showValue = (_value: string) => {};
	const setting = new Setting(containerEl)
		.setName(options.title)
		.setDesc(options.desc)
		.addDisplayValue(display => {
			showValue = value => display.setValue(value || 'Template default');
		});
	showValue(options.value);
	setIcon(setting.controlEl.createDiv('setting-item-chevron'), 'chevron-right');

	const editorOptions = {
		...options,
		onChange: (value: string) => {
			showValue(value);
			return options.onChange(value);
		}
	};
	const open = () => new FontListModal(app, editorOptions).open();
	setting.settingEl.addClass('mod-navigable', 'tappable');
	setting.settingEl.setAttrs({ role: 'button', tabindex: '0' });
	setting.settingEl.addEventListener('click', open);
	setting.settingEl.addEventListener('keydown', event => {
		if (event.key === 'Enter' || event.key === ' ') {
			event.preventDefault();
			open();
		}
	});
}

function renderFontList(containerEl: HTMLElement, options: FontListOptions): void {
	let selected = parseFontList(options.value);
	let available: string[] = [];
	let query = '';
	let clearSearch = () => {};

	containerEl.createEl('p', {
		cls: 'setting-page-desc',
		text: 'Each character uses the first font in this list that contains it.'
	});
	const selectedEl = new SettingGroup(containerEl).addClass('mod-list').listEl;
	const availableGroup = new SettingGroup(containerEl)
		.addClass('mod-list')
		.addSearch(search => {
			clearSearch = () => {
				query = '';
				search.setValue('');
			};
			search
				.setPlaceholder('Enter font name...')
				.onChange(value => {
					query = value.trim();
					filterAvailable();
				});
		});
	const availableRows = new Map<string, Setting>();

	const has = (fonts: string[], name: string) => fonts.some(font => font.toLowerCase() === name.toLowerCase());

	const update = (fonts: string[]) => {
		selected = fonts;
		renderSelected();
		filterAvailable();
		options.value = formatFontList(fonts);
		void options.onChange(options.value);
	};

	const add = (font: string) => {
		clearSearch();
		update(parseFontList(formatFontList([...selected, font])));
	};

	const createFontRow = (parentEl: HTMLElement, font: string): Setting => {
		const setting = new Setting(parentEl).setName(font);
		setting.nameEl.setCssStyles({ fontFamily: JSON.stringify(font) });
		return setting;
	};

	const createAddRow = (font: string): Setting => {
		const setting = createFontRow(availableGroup.listEl, font);
		setting.settingEl.addClass('mod-action', 'tappable');
		// Action rows use the accent color by default
		setting.nameEl.setCssStyles({ color: 'var(--text-normal)' });
		setting.settingEl.setAttrs({ role: 'button' });
		return setting;
	};

	const renderSelected = () => {
		selectedEl.empty();
		if (selected.length === 0) {
			new Setting(selectedEl).setDesc('No fonts added, using the fonts of the template.');
		}
		selected.forEach((font, index) => {
			const setting = createFontRow(selectedEl, font)
				.addExtraButton(button => button
					.setIcon('x')
					.setTooltip('Delete')
					.onClick(() => update(selected.filter((_, i) => i !== index))))
				.addExtraButton(button => {
					button.setIcon('menu').setTooltip('Drag to rearrange');
					button.extraSettingsEl.addClass('mod-drag-handle');
				});
			if (available.length > 0 && !has(available, font)) {
				setting.setDesc('Not installed');
			}
			setting.settingEl.dataset.font = font;
			setting.settingEl.draggable = true;
		});
	};

	// Row for a font that is missing from the list, shown while searching
	const customRow = createAddRow('');
	customRow.settingEl.addEventListener('click', () => add(query));

	const filterAvailable = () => {
		const needle = query.toLowerCase();
		customRow.setName(query);
		customRow.settingEl.toggle(query !== '' && !has(available, query) && !has(selected, query));
		for (const [font, row] of availableRows) {
			row.settingEl.toggle(font.toLowerCase().includes(needle) && !has(selected, font));
		}
	};

	enableReordering(selectedEl, () => {
		const fonts = Array.from(selectedEl.children, row => (row as HTMLElement).dataset.font ?? '');
		if (fonts.join() !== selected.join()) {
			update(fonts);
		}
	});

	renderSelected();
	filterAvailable();

	void options.getAvailableFonts().then(fonts => {
		available = fonts;
		for (const font of fonts) {
			const row = createAddRow(font);
			row.settingEl.addEventListener('click', () => add(font));
			availableRows.set(font, row);
		}
		renderSelected();
		filterAvailable();
	});
}

/** Let the rows of a list be dragged into a new order */
function enableReordering(listEl: HTMLElement, onReorder: () => void): void {
	let dragged: HTMLElement | null = null;

	listEl.addEventListener('dragstart', event => {
		dragged = (event.target as HTMLElement).closest<HTMLElement>('.setting-item');
		dragged?.addClass('typst-font-dragging');
		event.dataTransfer?.setData('text/plain', dragged?.dataset.font ?? '');
	});
	listEl.addEventListener('dragover', event => {
		if (!dragged) return;
		event.preventDefault();
		const target = (event.target as HTMLElement).closest<HTMLElement>('.setting-item');
		if (!target || target === dragged) return;
		const { top, height } = target.getBoundingClientRect();
		listEl.insertBefore(dragged, event.clientY < top + height / 2 ? target : target.nextSibling);
	});
	listEl.addEventListener('drop', event => event.preventDefault());
	listEl.addEventListener('dragend', () => {
		dragged?.removeClass('typst-font-dragging');
		dragged = null;
		onReorder();
	});
}
