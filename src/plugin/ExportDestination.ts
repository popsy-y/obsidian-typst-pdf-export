/**
 * Asks where to save exported PDFs, using the system's own dialogs
 */

import * as electron from 'electron';
import { promises as fs } from 'fs';
import * as path from 'path';
import { TFile } from 'obsidian';
import type { obsidianTypstPDFExport } from '../../main';
import { PathUtils } from '../core/PathUtils';
import type { ExportConfig } from '../ui/modal/modalTypes';

/** Returns the path of the PDF for a note, creating its folder if needed */
export type ExportDestination = (file: TFile) => Promise<string>;

interface SystemDialog {
	showSaveDialog(options: object): Promise<{ canceled: boolean; filePath?: string }>;
	showOpenDialog(options: object): Promise<{ canceled: boolean; filePaths: string[] }>;
}

const LAST_FOLDER_KEY = 'typst-export-last-folder';

/**
 * Determine where to save the PDFs of the given notes.
 * @returns null if the user cancelled the dialog
 */
export async function chooseExportDestination(
	plugin: obsidianTypstPDFExport,
	files: TFile[],
	config: ExportConfig
): Promise<ExportDestination | null> {
	const { settings, app } = plugin;
	const outputFolder = config.outputFolder || settings.outputFolder;
	const preserveFolderStructure = config.preserveFolderStructure ?? settings.behavior.preserveFolderStructure;

	if (!settings.behavior.askForDestination) {
		return file => plugin.prepareOutputPath(file, outputFolder, preserveFolderStructure);
	}

	const { dialog } = (electron as unknown as { remote: { dialog: SystemDialog } }).remote;
	const startFolder = await findStartFolder(plugin, outputFolder);

	if (files.length === 1) {
		const { canceled, filePath } = await dialog.showSaveDialog({
			title: 'Export to PDF',
			defaultPath: path.join(startFolder, `${files[0].basename}.pdf`),
			filters: [{ name: 'PDF', extensions: ['pdf'] }],
			properties: ['showOverwriteConfirmation']
		});
		if (canceled || !filePath) return null;

		// Pandoc derives the output format from the extension
		const outputPath = filePath.toLowerCase().endsWith('.pdf') ? filePath : `${filePath}.pdf`;
		app.saveLocalStorage(LAST_FOLDER_KEY, path.dirname(outputPath));
		return () => Promise.resolve(outputPath);
	}

	const { canceled, filePaths } = await dialog.showOpenDialog({
		title: `Export ${files.length} notes to PDF`,
		defaultPath: startFolder,
		buttonLabel: 'Export here',
		properties: ['openDirectory', 'createDirectory']
	});
	if (canceled || !filePaths[0]) return null;

	const folder = filePaths[0];
	app.saveLocalStorage(LAST_FOLDER_KEY, folder);
	return async file => {
		const targetFolder = preserveFolderStructure ? path.join(folder, path.dirname(file.path)) : folder;
		await fs.mkdir(targetFolder, { recursive: true });
		return path.join(targetFolder, `${file.basename}.pdf`);
	};
}

/** The last used folder, else the output folder, else the vault */
async function findStartFolder(plugin: obsidianTypstPDFExport, outputFolder: string): Promise<string> {
	const vaultPath = new PathUtils(plugin.app).getVaultPath();
	const lastFolder = plugin.app.loadLocalStorage(LAST_FOLDER_KEY) as string | null;

	for (const folder of [lastFolder, path.join(vaultPath, outputFolder)]) {
		if (folder && await fs.access(folder).then(() => true, () => false)) {
			return folder;
		}
	}
	return vaultPath;
}
