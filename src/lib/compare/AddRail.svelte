<script lang="ts">
	// The Compare add picker's body (#373), shown inside ComparePicker: every
	// model, family and (pens) unit in one list, which the search box narrows
	// and the Any / Flagged dropdown can limit to flagged items. "+ add" makes
	// an item a column of its own; items already in show "added".
	import { filterCandidates, sortCandidates, type Candidate } from './candidates';
	import { refKey, type MemberRef } from './model';

	let {
		candidates,
		flagged,
		full,
		searchLabel,
		presence,
		heldIn,
		onadd,
		onclearflags,
	}: {
		candidates: Candidate[];
		/** Flagged items, already resolved to candidates. */
		flagged: Candidate[];
		full: boolean;
		searchLabel: string;
		/** Where a candidate already sits ("in Wacom Intuos Pro via its family"), or ''. */
		presence: (c: Candidate) => string;
		/** The column that already holds this exact item, if any — it can't be
		 * added a second time (see model.ts). */
		heldIn: (c: Candidate) => { id: string; name: string } | undefined;
		onadd: (ref: MemberRef) => void;
		/** Unflags everything of this kind. The Flagged pages that used to hold
		 * "Clear all flags" became list toggles, so it lives with the picker. */
		onclearflags: () => void;
	} = $props();

	let query = $state('');
	let show = $state<'any' | 'flagged'>('any');

	// Sorted once per data change; the filter keeps that order.
	let sorted = $derived(sortCandidates(candidates));
	let flaggedKeys = $derived(new Set(flagged.map((c) => refKey(c.ref))));
	let results = $derived(
		filterCandidates(sorted, query, show === 'flagged' ? flaggedKeys : undefined),
	);

	let countText = $derived(
		`${results.length} ${results.length === 1 ? 'item' : 'items'}` +
			(query.trim() ? ` match “${query.trim()}”` : ''),
	);

	// "+ add all" only has something to do if a flagged item isn't in yet.
	let flaggedToAdd = $derived(flagged.filter((c) => !heldIn(c)));

	let list: HTMLUListElement | undefined = $state();
	let searchInput: HTMLInputElement | undefined = $state();

	const addButtons = () =>
		Array.from(list?.querySelectorAll<HTMLButtonElement>('button.add:not(:disabled)') ?? []);

	// Arrow keys: from the search box into the list, then between "+ add"
	// buttons; Up from the first one goes back to the search box.
	function onSearchKey(e: KeyboardEvent) {
		if (e.key !== 'ArrowDown') return;
		const first = addButtons()[0];
		if (!first) return;
		e.preventDefault();
		first.focus();
	}

	function onListKey(e: KeyboardEvent) {
		if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
		const buttons = addButtons();
		const i = buttons.indexOf(document.activeElement as HTMLButtonElement);
		if (i === -1) return;
		e.preventDefault();
		if (e.key === 'ArrowDown') buttons[Math.min(i + 1, buttons.length - 1)].focus();
		else if (i === 0) searchInput?.focus();
		else buttons[i - 1].focus();
	}
</script>

