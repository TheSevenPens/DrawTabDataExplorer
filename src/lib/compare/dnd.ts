/**
 * Shared Compare types. (Drag payloads between the add rail and the matrix
 * lived here while columns could be grouped by drag; the rail's card
 * reorder keeps its own drag type in ColumnRail.svelte.)
 */

/** A column member as the matrix draws it: link target and label. */
export interface MemberHeader {
	id: string;
	label: string;
}
