/**
 * `taskwatch version` command.
 */

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

export interface VersionInfo {
  name: string;
  version: string;
  nodeVersion: string;
}

export function getVersion(): VersionInfo {
  try {
    const __dirname = dirname(fileURLToPath(import.meta.url));
    const pkgPath = join(__dirname, '..', 'package.json');
    const pkg = JSON.parse(readFileSync(pkgPath, 'utf-8'));
    return {
      name: pkg.name ?? 'taskwatch',
      version: pkg.version ?? '0.0.0',
      nodeVersion: process.versions.node,
    };
  } catch {
    return {
      name: 'taskwatch',
      version: '0.0.0',
      nodeVersion: process.versions.node,
    };
  }
}

export async function versionCommand(): Promise<void> {
  const info = getVersion();
  console.log(`${info.name} v${info.version}`);
  console.log(`Node.js: ${info.nodeVersion}`);
}
