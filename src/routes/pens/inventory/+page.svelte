<script lang="ts">
	import {
		INVENTORY_PEN_FIELDS,
		INVENTORY_PEN_FIELD_GROUPS,
		INVENTORY_PEN_DEFAULT_COLUMNS,
		INVENTORY_PEN_DEFAULT_VIEW,
	} from '$data/lib/entities/inventory-pen-fields.js';
	import EntityExplorer from '$lib/components/EntityExplorer.svelte';
	import Nav from '$lib/components/Nav.svelte';
	import SubNav from '$lib/components/SubNav.svelte';
	import { flaggedPenUnits, toggleFlaggedPenUnit } from '$lib/flagged-store.js';
	import { flaggedPenTotalCount } from '$lib/flagged-store.js';
	import { inventoryPenCellLinks } from '$lib/inventory-cell-links.js';
	import type { RowToggle } from '$lib/entity-explorer/row-toggles.js';
	import type { InventoryPen } from '$data/lib/entities/inventory-pen-fields.js';
	import { penSubNavTabs } from '$lib/nav/subnav-tabs.js';

	let { data } = $props();

	let penTabs = $derived(penSubNavTabs({ flaggedPenCount: $flaggedPenTotalCount }));

	// Inventory IDs are stored uppercase in the data; the flag store uses
	// lowercase. Normalize at the boundary so the flag column toggles
	// correctly and stays in sync with the Flagged sub-tab.
	let flaggedSet = $derived(new Set($flaggedPenUnits.map((id) => id.toUpperCase())));
	let rowToggles: RowToggle<InventoryPen>[] = $derived([
		{
			id: 'flagged',
			label: 'Flagged',
			matches: (u) => flaggedSet.has(u.InventoryId.toUpperCase()),
		},
	]);
</script>

<Nav />
<SubNav tabs={penTabs} />
<EntityExplorer
	title="Pen Inventory (sevenpens)"
	entityType="inventory-pens"
	entityLabel="pens"
	data={data.pens}
	fields={INVENTORY_PEN_FIELDS}
	fieldGroups={INVENTORY_PEN_FIELD_GROUPS}
	defaultColumns={INVENTORY_PEN_DEFAULT_COLUMNS}
	defaultView={INVENTORY_PEN_DEFAULT_VIEW}
	defaultFilterField="Brand"
	quickFilterFields={['Brand']}
	flaggedIds={flaggedSet}
	onToggleFlag={toggleFlaggedPenUnit}
	cellLinks={inventoryPenCellLinks(data.penNameMap)}
	{rowToggles}
/>
