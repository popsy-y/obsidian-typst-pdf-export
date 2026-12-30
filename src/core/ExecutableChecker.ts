/**
 * Executable checking utilities for Obsidian Typst PDF Export plugin.
 *
 * This module provides comprehensive utilities for checking external executable
 * availability and versions. It handles:
 * - Path resolution with support for system PATH and additional paths
 * - Version detection using configurable regex patterns
 * - Both async and sync operations for different use cases
 * - Cross-platform path handling (Unix and Windows)
 */

import { spawn, spawnSync } from 'child_process';
import { ExecutableLocator } from './ExecutableLocator';
import { isVersionAtLeast } from '../utils/versionUtils';

/**
 * Information about a checked dependency executable.
 *
 * @property name - Human-readable name of the dependency (e.g., "Pandoc")
 * @property version - Detected version string, or null if unavailable
 * @property isAvailable - Whether the executable was found and executed successfully
 * @property executablePath - The resolved path to the executable
 * @property meetsMinimumVersion - Whether the version meets the minimum requirement (true if no version check performed)
 * @property minimumVersion - The minimum required version string (null if not checked)
 */
export interface DependencyInfo {
	name: string;
	version: string | null;
	isAvailable: boolean;
	executablePath: string;
	meetsMinimumVersion: boolean;
	minimumVersion: string | null;
}

/**
 * Utilities for checking executable availability and versions.
 *
 * This class provides static methods for:
 * - Resolving executable paths from user input or system PATH
 * - Augmenting PATH with common system directories
 * - Checking if executables are available
 * - Detecting executable versions using regex patterns
 *
 * All methods support additional search paths to extend the default system PATH,
 * ensuring executables can be found in non-standard locations.
 *
 * @example
 * ```typescript
 * // Resolve path to pandoc executable
 * const pandocPath = await ExecutableChecker.resolveExecutablePath(
 *   settings.pandocPath,
 *   'pandoc',
 *   settings.additionalPaths
 * );
 *
 * // Check if pandoc is available and get version
 * const info = await ExecutableChecker.checkDependency(
 *   'Pandoc',
 *   pandocPath,
 *   '--version',
 *   /pandoc (\d+\.\d+(?:\.\d+)?)/
 * );
 *
 * if (info.isAvailable) {
 *   console.log(`Pandoc ${info.version} found at ${info.executablePath}`);
 * }
 * ```
 */
export class ExecutableChecker {
	
	/**
	 * Checks if a dependency executable is available and extracts its version (async version).
	 *
	 * This method:
	 * 1. Spawns the executable with the version command (e.g., '--version')
	 * 2. Captures stdout and parses version using the provided regex
	 * 3. Optionally validates against minimum required version
	 * 4. Returns comprehensive dependency information
	 *
	 * Security: Uses spawn instead of exec to prevent command injection. Arguments
	 * are passed separately from the command.
	 *
	 * @param name - Human-readable name for the dependency (e.g., "Pandoc")
	 * @param executablePath - Path to the executable to check
	 * @param versionCommand - Command argument for version (e.g., '--version')
	 * @param versionRegex - Regex with capture group for version number
	 * @param minimumVersion - Optional minimum required version (e.g., "0.13.0")
	 * @returns DependencyInfo object with availability and version information
	 *
	 * @example
	 * ```typescript
	 * const info = await ExecutableChecker.checkDependency(
	 *   'Pandoc',
	 *   '/usr/bin/pandoc',
	 *   '--version',
	 *   /pandoc (\d+\.\d+(?:\.\d+)?)/,
	 *   '3.7.0'
	 * );
	 *
	 * if (info.isAvailable && info.meetsMinimumVersion) {
	 *   console.log(`Found ${info.name} version ${info.version}`);
	 * } else if (info.isAvailable) {
	 *   console.warn(`${info.name} ${info.version} is below minimum ${info.minimumVersion}`);
	 * } else {
	 *   console.error(`${info.name} not available at ${info.executablePath}`);
	 * }
	 * ```
	 */
	public static async checkDependency(
		name: string,
		executablePath: string,
		versionCommand: string,
		versionRegex: RegExp,
		minimumVersion: string | null = null
	): Promise<DependencyInfo> {
		try {
			// Use spawn instead of exec for security - arguments passed separately
			const stdout = await new Promise<string>((resolve, reject) => {
				const checkProcess = spawn(executablePath, versionCommand.split(' '), {
					stdio: ['pipe', 'pipe', 'pipe'],
					env: ExecutableLocator.buildEnvironment()
				});
				
				let output = '';
				let error = '';
				
				checkProcess.stdout?.on('data', (data: Buffer) => {
					output += data.toString();
				});
				
				checkProcess.stderr?.on('data', (data: Buffer) => {
					error += data.toString();
				});
				
				checkProcess.on('close', (code: number | null) => {
					if (code === 0) {
						resolve(output);
					} else {
						reject(new Error(`Command failed with code ${code}: ${error}`));
					}
				});
				
				checkProcess.on('error', (err: Error) => {
					reject(new Error(`Failed to spawn process: ${err.message}`));
				});
			});
			
			const match = stdout.match(versionRegex);
			const version = match ? match[1] : null;

			// Check version against minimum if both are available
			const meetsMinimumVersion = minimumVersion && version
				? isVersionAtLeast(version, minimumVersion)
				: true; // No minimum version check or version unavailable

			return {
				name,
				version,
				isAvailable: true,
				executablePath,
				meetsMinimumVersion,
				minimumVersion
			};
		} catch {
			return {
				name,
				version: null,
				isAvailable: false,
				executablePath,
				meetsMinimumVersion: true, // Not checking if unavailable
				minimumVersion
			};
		}
	}

	/**
	 * Performs a quick synchronous check if a dependency is available.
	 *
	 * This is a simplified version of `checkDependency` that only checks if the
	 * executable can be run successfully (exit code 0), without parsing version
	 * information. Useful for fast availability checks during initialization.
	 *
	 * @param executablePath - Path to the executable to check
	 * @param versionCommand - Command argument to test (e.g., '--version')
	 * @returns True if the executable runs successfully, false otherwise
	 *
	 * @example
	 * ```typescript
	 * const pandocAvailable = ExecutableChecker.checkDependencySync('/usr/bin/pandoc', '--version');
	 * if (!pandocAvailable) {
	 *   console.error('Pandoc not available');
	 * }
	 * ```
	 */
	public static checkDependencySync(executablePath: string, versionCommand: string): boolean {
		try {
			const result = spawnSync(executablePath, versionCommand.split(' '), {
				encoding: 'utf8',
				env: ExecutableLocator.buildEnvironment()
			});
			return result.status === 0;
		} catch {
			return false;
		}
	}
}