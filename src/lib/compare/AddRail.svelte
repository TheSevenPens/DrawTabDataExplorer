<script lang="ts">
	// The Compare add picker's body (#373), shown inside ComparePicker: every
	// model, family and (pens) unit in one list, narrowed by the search box and
	// the Brand / Kind / Released / Show filters. Rows are checkboxes — pick several, then
	// "Add N" adds them all as columns of their own, in the order picked.
	// Items already in the comparison are shown checked and disabled.
	import { brandName } from '$data/lib/drawtab-loader.js';
	import Button from '$lib/components/Button.svelte';
	import {
		candidateBrands,
		filterCandidates,
		selectAll,
		sortCandidates,
		toggleSelected,
		type Candidate,
	} from './candidates';
	import { RECENCY_OPTIONS, recencyCutoff, type Recency } from './recency';
	import { MAX_COLUMNS, refKey, type MemberRef, type MemberType } from './model';

	let {
		candidates,
		flagged,
		slotsLeft,
		searchLabel,
		presence,
		heldIn,
		onconfirm,
		oncancel,
		onclearflags,
	}: {
		candidates: Candidate[];
		/** Flagged items, already resolved to candidates. */
		flagged: Candidate[];
		/** Free columns: how many more items can be added. */
		slotsLeft: number;
		searchLabel: string;
		/** Where a candidate already sits ("in Wacom Intuos Pro via its family"), or ''. */
		presence: (c: Candidate) => string;
		/** The column that already holds this exact item, if any — it can't be
		 * added a second time (see model.ts). */
		heldIn: (c: Candidate) => { id: string; name: string } | undefined;
		/** Add the picked refs, each as its own column, in this order. */
		onconfirm: (refs: MemberRef[]) => void;
		oncancel: () => void;
		/** Unflags everything of this kind. The Flagged pages that used to hold
		 * "Clear all flags" became list toggles, so it lives with the picker. */
		onclearflags: () => void;
	} = $props();

	const KIND_LABEL: Record<MemberType, string> = {
		model: 'Models',
		family: 'Families',
		unit: 'Units',
	};

	let query = $state('');
	let brand = $state('');
	let kind = $state<'' | MemberType>('');
	let released = $state<Recency>('');
	let show = $state<'any' | 'flagged' | 'selected'>('any');
	/** Picked refKeys, in the order picked. */
	let selected = $state<string[]>([]);

	// Sorted once per data change; the filter keeps that order.
	let sorted = $derived(sortCandidates(candidates));
	let byKey = $derived(new Map(sorted.map((c) => [refKey(c.ref), c])));
	let brands = $derived(candidateBrands(sorted, brandName));
	let kinds = $derived(
		(['model', 'family', 'unit'] as const).filter((t) => sorted.some((c) => c.ref.type === t)),
	);
	let flaggedKeys = $derived(new Set(flagged.map((c) => refKey(c.ref))));
	let selectedSet = $derived(new Set(selected));
	let results = $derived(
		filterCandidates(sorted, query, {
			only: show === 'flagged' ? flaggedKeys : show === 'selected' ? selectedSet : undefined,
			brand: brand || undefined,
			types: kind ? new Set([kind]) : undefined,
			since: recencyCutoff(released, new Date()),
		}),
	);

	let countText = $derived(
		`${results.length} ${results.length === 1 ? 'item' : 'items'}` +
			(query.trim() ? ` match “${query.trim()}”` : ''),
	);

	let atLimit = $derived(selected.length >= slotsLeft);
	// Shown rows that could still be picked.
	let pickable = $derived(
		results.map((c) => refKey(c.ref)).filter((k) => !selectedSet.has(k) && !heldIn(byKey.get(k)!)),
	);

	const toggle = (key: string) => (selected = toggleSelected(selected, key, slotsLeft));

	function confirm() {
		const refs = selected.map((k) => byKey.get(k)?.ref).filter((r): r is MemberRef => !!r);
		if (refs.length) onconfirm(refs);
	}

	let list: HTMLUListElement | undefined = $state();
	let searchInput: HTMLInputElement | undefined = $state();

	const boxes = () =>
		Array.from(
			list?.querySelectorAll<HTMLInputElement>('input[type=checkbox]:not(:disabled)') ?? [],
		);

	// Arrow keys: from the search box into the list, then between rows; Up
	// from the first row goes back to the search box. Space (native) or Enter
	// toggles a row.
	function onSearchKey(e: KeyboardEvent) {
		if (e.key !== 'ArrowDown') return;
		const first = boxes()[0];
		if (!first) return;
		e.preventDefault();
		first.focus();
	}

	function onListKey(e: KeyboardEvent) {
		const target = e.target as HTMLInputElement;
		if (e.key === 'Enter' && target.type === 'checkbox') {
			e.preventDefault();
			target.click();
			return;
		}
		if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
		const all = boxes();
		const i = all.indexOf(target);
		if (i === -1) return;
		e.preventDefault();
		if (e.key === 'ArrowDown') all[Math.min(i + 1, all.length - 1)].focus();
		else if (i === 0) searchInput?.focus();
		else all[i - 1].focus();
	}
