import { createHash } from 'node:crypto';
import { copyFileSync, createReadStream, lstatSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

function run(command: string, args: string[]) {
  const result = spawnSync(command, args, { encoding: 'utf8' });
  if (result.error || result.status !== 0) throw new Error(result.error?.message || result.stderr || `${command} failed`);
  return result.stdout.trim();
}

export async function fileSha256(file: string): Promise<string> {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(file)) hash.update(chunk as Buffer);
  return hash.digest('hex');
}

/** The synced bundle has no framework links: those remain sealed inside runtime.zip. */
export function assertPortableFiles(directory: string): void {
  const stat = lstatSync(directory);
  if (stat.isSymbolicLink()) throw new Error(`Portable bundle contains a symlink: ${directory}`);
  if (stat.isDirectory()) for (const name of readdirSync(directory)) assertPortableFiles(join(directory, name));
}

export function portableInfo(version: string, hash: string, minimumSystemVersion = '12.0') {
  if (!/^\d+\.\d+\.\d+(?:-[\w.-]+)?$/.test(version) || !/^[a-f0-9]{64}$/.test(hash)) throw new Error('Invalid portable manifest');
  if (!/^\d+(\.\d+){1,2}$/.test(minimumSystemVersion)) throw new Error('Invalid minimum macOS version');
  return {
    CFBundleIdentifier: 'com.mathmonster.battle.launcher', CFBundleExecutable: 'MathMonsterLauncher',
    CFBundleName: 'Math Monster Brawl', CFBundleDisplayName: 'Math Monster Brawl', CFBundleIconFile: 'icon.icns',
    CFBundlePackageType: 'APPL', CFBundleVersion: version, CFBundleShortVersionString: version,
    LSMinimumSystemVersion: minimumSystemVersion, LSUIElement: true, NSHighResolutionCapable: true, MMBRuntimeSHA256: hash,
  };
}

export async function createPortableApp(runtime: string, output: string, version: string, arch: 'arm64' | 'x64' | 'universal') {
  if (process.platform !== 'darwin') throw new Error('The portable launcher must be built on macOS');
  if (!['arm64', 'x64', 'universal'].includes(arch)) throw new Error('Invalid portable architecture');
  const contents = join(output, 'Contents'), resources = join(contents, 'Resources'), macos = join(contents, 'MacOS');
  mkdirSync(resources, { recursive: true }); mkdirSync(macos);
  const payload = join(resources, 'runtime.zip');
  run('/usr/bin/ditto', ['-c', '-k', '--sequesterRsrc', '--keepParent', runtime, payload]);
  const hash = await fileSha256(payload);
  copyFileSync(join(runtime, 'Contents/Resources/icon.icns'), join(resources, 'icon.icns'));
  const minimumSystemVersion = run('/usr/bin/plutil', ['-extract', 'LSMinimumSystemVersion', 'raw', '-o', '-', join(runtime, 'Contents/Info.plist')]);
  const json = join(contents, 'info.json'); writeFileSync(json, JSON.stringify(portableInfo(version, hash, minimumSystemVersion)));
  run('/usr/bin/plutil', ['-convert', 'xml1', '-o', join(contents, 'Info.plist'), json]); rmSync(json);
  const architectures = arch === 'universal' ? ['-arch', 'arm64', '-arch', 'x86_64'] : ['-arch', arch === 'x64' ? 'x86_64' : 'arm64'];
  run('/usr/bin/xcrun', ['clang', ...architectures, '-mmacosx-version-min=11.0', '-fobjc-arc', '-O2', '-Wall', '-Wextra',
    '-Wno-deprecated-declarations', '-framework', 'Cocoa',
    fileURLToPath(new URL('../electron/portable-launcher.m', import.meta.url)), '-o', join(macos, 'MathMonsterLauncher')]);
  assertPortableFiles(output);
  run('/usr/bin/codesign', ['--force', '--sign', '-', output]);
  run('/usr/bin/codesign', ['--verify', '--deep', '--strict', output]);
  return hash;
}
