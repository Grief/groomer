import {ESLint, type Linter}                       from 'eslint';
import {readFile, writeFile}                       from 'node:fs/promises';
import type {GroomerOptions}                       from './arguments.ts';
import {canLint, fixFiles, formatFiles}            from './bun.ts';
import configLookup                                from './config-file.cts';
import {changedSinceHead, expandPaths, isLintable} from './files.ts';
import pretty                                      from './pretty.cts';

const FormatRuleId = 'groomer/format';
const UnformattedMessage = 'File is not groomed, run groomer --fix';

async function runPrettier(files: string[], write: boolean): Promise<Map<string, string>> {
  const prettied = new Map<string, string>();

  for (const file of files) {
    const source = await readFile(file, 'utf8');
    const groomed = await pretty(source, file);
    if (groomed === source) continue;

    prettied.set(file, groomed);
    if (write) await writeFile(file, groomed);
  }

  return prettied;
}

async function ungroomedFiles(fixer: ESLint, files: string[], lintable: Set<string>, prettied: Map<string, string>): Promise<string[]> {
  const ungroomed: string[] = [];

  for (const file of files) {
    if (!lintable.has(file)) {
      if (prettied.has(file)) ungroomed.push(file);
      continue;
    }

    const source = await readFile(file, 'utf8');
    const input = prettied.get(file) ?? source;
    const [result] = await fixer.lintText(input, {filePath: file, warnIgnored: false});
    if ((result?.output ?? input) !== source) ungroomed.push(file);
  }

  return ungroomed;
}

function ungroomedResult(file: string): ESLint.LintResult {
  return {
    filePath:            file,
    messages:            [{ruleId: FormatRuleId, severity: 1, message: UnformattedMessage, line: 1, column: 1}],
    suppressedMessages:  [],
    errorCount:          0,
    fatalErrorCount:     0,
    warningCount:        1,
    fixableErrorCount:   0,
    fixableWarningCount: 0,
    usedDeprecatedRules: [],
  };
}

function withUngroomed(results: ESLint.LintResult[], ungroomed: string[]): ESLint.LintResult[] {
  const merged = [...results];

  for (const file of ungroomed) {
    const existing = merged.find(result => result.filePath === file);
    if (existing) {
      existing.messages = [...ungroomedResult(file).messages, ...existing.messages];
      existing.warningCount += 1;
    } else merged.push(ungroomedResult(file));
  }

  return merged.sort((left, right) => left.filePath.localeCompare(right.filePath));
}

function countOf(results: ESLint.LintResult[], key: 'errorCount' | 'warningCount'): number {
  return results.reduce((total, result) => total + result[key], 0);
}

async function lintableFiles(eslint: ESLint, files: string[], explicit: Set<string>): Promise<Set<string>> {
  const lintable = new Set<string>();

  for (const file of files.filter(isLintable)) if (explicit.has(file) || !await eslint.isPathIgnored(file)) lintable.add(file);

  return lintable;
}

function fixWithBun(options: GroomerOptions, paths: string[], named: boolean, cwd: string): number {
  const formatStatus = formatFiles(paths, cwd);
  if (formatStatus !== 0) return formatStatus;

  const lintable = named ? paths : paths.filter(isLintable);
  if (lintable.length === 0) return 0;

  const reportFlags = ['--format', options.format];
  if (options.quiet) reportFlags.push('--quiet');
  if (!options.warnIgnored) reportFlags.push('--no-warn-ignored');
  if (options.maxWarnings >= 0) reportFlags.push(`--max-warnings=${options.maxWarnings}`);
  return fixFiles(lintable, cwd, options.config, reportFlags);
}

export async function runGroomer(options: GroomerOptions): Promise<number> {
  const cwd = process.cwd();
  const named = options.paths.length > 0;
  const requested = named ? options.paths : changedSinceHead();
  const {files, explicit} = await expandPaths(requested, named);

  if (files.length === 0) {
    console.error(named ? 'groomer: nothing to do, no such files' : 'groomer: nothing to do, no changes since HEAD');
    return 0;
  }

  if (options.fix && canLint()) return fixWithBun(options, named ? options.paths : files, named, cwd);

  const configFile = options.config ?? configLookup.findEslintConfig(cwd);
  const builtinConfig: Linter.Config[] | undefined = configFile ? undefined : (await import('./config/eslint.ts')).default;
  function eslintOf(fix: boolean) {
    return new ESLint({
      cwd,
      fix,
      warnIgnored:        options.warnIgnored,
      overrideConfigFile: configFile ?? true,
      overrideConfig:     builtinConfig,
    });
  }

  const eslint = eslintOf(options.fix);
  const lintable = await lintableFiles(eslint, files, explicit);
  const prettied = await runPrettier(files, options.fix);

  const linted = lintable.size > 0 ? await eslint.lintFiles([...lintable]) : [];
  if (options.fix) await ESLint.outputFixes(linted);

  const ungroomed = options.fix || options.quiet ? [] : await ungroomedFiles(eslintOf(true), files, lintable, prettied);
  const reported = options.quiet ? ESLint.getErrorResults(linted) : withUngroomed(linted, ungroomed);

  const formatter = await eslint.loadFormatter(options.format);
  const report = await formatter.format(reported);
  if (report) process.stdout.write(report.endsWith('\n') ? report : `${report}\n`);

  if (countOf(reported, 'errorCount') > 0) return 1;
  if (options.maxWarnings >= 0 && countOf(reported, 'warningCount') > options.maxWarnings) return 1;
  return 0;
}
