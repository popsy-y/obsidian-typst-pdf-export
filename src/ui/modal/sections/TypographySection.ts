/**
 * Typography Section for Export Configuration Modal
 * Handles font selection and size configuration
 */

import { Setting, SettingGroup, App } from 'obsidian';
import type { LigatureSettings } from '../../../core/settings';
import { addFontListRow } from '../../components/FontList';
import { createLigatureSettings } from '../../components/LigatureSettings';
import { ModalSection, ModalState, ValidationResult } from '../modalTypes';

export class TypographySection implements ModalSection {
	private container: HTMLElement | null = null;
	private app: App | null = null;
	
	render(containerEl: HTMLElement, state: ModalState, app?: App): void {
		if (app) this.app = app;
		this.container = new SettingGroup(containerEl).setHeading('Font').listEl;

		this.createFontList(state, 'Text font', 'Set font for body text.', 'bodyFont');
		this.createFontList(state, 'Heading font', 'Set font for headings.', 'headingFont');
		this.createFontList(state, 'Monospace font', 'Set font for code blocks and inline code.', 'monospaceFont');
		this.createFontSizeSettings(state);
		this.createLigatures(containerEl, state);
	}

	private createFontList(state: ModalState, name: string, desc: string, key: 'bodyFont' | 'headingFont' | 'monospaceFont'): void {
		if (!this.container || !this.app) return;

		addFontListRow(this.app, this.container, {
			title: name,
			desc,
			value: String(state.templateVariables[key] ?? ''),
			getAvailableFonts: () => this.getAvailableFonts(state),
			onChange: value => state.updateTemplateVariables({ [key]: value })
		});
	}

	private createLigatures(containerEl: HTMLElement, state: ModalState): void {
		const variables: Record<keyof LigatureSettings, string> = {
			standard: 'ligatures',
			discretionary: 'discretionaryLigatures',
			historical: 'historicalLigatures',
			code: 'codeLigatures'
		};
		const isOn = (key: keyof LigatureSettings) => Boolean(state.templateVariables[variables[key]]);

		createLigatureSettings(
			new SettingGroup(containerEl).setHeading('Ligatures').listEl,
			{ standard: isOn('standard'), discretionary: isOn('discretionary'), historical: isOn('historical'), code: isOn('code') },
			(key, value) => state.updateTemplateVariables({ [variables[key]]: value })
		);
	}

	private createFontSizeSettings(state: ModalState): void {
		if (!this.container) return;
		
		// Body font size
		new Setting(this.container)
			.setName('Font size')
			.setDesc('Font size of body text in points.')
			.addSlider(slider => slider
				.setLimits(8, 16, 0.5)
				.setValue(Number(state.templateVariables.bodyFontSize || 11))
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