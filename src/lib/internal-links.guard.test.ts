import fs from 'node:fs';
import path from 'node:path';
import { parse } from 'svelte/compiler';
import { describe, expect, it } from 'vitest';

// The live site is served under /DrawTabDataExplorer, so `<a href="/x">` leaves
// the site and 404s there while working in dev and e2e (both serve at /).
// Links to our own pages go through resolve() or `${base}`.

const SRC = path.resolve(__dirname, '..');

function svelteFiles(dir: string): string[] {
	return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
		const full = path.join(dir, entry.name);
		if (entry.isDirectory()) return svelteFiles(full);
		return entry.name.endsWith('.svelte') ? [full] : [];
	});
}

/** Literal href values in a template that start at the domain root. */
function rootHrefs(source: string): string[] {
	const found: string[] = [];
	const visit = (node: unknown): void => {
		if (Array.isArray(node)) return node.forEach(visit);
		if (!node || typeof node !== 'object') return;
		const n = node as Record<string, unknown>;
		if (n.type === 'Attribute' && n.name === 'href' && Array.isArray(n.value)) {
			const first = n.value[0] as { type?: string; data?: string } | undefined;
			if (first?.type === 'Text' && first.data?.startsWith('/')) found.push(first.data);
		}
		Object.values(n).forEach(visit);
	};
	visit(parse(source, { modern: true }).fragment);
	return found;
}

describe('internal links', () => {
	it('recognises a root-relative href', () => {
		expect(rootHrefs('<a href="/data/reference">x</a><a href={y}>z</a>')).toEqual([
			'/data/reference',
		]);
	});

	it('no component links to a page without the base path', () => {
		const bad = svelteFiles(SRC).flatMap((file) =>
			rootHrefs(fs.readFileSync(file, 'utf8')).map(
				(href) => `${path.relative(SRC, file)}: ${href}`,
			),
		);
		expect(bad).toEqual([]);
	});
});
