<script lang="ts">
	// The Compare add picker's body (#373), shown inside ComparePicker:
	// search models, families and (pens) units, plus the flagged inbox.
	// "+ add" makes a result a column of its own.
	import { searchCandidates, type Candidate } from './candidates';
	import type { MemberRef } from './model';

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
		 * "Clear all flags" became list toggles, so it lives with the inbox. */
		onclearflags: () => void;
	} = $props();

	let query = $state('');
	let results = $derived(searchCandidates(candidates, query));

	// "+ add all" only has something to do if a flagged item isn't in yet.
	let flaggedToAdd = $derived(flagged.filter((c) => !heldIn(c)));
</script>

<div class="rail" role="group" aria-label="Add to comparison">
	<label class="search">
		<span>{searchLabel}</span>
		<input type="search" bind:value={query} placeholder="name or model id" />
	</label>

	{#snippet row(c: Candidate)}
		{@const holder = heldIn(c)}
		<li class="res">
			<div class="res-main">
				<div class="kind">{c.kindLabel}</div>
				<div class="label">
					{c.label}{#if c.detail}<span class="detail">({c.detail})</span>{/if}
				</div>
				{#if presence(c)}<div class="where">{presence(c)}</div>{/if}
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
	{/snippet}

	{#if query.trim()}
		{#if results.length > 0}
			<ul class="list">
				{#each results as c (c.ref.type + c.ref.id)}{@render row(c)}{/each}
			</ul>
		{:else}
			<p class="empty">Nothing matches “{query}”.</p>
		{/if}
	{/if}

	<div class="flag-head">
		<div class="cap">flagged · {flagged.length}</div>
		{#if flagged.length > 0}
			<button
				type="button"
				class="add"
				disabled={full || flaggedToAdd.length === 0}
				title={flaggedToAdd.length === 0 ? 'All flagged items are already in' : undefined}
				onclick={() => flaggedToAdd.forEach((c) => onadd(c.ref))}>+ add all</button
			>
		{/if}
	</div>
	{#if flagged.length > 0}
		<button type="button" class="clear-flags" onclick={onclearflags}>clear all flags</button>
		<ul class="list">
			{#each flagged as c (c.ref.type + c.ref.id)}{@render row(c)}{/each}
		</ul>
	{:else}
		<p class="empty">
			Flag items anywhere in the explorer to collect them here. Flagging is optional.
		</p>
	{/if}
</div>

<style>
	.rail {
		display: flex;
		flex-direction: column;
		gap: 10px;
	}

	.cap,
	.kind {
		font-size: var(--type-micro);
		letter-spacing: var(--track-wide);
		text-transform: uppercase;
		color: var(--text-dim);
		font-weight: 700;
	}

	.search {
		display: flex;
		flex-direction: column;
		gap: 4px;
		font-size: var(--type-caption);
		color: var(--text-muted);
	}

	.search input {
		font: inherit;
		font-size: var(--type-body);
		padding: 7px 9px;
		border: 1px solid var(--border);
		background: var(--bg-input);
		color: var(--text);
		border-radius: var(--radius);
	}

	.search input:focus-visible {
		outline: none;
		border-color: var(--accent);
	}

	.list {
		list-style: none;
		margin: 0;
		padding: 0;
		max-height: 420px;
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

	.add:disabled {
		color: var(--text-dim);
		cursor: not-allowed;
	}

	.clear-flags {
		font: inherit;
		font-size: var(--type-caption);
		padding: 0;
		margin: 2px 0 4px;
		border: none;
		background: none;
		color: var(--danger);
		cursor: pointer;
		align-self: flex-start;
	}
	.clear-flags:hover {
		text-decoration: underline;
	}

	.flag-head {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		margin-top: 8px;
	}

	.empty {
		margin: 0;
		font-size: var(--type-caption);
		color: var(--text-dim);
	}
</style>
