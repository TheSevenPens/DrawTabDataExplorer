<script lang="ts">
	import {
		SOFTWARE_FIELDS,
		SOFTWARE_FIELD_GROUPS,
		SOFTWARE_DEFAULT_COLUMNS,
		SOFTWARE_DEFAULT_VIEW,
	} from '$data/lib/entities/software-fields.js';
	import EntityListLayout from '$lib/components/EntityListLayout.svelte';
	import { softwareSubNavTabs } from '$lib/nav/subnav-tabs.js';

	import { base } from '$app/paths';
	import type { Software } from '$data/lib/entities/software-fields.js';
	import {
		APP_PLATFORM_CHOICES,
		SOFTWARE_RELATIONSHIP_LABELS,
		appPlatformChoices,
	} from '$data/lib/software/software-helpers.js';

	let { data } = $props();

	let nameById = $derived(new Map(data.all.map((s: Software) => [s.EntityId, s.Name])));

	// One-click platform buttons, like the apps tab. Only platforms some driver
	// runs on, so no button leads to an empty list.
	let platformChoice = $derived({
		label: 'Platform',
		options: APP_PLATFORM_CHOICES.filter((c) =>
			data.software.some((s: Software) => appPlatformChoices(s).includes(c.value)),
		),
		valuesOf: (s: Software) => appPlatformChoices(s),
	});

	// "Based On" links to each project the row builds on, labelled with the
	// relationship and that project's name.
	let cellLinks = $derived({
		BasedOn: (s: Software) =>
			(s.BasedOn ?? []).map((b) => ({
				label: `${SOFTWARE_RELATIONSHIP_LABELS[b.Relationship] ?? b.Relationship} ${nameById.get(b.SoftwareId) ?? b.SoftwareId}`,
				href: `${base}/entity/${encodeURIComponent(b.SoftwareId)}`,
			})),
	});
</script>

<EntityListLayout
	subNavTabs={softwareSubNavTabs()}
	title="Drivers"
	entityType="software"
	entityLabel="projects"
	data={data.software}
	fields={SOFTWARE_FIELDS}
	fieldGroups={SOFTWARE_FIELD_GROUPS}
	defaultColumns={SOFTWARE_DEFAULT_COLUMNS}
	defaultView={SOFTWARE_DEFAULT_VIEW}
	detailBasePath="/entity"
	linkField="Name"
	{cellLinks}
	defaultFilterField="Platforms"
	quickFilterFields={['Kind', 'Origin']}
	choiceFilter={platformChoice}
/>
