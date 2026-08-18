import fs = require('node:fs');
import path = require('node:path');

const EslintConfigFiles = ['eslint.config.js', 'eslint.config.mjs', 'eslint.config.cjs', 'eslint.config.ts', 'eslint.config.mts', 'eslint.config.cts'];

function firstExisting(directory: string, names: string[]): string | undefined {
  for (const name of names) {
    const candidate = path.join(directory, name);
    if (fs.existsSync(candidate)) return candidate;
  }

  return undefined;
}

function lookUp(from: string, names: string[]): string | undefined {
  let directory = path.resolve(from);

  for (;;) {
    const found = firstExisting(directory, names);
    if (found !== undefined) return found;

    const parent = path.dirname(directory);
    if (parent === directory) return undefined;
    directory = parent;
  }
}

function findEslintConfig(from: string): string | undefined {
  return lookUp(from, EslintConfigFiles);
}

function packageRoot(from: string): string | undefined {
  const manifest = lookUp(from, ['package.json']);
  return manifest === undefined ? undefined : path.dirname(manifest);
}

export = {findEslintConfig, packageRoot};
