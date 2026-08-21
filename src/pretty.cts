import prettier = require('prettier');
import prettierOptions = require('./config/prettier-options.cts');

const PrettierIgnoreFiles = ['.gitignore', '.prettierignore'];

async function pretty(code: string, filePath: string): Promise<string> {
  const info = await prettier.getFileInfo(filePath, {ignorePath: PrettierIgnoreFiles});
  if (info.ignored || info.inferredParser === null) return code;

  const projectConfig = await prettier.resolveConfig(filePath, {editorconfig: true});
  return prettier.format(code, {...prettierOptions, ...projectConfig, filepath: filePath});
}

export = pretty;
