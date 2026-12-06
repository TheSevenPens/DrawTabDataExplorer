<script lang="ts" generics="T">
	// The /compare workspace (#373), shared by tablets and pens: the kind's
	// SubNav (Compare is a sub-tab of Tablets / Pens), toolbar, add rail, the spec matrix and the kind's extra views (sizes;
	// pressure response / IAF / MAX). Each page supplies lookups, candidates,
	// fields and a `views` snippet; everything that changes the comparison
	// goes through the pure operations in model.ts via the per-kind store.
	import type { Snippet } from 'svelte';
	import type { FieldDisplayDef } from '@thesevenpens/queriton';
	import ChromeLayout from '$lib/components/ChromeLayout.svelte';
	import { tabletSubNavTabs, penSubNavTabs } from '$lib/nav/subnav-tabs.js';
	import {
		flaggedCount,
		flaggedPenTotalCount,
		clearFlags,
		clearFlaggedTabletFamilies,
		clearAllPenFlags,
	} from '$lib/flagged-store.js';
	import Tabs from '$lib/components/Tabs.svelte';
	import Button from '$lib/components/Button.svelte';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import ExportDialog from '$lib/components/ExportDialog.svelte';
	import ChartExportButton from '$lib/components/ChartExportButton.svelte';
	import CompareMatrixImage from './CompareMatrixImage.svelte';
	import { layoutMatrixImage, membersImageInput, summaryImageInput } from './matrix-image';
	import { buildCompareGroups, onlyDifferences } from '$lib/compare-matrix.js';
	import { paletteColor } from '$lib/chart-palette.js';
	import { theme } from '$lib/theme-store.js';
	import ColumnRail from './ColumnRail.svelte';
	import ComparePicker from './ComparePicker.svelte';
	import { cardRows } from './rail-cards';
	import CompareMatrix from './CompareMatrix.svelte';
	import type { MemberHeader } from './dnd';
	import { presenceOf, type Candidate } from './candidates';
	import { toMarkdownTable } from './markdown';
	import {
		MAX_COLUMNS,
		addRefs,
		addRefsToColumn,
		createGroup,
		emptyComparison,
		holderOf,
		isFull,
		moveColumn,
		refKey,
		removeColumn,
		removeRefFromColumn,
		renameGroup,
		toggleExcluded,
		type CompareKind,
		type Comparison,
		type MemberRef,
	} from './model';
	import {
		findOverlaps,
		resolveColumns,
		type ResolvedColumn,
		type ResolvedRef,
		type ResolveContext,
	} from './resolve';
	import { compareModes, comparisons, groupComparisons, updateComparison } from './store';
	import {
		buildSummaryGroups,
		countIdenticalRows,
		onlyDifferingRows,
		summaryExportRows,
	} from './summary';

	let {
		kind,
		ctx,
		candidates,
		flaggedRefs,
		fields,
		groupOrder,
		display,
		memberHeader,
		extraTabs = [],
		views,
		allowGroups = false,
	}: {
		kind: CompareKind;
		ctx: ResolveContext<T>;
		candidates: Candidate[];
		flaggedRefs: MemberRef[];
		fields: FieldDisplayDef<T>[];
		groupOrder: readonly string[];
		display: (field: FieldDisplayDef<T>, item: T) => string;
		memberHeader: (m: T) => MemberHeader;
		extraTabs?: { id: string; label: string }[];
		/** Renders a non-spec tab: (tab id, resolved columns, column colours). */
		views?: Snippet<[string, ResolvedColumn<T>[], string[]]>;
		/** Offer the "Custom groups" mode (named columns of several models and
		 * families), with its own stored comparison. Pens only for now. */
		allowGroups?: boolean;
	} = $props();

	const modeStore = $derived(compareModes[kind]);
	let mode = $derived(allowGroups ? $modeStore : 'refs');
	let groupsMode = $derived(mode === 'groups');
	const store = $derived(groupsMode ? groupComparisons[kind] : comparisons[kind]);
	const subNavTabs = $derived(
		kind === 'tablets'
			? tabletSubNavTabs({ flaggedCount: $flaggedCount })
			: penSubNavTabs({ flaggedPenCount: $flaggedPenTotalCount }),
	);
	let comparison: Comparison = $derived($store);
	let resolved = $derived(resolveColumns(comparison.columns, ctx));
	let colors = $derived(resolved.map((_, i) => paletteColor(i, $theme)));
	let overlaps = $derived(findOverlaps(resolved, ctx));
	let full = $derived(isFull(comparison));

	let view: 'summary' | 'members' = $state('summary');
	let diffsOnly = $state(false);
	let activeTab = $state('specs');
	let pickerOpen = $state(false);
	/** Groups mode: the group the picker adds to. */
	let pickerTarget: string | null = $state(null);

	let allSummary = $derived(buildSummaryGroups(resolved, fields, groupOrder, display));
	let summaryGroups = $derived(diffsOnly ? onlyDifferingRows(allSummary) : allSummary);
	let hiddenCount = $derived(countIdenticalRows(allSummary));

	let flatMembers = $derived(resolved.flatMap((c) => c.models));
	let allMemberGroups = $derived(buildCompareGroups(flatMembers, fields, groupOrder, display));
	let memberGroups = $derived(diffsOnly ? onlyDifferences(allMemberGroups) : allMemberGroups);
	let memberHeaders = $derived(resolved.map((c) => c.models.map(memberHeader)));

	let candidateByKey = $derived(new Map(candidates.map((c) => [refKey(c.ref), c])));
	let flagged = $derived(
		flaggedRefs.map((r) => candidateByKey.get(refKey(r))).filter((c): c is Candidate => !!c),
	);
	const presence = (c: Candidate) => presenceOf(c, resolved, ctx.modelId);

	const update = (op: (c: Comparison) => Comparison) => updateComparison(kind, op, mode);

	// Groups hold models and families; units stay single-column picks.
	let pickerCandidates = $derived(
		groupsMode ? candidates.filter((c) => c.ref.type !== 'unit') : candidates,
	);
	let pickerGroupName = $derived(
		pickerTarget ? (resolved.find((r) => r.id === pickerTarget)?.name ?? 'the group') : '',
	);

	// --- export: the visible matrix, as the export dialog's formats or Markdown ---

	let exportHeaders = $derived(
		view === 'summary'
			? ['Section', 'Field', ...resolved.map((c) => c.name)]
			: [
					'Section',
					'Field',
					...resolved.flatMap((c) => c.models.map((m) => `${c.name}: ${memberHeader(m).label}`)),
				],
	);
	let exportRows = $derived(
		view === 'summary'
			? summaryExportRows(summaryGroups)
			: memberGroups.flatMap((g) =>
					g.fields.map((r) => [g.group, r.label, ...r.values.map((v) => v || '—')]),
				),
	);
	let showExport = $state(false);
	let mdStatus = $state('');
	async function copyMarkdown() {
		try {
			await navigator.clipboard.writeText(toMarkdownTable(exportHeaders, exportRows));
			mdStatus = 'Copied';
		} catch {
			mdStatus = 'Copy failed';
		}
		setTimeout(() => (mdStatus = ''), 2000);
	}

	const kindNoun = $derived(kind === 'tablets' ? 'tablets' : 'pens');

	// Where a card's name links: a model or family page, or a unit page.
	const cardLink = (r: ResolvedRef | undefined) =>
		!r || r.missing
			? {}
			: r.ref.type === 'unit'
				? { unitId: candidateByKey.get(refKey(r.ref))?.unitPageId }
				: { entityId: r.ref.id };

	let cards = $derived(
		resolved.map((c, i) => ({
			id: c.id,
			name: c.name,
			...cardRows(
				c,
				c.refs.length === 1 ? candidateByKey.get(refKey(c.refs[0].ref)) : undefined,
				kind === 'tablets' ? 'tablet' : 'pen',
			),
			color: colors[i],
			...(c.kind === 'group'
				? {
						members: c.refs.map((r) => ({
							key: refKey(r.ref),
							label: r.label,
							kindLabel: r.ref.type === 'family' ? 'family' : kind === 'tablets' ? 'tablet' : 'pen',
							missing: r.missing,
						})),
					}
				: cardLink(c.refs.length === 1 ? c.refs[0] : undefined)),
		})),
	);

	// --- export as an image: what's on screen, drawn as SVG (#378) ---
	let imageSvg: SVGSVGElement | undefined = $state();
	let imageLayout = $derived.by(() => {
		const title = `${kind === 'tablets' ? 'Tablet' : 'Pen'} comparison`;
		const subtitle = [
			`${resolved.length} ${resolved.length === 1 ? 'column' : 'columns'}`,
			`${flatMembers.length} ${kindNoun}`,
			view === 'summary' ? 'summary' : 'every member',
			diffsOnly ? 'only differences' : '',
		]
			.filter(Boolean)
			.join(' · ');
		const cols = resolved.map((c, i) => ({ name: c.name, color: colors[i] }));
		return layoutMatrixImage(
			view === 'summary'
				? summaryImageInput(title, subtitle, cols, summaryGroups)
				: membersImageInput(
						title,
						subtitle,
						cols,
						memberHeaders.map((hs) => hs.map((h) => h.label)),
						memberGroups,
					),
		);
	});
