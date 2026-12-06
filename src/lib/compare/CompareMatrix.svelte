<script lang="ts" generics="T">
	// The Compare spec matrix (#373). Column headers live in the table head so
	// they always line up with the cells. Two views:
	//   summary — one column per comparison column, cells summarised across
	//             its members (compare/summary.ts);
	//   members — every member its own sub-column, banded under its column.
	// Each column is one model, family or unit; a family column lists its
	// members with a checkbox each, to leave one out.
	import { resolve } from '$app/paths';
	import PopoverMenu from '$lib/components/PopoverMenu.svelte';
	import type { CompareGroup } from '$lib/compare-matrix.js';
	import type { ResolvedColumn } from './resolve';
	import type { SummaryGroup } from './summary';
	import type { MemberHeader } from './dnd';
	import { matrixKindLabel } from './rail-cards';

	let {
		columns,
		colors,
		noun,
		view,
		summaryGroups,
		memberGroups,
		memberHeaders,
		overlaps,
		familyMembersOf,
		onremovecolumn,
		ontoggleexcluded,
	}: {
		columns: ResolvedColumn<T>[];
		colors: string[];
		/** Singular, for the header's "family · 4 pens". */
		noun: 'tablet' | 'pen';
		view: 'summary' | 'members';
		summaryGroups: SummaryGroup[];
		/** buildCompareGroups over every column's members, flattened in column order. */
		memberGroups: CompareGroup[];
		/** Per column, its members' headers (same order as memberGroups values). */
		memberHeaders: MemberHeader[][];
		overlaps: Map<string, { label: string; others: string[] }[]>;
		/** A family ref's members with their inclusion in this column. */
		familyMembersOf: (
			columnId: string,
			familyId: string,
		) => (MemberHeader & { included: boolean })[];
		onremovecolumn: (id: string) => void;
		ontoggleexcluded: (columnId: string, modelId: string) => void;
	} = $props();

	let menu: {
		x: number;
		y: number;
		items: { label: string; onclick: () => void; danger?: boolean }[];
	} | null = $state(null);

	function openMenu(
		e: MouseEvent,
		items: { label: string; onclick: () => void; danger?: boolean }[],
	) {
		e.stopPropagation();
		const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
		menu = { x: r.left, y: r.bottom + 4, items };
	}

	function columnMenu(e: MouseEvent, col: ResolvedColumn<T>) {
		openMenu(e, [{ label: 'Remove column', onclick: () => onremovecolumn(col.id), danger: true }]);
	}

	let memberColumnCount = $derived(memberHeaders.reduce((n, h) => n + Math.max(1, h.length), 0));

	// Start offset of each column's members inside the flattened member rows.
	let memberOffsets = $derived(
		memberHeaders.reduce<number[]>(
			(acc, _h, i) => [...acc, i === 0 ? 0 : acc[i - 1] + memberHeaders[i - 1].length],
			[],
		),
	);
</script>