</script>

<div class="rail" role="group" aria-label="Add to comparison">
	<label class="search">
		<span>{searchLabel}</span>
		<input
			type="search"
			bind:value={query}
			bind:this={searchInput}
			placeholder="name or model id"
			onkeydown={onSearchKey}
		/>
	</label>

	<div class="filters">
		<label>
			<span>Brand</span>
			<select bind:value={brand}>
				<option value="">Any</option>
				{#each brands as b (b)}<option value={b}>{brandName(b)}</option>{/each}
			</select>
		</label>
		<label>
			<span>Kind</span>
			<select bind:value={kind}>
				<option value="">Any</option>
				{#each kinds as t (t)}<option value={t}>{KIND_LABEL[t]}</option>{/each}
			</select>
		</label>
		<label>
			<span>Released</span>
			<select bind:value={released}>
				{#each RECENCY_OPTIONS as o (o.value)}<option value={o.value}>{o.label}</option>{/each}
			</select>
		</label>
		<label>
			<span>Show</span>
			<select bind:value={show}>
				<option value="any">Any</option>
				<option value="flagged">Flagged ({flagged.length})</option>
				<option value="selected">Selected ({selected.length})</option>
			</select>
		</label>
	</div>

	<div class="actions">
		<span class="result-count" aria-live="polite">{countText}</span>
		<button
			type="button"
			class="link"
			disabled={pickable.length === 0 || atLimit}
			title={atLimit ? 'No free columns left' : undefined}
			onclick={() => (selected = selectAll(selected, pickable, slotsLeft))}>select all shown</button
		>
		{#if show === 'flagged' && flagged.length > 0}
			<button type="button" class="link danger" onclick={onclearflags}>clear all flags</button>
		{/if}
	</div>

	{#if results.length > 0}
		<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
		<ul class="list" bind:this={list} onkeydown={onListKey}>
			{#each results as c (c.ref.type + c.ref.id)}
				{@const key = refKey(c.ref)}
				{@const holder = heldIn(c)}
				{@const isSel = selectedSet.has(key)}
				{@const where = presence(c)}
				<li class="res" class:sel={isSel}>
					<label class="pick" class:held={!!holder}>
						<input
							type="checkbox"
							checked={!!holder || isSel}
							disabled={!!holder || (!isSel && atLimit)}
							aria-label={holder ? `${c.label} is already in ${holder.name}` : `Select ${c.label}`}
							onchange={() => toggle(key)}
						/>
						<div class="res-main">
							<div class="kind">{c.kindLabel}</div>
							<div class="label">
								{c.label}{#if c.detail}<span class="detail">({c.detail})</span>{/if}
							</div>
							{#if where}<div class="where">{where}</div>{/if}
						</div>
					</label>
				</li>
			{/each}
		</ul>
	{:else if show === 'flagged' && flagged.length === 0}
		<p class="empty">
			Nothing is flagged. Flag items anywhere in the explorer to collect them here — flagging is
			optional.
		</p>
	{:else if show === 'selected' && selected.length === 0}
		<p class="empty">Nothing selected yet.</p>
	{:else}
		<p class="empty">Nothing matches.</p>
	{/if}

	<div class="footer">
		<span class="note">
			{#if slotsLeft <= 0}
				All {MAX_COLUMNS} columns are used — remove one first.
			{:else if atLimit}
				That fills all {MAX_COLUMNS} columns.
			{:else if selected.length > 0}
				{selected.length} selected · room for {slotsLeft - selected.length} more
			{:else}
				Room for {slotsLeft} more {slotsLeft === 1 ? 'column' : 'columns'}
			{/if}
		</span>
		{#if selected.length > 0}
			<button type="button" class="link" onclick={() => (selected = [])}>clear</button>
		{/if}
		<Button variant="secondary" onclick={oncancel}>Cancel</Button>
		<Button
			variant="primary"
			disabled={selected.length === 0}
			disabledReason="Select items to add"
			onclick={confirm}>Add {selected.length || ''}</Button
		>
	</div>
</div>

<style>
	/* Fills the dialog body; only the list scrolls, so the footer's Add
	   button is always in view. */
	.rail {
		display: flex;
		flex-direction: column;
		gap: 10px;
		flex: 1 1 auto;
		min-height: 0;
	}

	.kind {
		font-size: var(--type-micro);
		letter-spacing: var(--track-wide);
		text-transform: uppercase;
		color: var(--text-dim);
		font-weight: 700;
	}

	.search,
	.filters label {
		display: flex;
		flex-direction: column;
		gap: 4px;
		font-size: var(--type-caption);
		color: var(--text-muted);
	}

	/* Two by two: four dropdowns in a row leave "Last 12 months" no room. */
	.filters {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 8px;
	}

	.filters label {
		min-width: 0;
	}

	.search input,
	.filters select {
		font: inherit;
		font-size: var(--type-body);
		padding: 7px 9px;
		border: 1px solid var(--border);
		background: var(--bg-input);
		color: var(--text);
		border-radius: var(--radius);
	}

	.search input:focus-visible,
	.filters select:focus-visible {
		outline: none;
		border-color: var(--accent);
	}

	.actions {
		display: flex;
		align-items: baseline;
		gap: 14px;
	}

	.result-count {
		font-size: var(--type-caption);
		color: var(--text-dim);
		flex-grow: 1;
	}

	.link {
		font: inherit;
		font-size: var(--type-caption);
		padding: 0;
		border: none;
		background: none;
		color: var(--text-muted);
		cursor: pointer;
	}
	.link:hover:not(:disabled) {
		color: var(--text);
		text-decoration: underline;
	}
	.link:disabled {
		color: var(--text-dim);
		cursor: not-allowed;
	}
	.link.danger {
		color: var(--danger);
	}

	.list {
		list-style: none;
		margin: 0;
		padding: 0;
		flex: 1 1 auto;
		min-height: 120px;
		overflow-y: auto;
	}

	.res {
		border-bottom: 1px solid var(--border-light);
	}

	.res.sel {
		background: var(--accent-wash);
	}

	.pick {
		display: flex;
		gap: 10px;
		align-items: flex-start;
		padding: 7px 4px;
		cursor: pointer;
	}

	.pick.held {
		cursor: default;
	}

	.pick input {
		margin: 3px 0 0;
		accent-color: var(--accent);
		flex-shrink: 0;
	}

	.res-main {
		flex-grow: 1;
		min-width: 0;
	}

	.label {
		font-size: var(--type-body);
		color: var(--text);
	}

	.held .label {
		color: var(--text-muted);
	}

	/* A margin, not a text space: Svelte trims whitespace at the block edge. */
	.detail {
		color: var(--text-dim);
		margin-left: 0.3em;
	}

	.where {
		font-size: var(--type-micro);
		color: var(--text-dim);
	}

	.footer {
		display: flex;
		align-items: center;
		gap: 10px;
		padding-top: 10px;
		border-top: 1px solid var(--border-light);
	}

	.note {
		flex-grow: 1;
		font-size: var(--type-caption);
		color: var(--text-dim);
	}

	.empty {
		flex: 1 1 auto;
		margin: 0;
		font-size: var(--type-caption);
		color: var(--text-dim);
	}
</style>
