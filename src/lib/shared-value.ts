/**
 * The one value every item shares, or '' when the list is empty or the items
 * disagree. Used for a family's Type: a family shows its tablets' type only
 * when they all agree, rather than inventing a "Mixed" value.
 */
export function sharedValue(values: readonly string[]): string {
	const first = values[0];
	if (first === undefined) return '';
	return values.every((v) => v === first) ? first : '';
}
