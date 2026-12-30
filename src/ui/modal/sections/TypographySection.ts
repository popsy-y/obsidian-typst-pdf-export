/**
 * Typography Section for Export Configuration Modal
 * Handles font selection and size configuration
 */

import { Setting, App } from 'obsidian';
import type { LigatureSettings } from '../../../core/settings';
import { createFontListSetting } from '../../components/FontListSetting';
import { createLigatureSettings } from '../../components/LigatureSettings';
import { ModalSection, ModalState, ValidationResult } from '../modalTypes';

export class TypographySection implements ModalSection {
	private container: HTMLElement | null = null;
	private app: App | null = null;
	
	render(containerEl: HTMLElement, state: ModalState, app?: App): void {
		if (app) this.app = app;
		this.container = containerEl.createDiv('export-section');
		new Setting(this.container)
			.setName('Typography')
			.setHeading();

		this.createFontList(state, 'Body fonts', 'Fonts for document text, in fallback order', 'bodyFont');
		this.createFontList(state, 'Heading fonts', 'Fonts for headings and titles, in fallback order', 'headingFont');
		this.createFontList(state, 'Monospace fonts', 'Fonts for code blocks and inline code, in fallback order', 'monospaceFont');
		this.createFontSizeSettings(state);
		this.createLigatures(state);
	}

	private createFontList(state: ModalState, name: string, desc: string, key: 'bodyFont' | 'headingFont' | 'monospaceFont'): void {
		if (!this.container || !this.app) return;

		createFontListSetting(this.app, this.container, {
			name,
			desc,
			value: String(state.templateVariables[key] ?? ''),
			getAvailableFonts: () => this.getAvailableFonts(state),
			onChange: value => state.updateTemplateVariables({ [key]: value })
		});
	}

	private createLigatures(state: ModalState): void {
		if (!this.container) return;

		const variables: Record<keyof LigatureSettings, string> = {
			standard: 'ligatures',
			discretionary: 'discretionaryLigatures',
			historical: 'historicalLigatures',
			code: 'codeLigatures'
		};
		const isOn = (key: keyof LigatureSettings) => Boolean(state.templateVariables[variables[key]]);

		createLigatureSettings(
			this.container,
			{ standard: isOn('standard'), discretionary: isOn('discretionary'), historical: isOn('historical'), code: isOn('code') },
			(key, value) => state.updateTemplateVariables({ [variables[key]]: value })
		);
	}

	private createFontSizeSettings(state: ModalState): void {
		if (!this.container) return;
		
		// Body font size
		new Setting(this.container)
			.setName('Body font size')
			.setDesc('Base font size for document text (in points)')
			.addSlider(slider => slider
				.setLimits(8, 16, 0.5)
				.setValue(Number(state.templateVariables.bodyFontSize || 11))
				.setDynamicTooltip()
				.onChange(value => {
					state.updateTemplateVariables({ bodyFontSize: value });
				}));
	}
	
	// Helper methods for fonts - similar to settings tab
	private async getAvailableFonts(state: ModalState): Promise<string[]> {
		try {
			// Access the plugin instance through the app
			// @ts-ignore - accessing private plugin manager
			const plugin = this.app?.plugins?.plugins?.['typst-pdf-export'];
			if (plugin && plugin.getCachedFonts) {
				return await plugin.getCachedFonts();
			}
			
			// Fallback to hardcoded fonts if plugin not accessible
			return [
				'Times New Roman',
				'Arial', 
				'Helvetica',
				'Georgia',
				'Courier New',
				'Monaco',
				'SF Pro Text',
				'SF Mono',
				'Concourse OT',
				'UbuntuMono Nerd Font Mono',
				'Source Code Pro'
			];
		} catch (error) {
			console.error('Failed to get cached fonts:', error);
			// Return common fallback fonts
			return [
				'Times New Roman',
				'Arial', 
				'Helvetica',
				'Georgia',
				'Courier New',
				'Monaco',
				'SF Pro Text',
				'SF Mono',
				'Concourse OT',
				'UbuntuMono Nerd Font Mono',
				'Source Code Pro'
			];
		}
	}

	validate(): ValidationResult {
		const errors: string[] = [];
		const warnings: string[] = [];
		
		// No validation needed, an empty font list falls back to the template
		
		return {
			isValid: errors.length === 0,
			errors,
			warnings
		};
	}
	
	getId(): string {
		return 'typography';
	}
}