<div class="matrix-wrap">
	<table class="matrix" class:members={view === 'members'}>
		<thead>
			<tr>
				<th class="spec-col" scope="col"><span class="sr-only">Spec</span></th>
				{#each columns as col, ci (col.id)}
					<th
						scope="col"
						colspan={view === 'members' ? Math.max(1, memberHeaders[ci]?.length ?? 1) : 1}
						class="col-head"
					>
						<div class="head-card">
							<div class="head-top">
								<span class="swatch" style="background: {colors[ci]}" aria-hidden="true"></span>
								<span class="kind">{matrixKindLabel(col, noun)}</span>
								<span class="spacer"></span>
								<button
									type="button"
									class="icon"
									aria-label="Actions for {col.name}"
									onclick={(e) => columnMenu(e, col)}>⋯</button
								>
							</div>
							{#if col.kind === 'group'}
								<span class="name">{col.name}</span>
							{:else if col.refs[0]?.ref.type === 'family'}
								<a
									class="name"
									href={resolve('/entity/[entityId]', { entityId: col.refs[0].ref.id })}
									>{col.name}</a
								>
							{:else if col.refs[0]?.ref.type === 'model'}
								<a
									class="name"
									href={resolve('/entity/[entityId]', { entityId: col.refs[0].ref.id })}
									>{col.name}</a
								>
							{:else}
								<span class="name">{col.name}</span>
							{/if}
							{#if col.kind === 'family' || col.kind === 'group'}
								<ul class="chips">
									{#each col.refs as r (r.ref.type + r.ref.id)}
										<li class="chip" class:missing={r.missing}>
											{#if r.ref.type === 'family'}
												<details>
													<summary
														><span class="chip-kind">family</span>
														{r.label} · {r.count}</summary
													>
													<ul class="members">
														{#each familyMembersOf(col.id, r.ref.id) as m (m.id)}
															<li>
																<label
																	><input
																		type="checkbox"
																		checked={m.included}
																		onchange={() => ontoggleexcluded(col.id, m.id)}
																	/>
																	{m.label}</label
																>
															</li>
														{/each}
													</ul>
												</details>
											{:else}
												<span
													><span class="chip-kind">{r.ref.type === 'unit' ? 'unit' : ''}</span
													>{r.label}</span
												>
											{/if}
										</li>
									{/each}
								</ul>
							{/if}
							{#each overlaps.get(col.id) ?? [] as o (o.label)}
								<p class="hint">{o.label} is also in {o.others.join(', ')}.</p>
							{/each}
						</div>
					</th>
				{/each}
			</tr>
			{#if view === 'members'}
				<tr class="member-row">
					<th class="spec-col"></th>
					{#each columns as col, ci (col.id)}
						{#if (memberHeaders[ci]?.length ?? 0) === 0}
							<th class="band-start"></th>
						{:else}
							{#each memberHeaders[ci] as m, mi (m.id + mi)}
								<th class="member-head" class:band-start={mi === 0} scope="col"
									><a href={resolve('/entity/[entityId]', { entityId: m.id })}>{m.label}</a></th
								>
							{/each}
						{/if}
					{/each}
				</tr>
			{/if}
		</thead>
		<tbody>
			{#if view === 'summary'}
				{#each summaryGroups as g (g.group)}
					<tr class="section"><td colspan={columns.length + 1}><span>{g.group}</span></td></tr>
					{#each g.rows as row (row.key)}
						<tr class:differs={row.differs}>
							<th scope="row" class="spec-label">{row.label}</th>
							{#each row.cells as cell, ci (ci)}
								<td
									>{#if cell.text && row.multiline}<span class="clamp" title={cell.text}
											>{cell.text}</span
										>{:else if cell.text}{cell.text}{:else}<span class="blank">—</span
										>{/if}{#if cell.varies}<span class="note">varies</span>{/if}{#if cell.note}<span
											class="note">{cell.note}</span
										>{/if}</td
								>
							{/each}
						</tr>
					{/each}
				{/each}
			{:else}
				{#each memberGroups as g (g.group)}
					<tr class="section"><td colspan={memberColumnCount + 1}><span>{g.group}</span></td></tr>
					{#each g.fields as row (row.key)}
						<tr class:differs={row.differs}>
							<th scope="row" class="spec-label">{row.label}</th>
							{#each columns as col, ci (col.id)}
								{#if (memberHeaders[ci]?.length ?? 0) === 0}
									<td class="band-start"></td>
								{:else}
									{#each memberHeaders[ci] as m, mi (m.id + mi)}
										{@const val = row.values[memberOffsets[ci] + mi]}
										<td class:band-start={mi === 0} class:multiline={row.multiline}
											>{#if row.multiline && val}<span class="clamp" title={val}>{val}</span
												>{:else}{val || '—'}{/if}</td
										>
									{/each}
								{/if}
							{/each}
						</tr>
					{/each}
				{/each}
			{/if}
		</tbody>
	</table>
</div>

{#if menu}
	<PopoverMenu x={menu.x} y={menu.y} items={menu.items} onclose={() => (menu = null)} />
{/if}

<style>
	/* Scrolls both ways inside a viewport-high box. With only overflow-x the
	   horizontal scrollbar sat under the last row — a screen or more below
	   the columns running off the right edge, so it looked like there was
	   none. Capped to the viewport, the scrollbar is on screen whenever the
	   matrix fills it; the header rows and the label column stay put. */
	.matrix-wrap {
		overflow: auto;
		max-height: calc(100vh - 24px);
		/* Only as wide as the table, so the vertical scrollbar sits beside
		   the last column instead of across an empty stretch of page. */
		width: fit-content;
		max-width: 100%;
	}

	.matrix thead {
		position: sticky;
		top: 0;
		z-index: 2;
		background: var(--bg);
	}

	/* A rule under the stuck header, so a row scrolled beneath it reads as
	   passing under an edge rather than being overlapped. Drawn as a
	   background: a collapsed border doesn't travel with a sticky head. */
	.matrix thead tr:last-child > th {
		background:
			linear-gradient(var(--border), var(--border)) bottom / 100% 1px no-repeat,
			var(--bg);
	}

	/* Natural width, not 100%: with a stretched table the spare width went to
	   whichever column held the longest text, so one note made one group
	   several times wider than the others. Every column gets the same width
	   and its text wraps. */
	.matrix {
		/* The global `table { width: 100% }` (+layout.svelte) applied here
		   too: with the data columns at a fixed 260px, every spare pixel of a
		   wide window went to the label column — over half the page with two
		   columns. */
		width: auto;
		border-collapse: collapse;
		font-size: var(--type-body);
	}

	.matrix th,
	.matrix td {
		text-align: left;
		vertical-align: top;
		padding: 6px 10px;
		border-bottom: 1px solid var(--border-light);
	}

	.matrix td {
		white-space: normal;
		overflow-wrap: anywhere;
	}

	/* min-width = width: in a narrow pane the table would otherwise shrink
	   columns unevenly (by how much text each holds). The wrapper scrolls. */
	.matrix:not(.members) .col-head {
		width: 260px;
		min-width: 260px;
	}

	.member-head {
		width: 200px;
		min-width: 200px;
		overflow-wrap: anywhere;
	}

	/* A long note wraps within its column and stops after a few lines; the
	   full text is in the tooltip and in every export. */
	.clamp {
		display: -webkit-box;
		-webkit-line-clamp: 5;
		line-clamp: 5;
		-webkit-box-orient: vertical;
		overflow: hidden;
		white-space: pre-wrap;
	}

	.spec-col {
		min-width: 160px;
		position: sticky;
		left: 0;
		background: var(--bg);
		z-index: 1;
	}

	/* As wide as the longest label, up to a cap; a longer one wraps. */
	.spec-label {
		max-width: 220px;
		font-weight: 600;
		color: var(--text-muted);
		white-space: normal;
		position: sticky;
		left: 0;
		background: var(--bg);
	}

	.col-head {
		min-width: 200px;
		padding: 0 5px 8px 5px;
		border-bottom: 0;
	}

	/* The header cards are content, not column captions: they keep their
	   authored case and body type rather than the global th caps. */
	.col-head,
	.member-head {
		text-transform: none;
		letter-spacing: normal;
		font-size: var(--type-body);
		font-weight: 400;
		white-space: normal;
		color: var(--text);
	}

	.head-card {
		background: var(--bg-card);
		padding: 10px 12px;
		display: flex;
		flex-direction: column;
		gap: 4px;
		height: 100%;
		box-sizing: border-box;
	}

	.head-top {
		display: flex;
		align-items: center;
		gap: 8px;
	}

	.swatch {
		width: 10px;
		height: 10px;
		flex-shrink: 0;
	}

	.kind,
	.chip-kind {
		font-size: var(--type-micro);
		letter-spacing: var(--track-wide);
		text-transform: uppercase;
		color: var(--text-dim);
		font-weight: 700;
	}

	.chip-kind:not(:empty) {
		margin-right: 6px;
	}

	.spacer {
		flex-grow: 1;
	}

	.icon {
		border: 0;
		background: transparent;
		color: var(--text-muted);
		cursor: pointer;
		font-size: var(--type-body);
		padding: 0 4px;
		line-height: 1;
	}

	.icon:hover,
	.icon:focus-visible {
		color: var(--text);
	}

	/* A long unbroken name (an id) wraps rather than widening its column. */
	.name {
		overflow-wrap: anywhere;
		font-size: var(--type-subhead);
		font-weight: 600;
		color: var(--text);
		text-decoration: none;
	}

	a.name:hover {
		color: var(--accent);
	}

	.chips {
		list-style: none;
		margin: 2px 0 0 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 3px;
		font-weight: 400;
	}

	.chip {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: 6px;
		font-size: var(--type-caption);
		padding: 3px 6px;
		background: var(--bg);
		border: 1px solid var(--border);
	}

	.chip.missing {
		color: var(--text-dim);
		text-decoration: line-through;
	}

	.chip summary {
		cursor: pointer;
	}

	.members {
		list-style: none;
		margin: 4px 0 0 0;
		padding: 0;
	}

	.members label {
		display: flex;
		gap: 6px;
		align-items: center;
		cursor: pointer;
	}

	.hint {
		margin: 2px 0 0 0;
		font-size: var(--type-micro);
		color: var(--text-dim);
		font-weight: 400;
	}

	/* Member names wrap within their fixed-width column (a nowrap here let the
	   longest names widen their columns). */
	.member-row th {
		font-size: var(--type-caption);
		white-space: normal;
	}

	.member-row a {
		color: var(--text);
		text-decoration: none;
	}

	.member-row a:hover {
		color: var(--accent);
	}

	.matrix.members td.band-start,
	.matrix.members th.band-start {
		border-left: 2px solid var(--border);
	}

	.section td {
		padding-top: 16px;
		border-bottom: 2px solid var(--border);
		font-size: var(--type-micro);
		letter-spacing: var(--track-wide);
		text-transform: uppercase;
		color: var(--text-dim);
		font-weight: 600;
	}

	/* The section name rides along with the label column when the matrix
	   scrolls sideways, instead of scrolling off with the cell's left edge. */
	.section td span {
		position: sticky;
		left: 10px;
	}

	/* Rows whose columns differ — the reason the page is open — on their
	   own lavender ground (--diff-wash), distinct from the grey page. */
	tr.differs td {
		background: var(--diff-wash);
	}

	.note {
		display: block;
		font-size: var(--type-micro);
		color: var(--text-dim);
	}

	.blank {
		color: var(--text-dim);
	}

	td.multiline {
		vertical-align: top;
	}
</style>
