/**
 * Ligature toggles, shared by the settings tab and the export modal.
 */

import { Setting } from 'obsidian';
import type { LigatureSettings } from '../../core/settings';

export const LIGATURE_OPTIONS: { key: keyof LigatureSettings; name: string; desc: string }[] = [
	{
		key: 'standard',
		name: 'Standard ligatures',
		desc: 'Join letters such as "fi" in text and headings.'
	},
	{
		key: 'discretionary',
		name: 'Discretionary ligatures',
		desc: 'Decorative ligatures, if the font has any. Some Japanese fonts combine words such as 株式会社 into one glyph.'
	},
	{
		key: 'historical',
		name: 'Historical ligatures',
		desc: 'Old-style ligatures, if the font has any.'
	},
	{
		key: 'code',
		name: 'Code ligatures',
		desc: 'Let programming fonts draw sequences such as "=>" and "!=" as one symbol.'
	}
];

export function createLigatureSettings(
	containerEl: HTMLElement,
	values: LigatureSettings,
	onChange: (key: keyof LigatureSettings, value: boolean) => void | Promise<void>
): void {
	for (const { key, name, desc } of LIGATURE_OPTIONS) {
		new Setting(containerEl)
			.setName(name)
			.setDesc(desc)
			.addToggle(toggle => toggle
				.setValue(values[key])
				.onChange(value => onChange(key, value)));
	}
}
