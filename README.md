# groomer

Prettier and then eslint over the same files, behind an eslint-shaped CLI.

The order is the point: import and object-key alignment comes from eslint
(`arca/import-align`, `key-spacing: {align: 'value'}`), prettier flattens it, and
eslint restores the canonical aligned form. Running the two by hand in that order
is what this replaces — and because the binary is called `eslint`, an IDE that
only knows how to drive eslint drives the whole pipeline instead.

## Install

```sh
bun add -d groomer      # npm i -D groomer
```

Drop the project's own `eslint` and `prettier` first: the package carries both,
plus every plugin its configuration needs. The binary it installs is `groomer`.

It deliberately does **not** take the `eslint` name in `node_modules`. Taking it
is possible — the package would have to re-export the whole eslint API, because
the plugins reach for `eslint/use-at-your-own-risk` themselves and would
otherwise land in a package that does not have it — but an IDE still has to be
pointed at the package by hand, so the facade buys nothing and costs a package
that shadows eslint for everything in the project. That version lives on the
`facade` branch.

## Use

```sh
groomer                 # the whole project, report only
groomer --fix           # the same, rewritten
groomer --fix --changed # only the files changed since HEAD, untracked included
groomer --fix src bin   # named paths, directories walked
groomer --format json   # an eslint-shaped report on stdout
```

`--fix`, `--changed`, `-f/--format`, `-c/--config`, `--no-warn-ignored`, `--quiet`,
`--max-warnings`, `--color/--no-color` behave as eslint's. Exit status is 1 on
an error (or above `--max-warnings`), 2 on a crash.

Without `--fix`, a file prettier would rewrite is reported as one warning,
`groomer/format`, alongside the eslint messages — the report on stdout stays
the formatter's output alone, so `--format json` parses.

`--fix` hands the work to `bun fmt` and `bun lint --fix` when the `bun` on the
`PATH` (or the binary named by `GROOMER_BUN`) has a `lint` command: the same
configuration, the same result, several times faster. Without such a bun it runs
prettier and eslint itself. The report without `--fix` and the API an IDE calls
always run prettier and eslint in-process.

## Configuration

Both configurations live in the package. They differ in how a project's own
configuration meets them: any `eslint.config.*` in the working directory
**replaces** the shipped eslint configuration, while a prettier configuration
resolved for a file — including an `.editorconfig` — is **merged over** the
shipped options, so a project that only wants `proseWrap` keeps the rest.
`.prettierignore` and `.gitignore` are honoured as prettier's CLI honours them.

A `.prettierrc` asking for one option leaves `printWidth`, `singleQuote` and the
rest as shipped:

```json
{"overrides": [{"files": "*.md", "options": {"proseWrap": "always"}}]}
```

To extend the eslint configuration rather than replace it:

```js
// eslint.config.js
import base from 'groomer/eslint';

export default [...base, {ignores: ['**/public']}];
```

`groomer/prettier` exports the prettier options for a configuration that would
rather spread them itself.

## IntelliJ

Point _Settings | Languages & Frameworks | JavaScript | Code Quality Tools |
ESLint_ at the manual configuration, with **ESLint package** set to
`<project>/node_modules/groomer`. The automatic configuration looks for
`node_modules/eslint` and would find the real eslint there, which runs without
prettier.

The IDE does not run the binary: it `require()`s that package, reads `.ESLint`
off it, and calls `new ESLint(options)` → `isPathIgnored()` →
`lintText(content, {filePath})`, with `fix: true` added for _Run eslint --fix on
save_. The package exports exactly that class: **with `fix` it runs prettier over
the editor's content first** and returns the pipeline's result as `output`;
**without `fix` it lints the content untouched**, so message positions match the
buffer the user is looking at rather than a reformatted copy of it. A project
with no `eslint.config.*` of its own gets the shipped configuration instead of
the _Could not find config file_ the real eslint would raise.

That is also why the version starts at 10: the IDE picks its code path from the
package's `version` field — below 8 it drives the package as eslint 6/7 through
`CLIEngine`, which no eslint this recent still has. The major tracks the eslint
the package carries.
