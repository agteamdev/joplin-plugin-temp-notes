# Contributing

Thanks for helping. Bug reports, translations and pull requests are welcome.

## Development setup

```bash
npm install
npm run dist        # builds publish/joplin-plugin-temp-notes.jpl
npm run typecheck   # TypeScript check without building
npm test            # unit tests (they use a small fake of the Joplin API, no Joplin needed)
```

`npm run dist` also writes a copy with the version in its name to `release/`, for example
`release/joplin-plugin-temp-notes-0.2.1.jpl`. That folder is not part of the npm package and is ignored by git.

To try the plugin in Joplin, use `Tools > Options > Plugins > Install from file` with the `.jpl` file, or load the project
folder in [development mode](https://joplinapp.org/help/api/references/development_mode).

## Tests

Tests live in `tests/` and run against `tests/fake-api`, an in-memory stand-in for the Joplin API. It is deliberately
strict where the real API is (for example, query flags such as `permanent` must be the string `'1'`). If you change behaviour,
add or update a test. If you find that the fake behaves differently from real Joplin, fix the fake first.

## Translations

The interface strings are in `src/locales/`. To add a language:

1. Copy `src/locales/en.ts` to `src/locales/<code>.ts` (for example `de.ts`) and translate the values. Keep the keys and the
   `{placeholders}` exactly as they are.
2. Register the new file in `src/i18n.ts` (the `dictionaries` object).
3. Run `npm test`. It fails if a key is missing, a string is empty or a placeholder differs.

The plugin picks the language from the Joplin language setting and falls back to English.

## Releases

Releases are made by the maintainer. In short: bump the version (`npm run updateVersion`), update `CHANGELOG.md`, run
`npm run release:check`, attach the file from `release/` to the GitHub release, then `npm publish`.
