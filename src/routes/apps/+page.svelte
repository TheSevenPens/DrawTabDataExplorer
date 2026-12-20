<script lang="ts">
	import {
		SOFTWARE_FIELDS,
		SOFTWARE_FIELD_GROUPS,
		APP_DEFAULT_COLUMNS,
		APP_DEFAULT_VIEW,
	} from '$data/lib/entities/software-fields.js';
	import EntityListLayout from '$lib/components/EntityListLayout.svelte';
	import { softwareSubNavTabs } from '$lib/nav/subnav-tabs.js';

	let { data } = $props();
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
/>
