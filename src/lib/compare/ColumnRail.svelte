<script lang="ts" module>
	export interface RailCard {
		id: string;
		name: string;
		/** Model number, when the name doesn't already say it. */
		detail?: string;
		/** "pen display", "family · 4 tablets", "group · 3 items" … */
		kindLabel: string;
		color: string;
		/** The card's detail page: a model or family EntityId… */
		entityId?: string;
		/** …or a pen unit's page id. */
		unitId?: string;
	}
</script>

<script lang="ts">
	// The Compare left rail: an Add button, then one card per column in
	// column order. A card is removed with ✕ and reordered by dragging its
	// handle — or, from the keyboard, by focusing the handle and pressing
	// ↑ / ↓. Order here is the order of the matrix, colours and charts.
	import { resolve } from '$app/paths';
	import Button from '$lib/components/Button.svelte';

	// The name links to the card's detail page. Only the handle is
	// draggable, so clicking the name never starts a reorder.
	const cardHref = (c: RailCard) =>
		c.unitId
			? resolve('/pen-inventory/[id]', { id: c.unitId })
			: c.entityId
				? resolve('/entity/[entityId]', { entityId: c.entityId })
				: undefined;

	let {
		cards,
		full,
		onadd,
		onremove,
		onmove,
		countLabel,
		onclear,
	}: {
		cards: RailCard[];
		full: boolean;
		onadd: () => void;
		onremove: (id: string) => void;
		/** Move card `id` to position `toIndex`. */
		onmove: (id: string, toIndex: number) => void;
		/** "3 of 8 columns · 13 tablets". */
		countLabel: string;
		/** Empties the comparison. */
		onclear: () => void;
	} = $props();

	// Card drags use their own type, so the matrix (which takes compare
	// drags) and other drop targets ignore them.
	const CARD_MIME = 'application/x-drawtab-compare-card';
	let dragId: string | null = $state(null);
	let overIndex: number | null = $state(null);

	function dragStart(e: DragEvent, id: string) {
		dragId = id;
		e.dataTransfer?.setData(CARD_MIME, id);
		if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
	}

	function dragOver(e: DragEvent, i: number) {
		if (!e.dataTransfer?.types.includes(CARD_MIME)) return;
		e.preventDefault();
		overIndex = i;
	}

	function drop(e: DragEvent, i: number) {
		const id = e.dataTransfer?.getData(CARD_MIME);
		e.preventDefault();
		if (id) onmove(id, i);
		dragId = null;
		overIndex = null;
	}

	function handleKey(e: KeyboardEvent, id: string, i: number) {
		const to = e.key === 'ArrowUp' ? i - 1 : e.key === 'ArrowDown' ? i + 1 : null;
		if (to === null || to < 0 || to >= cards.length) return;
		e.preventDefault();
		onmove(id, to);
		// Keep focus on the moved card's handle once it re-renders.
		requestAnimationFrame(() =>
			document.querySelector<HTMLElement>(`[data-card-handle="${CSS.escape(id)}"]`)?.focus(),
		);
	}
</script>

<aside class="column-rail" aria-label="Comparison columns">
	<Button
		variant="primary"
		onclick={onadd}
		disabled={full}
		disabledReason="All 8 columns are used — remove one first">add</Button
	>

	{#if cards.length > 0}
		<ol class="cards">
			{#each cards as card, i (card.id)}
				{@const href = cardHref(card)}
				<li
					class="card"
					class:dragging={dragId === card.id}
					class:over={overIndex === i && dragId !== card.id}
					style="--swatch: {card.color}"
					ondragover={(e) => dragOver(e, i)}
					ondragleave={() => (overIndex = overIndex === i ? null : overIndex)}
					ondrop={(e) => drop(e, i)}
				>
					<button
						type="button"
						class="handle"
						draggable="true"
						data-card-handle={card.id}
						aria-label="Reorder {card.name}: drag, or press up and down arrows"
						title="Drag to reorder (or focus and press ↑ ↓)"
						ondragstart={(e) => dragStart(e, card.id)}
						ondragend={() => {
							dragId = null;
							overIndex = null;
						}}
						onkeydown={(e) => handleKey(e, card.id, i)}>⠿</button
					>
					<div class="body">
						<div class="name">
							{#if href}<a {href} title="Open {card.name}">{card.name}</a>{:else}{card.name}{/if}
						</div>
						{#if card.detail}<div class="detail">{card.detail}</div>{/if}
						<div class="kind">{card.kindLabel}</div>
					</div>
					<button
						type="button"
						class="remove"
						aria-label="Remove {card.name}"
						title="Remove"
						onclick={() => onremove(card.id)}>✕</button
					>
				</li>
			{/each}
		</ol>
		<div class="foot">
			<span class="count">{countLabel}</span>
			<Button variant="subtle" onclick={onclear}>clear</Button>
		</div>
	{/if}
</aside>

<style>
	.column-rail {
		width: 240px;
		flex-shrink: 0;
		display: flex;
		flex-direction: column;
		align-items: stretch;
		gap: 12px;
	}

	.cards {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 6px;
	}

	/* The swatch is the column's chart colour: the card is that series. */
	.card {
		display: flex;
		align-items: center;
		gap: 6px;
		padding: 6px 6px 6px 0;
		background: var(--bg-card);
		border: 1px solid var(--border);
		border-left: 4px solid var(--swatch);
		border-radius: var(--radius);
	}

	.card.dragging {
		opacity: 0.4;
	}

	.card.over {
		border-color: var(--accent);
		border-left-color: var(--swatch);
	}

	.handle {
		align-self: stretch;
		padding: 0 4px 0 6px;
		border: none;
		background: transparent;
		color: var(--text-dim);
		font-size: var(--type-subhead);
		line-height: 1;
		cursor: grab;
	}

	.handle:hover,
	.handle:focus-visible {
		color: var(--text);
		outline: none;
	}

	.handle:focus-visible {
		box-shadow: inset 2px 0 0 var(--accent);
	}

	.body {
		flex-grow: 1;
		min-width: 0;
	}

	.name {
		font-size: var(--type-body);
		color: var(--text);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.name a {
		color: inherit;
		text-decoration: none;
	}

	.name a:hover,
	.name a:focus-visible {
		color: var(--accent);
		text-decoration: underline;
	}

	.detail {
		font-size: var(--type-caption);
		color: var(--text-muted);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.kind {
		font-size: var(--type-micro);
		letter-spacing: var(--track-wide);
		text-transform: uppercase;
		color: var(--text-dim);
	}

	.remove {
		flex-shrink: 0;
		padding: 2px 6px;
		border: none;
		background: transparent;
		color: var(--text-dim);
		font-size: var(--type-caption);
		cursor: pointer;
	}

	.remove:hover,
	.remove:focus-visible {
		color: var(--danger);
		outline: none;
	}

	.foot {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
	}

	.count {
		font-size: var(--type-caption);
		color: var(--text-muted);
	}

	@media (max-width: 900px) {
		.column-rail {
			width: auto;
		}
	}
</style>
