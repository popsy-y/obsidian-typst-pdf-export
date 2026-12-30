/**
 * Settings Tab
 * Declares the plugin settings, which Obsidian renders and makes searchable
 */

import { App, PluginSettingTab, SettingDefinitionItem, SettingDefinitionPage, normalizePath } from 'obsidian';
import * as path from 'path';
import type { obsidianTypstPDFExport } from '../../main';
import { DEFAULT_SETTINGS, ExportFormat } from '../core/settings';
import { SecurityUtils } from '../core/SecurityUtils';
import { FolderSuggest } from '../ui/components/FolderSuggest';
import { FontListPage } from '../ui/components/FontList';
import { LIGATURE_OPTIONS } from '../ui/components/LigatureSettings';
import { SUPPORTED_PAPER_SIZES } from '../utils/paperSizeMapper';

const WRAPPER_TEMPLATE = 'universal-wrapper.pandoc.typ';
const ADDITIONAL_PATHS_KEY = 'executablePaths.additionalPaths';
const TEMPLATE_KEY = 'exportDefaults.template';

const validateExecutable = (value: string): string | void => {
	if (!SecurityUtils.validateExecutablePath(value)) {
		return SecurityUtils.getExecutablePathValidationError(value);
	}
};

export class ObsidianTypstPDFExportSettingTab extends PluginSettingTab {
	plugin: obsidianTypstPDFExport;
	private templates: string[] = [];

	constructor(app: App, plugin: obsidianTypstPDFExport) {
		super(app, plugin);
		this.plugin = plugin;
	}

	getSettingDefinitions(): SettingDefinitionItem[] {
		void this.loadTemplates();
		const { margins } = DEFAULT_SETTINGS.pageSetup;

		return [
			{
				type: 'group',
				heading: 'Export',
				items: [
					{
						name: 'Template',
						desc: 'Default Typst template.',
						control: { type: 'dropdown', key: TEMPLATE_KEY, options: this.getTemplateOptions() }
					},
					{
						name: 'Format',
						desc: 'Default PDF format.',
						control: {
							type: 'dropdown',
							key: 'exportDefaults.format',
							options: {
								[ExportFormat.Standard]: 'Standard (multi-page)',
								[ExportFormat.SinglePage]: 'Single-page (continuous)'
							}
						}
					},
					{
						name: 'Ask where to save',
						desc: 'Choose the location on every export. Turn off to always use the output folder.',
						control: { type: 'toggle', key: 'behavior.askForDestination' }
					},
					{
						name: 'Output folder',
						desc: 'Folder for exported PDFs, relative to the vault root.',
						render: setting => {
							setting.addText(text => {
								text
									.setPlaceholder('exports')
									.setValue(this.plugin.settings.outputFolder)
									.onChange(async value => {
										// normalizePath strips the leading slash of absolute paths, which must be rejected
										const folder = path.isAbsolute(value) ? value : normalizePath(value);
										const isValid = SecurityUtils.validateOutputPath(folder);
										setting.setErrorMessage(isValid ? null : SecurityUtils.getPathValidationError(folder));
										if (isValid) {
											this.plugin.settings.outputFolder = folder;
											await this.plugin.saveSettings();
										}
									});
								new FolderSuggest(this.app, text.inputEl);
							});
						}
					},
					{
						name: 'Open after export',
						desc: 'Open the PDF after a successful export.',
						control: { type: 'toggle', key: 'behavior.openAfterExport' }
					},
					{
						name: 'Preserve folder structure',
						desc: 'Maintain the vault folder structure in the output folder.',
						control: { type: 'toggle', key: 'behavior.preserveFolderStructure' }
					},
					{
						name: 'Print frontmatter',
						desc: 'Display frontmatter as formatted text at the beginning of documents.',
						control: { type: 'toggle', key: 'behavior.printFrontmatter' }
					}
				]
			},
			{
				type: 'group',
				heading: 'Font',
				items: [
					this.createFontPage('Text font', 'Set font for body text.', 'body'),
					this.createFontPage('Heading font', 'Set font for headings.', 'heading'),
					this.createFontPage('Monospace font', 'Set font for code blocks and inline code.', 'monospace'),
					{
						name: 'Font size',
						desc: 'Font size of body text in points.',
						control: { type: 'slider', key: 'typography.fontSizes.body', min: 8, max: 16, step: 0.5 }
					}
				]
			},
			{
				type: 'group',
				heading: 'Ligatures',
				items: LIGATURE_OPTIONS.map(({ key, name, desc }) => ({
					name,
					desc,
					control: { type: 'toggle' as const, key: `typography.ligatures.${key}` }
				}))
			},
			{
				type: 'group',
				heading: 'Page',
				items: [
					{
						name: 'Page size',
						desc: 'Paper size of the PDF.',
						control: {
							type: 'dropdown',
							key: 'pageSetup.size',
							options: Object.fromEntries(SUPPORTED_PAPER_SIZES.map(size => [size.key, size.displayName]))
						}
					},
					{
						name: 'Orientation',
						control: {
							type: 'dropdown',
							key: 'pageSetup.orientation',
							options: { portrait: 'Portrait', landscape: 'Landscape' }
						}
					},
					...(['top', 'bottom', 'left', 'right'] as const).map(side => ({
						name: `${side.charAt(0).toUpperCase()}${side.slice(1)} margin`,
						desc: 'In centimeters.',
						control: {
							type: 'number' as const,
							key: `pageSetup.margins.${side}`,
							min: 0,
							step: 'any' as const,
							defaultValue: margins[side]
						}
					}))
				]
			},
			{
				type: 'group',
				heading: 'Attachments',
				items: [
					{
						name: 'Embed PDF files',
						desc: 'Attach embedded PDF files to the exported PDF, in addition to preview images.',
						control: { type: 'toggle', key: 'behavior.embedPdfFiles' }
					},
					{
						name: 'Embed all file types',
						desc: 'Attach all referenced files, such as office documents and archives, to the exported PDF.',
						control: { type: 'toggle', key: 'behavior.embedAllFiles' }
					}
				]
			},
			{
				type: 'group',
				heading: 'Advanced',
				items: [
					{
						name: 'Dependencies',
						desc: 'Check whether Pandoc, Typst and ImageMagick are available.',
						render: setting => {
							setting.addButton(button => button
								.setButtonText('Check')
								.onClick(() => this.plugin.showDependencyStatus()));
						}
					},
					{
						name: 'Pandoc path',
						desc: 'Leave empty to search the system path and mise.',
						control: { type: 'text', key: 'pandocPath', placeholder: 'pandoc', validate: validateExecutable }
					},
					{
						name: 'Typst path',
						desc: 'Leave empty to search the system path and mise.',
						control: { type: 'text', key: 'typstPath', placeholder: 'typst', validate: validateExecutable }
					},
					{
						name: 'ImageMagick path',
						desc: 'Leave empty to search the system path and mise.',
						control: { type: 'text', key: 'executablePaths.imagemagickPath', placeholder: 'magick', validate: validateExecutable }
					},
					{
						name: 'Additional search paths',
						desc: 'Folders to search for executables first, separated by commas.',
						control: { type: 'text', key: ADDITIONAL_PATHS_KEY, validate: validateExecutable }
					},
					{
						name: 'Debug mode',
						desc: 'Enable verbose logging for troubleshooting.',
						control: { type: 'toggle', key: 'behavior.debugMode' }
					}
				]
			}
		];
	}

