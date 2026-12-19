<script lang="ts">
	// Community software that names this tablet in its Targets (data/software).
	import EntityLink from '$lib/components/EntityLink.svelte';
	import type { Software } from '$data/lib/entities/software-fields.js';
	import {
		softwareKindLabel,
		softwarePlatformsLabel,
	} from '$data/lib/software/software-helpers.js';

	let { software, tabletEntityId }: { software: Software[]; tabletEntityId: string } = $props();
</script>

<table>
	<thead>
		<tr>
			<th>Name</th>
			<th>Publisher</th>
			<th>Kind</th>
			<th>Platforms</th>
			<th>Tested on this tablet</th>
			<th>First release</th>
		</tr>
	</thead>
	<tbody>
		{#each software as s (s.EntityId)}
			{@const target = s.Targets?.find((t) => t.TabletEntityId === tabletEntityId)}
			<tr>
				<td><EntityLink entityId={s.EntityId}>{s.Name}</EntityLink></td>
				<td>{s.Publisher}</td>
				<td>{softwareKindLabel(s.Kind)}</td>
				<td>{softwarePlatformsLabel(s)}</td>
				<td
					>{target?.Tested === 'TESTED'
						? 'Yes'
						: target?.Tested === 'LISTED'
							? 'No, listed only'
							: ''}</td
				>
				<td>{s.FirstReleaseDate ?? ''}</td>
			</tr>
		{/each}
	</tbody>
</table>
