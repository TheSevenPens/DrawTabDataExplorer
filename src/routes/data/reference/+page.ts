import {
	brandName,
	type Tablet,
	type Pen,
	type WacomUpdateProduct,
} from '$data/lib/drawtab-loader.js';
import { tabletFullName as fmtTabletFullName } from '$lib/tablet-helpers.js';
import { penFullName } from '$lib/pen-helpers.js';
import { matchOtdToTablets, type OtdEntityMapRow } from '$lib/otd-entity-match.js';
import { buildTabletLinkRows } from '$lib/reference/tablet-links.js';
import { buildInventoryTabletsWithoutLinksRows } from '$lib/reference/inventory-no-links.js';
import type { EnrichedPenCompat } from '$data/lib/entities/pen-compat-fields.js';

export async function load({ parent }) {
	const { ds } = await parent();
	const [
		paperSizes,
		usPaperSizes,
		allTablets,
		penCompatRaw,
		pens,
		wacomProducts,
		brands,
		otdConfig,
		otdAudit,
		machollywood,
		machollywoodAnnotations,
		inventoryTablets,
	] = await Promise.all([
		ds.getISOPaperSizes(),
		ds.getUSPaperSizes(),
		ds.Tablets.toArray(),
		ds.PenCompat.toArray(),
		ds.Pens.toArray(),
		ds.getWacomUpdateProducts(),
		ds.Brands.toArray(),
		ds.getOtdConfig(),
		ds.getOtdEntityAudit(),
		ds.getMacHollywood(),
		ds.getMacHollywoodAnnotations(),
		ds.InventoryTablets.toArray(),
	]);

	// --- Pen Compatibility section: enrich each compat row with display names ---
	const tabletById = new Map<string, Tablet>();
	for (const t of allTablets) tabletById.set(t.Model.Id, t);
	const penById = new Map<string, Pen>();
	// Keyed by brand + PenId: a compat row's Brand is the pen's, and XPPen and
	// UGEE reuse model IDs such as P01 and P06.
	for (const p of pens) penById.set(`${p.Brand}|${p.PenId}`, p);
	const penCompat: EnrichedPenCompat[] = penCompatRaw.map((c) => {
		const tablet = tabletById.get(c.TabletId);
		const pen = penById.get(`${c.Brand}|${c.PenId}`);
		// Fallbacks only fire for orphaned compat rows (referenced entity gone);
		// cross-entity data-quality checks surface those.
		return {
			...c,
			TabletFullName: tablet ? fmtTabletFullName(tablet) : `${brandName(c.Brand)} ${c.TabletId}`,
			PenFullName: pen ? penFullName(pen) : `${brandName(c.Brand)} ${c.PenId}`,
		};
	});

	// --- Driver Compatibility section: join Wacom update.xml products to tablets ---
	// Manifest model strings are dashless/uppercase (e.g. "DTH1152"); our
	// Model.Id uses dashes (e.g. "DTH-1152"). Normalize to a dashless key.
	const norm = (s: string) => s.replace(/-/g, '').toUpperCase();
	const modelToTablet = new Map<string, Tablet>();
	const sensorIdToTablet = new Map<string, Tablet>();
	for (const t of allTablets) {
		if (t.Model.Brand !== 'WACOM') continue;
		if (t.Model.Id) modelToTablet.set(norm(t.Model.Id), t);
		if (t.Model.SensorId) sensorIdToTablet.set(t.Model.SensorId, t);
	}

	// --- OTD → Tablet Entity map: match OTD configs to our entities per brand ---
	// Our brand code → OTD vendor folder, for the brands present in both.
	const OTD_VENDOR_BY_BRAND: Record<string, string> = {
		WACOM: 'Wacom',
		HUION: 'Huion',
		XPPEN: 'XP-Pen',
		UGEE: 'UGEE',
		GAOMON: 'Gaomon',
		XENCELABS: 'XenceLabs',
	};
	const otdTablets = otdConfig?.tablets ?? [];
	// Merge the hand-curated audit verdict onto each computed correlation. The
	// overlay is keyed by "<otdFile>|<entityId>"; absence means "unreviewed".
	const otdEntityMatches = Object.entries(OTD_VENDOR_BY_BRAND)
		.flatMap(([brand, vendor]) =>
			matchOtdToTablets(
				otdTablets.filter((t) => t.vendor === vendor),
				allTablets.filter((t) => t.Model.Brand === brand),
			),
		)
		.map((m): OtdEntityMapRow => ({
			...m,
			audit: (m.entityId ? otdAudit[`${m.otdFile}|${m.entityId}`] : undefined) ?? 'unreviewed',
		}));

	// --- Tablet Links section: flatten every tablet's Model.Links to rows ---
	const tabletLinks = buildTabletLinkRows(allTablets);

	// --- Inventory Missing Links: owned tablets with no links yet ---
	const inventoryNoLinks = buildInventoryTabletsWithoutLinksRows(allTablets, inventoryTablets);

	return {
		paperSizes,
		usPaperSizes,
		allTablets,
		brands,
		penCompat,
		wacomProducts: wacomProducts as WacomUpdateProduct[],
		modelToTablet,
		sensorIdToTablet,
		otdConfig,
		otdEntityMatches,
		machollywood,
		machollywoodAnnotations,
		tabletLinks,
		inventoryNoLinks,
	};
}