	/** Control keys are paths into the settings, such as `pageSetup.margins.top` */
	getControlValue(key: string): unknown {
		const value = key.split('.').reduce<unknown>(
			(section, part) => (section as Record<string, unknown> | undefined)?.[part],
			this.plugin.settings
		);
		if (key === ADDITIONAL_PATHS_KEY) {
			return (value as string[]).join(', ');
		}
		if (key === TEMPLATE_KEY) {
			// Older versions saved the name without extension
			return path.basename(this.plugin.templateManager.getTemplatePath(value as string));
		}
		return value;
	}

	async setControlValue(key: string, value: unknown): Promise<void> {
		const parts = key.split('.');
		const name = parts.pop()!;
		const section = parts.reduce<Record<string, unknown>>(
			(current, part) => current[part] as Record<string, unknown>,
			this.plugin.settings as unknown as Record<string, unknown>
		);
		section[name] = key === ADDITIONAL_PATHS_KEY
			? String(value).split(',').map(dir => dir.trim()).filter(Boolean)
			: value;
		await this.plugin.saveSettings();
	}

	private createFontPage(name: string, desc: string, key: 'body' | 'heading' | 'monospace'): SettingDefinitionPage {
		const { fonts } = this.plugin.settings.typography;
		return {
			type: 'page',
			name,
			desc,
			displayValue: () => fonts[key] || 'Template default',
			page: () => new FontListPage({
				title: name,
				value: fonts[key],
				getAvailableFonts: () => this.plugin.getCachedFonts(),
				onChange: async value => {
					fonts[key] = value;
					await this.plugin.saveSettings();
				}
			}, () => this.update())
		};
	}

	private getTemplateOptions(): Record<string, string> {
		const current = this.getControlValue(TEMPLATE_KEY) as string;
		const names = this.templates.includes(current) ? this.templates : [current, ...this.templates];
		return Object.fromEntries(names.map(name => [name, name.replace(/\.typ$/, '')]));
	}

	/** Definitions are synchronous, so render again once the templates are known */
	private async loadTemplates(): Promise<void> {
		const templates = (await this.plugin.templateManager.getAvailableTemplates()).filter(name => name !== WRAPPER_TEMPLATE);
		if (templates.join() !== this.templates.join()) {
			this.templates = templates;
			this.update();
		}
	}
}
