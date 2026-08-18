import path = require('node:path');
import eslint = require('eslint');
import configFile = require('./config-file.cts');
import pretty = require('./pretty.cts');

type Options = eslint.ESLint.Options;
type LintTextOptions = {filePath?: string; warnIgnored?: boolean};

async function builtinConfig(): Promise<eslint.Linter.Config[]> {
  return (await import('./config/eslint.ts')).default;
}

async function optionsFor(options: Options, filePath: string | undefined): Promise<Options> {
  if (options.overrideConfigFile !== undefined || options.overrideConfig !== undefined) return options;

  const from = filePath === undefined ? options.cwd ?? process.cwd() : path.dirname(filePath);
  if (configFile.findEslintConfig(from) !== undefined) return options;

  return {
    ...options,
    cwd:                options.cwd ?? configFile.packageRoot(from) ?? from,
    overrideConfigFile: true,
    overrideConfig:     await builtinConfig(),
  };
}

class ESLint {
  static readonly version = eslint.ESLint.version;
  static readonly outputFixes = eslint.ESLint.outputFixes;
  static readonly getErrorResults = eslint.ESLint.getErrorResults;

  private readonly options: Options;
  private engine:           eslint.ESLint | undefined;

  constructor(options: Options = {}) {
    this.options = options;
  }

  private async engineFor(filePath: string | undefined): Promise<eslint.ESLint> {
    if (this.engine === undefined) this.engine = new eslint.ESLint(await optionsFor(this.options, filePath));
    return this.engine;
  }

  async isPathIgnored(filePath: string): Promise<boolean> {
    const engine = await this.engineFor(filePath);
    return engine.isPathIgnored(filePath);
  }

  async calculateConfigForFile(filePath: string): Promise<unknown> {
    const engine = await this.engineFor(filePath);
    return engine.calculateConfigForFile(filePath);
  }

  async lintFiles(patterns: string | string[]): Promise<eslint.ESLint.LintResult[]> {
    const first = Array.isArray(patterns) ? patterns[0] : patterns;
    const engine = await this.engineFor(first);
    return engine.lintFiles(patterns);
  }

  async lintText(code: string, options?: LintTextOptions): Promise<eslint.ESLint.LintResult[]> {
    const filePath = options?.filePath;
    const engine = await this.engineFor(filePath);
    if (this.options.fix !== true || filePath === undefined) return engine.lintText(code, options);

    const prettied = await pretty(code, filePath);
    const results = await engine.lintText(prettied, options);
    for (const result of results) {
      const groomed = result.output ?? prettied;
      result.output = groomed === code ? undefined : groomed;
    }

    return results;
  }
}

export = {ESLint};
