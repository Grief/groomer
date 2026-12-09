import {spawnSync}             from 'node:child_process';
import {readdir, stat}         from 'node:fs/promises';
import {existsSync, lstatSync} from 'node:fs';
import {join, resolve}         from 'node:path';

const SkippedDirectories = new Set(['.git', 'node_modules']);

export const LintableExtensions = ['.ts', '.tsx', '.mts', '.cts', '.js', '.jsx', '.mjs', '.cjs'];

export function changedSinceHead(): string[] {
  const tracked = spawnSync('git', ['diff', '--name-only', 'HEAD'], {encoding: 'utf8'});
  const untracked = spawnSync('git', ['ls-files', '--others', '--exclude-standard'], {encoding: 'utf8'});
  const lines = [tracked.stdout ?? '', untracked.stdout ?? ''].join('\n').split('\n');
  return lines.map(line => line.trim()).filter(line => line.length > 0);
}

function addUnignored(directory: string, into: string[]): boolean {
  const args = ['ls-files', '--cached', '--others', '--exclude-standard', '-z', '--', directory];
  const listed = spawnSync('git', args, {encoding: 'utf8', maxBuffer: Infinity});
  if (listed.status !== 0) return false;

  for (const name of listed.stdout.split('\0')) if (name.length > 0 && lstatSync(name, {throwIfNoEntry: false})?.isFile()) into.push(name);
  return true;
}

async function collect(directory: string, into: string[]) {
  const entries = await readdir(directory, {withFileTypes: true});
  for (const entry of entries)
    if (entry.isDirectory()) {
      if (SkippedDirectories.has(entry.name)) continue;
      await collect(join(directory, entry.name), into);
    } else if (entry.isFile()) into.push(join(directory, entry.name));
}

export interface ExpandedPaths {
  files:    string[];
  explicit: Set<string>;
}

export async function expandPaths(paths: string[], named: boolean): Promise<ExpandedPaths> {
  const files: string[] = [];
  const explicit = new Set<string>();

  for (const path of paths) {
    if (!existsSync(path)) continue;
    const entry = await stat(path);
    if (entry.isDirectory()) {
      if (!addUnignored(path, files)) await collect(path, files);
    } else {
      files.push(path);
      if (named) explicit.add(resolve(path));
    }
  }

  return {files: [...new Set(files.map(file => resolve(file)))], explicit};
}

export function isLintable(file: string): boolean {
  return LintableExtensions.some(extension => file.endsWith(extension));
}
