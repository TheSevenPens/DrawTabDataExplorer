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
		/** A custom group's members (models and families): the card lists them,
		 * each removable, and its name can be edited. */
		members?: RailMember[];
	}

	export interface RailMember {
		key: string;
		label: string;
		/** "family", "pen" … */
		kindLabel: string;
		missing: boolean;
	}
</script>

<script lang="ts">
	// The Compare left rail: an Add button, then one card per column in
	// column order. A card is removed with ✕ and reordered by dragging its
	// handle — or, from the keyboard, by focusing the handle and pressing
	// ↑ / ↓. Order here is the order of the matrix, colours and charts.
	import { resolve } from '$app/paths';
	import Button from '$lib/components/Button.svelte';
	import { MAX_COLUMNS, type CompareMode } from './model';

	// The cap shows only when it matters: on the disabled add / new group.
	const CAP_REASON = `${MAX_COLUMNS} columns is the most a comparison holds — remove one first`;

	// The name links to the card's detail page. Only the handle is
	// draggable, so clicking the name never starts a reorder.
	const cardHref = (c: RailCard) =>
		c.unitId
			? resolve('/pens/inventory/[id]', { id: c.unitId })
			: c.entityId
				? resolve('/entity/[entityId]', { entityId: c.entityId })
				: undefined;

	let {
		cards,
		full,
		onadd,
		onremove,
		onmove,
		onclear,
		mode = 'refs',
		kindNoun = 'pens',
		onmode,
		onrename,
		onaddto,
		onremovemember,
	}: {
		cards: RailCard[];
		full: boolean;
		onadd: () => void;
		onremove: (id: string) => void;
		/** Move card `id` to position `toIndex`. */
		onmove: (id: string, toIndex: number) => void;
		/** Empties the comparison. */
		onclear: () => void;
		/** Which comparison is shown; the mode dropdown appears only with `onmode`. */
		mode?: CompareMode;
		/** "tablets" / "pens", for the mode dropdown's first option. */
		kindNoun?: string;
		onmode?: (mode: CompareMode) => void;
		/** Groups mode: rename a group, add to one, take a member out. */
		onrename?: (id: string, name: string) => void;
		onaddto?: (id: string) => void;
		onremovemember?: (id: string, memberKey: string) => void;
	} = $props();

	// The group whose name is being edited (click the name; Enter or blur
	// saves, Escape cancels).
	let editingId: string | null = $state(null);
	let draft = $state('');

	function startRename(card: RailCard) {
		editingId = card.id;
		draft = card.name;
		requestAnimationFrame(() => {
			const input = document.querySelector<HTMLInputElement>(
				`[data-rename="${CSS.escape(card.id)}"]`,
			);
			input?.focus();
			input?.select();
		});
	}

	function commitRename() {
		if (editingId === null) return;
		onrename?.(editingId, draft);
		editingId = null;
	}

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
	{#if onmode}
		<label class="mode">
			<span>Compare</span>
			<select
				value={mode}
				onchange={(e) => onmode(e.currentTarget.value === 'groups' ? 'groups' : 'refs')}
			>
				<option value="refs">{kindNoun[0].toUpperCase() + kindNoun.slice(1)} and families</option>
				<option value="groups">Custom groups</option>
			</select>
		</label>
	{/if}
	{#if mode === 'groups'}
		<Button variant="primary" onclick={onadd} disabled={full} disabledReason={CAP_REASON}
			>new group</Button
		>
	{:else}
		<Button variant="primary" onclick={onadd} disabled={full} disabledReason={CAP_REASON}
			>add</Button
		>
	{/if}

	{#if cards.length > 0}
		<ol class="cards">
			{#each cards as card, i (card.id)}
				{@const href = cardHref(card)}
				<li
					class="card"
					class:group={!!card.members}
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
						{#if card.members && editingId === card.id}
							<input
								class="rename"
								data-rename={card.id}
								aria-label="Group name"
								bind:value={draft}
								onblur={commitRename}
								onkeydown={(e) => {
									if (e.key === 'Enter') commitRename();
									else if (e.key === 'Escape') editingId = null;
								}}
							/>
						{:else if card.members}
							<button
								type="button"
								class="name name-edit"
								title="Rename this group"
								onclick={() => startRename(card)}>{card.name}</button
							>
						{:else}
							<div class="name">
								{#if href}<a {href} title="Open {card.name}">{card.name}</a>{:else}{card.name}{/if}
							</div>
						{/if}
						{#if card.detail}<div class="detail">{card.detail}</div>{/if}
						<div class="kind">{card.kindLabel}</div>
						{#if card.members}
							<ul class="members">
								{#each card.members as m (m.key)}
									<li class:missing={m.missing}>
										<span class="member-kind">{m.kindLabel}</span>
										<span class="member-label" title={m.label}>{m.label}</span>
										<button
											type="button"
											class="remove"
											aria-label="Remove {m.label} from {card.name}"
											title="Remove from group"
											onclick={() => onremovemember?.(card.id, m.key)}>✕</button
										>
									</li>
								{/each}
							</ul>
							<button type="button" class="add-member" onclick={() => onaddto?.(card.id)}
								>+ add</button
							>
						{/if}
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

	.mode {
		display: flex;
		flex-direction: column;
		gap: 2px;
		font-size: var(--type-caption);
		color: var(--text-muted);
	}

	.mode select {
		font: inherit;
		font-size: var(--type-body);
		color: var(--text);
		background: var(--bg-card);
		border: 1px solid var(--border);
		border-radius: var(--radius);
		padding: 4px 6px;
	}

	.name-edit {
		display: block;
		width: 100%;
		padding: 0;
		border: none;
		background: transparent;
		font: inherit;
		text-align: left;
		cursor: text;
	}

	.name-edit:hover,
	.name-edit:focus-visible {
		color: var(--accent);
		outline: none;
	}

	.rename {
		width: 100%;
		font: inherit;
		font-size: var(--type-body);
		color: var(--text);
		background: var(--bg);
		border: 1px solid var(--accent);
		border-radius: var(--radius);
		padding: 1px 4px;
	}

	.members {
		list-style: none;
		margin: 6px 0 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 2px;
	}

	.members li {
		display: flex;
		align-items: baseline;
		gap: 6px;
		font-size: var(--type-caption);
		color: var(--text);
	}

	.members li.missing {
		color: var(--text-dim);
	}

	.member-kind {
		flex-shrink: 0;
		font-size: var(--type-micro);
		letter-spacing: var(--track-wide);
		text-transform: uppercase;
		color: var(--text-dim);
	}

	.member-label {
		flex-grow: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.add-member {
		margin-top: 4px;
		padding: 0;
		border: none;
		background: transparent;
		font: inherit;
		font-size: var(--type-caption);
		color: var(--text-muted);
		cursor: pointer;
	}

	.add-member:hover,
	.add-member:focus-visible {
		color: var(--accent);
		outline: none;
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

	/* A group card is tall (its members): the handle and ✕ sit at the top. */
	.card.group {
		align-items: flex-start;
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

	/* Just clear, right-aligned. No "n of 8" count: the cards show how many
	   there are, and the cap shows on the disabled add button. */
	.foot {
		display: flex;
		justify-content: flex-end;
	}

	@media (max-width: 900px) {
		.column-rail {
			width: auto;
		}
	}
</style>
