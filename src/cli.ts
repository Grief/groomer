import {createRequire}            from 'node:module';
import {HelpText, parseArguments} from './arguments.ts';

const options = parseArguments(process.argv.slice(2));

if (options.color === false) process.env.NO_COLOR = '1';
if (options.color === true) process.env.FORCE_COLOR = '1';

if (options.help) {
  process.stdout.write(HelpText);
  process.exit(0);
}

if (options.version) {
  const {version} = createRequire(import.meta.url)('../package.json');
  process.stdout.write(`groomer ${version}\n`);
  process.exit(0);
}

const {runGroomer} = await import('./run.ts');

try {
  process.exitCode = await runGroomer(options);
} catch (error) {
  console.error(error instanceof Error ? error.stack ?? error.message : error);
  process.exitCode = 2;
}
