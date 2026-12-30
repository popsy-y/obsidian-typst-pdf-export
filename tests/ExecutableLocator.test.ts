import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

const { spawnSync } = vi.hoisted(() => ({ spawnSync: vi.fn() }));
vi.mock('child_process', () => ({ spawnSync, default: { spawnSync } }));

import { ExecutableLocator } from '../src/core/ExecutableLocator';

// tests/setup.ts pretends to be macOS; these tests touch real files
const REAL_PLATFORM = path.sep === '\\' ? 'win32' : 'linux';
const IS_WINDOWS = REAL_PLATFORM === 'win32';
const DELIMITER = IS_WINDOWS ? ';' : ':';

describe('ExecutableLocator', () => {
	let root: string;
	const mockedPlatform = process.platform;
	const env = { ...process.env };

	const createTool = (dir: string, name: string): string => {
		const file = path.join(root, dir, IS_WINDOWS ? `${name}.exe` : name);
		fs.mkdirSync(path.dirname(file), { recursive: true });
		fs.writeFileSync(file, '', { mode: 0o755 });
		return file;
	};

	const setPath = (...dirs: string[]) => {
		process.env.PATH = dirs.map(dir => path.join(root, dir)).join(DELIMITER);
	};

	beforeEach(() => {
		(process as { platform: string }).platform = REAL_PLATFORM;
		root = fs.mkdtempSync(path.join(os.tmpdir(), 'locator-'));
		// Keep tools installed on this machine out of the results
		for (const key of ['HOME', 'USERPROFILE', 'LOCALAPPDATA', 'APPDATA']) {
			process.env[key] = path.join(root, 'home');
		}
		spawnSync.mockReset().mockReturnValue({ status: 1, stdout: '' });
	});

	afterEach(() => {
		(process as { platform: string }).platform = mockedPlatform;
		process.env = { ...env };
		fs.rmSync(root, { recursive: true, force: true });
	});

	it('should return one path when several directories contain the tool', () => {
		const first = createTool('a', 'faketool');
		createTool('b', 'faketool');
		setPath('a', 'b');

		expect(ExecutableLocator.resolve('', 'faketool')).toBe(first);
		expect(spawnSync).not.toHaveBeenCalled();
	});

	it('should prefer additional paths over PATH', () => {
		createTool('a', 'faketool');
		const extra = createTool('extra', 'faketool');
		setPath('a');

		expect(ExecutableLocator.resolve('', 'faketool', { additionalPaths: [path.join(root, 'extra')] })).toBe(extra);
	});

	it('should use a configured path as it is', () => {
		expect(ExecutableLocator.resolve(' /opt/custom/faketool ', 'faketool')).toBe('/opt/custom/faketool');
	});

	it('should ask mise from the vault folder when the tool is not on PATH', () => {
		const mise = createTool('bin', 'mise');
		const real = createTool('installs', 'faketool');
		setPath('bin');
		spawnSync.mockReturnValue({ status: 0, stdout: `${real}\n` });

		expect(ExecutableLocator.resolve('', 'faketool', { workingDirectory: root })).toBe(real);
		expect(spawnSync).toHaveBeenCalledWith(mise, ['which', 'faketool'], expect.objectContaining({ cwd: root }));
	});

	it('should replace a mise shim with the real executable', () => {
		createTool('bin', 'mise');
		createTool('mise/shims', 'faketool');
		const real = createTool('installs', 'faketool');
		setPath('mise/shims', 'bin');
		spawnSync.mockReturnValue({ status: 0, stdout: real });

		expect(ExecutableLocator.resolve('', 'faketool')).toBe(real);
	});

	it('should skip a shim that mise does not activate for the vault', () => {
		createTool('bin', 'mise');
		createTool('mise/shims', 'faketool');
		const system = createTool('system', 'faketool');
		setPath('mise/shims', 'bin', 'system');

		expect(ExecutableLocator.resolve('', 'faketool')).toBe(system);
	});

	it('should fall back to the bare name', () => {
		setPath('empty');
		expect(ExecutableLocator.resolve('', 'faketool')).toBe('faketool');
	});

	describe('buildEnvironment', () => {
		it('should use the Windows delimiter and drop Unix directories on Windows', () => {
			(process as { platform: string }).platform = 'win32';
			const result = ExecutableLocator.buildEnvironment(['/usr/local/bin', 'D:\\tools'], { Path: 'C:\\a;C:\\b', FOO: '1' });

			expect(result.Path).toBeUndefined();
			expect(result.FOO).toBe('1');
			expect(result.PATH?.split(';').slice(0, 3)).toEqual(['D:\\tools', 'C:\\a', 'C:\\b']);
			expect(result.PATH).not.toContain('/usr/local/bin');
		});

		it('should use the Unix delimiter elsewhere', () => {
			(process as { platform: string }).platform = 'darwin';
			const result = ExecutableLocator.buildEnvironment(['/opt/homebrew/bin'], { PATH: '/usr/bin:/bin', HOME: '/Users/me' });

			expect(result.PATH?.split(':').slice(0, 4)).toEqual(['/opt/homebrew/bin', '/usr/bin', '/bin', '/Users/me/.local/bin']);
		});
	});
});
