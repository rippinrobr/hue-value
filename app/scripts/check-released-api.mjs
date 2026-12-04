// Checks that every API call the app makes exists in the released API. huevalue.com goes live
// when a change merges to main, but the production API only moves when a v* tag is pushed, so
// an app change can't use a new endpoint until the API is tagged. Production runs the newest
// v* tag, so its openapi.yaml is read straight from git.
//
//   node scripts/check-released-api.mjs [tag]
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();

const tag = process.argv[2] ?? git('tag', '--list', 'v*', '--sort=-v:refname').split('\n')[0];
if (!tag) {
	console.error('No v* tag found. Fetch the tags first (git fetch --tags).');
	process.exit(1);
}

/** "METHOD /path" for each operation in an openapi.yaml. */
function operations(yaml) {
	const ops = new Set();
	let inPaths = false;
	let path = '';
	for (const line of yaml.split('\n')) {
		if (/^\S/.test(line)) inPaths = line.startsWith('paths:');
		if (!inPaths) continue;
		const p = line.match(/^ {2}(\/\S*):\s*$/);
		if (p) path = p[1];
		const m = line.match(/^ {4}(get|post|put|patch|delete):/);
		if (m && path) ops.add(`${m[1].toUpperCase()} ${path}`);
	}
	return ops;
}

/** Every file under dir with one of the given extensions. */
function files(dir, exts) {
	return readdirSync(dir, { withFileTypes: true, recursive: true })
		.filter((f) => f.isFile() && exts.some((e) => f.name.endsWith(e)))
		.map((f) => join(f.parentPath, f.name));
}

const released = operations(git('show', `${tag}:openapi.yaml`));
const used = new Map();
for (const file of files('src', ['.ts', '.svelte'])) {
	const text = readFileSync(file, 'utf8');
	for (const m of text.matchAll(
		/\bapi\s*\.\s*(GET|POST|PUT|PATCH|DELETE)\s*\(\s*['"`]([^'"`]+)['"`]/g
	)) {
		const op = `${m[1]} ${m[2]}`;
		if (!used.has(op)) used.set(op, file);
	}
}

const missing = [...used].filter(([op]) => !released.has(op));
if (missing.length) {
	console.error(`The app calls API endpoints that the released API (${tag}) doesn't have:`);
	for (const [op, file] of missing) console.error(`  ${op}  (${file})`);
	console.error(
		'\nRelease the API first: merge its change, push the next v* tag, wait for the API release' +
			'\nworkflow to finish, then re-run this check.'
	);
	process.exit(1);
}
console.log(`All ${used.size} API calls the app makes are in the released API (${tag}).`);
