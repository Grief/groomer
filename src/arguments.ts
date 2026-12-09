const DefaultFormat = 'stylish';
const WholeProject = '.';

export interface GroomerOptions {
  paths:       string[];
  fix:         boolean;
  changed:     boolean;
  format:      string;
  warnIgnored: boolean;
  quiet:       boolean;
  color?:      boolean;
  config?:     string;
  maxWarnings: number;
  help:        boolean;
  version:     boolean;
}

interface Reader {
  argv:  string[];
  index: number;
}

function valueOf(reader: Reader, inlineValue: string | undefined): string | undefined {
  if (inlineValue !== undefined) return inlineValue;
  const next = reader.argv[reader.index + 1];
  if (next === undefined || next.startsWith('-')) return undefined;
  reader.index += 1;
  return next;
}

const Flags: Record<string, Partial<GroomerOptions>> = {
  '--fix':             {fix: true},
  '--fix-dry-run':     {fix: true},
  '--no-fix':          {fix: false},
  '--changed':         {changed: true},
  '--warn-ignored':    {warnIgnored: true},
  '--no-warn-ignored': {warnIgnored: false},
  '--quiet':           {quiet: true},
  '--color':           {color: true},
  '--no-color':        {color: false},
  '-h':                {help: true},
  '--help':            {help: true},
  '-v':                {version: true},
  '--version':         {version: true},
};

const ValuedOptions = new Set(['-f', '--format', '-c', '--config', '--max-warnings', '--ext', '--rulesdir', '--resolve-plugins-relative-to']);

function applyValue(options: GroomerOptions, name: string, value: string | undefined) {
  switch (name) {
    case '-f':
    case '--format':
      options.format = value ?? DefaultFormat;
      break;
    case '-c':
    case '--config':
      options.config = value;
      break;
    case '--max-warnings':
      options.maxWarnings = Number(value ?? -1);
      break;
    default:
  }
}

export function parseArguments(argv: string[]): GroomerOptions {
  const options: GroomerOptions = {
    paths:       [],
    fix:         false,
    changed:     false,
    format:      DefaultFormat,
    warnIgnored: true,
    quiet:       false,
    maxWarnings: -1,
    help:        false,
    version:     false,
  };

  const reader: Reader = {argv, index: 0};

  while (reader.index < argv.length) {
    const argument = argv[reader.index];
    const separator = argument.indexOf('=');
    const name = separator < 0 ? argument : argument.slice(0, separator);
    const inlineValue = separator < 0 ? undefined : argument.slice(separator + 1);
    const flag = Flags[name];

    if (flag) Object.assign(options, flag);
    else if (ValuedOptions.has(name)) applyValue(options, name, valueOf(reader, inlineValue));
    else if (name.startsWith('-')) {
      console.error(`groomer: ignoring unsupported option ${name}`);
      valueOf(reader, inlineValue);
    } else options.paths.push(argument);

    reader.index += 1;
  }

  if (options.paths.length === 0 && !options.changed) options.paths.push(WholeProject);

  return options;
}

export const HelpText = `Usage: groomer [options] [file.ts] [dir] ...

Runs prettier and then eslint, both with groomer's own configuration unless the
project carries its own. With no paths, works on the whole project.

Options:
  --fix                  rewrite the files instead of only reporting
  --changed              with no paths, only the files changed since HEAD, untracked included
  -f, --format <name>    eslint formatter to print the report with (default: ${DefaultFormat})
  -c, --config <path>    eslint configuration file to use
  --no-warn-ignored      drop the warnings about explicitly passed ignored files
  --quiet                report errors only
  --max-warnings <n>     exit with 1 once the warning count is above n
  --color, --no-color    force the report colors on or off
  -h, --help             print this
  -v, --version          print the groomer version
`;
