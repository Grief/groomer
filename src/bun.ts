import {spawnSync}     from 'node:child_process';
import {join}          from 'node:path';
import configLookup    from './config-file.cts';
import prettierOptions from './config/prettier-options.cts';

const BunBinary = process.env.GROOMER_BUN ?? 'bun';
const BuiltinEslintConfig = join(import.meta.dirname, 'config', 'eslint.js');
const LintCommand = /^\s+lint\s/mu;
const Crashed = 2;

function flagOf([name, value]: [string, unknown]): string {
  const flag = name.replace(/[A-Z]/gu, letter => `-${letter.toLowerCase()}`);
  if (value === true) return `--${flag}`;
  if (value === false) return `--no-${flag}`;
  return `--${flag}=${String(value)}`;
}

const ShippedOptionFlags = Object.entries(prettierOptions).map(flagOf);

export function canLint(): boolean {
  const help = spawnSync(BunBinary, ['--help'], {encoding: 'utf8'});
  return help.status === 0 && LintCommand.test(help.stdout);
}

export function formatFiles(paths: string[], cwd: string): number {
  const args = [
    'fmt',
    '--no-script',
    '--log-level=warn',
    '--config-precedence=file-override',
    ...ShippedOptionFlags,
    '--ignore-unknown',
    '--no-error-on-unmatched-pattern',
    ...paths,
  ];
  return spawnSync(BunBinary, args, {cwd, stdio: ['ignore', 'ignore', 'inherit']}).status ?? Crashed;
}

export function fixFiles(paths: string[], cwd: string, config: string | undefined, reportFlags: string[]): number {
  const projectConfig = config ?? (configLookup.findEslintConfig(cwd) === undefined ? BuiltinEslintConfig : undefined);
  const configFlags = projectConfig === undefined ? [] : ['--config', projectConfig];
  const args = ['lint', '--no-script', ...configFlags, '--fix', ...reportFlags, ...paths];
  return spawnSync(BunBinary, args, {cwd, stdio: 'inherit'}).status ?? Crashed;
}
