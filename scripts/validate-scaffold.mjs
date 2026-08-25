#!/usr/bin/env node
/**
 * Validate all YAML workflow files in the agentwatch monorepo.
 */

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

// Minimal YAML validation: check for obvious syntax issues
// In CI these are validated by GitHub Actions automatically
function validateYaml(filePath: string): { valid: boolean; error?: string } {
  try {
    const content = readFileSync(filePath, 'utf-8');
    // Basic YAML sanity checks
    const lines = content.split('\n');
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      // Check for tabs (YAML forbids tabs for indentation)
      if (line.startsWith('\t')) {
        return { valid: false, error: `Tab indentation at line ${i + 1}` };
      }
    }
    return { valid: true };
  } catch (e: any) {
    return { valid: false, error: e.message };
  }
}

const yamlDir = join(process.cwd(), '.github');
const workflowDir = join(yamlDir, 'workflows');
const filesToValidate = [
  join(yamlDir, 'dependabot.yml'),
  join(yamlDir, 'security-patterns.json'),
  join(workflowDir, 'ci.yml'),
  join(workflowDir, 'release.yml'),
  '.changeset/config.json',
  'package.json',
  'pnpm-workspace.yaml',
  'tsconfig.json',
  'vitest.config.ts',
];

let allValid = true;
for (const file of filesToValidate) {
  const result = validateYaml(file);
  if (!result.valid) {
    console.error(`❌ INVALID: ${file} — ${result.error}`);
    allValid = false;
  } else {
    console.log(`✅ OK: ${file}`);
  }
}

// Also validate JSON files
const jsonFiles = [
  '.changeset/config.json',
  '.github/security-patterns.json',
  'package.json',
  'tsconfig.json',
  'packages/core/package.json',
  'packages/circuit-breaker/package.json',
  'packages/trace/package.json',
  'packages/sdk/package.json',
  'packages/sdk/mcp-trace-server/package.json',
  'packages/qa/package.json',
  'cli/package.json',
  'apps/dashboard/package.json',
  'apps/studio/package.json',
];

for (const file of jsonFiles) {
  try {
    JSON.parse(readFileSync(file, 'utf-8'));
    console.log(`✅ JSON OK: ${file}`);
  } catch (e: any) {
    console.error(`❌ JSON INVALID: ${file} — ${e.message}`);
    allValid = false;
  }
}

if (allValid) {
  console.log('\n✅ All validation checks passed.');
} else {
  console.error('\n❌ Some validation checks failed.');
  process.exit(1);
}
