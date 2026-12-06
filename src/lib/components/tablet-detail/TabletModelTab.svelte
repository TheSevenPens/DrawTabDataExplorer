<script lang="ts">
	import EntityLink from '$lib/components/EntityLink.svelte';
	import { type Tablet } from '$data/lib/drawtab-loader.js';
	import { TABLET_FIELDS } from '$data/lib/entities/tablet-fields.js';
	import { orderFields, TABLET_MODEL_ORDER } from '$lib/basics-field-order.js';

	// Model fields in the order the pen Basics uses too.
	const ORDERED_FIELDS = orderFields(TABLET_FIELDS, TABLET_MODEL_ORDER);
	import { type TabletFamily } from '$data/lib/entities/tablet-family-fields.js';
	import { unitPreference, showAltUnits } from '$lib/unit-store.js';
	import { stripUnit, formatValueWithAlt } from '$lib/field-display.js';
	import MultilineFieldBlock from '$lib/components/MultilineFieldBlock.svelte';
	import { inlineFields, multilineFieldValues } from '$lib/multiline-fields.js';

	let {
		tablet,
		family,
		includedPenItems,
		lastDriverIds = {},
	}: {
		tablet: Tablet;
		family: TabletFamily | null;
		includedPenItems: { entityId: string; name: string }[];
		/** Driver EntityId per last-supported-driver field key, where one matches (#307). */
		lastDriverIds?: Record<string, string>;
	} = $props();

	const modelTabGroups = ['Model', 'Physical'];

	function getGroupFields(groups: string[]) {
		return ORDERED_FIELDS.filter((f) => groups.includes(f.group));
	}

	function isUrl(val: string): boolean {
		return val.startsWith('http://') || val.startsWith('https://');
	}

	// Free-text fields (Notes) don't belong in a third-of-the-width spec
	// column — they get full-width preformatted blocks under the grid so the
	// authored line breaks survive. See $lib/multiline-fields.ts.
	let noteBlocks = $derived(multilineFieldValues(tablet, getGroupFields(modelTabGroups)));
</script>

<div class="detail-columns">
	{#each modelTabGroups as group (group)}
		{@const groupFields = inlineFields(getGroupFields([group]))}
		{@const hasValues = groupFields.some((f) => {
			const v = f.getValue(tablet);
			if (v && v !== '-') return true;
			// Same rule as the per-row gate below: a display-only value still counts.
			return !!f.getDisplayValue?.(tablet);
		})}
		{#if hasValues}
			<div class="detail-col">
				<section class="field-group" id="group-{group.toLowerCase()}">
					<h2>{group}</h2>
					<dl>
						{#each groupFields as f (f.key)}
							{@const val = f.getValue(tablet)}
							{@const displayVal = f.getDisplayValue ? f.getDisplayValue(tablet) : ''}
							<!-- Gate on the *displayed* value, not just the raw one: a field can
							     have no sortable value and still have something to say. Age on an
							     unreleased tablet is the case — no number, but "not yet released". -->
							{#if (val && val !== '-') || displayVal}
								<div class="field-row">
									<dt>{stripUnit(f.label, f.unit)}</dt>
									<dd>
										{#if f.key === 'ModelIncludedPen'}
											{#each includedPenItems as pen, i (pen.entityId)}
												{#if i > 0},
												{/if}
												<EntityLink entityId={pen.entityId}>{pen.name}</EntityLink>
											{/each}
										{:else if f.key === 'IncludedInBox'}
											<!-- One item per line; getValue's ", " join is for tables and search. -->
											<ul class="box-items">
												{#each tablet.Model.IncludedInBox ?? [] as item, i (i)}
													<li>{item}</li>
												{/each}
											</ul>
										{:else if f.key === 'ModelFamily' && family}
											<EntityLink entityId={family.EntityId}>{family.FamilyName}</EntityLink>
										{:else if lastDriverIds[f.key]}
											<EntityLink entityId={lastDriverIds[f.key]}>{val}</EntityLink>
										{:else if isUrl(val)}
											<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
											<a href={val} target="_blank" rel="noopener">
												{f.key === 'ModelUserManual'
													? 'View Manual ↗'
													: f.key === 'ModelProductLink'
														? 'View Product Page ↗'
														: val}
											</a>
										{:else}
											{f.getDisplayValue
												? displayVal
												: formatValueWithAlt(val, f.label, f.unit, $unitPreference, $showAltUnits)}
										{/if}
										{#if f.computed}
											<span class="computed-badge">computed</span>
										{/if}
									</dd>
								</div>
							{/if}
						{/each}
					</dl>
				</section>
			</div>
		{/if}
	{/each}
</div>

{#each noteBlocks as block (block.key)}
	<MultilineFieldBlock label={block.label} value={block.value} />
{/each}

<style>
	/* Looks like the pen Basics tab (DetailView inside PenDetail's
	   .basics-cols): two columns that stack when narrow, wide-tracked caps
	   headings, roomy rows. Keep the two in step. */
	.detail-columns {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(340px, 1fr));
		gap: 0 40px;
		align-items: start;
	}

	.detail-col {
		min-width: 0;
	}

	.field-group {
		margin-bottom: 24px;
	}

	h2 {
		font-size: var(--type-subhead);
		font-weight: 600;
		color: var(--text-muted);
		text-transform: uppercase;
		letter-spacing: var(--track-wide);
		margin-bottom: 10px;
		padding-bottom: 0;
	}

	dl {
		display: grid;
		grid-template-columns: 1fr;
		gap: 0;
	}

	.field-row {
		display: flex;
		gap: 16px;
		padding: 3px 0;
		border-bottom: 1px solid var(--border-light);
	}

	dt {
		min-width: 180px;
		font-weight: 600;
		font-size: 13px;
		color: var(--text-muted);
	}

	dd {
		font-size: 13px;
		color: var(--text);
		word-break: break-all;
	}

	dd a {
		color: var(--accent);
		text-decoration: none;
	}

	dd a:hover {
		color: var(--accent-hover);
	}

	.box-items {
		margin: 0;
		padding: 0;
		list-style: none;
		word-break: normal;
	}

	.computed-badge {
		display: inline-block;
		margin-left: 6px;
		padding: 1px 5px;
		font-size: var(--type-micro);
		text-transform: uppercase;
		letter-spacing: var(--track-wide);
		color: var(--text-dim);
		border: 1px solid var(--border);
		border-radius: var(--radius);
		vertical-align: middle;
	}
</style>
