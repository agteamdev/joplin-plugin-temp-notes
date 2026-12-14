'use strict';

// Makes a copy of the built plugin with the version in its name, in release/ (not in publish/).
//
//   publish/<id>.jpl          what npm publishes and the Joplin plugin catalog reads - never renamed
//   release/<id>-<version>.jpl  the copy to attach to a GitHub release
//
// Runs automatically after `npm run dist` (npm "postdist" hook) and never fails the build.
// `npm run release:check` runs it with --strict: it fails if the versions disagree or the build is missing.

const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const strict = process.argv.includes('--strict');

function fail(message) {
	console.error(`[release-asset] ${message}`);
	process.exit(strict ? 1 : 0);
}

const manifest = JSON.parse(fs.readFileSync(path.join(root, 'src', 'manifest.json'), 'utf8'));
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));

if (manifest.version !== pkg.version) {
	fail(`version mismatch: src/manifest.json has ${manifest.version}, package.json has ${pkg.version}. Make them equal before a release.`);
}

const source = path.join(root, 'publish', `${manifest.id}.jpl`);
if (!fs.existsSync(source)) {
	fail(`${path.relative(root, source)} was not found. Run "npm run dist" first.`);
}

const outDir = path.join(root, 'release');
fs.mkdirSync(outDir, { recursive: true });
const target = path.join(outDir, `${manifest.id}-${manifest.version}.jpl`);
fs.copyFileSync(source, target);
console.info(`[release-asset] ${path.relative(root, target)}`);
