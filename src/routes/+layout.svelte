<script lang="ts">
	import { theme } from '$lib/theme-store.js';
	import DevErrorBanner from '$lib/components/DevErrorBanner.svelte';
	import ModalRoot from '$lib/components/ModalRoot.svelte';
	import { SUPPORTED_SCHEMA_MAJOR } from '$lib/schema-version.js';
	import { beforeNavigate, goto } from '$app/navigation';
	import { updated } from '$app/state';
	import { base } from '$app/paths';
	import { registerExplorerTools } from '$lib/webmcp/register.js';
	import { comparisons } from '$lib/compare/store.js';
	let { children, data } = $props();

	$effect(() => {
		const ds = data.ds;
		return registerExplorerTools(document, {
			loadTablets: () => ds.Tablets.toArray(),
			baseUrl: new URL(`${base}/`, location.origin).href,
			version: data.version,
			navigate: goto,
			setTabletComparison: comparisons.tablets.set,
		});
	});

	// A deploy replaces every content-hashed chunk under _app/immutable/, so a
	// client-side navigation made by a tab that predates the deploy tries to
	// import a chunk that no longer exists. `updated.current` goes true once
	// the version poll (kit.version.pollInterval) notices a new build; from
	// then on we hand the navigation to the browser instead of the router, so
	// it fetches fresh HTML naming the chunks that do exist.
	beforeNavigate((nav) => {
		if (!updated.current || nav.willUnload || !nav.to?.url) return;
		nav.cancel();
		location.href = nav.to.url.href;
	});

	let version = $derived(data.version);

	// Compatibility status: "ok" when the dataset's schemaVersion matches
	// what this app supports; "mismatch" when it doesn't; "missing" when
	// version.json is unavailable (corrupt/missing dataset).
	let schemaStatus = $derived.by((): 'ok' | 'mismatch' | 'missing' => {
		if (!version) return 'missing';
		if (typeof version.schemaVersion !== 'number') return 'missing';
		return version.schemaVersion === SUPPORTED_SCHEMA_MAJOR ? 'ok' : 'mismatch';
	});

	let useLocalData = $state(false);

	$effect(() => {
		document.documentElement.setAttribute('data-theme', $theme);
	});

	$effect(() => {
		if (__DEV_LOCAL_DATA_AVAILABLE__) {
			useLocalData = document.cookie.includes('drawtab-local-data=1');
		}
	});

	function toggleDataSource() {
		if (useLocalData) {
			document.cookie = 'drawtab-local-data=0; path=/; max-age=0';
		} else {
			document.cookie = 'drawtab-local-data=1; path=/; max-age=31536000';
		}
		location.reload();
	}
</script>

