<script lang="ts">
	import {
		SOFTWARE_FIELDS,
		SOFTWARE_FIELD_GROUPS,
		APP_DEFAULT_COLUMNS,
		APP_DEFAULT_VIEW,
	} from '$data/lib/entities/software-fields.js';
	import EntityListLayout from '$lib/components/EntityListLayout.svelte';
	import { softwareSubNavTabs } from '$lib/nav/subnav-tabs.js';
	import type { Software } from '$data/lib/entities/software-fields.js';
	import { APP_PLATFORM_CHOICES, appPlatformChoices } from '$data/lib/software/software-helpers.js';

	let { data } = $props();

	// Platform is the most common question about an app, so it gets a row
	// of one-click buttons rather than a dropdown.
	const platformChoice = {
		label: 'Platform',
		options: APP_PLATFORM_CHOICES,
		valuesOf: (s: Software) => appPlatformChoices(s),
	};
	const quickFilterLists = { Pricing: (s: Software) => s.Pricing ?? [] };
</script>

<EntityListLayout
	subNavTabs={softwareSubNavTabs()}
	title="Apps"
	entityType="software"
	entityLabel="apps"
	data={data.apps}
	fields={SOFTWARE_FIELDS}
	fieldGroups={SOFTWARE_FIELD_GROUPS}
	defaultColumns={APP_DEFAULT_COLUMNS}
	defaultView={APP_DEFAULT_VIEW}
	detailBasePath="/entity"
	linkField="Name"
	defaultFilterField="Categories"
	quickFilterFields={['Kind', 'Pricing']}
	{quickFilterLists}
	choiceFilter={platformChoice}
/>