<div class="rail" role="group" aria-label="Add to comparison">
	<div class="controls">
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
		<label class="show">
			<span>Show</span>
			<select bind:value={show}>
				<option value="any">Any</option>
				<option value="flagged">Flagged ({flagged.length})</option>
			</select>
		</label>
	</div>

	{#if show === 'flagged' && flagged.length > 0}
		<div class="flag-actions">
			<button
				type="button"
				class="add"
				disabled={full || flaggedToAdd.length === 0}
				title={flaggedToAdd.length === 0 ? 'All flagged items are already in' : undefined}
				onclick={() => flaggedToAdd.forEach((c) => onadd(c.ref))}>+ add all</button
			>
			<button type="button" class="clear-flags" onclick={onclearflags}>clear all flags</button>
		</div>
	{/if}

	<div class="result-count" aria-live="polite">
		{countText}
	</div>

	{#if results.length > 0}
		<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
		<ul class="list" bind:this={list} onkeydown={onListKey}>
			{#each results as c (c.ref.type + c.ref.id)}
				{@const holder = heldIn(c)}
				{@const where = presence(c)}
				<li class="res">
					<div class="res-main">
						<div class="kind">{c.kindLabel}</div>
						<div class="label">
							{c.label}{#if c.detail}<span class="detail">({c.detail})</span>{/if}
						</div>
						{#if where}<div class="where">{where}</div>{/if}
					</div>
					<div class="res-actions">
						{#if holder}
							<button
								type="button"
								class="add"
								disabled
								title="Already a column"
								aria-label="{c.label} is already in {holder.name}">added</button
							>
						{:else}
							<button
								type="button"
								class="add"
								disabled={full}
								title={full ? 'All 8 columns are used — remove one first' : 'Add as a column'}
								aria-label="Add {c.label} as its own column"
								onclick={() => onadd(c.ref)}>+ add</button
							>
						{/if}
					</div>
				</li>
			{/each}
		</ul>
	{:else if show === 'flagged' && flagged.length === 0}
		<p class="empty">
			Nothing is flagged. Flag items anywhere in the explorer to collect them here — flagging is
			optional.
		</p>
	{:else}
		<p class="empty">Nothing matches “{query.trim()}”.</p>
	{/if}
</div>

<style>
	.rail {
		display: flex;
		flex-direction: column;
		gap: 10px;
	}

	.kind {
		font-size: var(--type-micro);
		letter-spacing: var(--track-wide);
		text-transform: uppercase;
		color: var(--text-dim);
		font-weight: 700;
	}

	.controls {
		display: flex;
		gap: 8px;
		align-items: flex-end;
	}

	.search,
	.show {
		display: flex;
		flex-direction: column;
		gap: 4px;
		font-size: var(--type-caption);
		color: var(--text-muted);
	}

	.search {
		flex-grow: 1;
	}

	.search input,
	.show select {
		font: inherit;
		font-size: var(--type-body);
		padding: 7px 9px;
		border: 1px solid var(--border);
		background: var(--bg-input);
		color: var(--text);
		border-radius: var(--radius);
	}

	.search input:focus-visible,
	.show select:focus-visible {
		outline: none;
		border-color: var(--accent);
	}

	.list {
		list-style: none;
		margin: 0;
		padding: 0;
		max-height: 52vh;
		overflow-y: auto;
	}

	.res {
		display: flex;
		gap: 8px;
		align-items: flex-start;
		padding: 7px 0;
		border-bottom: 1px solid var(--border-light);
	}

	.res-main {
		flex-grow: 1;
		min-width: 0;
	}

	.label {
		font-size: var(--type-body);
		color: var(--text);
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

	.res-actions {
		display: flex;
		gap: 2px;
		flex-shrink: 0;
	}

	.add {
		font: inherit;
		font-size: var(--type-caption);
		padding: 2px 8px;
		border: 1px dashed var(--text-dim);
		background: transparent;
		color: var(--text);
		cursor: pointer;
		white-space: nowrap;
	}

	.add:focus-visible {
		outline: none;
		border-style: solid;
		border-color: var(--accent);
	}

	.add:disabled {
		color: var(--text-dim);
		cursor: not-allowed;
	}

	.clear-flags {
		font: inherit;
		font-size: var(--type-caption);
		padding: 0;
		border: none;
		background: none;
		color: var(--danger);
		cursor: pointer;
		align-self: flex-start;
	}
	.clear-flags:hover {
		text-decoration: underline;
	}

	.flag-actions {
		display: flex;
		align-items: baseline;
		gap: 14px;
	}

	.result-count {
		font-size: var(--type-caption);
		color: var(--text-dim);
	}

	.empty {
		margin: 0;
		font-size: var(--type-caption);
		color: var(--text-dim);
	}
</style>