</script>

<ChromeLayout {subNavTabs}>
	<h1 class="sr-only">Compare {kindNoun}</h1>

	<div class="workspace">
		<ColumnRail
			{cards}
			{full}
			{mode}
			onmode={allowGroups ? (m) => modeStore.set(m) : undefined}
			onadd={() => {
				if (groupsMode) update((c) => createGroup(c));
				else pickerOpen = true;
			}}
			onrename={(id, name) => update((c) => renameGroup(c, id, name))}
			onaddto={(id) => {
				pickerTarget = id;
				pickerOpen = true;
			}}
			onremovemember={(id, key) =>
				update((c) => {
					const ref = c.columns.find((col) => col.id === id)?.refs.find((r) => refKey(r) === key);
					return ref ? removeRefFromColumn(c, id, ref) : c;
				})}
			onremove={(id) => update((c) => removeColumn(c, id))}
			onmove={(id, to) => update((c) => moveColumn(c, id, to))}
			countLabel="{comparison.columns.length} of {MAX_COLUMNS} {groupsMode
				? 'groups'
				: 'columns'} · {flatMembers.length} {kindNoun}"
			onclear={() => update(() => emptyComparison(kind))}
		/>
		<div class="main">
			{#if resolved.length === 0 && groupsMode}
				<EmptyState>
					No groups yet. Use <strong>new group</strong> on the left, name it, then
					<strong>+ add</strong> pens or whole families to it — each group becomes one column.
				</EmptyState>
			{:else if resolved.length === 0}
				<EmptyState>
					Nothing to compare yet. Use <strong>add</strong> on the left to pick {kindNoun} or whole families
					— each becomes a column — or use <strong>Compare</strong> on any {kind === 'tablets'
						? 'tablet'
						: 'pen'} or family page.
				</EmptyState>
			{:else}
				<Tabs tabs={[{ id: 'specs', label: 'Specs' }, ...extraTabs]} bind:active={activeTab} />
				{#if activeTab === 'specs'}
					<!-- The tab's own controls sit under the tabs, like the other
					     tabs' controls inside their views. -->
					<div class="toolbar">
						<!-- Unchecked: one summarised column per family (view 'summary').
						     Checked: each family spread into its member models ('members'). -->
						<label class="diffs">
							<input
								type="checkbox"
								checked={view === 'members'}
								onchange={(e) => (view = e.currentTarget.checked ? 'members' : 'summary')}
							/>
							expand groups
						</label>
						<label class="diffs">
							<input type="checkbox" bind:checked={diffsOnly} />
							only differences{hiddenCount > 0 && view === 'summary'
								? ` (hides ${hiddenCount})`
								: ''}
						</label>
						<span class="spacer"></span>
						<Button variant="subtle" onclick={copyMarkdown}>{mdStatus || 'copy markdown'}</Button>
						<Button variant="subtle" onclick={() => (showExport = true)}>export</Button>
						<ChartExportButton
							label="image ▾"
							title="{kind === 'tablets' ? 'Tablet' : 'Pen'} comparison"
							filename="{kind}-comparison"
							getSvg={() => imageSvg}
						/>
					</div>
					<CompareMatrix
						columns={resolved}
						{colors}
						{view}
						{summaryGroups}
						{memberGroups}
						{memberHeaders}
						{overlaps}
						familyMembersOf={(columnId, familyId) => {
							const excluded = comparison.columns.find((c) => c.id === columnId)?.excluded ?? [];
							return ctx.familyMembers(familyId).map((m) => ({
								...memberHeader(m),
								included: !excluded.includes(ctx.modelId(m)),
							}));
						}}
						onremovecolumn={(id) => update((c) => removeColumn(c, id))}
						ontoggleexcluded={(id, modelId) => update((c) => toggleExcluded(c, id, modelId))}
					/>
					{#if view === 'summary'}
						<p class="legend">
							A range is smallest – largest across a column's {kindNoun}; <em>varies</em> means they differ.
							Shaded rows differ between columns. — = not recorded.
						</p>
					{/if}
				{:else if views}
					{@render views(activeTab, resolved, colors)}
				{/if}
			{/if}
		</div>
	</div>

	{#if activeTab === 'specs' && resolved.length > 0}
		<CompareMatrixImage layout={imageLayout} bind:svg={imageSvg} />
	{/if}

	{#if pickerOpen}
		<ComparePicker
			title={groupsMode
				? `Add to ${pickerGroupName}`
				: `Add to the ${kind === 'tablets' ? 'tablet' : 'pen'} comparison`}
			onclose={() => {
				pickerOpen = false;
				pickerTarget = null;
			}}
			candidates={pickerCandidates}
			{flagged}
			slotsLeft={groupsMode ? pickerCandidates.length : MAX_COLUMNS - comparison.columns.length}
			searchLabel={kind === 'tablets'
				? 'Search tablets and families'
				: groupsMode
					? 'Search pens and families'
					: 'Search pens, families and units'}
			{presence}
			heldIn={(c) => {
				const col = holderOf(comparison, c.ref);
				return col
					? { id: col.id, name: resolved.find((r) => r.id === col.id)?.name ?? '' }
					: undefined;
			}}
			onconfirm={(refs) =>
				update((c) =>
					groupsMode && pickerTarget ? addRefsToColumn(c, pickerTarget, refs) : addRefs(c, refs),
				)}
			onclearflags={() => {
				if (kind === 'tablets') {
					clearFlags();
					clearFlaggedTabletFamilies();
				} else clearAllPenFlags();
			}}
		/>
	{/if}

	{#if showExport}
		<ExportDialog
			entityType="{kind}-comparison"
			title="Export {kindNoun} comparison"
			filename="{kind}-comparison"
			headers={exportHeaders}
			rows={exportRows}
			onclose={() => (showExport = false)}
		/>
	{/if}
</ChromeLayout>

<style>
	.toolbar {
		display: flex;
		align-items: center;
		gap: 14px;
		flex-wrap: wrap;
		margin: 4px 0 16px 0;
	}

	.spacer {
		flex-grow: 1;
	}

	.diffs {
		display: flex;
		align-items: center;
		gap: 6px;
		font-size: var(--type-caption);
		color: var(--text-muted);
		cursor: pointer;
	}

	.workspace {
		display: flex;
		gap: 24px;
		align-items: flex-start;
	}

	.main {
		flex-grow: 1;
		min-width: 0;
	}

	.legend {
		font-size: var(--type-caption);
		color: var(--text-dim);
		margin: 12px 0 0 0;
	}

	/* Stacked: stretch, so the matrix scrolls inside its own wrapper instead
	   of widening the page. */
	@media (max-width: 900px) {
		.workspace {
			flex-direction: column;
			align-items: stretch;
		}
	}
</style>