{#if schemaStatus !== 'ok'}
	<div class="schema-banner" role="alert">
		{#if schemaStatus === 'missing'}
			<strong>Dataset version unavailable.</strong>
			This build expects schema v{SUPPORTED_SCHEMA_MAJOR} but couldn't read
			<code>version.json</code> — the data submodule may be missing or misconfigured. See the
			<a
				href="https://github.com/TheSevenPens/DrawTabDataExplorer#setup"
				target="_blank"
				rel="noopener">setup guide</a
			>.
		{:else}
			<strong>Schema mismatch.</strong>
			Dataset is schema v{version?.schemaVersion}; this app supports v{SUPPORTED_SCHEMA_MAJOR}. Some
			pages may render incorrectly. Update the explorer or roll the dataset back — see the
			<a
				href="https://github.com/TheSevenPens/DrawTabDataExplorer#setup"
				target="_blank"
				rel="noopener">setup guide</a
			>.
		{/if}
	</div>
{/if}
{#if __DEV_LOCAL_DATA_AVAILABLE__}
	<div class="local-data-banner" class:active={useLocalData}>
		{#if useLocalData}
			Using local data repo
		{:else}
			Using submodule data
		{/if}
		<button onclick={toggleDataSource}>
			Switch to {useLocalData ? 'submodule' : 'local repo'}
		</button>
	</div>
{/if}
{@render children()}

<ModalRoot />

{#if import.meta.env.DEV}
	<DevErrorBanner />
{/if}

<style>
	/* A real warning, so it uses --warning rather than the accent, and
	   states itself with a heavy edge instead of a tinted panel. Ground is
	   neutral: an accent-tinted one would undercut the warning. */
	.schema-banner {
		background: var(--bg-card);
		color: var(--text);
		border-left: 4px solid var(--warning);
		padding: 10px 16px;
		font-size: 13px;
		line-height: 1.4;
		margin: -24px -24px 16px -24px;
	}

	.schema-banner a {
		color: inherit;
		text-decoration: underline;
	}

	.schema-banner code {
		background: var(--hover-bg);
		padding: 1px 5px;
		border-radius: var(--radius);
		font-size: 12px;
	}

	.local-data-banner {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 12px;
		background: var(--bg-card);
		color: var(--text-muted);
		text-align: center;
		padding: 6px 12px;
		font-size: var(--type-micro);
		font-weight: 600;
		text-transform: uppercase;
		letter-spacing: var(--track-wide);
		/* 24px bottom cancels the Nav band's -24px top, so they abut. */
		margin: -24px -24px 24px -24px;
	}

	.local-data-banner.active {
		background: var(--accent);
		color: var(--accent-contrast);
	}

	.local-data-banner button {
		padding: 3px 10px;
		font-size: var(--type-micro);
		font-weight: 600;
		letter-spacing: var(--track-wide);
		border: 1px solid currentColor;
		border-radius: var(--radius);
		background: transparent;
		color: inherit;
		cursor: pointer;
		opacity: 0.85;
	}

	.local-data-banner button:hover {
		opacity: 1;
		background: rgba(255, 255, 255, 0.15);
	}

	/*
	 * Metro design tokens.
	 *
	 * Hierarchy comes from type scale and opacity, not from cards and
	 * borders — so surface tokens sit very close to --bg and borders are
	 * near-invisible by design. If something looks flat and undivided,
	 * that is the intent; reach for type scale or whitespace to separate
	 * it, not for a box.
	 *
	 * --accent is the single emphasis colour (Metro cyan). It is
	 * deliberately the only chromatic token: swapping these two
	 * declarations re-accents the whole app.
	 *
	 * Cyan rather than the Zune orange we started with: orange sits ~3deg
	 * from --warning amber, so emphasis and "something is wrong" read as
	 * the same colour — fatal on a page like /data-quality. Cyan is ~160deg
	 * from --warning, ~169deg from --danger and ~112deg from --good, the
	 * widest separation available in the Metro palette.
	 *
	 * Grounds are #efefef / #222222 (not white / near-black). Both accents
	 * are tuned to clear WCAG AA on their own ground: light #1373a2 = 4.56,
	 * dark #1ba1e2 = 5.49. Surface tokens (bg-card, hover-bg, washes) sit
	 * *above* their ground in both themes — on a mid-value ground a darker
	 * "card" reads as a hole, which is what a naive flip produces.
	 */
	:global(:root) {
		/* Type scale */
		--type-display: clamp(44px, 6.5vw, 76px);
		--type-title: 34px;
		--type-heading: 24px;
		--type-subhead: 18px;
		--type-body: 14px;
		--type-caption: 12px;
		--type-micro: 11px;

		/* Metro sets big type tight and small caps-labels loose. */
		--track-display: -0.03em;
		--track-tight: -0.015em;
		--track-wide: 0.12em;

		--weight-display: 300;

		/* Metro is square. */
		--radius: 0;

		/* One height for every toolbar control — search box, dropdowns, the
		   Filters / Sort / Columns / Views / Export buttons. Each used to size
		   itself from its own padding, so they drifted 25–33px apart. */
		--control-height: 28px;

		/* Light theme */
		--accent: #1373a2;
		--accent-hover: #0f5f86;
		--accent-contrast: #fff;

		/*
		 * Status colours are deliberately NOT --accent: "this is emphasis"
		 * and "this is wrong" must not look alike. Values are darkened from
		 * the Metro palette for contrast on white.
		 */
		--good: #2d7b0e;
		--warning: #8a5a00;
		--danger: #c11200;

		/* Faint accent-tinted ground for "this cell matters" highlights
		   (compare diffs, filter pills). Not for text — pair with --text. */
		--accent-wash: #e4f0f8;
		/* Ground of a compare-matrix row whose columns differ. Lavender
		   (oklch 0.90 0.055 300), not the accent wash: the pale blue was
		   nearly invisible on the grey page. --text on it 11.6:1, --text-dim
		   4.9:1. */
		--diff-wash: #e3d6fe;
		--danger-wash: #f9e8e6;
		--bg: #efefef;
		--bg-card: #fafafa;
		/* A detail page's summary strip (brand, family, year …): one step
		   lighter than the ground so it reads apart from the nav and the tabs,
		   but still grey, not a white card. */
		--bg-band: #f6f6f6;
		/* Form fields and outlined toolbar buttons: white so they stand off
		   the gray ground instead of taking it on. */
		--bg-input: #fff;
		/* Ink. Anything meant to read as dark text — body, buttons, panel
		   labels, headers — is one very dark grey, not black and not a ladder
		   of lighter greys: #5c5c5c / #868686 read as faint on #efefef and on
		   the white panels. --text-muted is kept as a name so components need
		   no change, but it is the same ink now; --text-dim (placeholders,
		   hints, disabled) takes the old muted step. */
		--text: #222;
		--text-muted: #222;
		--text-dim: #5c5c5c;
		--border: #d8d8d8;
		--border-light: #e4e4e4;
		--th-bg: transparent;
		/* Headers use body ink: the old #818181 grey read too faint on the grey ground. */
		--th-text: #222;
		--hover-bg: #f6f6f6;
		--link: var(--accent);
		--pill-filter-bg: #e4f0f8;
		--pill-filter-border: #9cc6de;
		--pill-filter-hover: #d6e9f4;
		--pill-sort-bg: #e8e8e8;
		--pill-sort-border: #d0d0d0;
		--pill-sort-hover: #e0e0e0;
		--pill-col-bg: #e8e8e8;
		--pill-col-border: #d0d0d0;
		--pill-col-hover: #e0e0e0;
		--separator-color: #d8d8d8;
		/* Chrome band: Nav on --chrome-bg, the first SubNav row one step
		   lighter on --chrome-sub-bg. Both sit just a shade darker than the
		   #efefef ground, so the band reads as part of the page in either
		   theme rather than a dark slab; the ink follows the theme (dark here,
		   light in dark mode). Every text token clears WCAG AA (4.5:1) on
		   both rows: dim #575757 is 5.3:1 on the darker one. */
		--chrome-bg: #dcdcdc;
		--chrome-sub-bg: #e5e5e5;
		--chrome-text: #222;
		--chrome-text-muted: #333;
		--chrome-text-dim: #575757;
		/* Selected option of a switch (SegmentedControl, export format):
		   inverted ink, so the picked option is a solid block among white
		   (--bg-input) options. Neutral, not accent: accent stays scarce.
		   Light #111 on #fff / dark #fff on #333 both clear AA by far. */
		--selected-bg: var(--text);
		--selected-text: var(--bg-input);
	}

	:global([data-theme='dark']) {
		--accent: #1ba1e2;
		--accent-hover: #5cc0f0;
		--accent-contrast: #000;

		/* Metro palette greens/reds, lifted for contrast on near-black. */
		--good: #7cc623;
		--warning: #f0a30a;
		--danger: #ff4d2e;

		--accent-wash: #1f3743;
		/* Deep violet (oklch 0.32 0.075 300): --text on it 11.2:1,
		   --text-dim 4.6:1. */
		--diff-wash: #392953;
		--danger-wash: #3a2320;
		--bg: #222222;
		--bg-card: #2b2b2b;
		--bg-band: #2a2a2a;
		--bg-input: #333333;
		/* Same rule as light: one ink, one dim step (the old muted). */
		--text: #eee;
		--text-muted: #eee;
		--text-dim: #9a9a9a;
		--border: #3d3d3d;
		--border-light: #2e2e2e;
		--th-bg: transparent;
		--th-text: #eee;
		--hover-bg: #2e2e2e;
		--link: var(--accent);
		--pill-filter-bg: #1f3743;
		--pill-filter-border: #2f6b8a;
		--pill-filter-hover: #27485a;
		--pill-sort-bg: #2b2b2b;
		--pill-sort-border: #444;
		--pill-sort-hover: #333;
		--pill-col-bg: #2b2b2b;
		--pill-col-border: #444;
		--pill-col-hover: #333;
		--separator-color: #3d3d3d;
		/* A shade darker than the #222 ground, same as light mode. */
		--chrome-bg: #161616;
		--chrome-sub-bg: #1b1b1b;
		--chrome-text: #eee;
		--chrome-text-muted: #d6d6d6;
		--chrome-text-dim: #a3a3a3;
		/* Re-resolved against the dark --text / --bg-input. */
		--selected-bg: var(--text);
		--selected-text: var(--bg-input);
	}

	:global(*) {
		box-sizing: border-box;
		margin: 0;
		padding: 0;
		font-family: inherit;
	}

	/* Default ground for form fields no component styles. :where() keeps
	   it at zero specificity so any component rule still wins. */
	:global(:where(input:not([type='checkbox'], [type='radio'], [type='range']), select, textarea)) {
		background-color: var(--bg-input);
		color: var(--text);
	}

	:global(body) {
		/* Open Sans shares its designer (Steve Matteson) and humanist
		   skeleton with Segoe UI; Segoe is kept next in the stack so
		   Windows can serve the real thing before the webfont lands. */
		font-family:
			'Open Sans',
			'Segoe UI',
			-apple-system,
			BlinkMacSystemFont,
			Roboto,
			sans-serif;
		padding: 24px;
		background: var(--bg);
		color: var(--text);
		font-size: var(--type-body);
		letter-spacing: var(--track-tight);
	}

	:global(.step) {
		display: flex;
		align-items: flex-start;
		gap: 10px;
		background: var(--bg-card);
		border: 1px solid var(--border-light);
		border-radius: 6px;
		padding: 10px 14px;
		font-size: 14px;
	}

	:global(.step-type) {
		font-weight: 600;
		color: var(--text);
		min-width: 60px;
		padding-top: 4px;
	}

	:global(.step-controls) {
		display: flex;
		align-items: center;
		gap: 8px;
		flex-wrap: wrap;
		flex: 1;
	}

	:global(.step-controls select),
	:global(.step-controls input) {
		padding: 4px 8px;
		font-size: 13px;
		border: 1px solid var(--border);
		border-radius: 4px;
		background: var(--bg-input);
		color: var(--text);
	}

	:global(.step-controls input) {
		width: 160px;
	}

	:global(.step-remove) {
		background: none;
		border: none;
		color: var(--text-dim);
		cursor: pointer;
		font-size: 18px;
		padding: 2px 6px;
		line-height: 1;
	}

	:global(.step-remove:hover) {
		color: #e11d48;
	}

	:global(.pipe-connector) {
		padding: 2px 0 2px 18px;
		color: var(--text-dim);
		font-size: 18px;
		line-height: 1;
	}

	:global(.results-bar) {
		font-size: 14px;
		color: var(--text-muted);
		margin-bottom: 10px;
	}

	:global(.table-wrap) {
		overflow-x: auto;
	}

	/* Toolbar command button (Filters / Sort / Columns / Views / Export).
	   Owned once here: FilterBar, SortBar, ColumnBar and QueryPipelineBar each
	   used to carry their own copy, and the copies drifted (Views kept 13px
	   mixed case and a 4px radius). A fixed height, not a min-height, so a
	   count badge sits inside the button instead of stretching it. */
	:global(.toolbar-btn) {
		display: inline-flex;
		align-items: center;
		gap: 5px;
		box-sizing: border-box;
		height: var(--control-height);
		padding: 0 10px;
		font-size: var(--type-caption);
		text-transform: uppercase;
		letter-spacing: var(--track-wide);
		border: 1px solid var(--border);
		border-radius: var(--radius);
		background: var(--bg-input);
		color: var(--text-muted);
		cursor: pointer;
		white-space: nowrap;
		line-height: 1;
	}
	:global(.toolbar-btn:hover),
	:global(.toolbar-btn.open) {
		border-color: var(--text-dim);
		color: var(--text);
		background: var(--hover-bg);
	}
	/* An on/off toggle that is on ("In inventory", "Flagged") — the same
	   accent edge Filters and Sort take when they are narrowing the list. */
	:global(.toolbar-btn[aria-pressed='true']) {
		border-color: var(--accent);
		color: var(--accent);
	}

	/* Reference-section filter controls (search + selects). Owned once here so
	   the OTD tables share one look, same as the table styles below. */
	:global(.ref-filters) {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		align-items: center;
		margin: 10px 0 4px;
	}
	:global(.ref-filters input),
	:global(.ref-filters select) {
		box-sizing: border-box;
		height: var(--control-height);
		padding: 0 8px;
		font-size: var(--type-caption);
		border: 1px solid var(--border);
		border-radius: var(--radius);
		background: var(--bg-input);
		color: var(--text);
	}
	:global(.ref-filters input) {
		min-width: 200px;
	}
	:global(.ref-filters .filter-count) {
		color: var(--text-dim);
		font-size: var(--type-caption);
	}

	:global(table) {
		width: 100%;
		border-collapse: collapse;
		background: transparent;
		font-size: 13px;
	}

	:global(th),
	:global(td) {
		text-align: left;
		padding: 7px 10px;
		border-bottom: 1px solid var(--border-light);
		white-space: nowrap;
	}

	/* Metro column headers: small, wide-tracked caps carrying no fill or
	   rule of their own — the type does the work. */
	:global(th) {
		background: var(--bg);
		color: var(--th-text);
		font-weight: 600;
		font-size: var(--type-micro);
		text-transform: uppercase;
		letter-spacing: var(--track-wide);
		position: sticky;
		top: 0;
		border-bottom: 1px solid var(--border);
	}

	:global(tr:hover td) {
		background: var(--hover-bg);
	}

	:global(.dim) {
		color: var(--text-dim);
	}

	/* Available to screen readers and the document outline, painted
	   nowhere. Used where Metro drops a visible heading that the page
	   still needs structurally (e.g. EntityExplorer's page title, which
	   the Nav already states in type). */
	:global(.sr-only) {
		position: absolute;
		width: 1px;
		height: 1px;
		padding: 0;
		margin: -1px;
		overflow: hidden;
		clip: rect(0, 0, 0, 0);
		white-space: nowrap;
		border: 0;
	}

	:global(a) {
		color: var(--link);
	}

	/* A Nav / SubNav word. The active one is semi-bold — colour alone (grey
	   vs full ink) was too close to tell apart at a glance. An invisible
	   bold copy of the label (data-label) holds every word at its bold
	   width, so the row doesn't shift when the selection changes; being
	   visibility: hidden, the copy isn't read out either. */
	:global(.chrome-word) {
		display: inline-flex;
		flex-direction: column;
	}
	:global(.chrome-word)::after {
		content: attr(data-label);
		font-weight: 600;
		height: 0;
		overflow: hidden;
		visibility: hidden;
		pointer-events: none;
		user-select: none;
	}
	:global(.active.chrome-word),
	:global(.active > .chrome-word) {
		font-weight: 600;
	}
</style>
