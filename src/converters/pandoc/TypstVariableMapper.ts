/**
 * Typst Variable Mapper
 * Handles mapping of ExportConfig and plugin settings to Typst template variables
 */

import { parseFontList } from '../../utils/fontList';
import { mapToTypstPaperSize } from '../../utils/paperSizeMapper';
import { PandocOptions } from '../converterTypes';
import type { obsidianTypstPDFExportSettings } from '../../core/settings';
import type { obsidianTypstPDFExport } from '../../../main';

export interface TypstVariable {
	name: string;
	value: string;
}

const FONT_VARIABLES: Record<string, string> = {
	bodyFont: 'font',
	headingFont: 'heading_font',
	monospaceFont: 'monospace_font'
};

const LIGATURE_VARIABLES: Record<string, string> = {
	ligatures: 'ligatures',
	discretionaryLigatures: 'discretionary_ligatures',
	historicalLigatures: 'historical_ligatures',
	codeLigatures: 'code_ligatures'
};

export class TypstVariableMapper {
	private plugin: obsidianTypstPDFExport;

	constructor(plugin: obsidianTypstPDFExport) {
		this.plugin = plugin;
	}

	/**
	 * Map all variables from ExportConfig and plugin settings to Typst variables
	 * ExportConfig variables take priority over plugin settings
	 */
	mapAllVariablesToTypst(pandocOptions: PandocOptions): TypstVariable[] {
		const variables: TypstVariable[] = [];

		// Add variables from ExportConfig (these take priority)
		const exportConfigVariables = this.mapExportConfigVariables(pandocOptions);
		variables.push(...exportConfigVariables);

		// Add fallback variables from plugin settings (only if not already present)
		const pluginSettingsVariables = this.mapPluginSettingsVariables(pandocOptions);
		variables.push(...pluginSettingsVariables);

		return variables;
	}

	/**
	 * Map ExportConfig variables to Typst variables with transformations
	 */
	private mapExportConfigVariables(pandocOptions: PandocOptions): TypstVariable[] {
		const variables: TypstVariable[] = [];

		if (!pandocOptions.variables) {
			return variables;
		}

		for (const [key, value] of Object.entries(pandocOptions.variables)) {
			if (value !== null && value !== undefined && value.toString().trim() !== '') {
				if (key in FONT_VARIABLES) {
					variables.push(...this.mapFontList(FONT_VARIABLES[key], value.toString()));
					continue;
				}
				const mappedVariable = this.transformExportConfigVariable(key, value);
				if (mappedVariable) {
					variables.push(mappedVariable);
				}
			}
		}

		return variables;
	}

