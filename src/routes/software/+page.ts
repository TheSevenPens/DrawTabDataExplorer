export async function load({ parent }) {
	const { ds } = await parent();
	const software = await ds.Software.toArray();
	return { software };
}
