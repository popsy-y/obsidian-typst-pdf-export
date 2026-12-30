/**
 * Single source of truth for locating external tools and building the
 * environment they run in.
 *
 * GUI applications do not inherit the PATH of an interactive shell, so tools
 * installed through a version manager such as mise are usually invisible to
 * Obsidian. mise in particular may activate a tool only for certain folders
 * (through a `mise.toml`), so it has to be asked from the vault's folder.
 */

import { spawnSync } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import { DEPENDENCY_CONSTANTS } from './constants';

export interface LocateOptions {
	/** Extra directories to search, ahead of PATH */
	additionalPaths?: string[];
	/** Folder whose mise configuration applies (the vault root) */
	workingDirectory?: string;
}

const MISE_TIMEOUT_MS = 10000;

export class ExecutableLocator {
	/**
	 * Resolve a tool to something that can be spawned.
	 * Order: configured path, additional paths, PATH, common directories, mise.
	 * Returns the bare name when nothing was found.
	 */
	static resolve(userPath: string | undefined, defaultName: string, options: LocateOptions = {}): string {
		const configured = userPath?.trim() ?? '';
		const name = configured || defaultName;

		// Anything containing a separator is a path, not a name to search for
		const found = /[\\/]/.test(name) ? name : this.findInDirectories(name, this.getSearchDirectories(options.additionalPaths));

		if (found && !this.isMiseShim(found)) {
			return found;
		}

		// A shim only works when run from a folder where mise activates the tool,
		// so replace it with the real executable whenever mise can tell us.
		const toolName = found ? path.basename(found).replace(/\.(exe|cmd)$/i, '') : name;
		return this.findWithMise(toolName, options)
			?? this.findInDirectories(name, this.getSearchDirectories(options.additionalPaths).filter(dir => !this.isMiseShim(dir + path.sep)))
			?? found
			?? name;
	}

	/**
	 * Environment for child processes, with the search directories on PATH.
	 */
	static buildEnvironment(additionalPaths: string[] = [], baseEnv: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv {
		const env: NodeJS.ProcessEnv = {};
		for (const [key, value] of Object.entries(baseEnv)) {
			// Windows spells it "Path"; a copy holding both spellings is ambiguous
			if (key.toUpperCase() !== 'PATH') {
				env[key] = value;
			}
		}
		env.PATH = this.getSearchDirectories(additionalPaths, baseEnv).join(this.getPathDelimiter());
		return env;
	}

	/**
	 * Directories to search, in priority order and without duplicates.
	 */
	static getSearchDirectories(additionalPaths: string[] = [], baseEnv: NodeJS.ProcessEnv = process.env): string[] {
		const isWindows = process.platform === 'win32';
		const home = baseEnv.HOME || baseEnv.USERPROFILE || '';
		const pathKey = Object.keys(baseEnv).find(key => key.toUpperCase() === 'PATH');
		const inherited = (pathKey ? baseEnv[pathKey] : undefined) ?? '';

		const directories = [
			...additionalPaths,
			...inherited.split(this.getPathDelimiter()),
			...(home ? DEPENDENCY_CONSTANTS.COMMON_PATHS.HOME_RELATIVE.map(dir => home + dir) : []),
			...(isWindows ? this.getWindowsDirectories(baseEnv) : DEPENDENCY_CONSTANTS.COMMON_PATHS.ABSOLUTE)
		]
			.map(dir => dir.trim())
			// The default settings contain Unix directories, meaningless on Windows
			.filter(dir => dir !== '' && !(isWindows && dir.startsWith('/')));

		return [...new Set(directories)];
	}

	private static getPathDelimiter(): string {
		return process.platform === 'win32' ? ';' : ':';
	}

	private static getWindowsDirectories(env: NodeJS.ProcessEnv): string[] {
		const { LOCALAPPDATA, APPDATA, USERPROFILE } = env;
		return [
			'C:\\Program Files\\Typst',
			'C:\\Program Files (x86)\\Typst',
			'C:\\tools\\typst',
			LOCALAPPDATA ? `${LOCALAPPDATA}\\Programs\\Typst` : '',
			LOCALAPPDATA ? `${LOCALAPPDATA}\\Pandoc` : '',
			LOCALAPPDATA ? `${LOCALAPPDATA}\\Microsoft\\WinGet\\Links` : '',
			LOCALAPPDATA ? `${LOCALAPPDATA}\\mise\\bin` : '',
			APPDATA ? `${APPDATA}\\Typst` : '',
			USERPROFILE ? `${USERPROFILE}\\scoop\\shims` : ''
		];
	}

	private static findInDirectories(name: string, directories: string[]): string | null {
		// Only real executables: Node refuses to spawn .cmd/.bat without a shell
		const candidates = process.platform === 'win32' && !/\.(exe|com)$/i.test(name)
			? [`${name}.exe`, `${name}.com`]
			: [name];

		for (const directory of directories) {
			for (const candidate of candidates) {
				const fullPath = path.join(directory, candidate);
				if (this.isExecutable(fullPath)) {
					return fullPath;
				}
			}
		}
		return null;
	}

	private static isExecutable(filePath: string): boolean {
		try {
			if (!fs.statSync(filePath).isFile()) {
				return false;
			}
			fs.accessSync(filePath, fs.constants.X_OK);
			return true;
		} catch {
			return false;
		}
	}

	private static isMiseShim(filePath: string): boolean {
		return /[\\/]mise[\\/]shims[\\/]/i.test(filePath);
	}

	/**
	 * Ask mise for the real executable behind a tool.
	 */
	private static findWithMise(name: string, options: LocateOptions): string | null {
		const mise = this.findInDirectories('mise', this.getSearchDirectories(options.additionalPaths));
		if (!mise) {
			return null;
		}

		const result = spawnSync(mise, ['which', name], {
			encoding: 'utf8',
			cwd: options.workingDirectory,
			env: this.buildEnvironment(options.additionalPaths),
			timeout: MISE_TIMEOUT_MS,
			windowsHide: true
		});

		const found = result.status === 0 ? result.stdout.trim() : '';
		return found && this.isExecutable(found) ? found : null;
	}
}