	/**
	 * Expand a font list into one variable per font. Pandoc collects repeated
	 * variables into a list, which the wrapper template turns into a Typst array.
	 */
	private mapFontList(name: string, fontList: string): TypstVariable[] {
		return parseFontList(fontList).map(font => ({
			name,
			// The template puts the name inside a Typst string literal
			value: font.replace(/[\\"]/g, '\\$&')
		}));
	}

	/**
	 * Transform a single ExportConfig variable to Typst variable with name mapping and unit conversion
	 */
	private transformExportConfigVariable(key: string, value: string | number | boolean): TypstVariable | null {
		// Handle special variable name mappings for Typst compatibility
		let variableName = key;
		let processedValue = value;

		switch (key) {
			case 'ligatures':
			case 'discretionaryLigatures':
			case 'historicalLigatures':
			case 'codeLigatures':
				variableName = LIGATURE_VARIABLES[key];
				processedValue = value ? 'on' : 'off';
				break;
			case 'bodyFontSize':
				variableName = 'fontsize';
				processedValue = value + 'pt';
				break;
			case 'pageSize':
				variableName = 'paper';
				// Convert to Typst-compatible paper size
				processedValue = mapToTypstPaperSize(value.toString());
				break;
			case 'marginTop':
				variableName = 'margin_top';
				processedValue = value + 'cm';
				break;
			case 'marginBottom':
				variableName = 'margin_bottom';
				processedValue = value + 'cm';
				break;
			case 'marginLeft':
				variableName = 'margin_left';
				processedValue = value + 'cm';
				break;
			case 'marginRight':
				variableName = 'margin_right';
				processedValue = value + 'cm';
				break;
			// Keep other variables as-is (orientation, flipped, width, etc.)
		}

		return {
			name: variableName,
			value: processedValue.toString()
		};
	}

	/**
	 * Map plugin settings to Typst variables as fallbacks (only if not already present in ExportConfig)
	 */
	private mapPluginSettingsVariables(pandocOptions: PandocOptions): TypstVariable[] {
		const variables: TypstVariable[] = [];

		if (!this.plugin || !this.plugin.settings) {
			return variables;
		}

		const settings: obsidianTypstPDFExportSettings = this.plugin.settings;
		const existingVars = pandocOptions.variables || {};

		// Add typography variables only if not already present in variables
		variables.push(...this.mapTypographyVariables(settings, existingVars));

		// Add page setup variables only if not already present
		variables.push(...this.mapPageSetupVariables(settings, existingVars));

		// Add export format variable - only use settings default if not already provided
		if (!existingVars.export_format && settings.exportDefaults && settings.exportDefaults.format) {
			variables.push({
				name: 'export_format',
				value: settings.exportDefaults.format
			});
		}

		return variables;
	}

	/**
	 * Map typography settings to Typst variables
	 */
	private mapTypographyVariables(settings: obsidianTypstPDFExportSettings, existingVars: Record<string, string | number | boolean>): TypstVariable[] {
		const variables: TypstVariable[] = [];

		if (!settings.typography) {
			return variables;
		}

		// Font variables
		if (settings.typography.fonts) {
			// Only add if not already in variables from ExportConfig
			if (existingVars.bodyFont === undefined && !existingVars.font && settings.typography.fonts.body) {
				variables.push(...this.mapFontList('font', settings.typography.fonts.body));
			}
			if (existingVars.headingFont === undefined && !existingVars.heading_font && settings.typography.fonts.heading) {
				variables.push(...this.mapFontList('heading_font', settings.typography.fonts.heading));
			}
			if (existingVars.monospaceFont === undefined && !existingVars.monospace_font && settings.typography.fonts.monospace) {
				variables.push(...this.mapFontList('monospace_font', settings.typography.fonts.monospace));
			}
		}

		// Font size variables
		if (settings.typography.fontSizes) {
			if (!existingVars.bodyFontSize && !existingVars.fontsize && settings.typography.fontSizes.body) {
				variables.push({
					name: 'fontsize',
					value: `${settings.typography.fontSizes.body}pt`
				});
			}
		}

		return variables;
	}

	/**
	 * Map page setup settings to Typst variables
	 */
	private mapPageSetupVariables(settings: obsidianTypstPDFExportSettings, existingVars: Record<string, string | number | boolean>): TypstVariable[] {
		const variables: TypstVariable[] = [];

		if (!settings.pageSetup) {
			return variables;
		}

		// Paper size variable
		if (!existingVars.pageSize && !existingVars.paper && settings.pageSetup.size) {
			const typstPaperSize = mapToTypstPaperSize(settings.pageSetup.size);
			variables.push({
				name: 'paper',
				value: typstPaperSize
			});
		}

		// Orientation variable
		if (!existingVars.orientation && settings.pageSetup.orientation) {
			variables.push({
				name: 'orientation',
				value: settings.pageSetup.orientation
			});
		}

		// Margin variables - only add if not already specified
		if (settings.pageSetup.margins) {
			variables.push(...this.mapMarginVariables(settings.pageSetup.margins, existingVars));
		}

		return variables;
	}

	/**
	 * Map margin settings to Typst variables
	 */
	private mapMarginVariables(margins: {top: number; right: number; bottom: number; left: number;}, existingVars: Record<string, string | number | boolean>): TypstVariable[] {
		const variables: TypstVariable[] = [];

		if (!existingVars.marginTop && !existingVars.margin_top && margins.top !== undefined) {
			variables.push({
				name: 'margin_top',
				value: `${margins.top}cm`
			});
		}
		if (!existingVars.marginRight && !existingVars.margin_right && margins.right !== undefined) {
			variables.push({
				name: 'margin_right',
				value: `${margins.right}cm`
			});
		}
		if (!existingVars.marginBottom && !existingVars.margin_bottom && margins.bottom !== undefined) {
			variables.push({
				name: 'margin_bottom',
				value: `${margins.bottom}cm`
			});
		}
		if (!existingVars.marginLeft && !existingVars.margin_left && margins.left !== undefined) {
			variables.push({
				name: 'margin_left',
				value: `${margins.left}cm`
			});
		}

		return variables;
	}

	/**
	 * Get a set of variable names that are already defined in ExportConfig
	 * Used for priority checking between ExportConfig and plugin settings
	 */
	getExportConfigVariableNames(pandocOptions: PandocOptions): Set<string> {
		const names = new Set<string>();

		if (!pandocOptions.variables) {
			return names;
		}

		for (const [key, value] of Object.entries(pandocOptions.variables)) {
			if (value !== null && value !== undefined && value.toString().trim() !== '') {
				// Add both original key and mapped name
				names.add(key);
				
				// Add mapped names for priority checking
				switch (key) {
					case 'bodyFont':
						names.add('font');
						break;
					case 'headingFont':
						names.add('heading_font');
						break;
					case 'monospaceFont':
						names.add('monospace_font');
						break;
					case 'bodyFontSize':
						names.add('fontsize');
						break;
					case 'pageSize':
						names.add('paper');
						break;
					case 'marginTop':
						names.add('margin_top');
						break;
					case 'marginBottom':
						names.add('margin_bottom');
						break;
					case 'marginLeft':
						names.add('margin_left');
						break;
					case 'marginRight':
						names.add('margin_right');
						break;
				}
			}
		}

		return names;
	}

	/**
	 * Convert TypstVariable array to pandoc argument format
	 */
	convertVariablesToPandocArgs(variables: TypstVariable[]): string[] {
		const args: string[] = [];

		for (const variable of variables) {
			args.push('-V', `${variable.name}=${variable.value}`);
		}

		return args;
	}
}