<script lang="ts">
	// Detail page for one Software record (community driver, front-end, patch
	// app or utility). Key facts in the band, then what it builds on, the tablets it
	// targets, what builds on it, and the full field list.
	import DetailPageFrame from '$lib/components/DetailPageFrame.svelte';
	import DetailView from '$lib/components/DetailView.svelte';
	import EntityLink from '$lib/components/EntityLink.svelte';
	import {
		type Software,
		SOFTWARE_FIELDS,
		SOFTWARE_FIELD_GROUPS,
	} from '$data/lib/entities/software-fields.js';
	import {
		SOFTWARE_RELATIONSHIP_LABELS,
		softwareKindLabel,
		softwarePlatformsLabel,
		softwareLicenseLabel,
		softwareCategoriesLabel,
		softwarePricingLabel,
	} from '$data/lib/software/software-helpers.js';

	let { data } = $props();
	let software: Software = $derived(data.software);
	let builtOnThis: Software[] = $derived(data.builtOnThis ?? []);
	let nameById: Record<string, string> = $derived(data.nameById ?? {});
	let basedOn = $derived(software.BasedOn ?? []);
	let targets = $derived(software.Targets ?? []);

	// The relationship lists render above; the field list keeps the rest.
	const LISTED = new Set(['BasedOn', 'Relationship', 'Targets', 'TargetTabletIds']);
	const detailFields = SOFTWARE_FIELDS.filter((f) => !LISTED.has(f.key));
</script>

<DetailPageFrame title={software.Name}>
	{#snippet summary()}
		<dl class="basics-grid">
			<div class="basics-item">
				<dt>Kind</dt>
				<dd>{softwareKindLabel(software.Kind)}</dd>
			</div>
			<div class="basics-item">
				<dt>Publisher</dt>
				<dd>{software.Publisher}</dd>
			</div>
			<div class="basics-item">
				<dt>Platforms</dt>
				<dd>{softwarePlatformsLabel(software)}</dd>
			</div>
			{#if software.Categories?.length}
				<div class="basics-item">
					<dt>Categories</dt>
					<dd>{softwareCategoriesLabel(software)}</dd>
				</div>
			{/if}
			{#if software.Pricing}
				<div class="basics-item">
					<dt>Pricing</dt>
					<dd>{softwarePricingLabel(software.Pricing)}</dd>
				</div>
			{/if}
			{#if software.FirstReleaseDate}
				<div class="basics-item">
					<dt>First release</dt>
					<dd>{software.FirstReleaseDate}</dd>
				</div>
			{/if}
			{#if software.License}
				<div class="basics-item">
					<dt>License</dt>
					<dd>{softwareLicenseLabel(software.License)}</dd>
				</div>
			{/if}
		</dl>
	{/snippet}
</DetailPageFrame>

{#if basedOn.length > 0}
	<section class="rel-section">
		<h2>Built on</h2>
		<ul>
			{#each basedOn as b (b.SoftwareId)}
				<li>
					{SOFTWARE_RELATIONSHIP_LABELS[b.Relationship] ?? b.Relationship}
					<EntityLink entityId={b.SoftwareId}>{nameById[b.SoftwareId] ?? b.SoftwareId}</EntityLink>
				</li>
			{/each}
		</ul>
	</section>
{/if}

{#if targets.length > 0 || software.TargetNote}
	<section class="rel-section">
		<h2>Target tablets</h2>
		{#if targets.length > 0}
			<ul>
				{#each targets as t, i (i)}
					<li>
						{#if t.TabletEntityId}
							<EntityLink entityId={t.TabletEntityId}>{t.Label}</EntityLink>
						{:else}
							{t.Label}
						{/if}
						{#if t.Tested === 'TESTED'}
							<span class="dim">tested by maintainer</span>
						{:else if t.Tested === 'LISTED'}
							<span class="dim">listed, untested</span>
						{/if}
					</li>
				{/each}
			</ul>
		{/if}
		{#if software.TargetNote}
			<p class="dim">{software.TargetNote}</p>
		{/if}
	</section>
{/if}

{#if builtOnThis.length > 0}
	<section class="rel-section">
		<h2>Built on this ({builtOnThis.length})</h2>
		<ul>
			{#each builtOnThis as s (s.EntityId)}
				{@const rel = s.BasedOn?.find((b) => b.SoftwareId === software.EntityId)}
				<li>
					<EntityLink entityId={s.EntityId}>{s.Name}</EntityLink>
					<span class="dim"
						>{s.Publisher}{rel
							? ` · ${rel.Relationship.toLowerCase().replace('_', ' ')}`
							: ''}</span
					>
				</li>
			{/each}
		</ul>
	</section>
{/if}

<DetailView item={software} fields={detailFields} fieldGroups={SOFTWARE_FIELD_GROUPS} />

<style>
	.basics-grid {
		display: flex;
		flex-wrap: wrap;
		gap: 0;
		margin: 0;
		padding: 0;
	}
	.basics-item {
		display: flex;
		flex-direction: column;
		padding: 4px 20px 4px 0;
		min-width: 100px;
	}
	.basics-item dt {
		font-size: var(--type-micro);
		font-weight: 600;
		text-transform: uppercase;
		letter-spacing: var(--track-wide);
		color: var(--text-dim);
		margin-bottom: 3px;
	}
	.basics-item dd {
		font-size: var(--type-subhead);
		font-weight: var(--weight-display);
		letter-spacing: var(--track-tight);
		color: var(--text);
		margin: 0;
	}
	.rel-section {
		margin-bottom: 20px;
	}
	.rel-section ul {
		margin: 0;
		padding-left: 18px;
	}
	.rel-section li {
		padding: 2px 0;
	}
	.dim {
		color: var(--text-dim);
		margin-left: 6px;
	}
	p.dim {
		margin: 6px 0 0;
	}
</style>
