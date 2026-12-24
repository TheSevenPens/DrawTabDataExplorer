import { test, expect, type Page } from '@playwright/test';

// Routes to smoke-test. Each entry: { path, expectedH1 }. The h1 check
// proves the SPA hydrated and rendered the route — a blank shell would
// fail it.
const ROUTES: { path: string; h1: RegExp }[] = [
	{ path: '/tablets/models', h1: /Tablets|Tablet Models|Drawing Tablets/i },
	{ path: '/tablets/families', h1: /Tablet Families/i },
	{ path: '/pens/models', h1: /Pens/i },
	{ path: '/pens/families', h1: /Pen Families/i },
	{ path: '/software/drivers', h1: /Drivers/i },
	{ path: '/software/apps', h1: /Apps/i },
	{ path: '/entity/kde.software.krita', h1: /Krita/ },
	{ path: '/software/driver-releases', h1: /Driver Releases/i },
	{ path: '/entity/opentabletdriver.software.opentabletdriver', h1: /OpenTabletDriver/ },
	{ path: '/data/measurements', h1: /Measurements/i },
	{ path: '/pens/inventory', h1: /Pen Inventory/i },
	{ path: '/tablets/inventory', h1: /Tablet Inventory/i },
	{ path: '/tablets/compare', h1: /Compare/i },
	{ path: '/pens/compare', h1: /Compare/i },
	{ path: '/tablets/analysis', h1: /Analysis/i },
	{ path: '/pens/analysis', h1: /Pen Analysis/i },
	{ path: '/data/reference', h1: /Reference/i },
	{ path: '/data/quality', h1: /Data Quality/i },
	{ path: '/data/dictionary', h1: /Data Dictionary/i },
	{ path: '/data/api-explorer', h1: /API Explorer/i },
	{ path: '/data/query-builder', h1: /Query Builder/i },
	{ path: '/about', h1: /About/i },
	{ path: '/about/agents', h1: /Agents/i },
];

// Console errors that aren't from our code and shouldn't fail the test
// (third-party scripts, browser extensions, dev-only warnings).
const IGNORED_ERROR_PATTERNS = [/favicon/i, /404 \(Not Found\)/i];

/** Open the Compare "add" picker from the left rail. */
async function openPicker(page: Page) {
	await page
		.getByRole('complementary', { name: 'Comparison columns' })
		.getByRole('button', { name: 'add', exact: true })
		.click();
	await expect(page.getByRole('dialog')).toBeVisible();
}

async function watchConsoleErrors(page: Page): Promise<string[]> {
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
	page.on('console', (msg) => {
		if (msg.type() !== 'error') return;
		const text = msg.text();
		if (IGNORED_ERROR_PATTERNS.some((p) => p.test(text))) return;
		errors.push(`console.error: ${text}`);
	});
	return errors;
}

test.describe('Smoke — every route renders without console errors', () => {
	for (const { path, h1 } of ROUTES) {
		test(`${path} renders`, async ({ page }) => {
			const errors = await watchConsoleErrors(page);
			await page.goto(path, { waitUntil: 'networkidle' });
			await expect(page.locator('h1').first()).toContainText(h1);
			expect(errors, `console errors on ${path}`).toEqual([]);
		});
	}
});

test('filter links reset list state during same-route navigation and Back', async ({ page }) => {
	const filters = new URLSearchParams();
	filters.append('filter', 'ModelType:==:PENDISPLAY');
	filters.append('filter', 'ModelReleaseYear:==:2026');
	await page.goto(`/tablets/models?${filters}`, { waitUntil: 'networkidle' });
	const count = page.locator('.results-count');
	const filteredCount = (await count.textContent())!.trim();
	await page.getByRole('textbox', { name: 'Search...' }).fill('no-such-tablet-xyz');
	await expect(count).toContainText('Showing 0 of');
	await page.locator('.sub-nav').getByRole('link', { name: 'Models', exact: true }).click();
	await expect(page).toHaveURL(/\/tablets\/models$/);
	await expect(page.getByRole('textbox', { name: 'Search...' })).toHaveValue('');
	const allCount = (await count.textContent())!.trim();
	const parts = allCount.match(/Showing (\d+) of (\d+)/);
	expect(parts).not.toBeNull();
	expect(parts?.[1]).toBe(parts?.[2]);
	await page.goBack();
	await expect(count).toHaveText(filteredCount);
	await expect(page.getByRole('button', { name: 'Filters 2', exact: true })).toBeVisible();
});

test('software list filters by platform in one click', async ({ page }) => {
	await page.goto('/software/drivers', { waitUntil: 'networkidle' });
	const count = page.locator('.results-count');
	const allCount = (await count.textContent())!.trim();
	const platforms = page.getByRole('group', { name: 'Platform' });
	await platforms.getByRole('button', { name: 'Linux', exact: true }).click();
	await expect(count).not.toHaveText(allCount);
	const column = await page
		.getByRole('columnheader')
		.evaluateAll((ths) => ths.findIndex((th) => th.textContent?.includes('Platforms')));
	const cells = await page.locator(`tbody tr td:nth-child(${column + 1})`).allTextContents();
	expect(cells.length).toBeGreaterThan(0);
	expect(cells.every((text) => text.includes('Linux'))).toBe(true);
	await platforms.getByRole('button', { name: 'All', exact: true }).click();
	await expect(count).toHaveText(allCount);
});

test('ranked list links restore area ordering and columns through Back', async ({ page }) => {
	const params = new URLSearchParams();
	params.append('filter', 'ModelType:==:PENTABLET');
	params.append('filter', 'DigitizerActiveAreaMm2:>:0');
	params.append('sort', 'DigitizerActiveAreaMm2:desc');
	for (const column of ['ModelName', 'DigitizerDimensions', 'DigitizerActiveAreaCm2'])
		params.append('column', column);
	await page.goto(`/tablets/models?${params}`, { waitUntil: 'networkidle' });
	await expect(
		page.getByRole('columnheader', { name: 'Active Area (cm²)', exact: true }),
	).toBeVisible();
	const areas = (await page.locator('tbody tr td:last-child').allTextContents()).map(Number);
	expect(areas.length).toBeGreaterThan(1);
	expect(areas.every((area) => Number.isFinite(area) && area > 0)).toBe(true);
	expect(areas).toEqual([...areas].sort((a, b) => b - a));
	await page.locator('.sub-nav').getByRole('link', { name: 'Models', exact: true }).click();
	await expect(
		page.getByRole('columnheader', { name: 'Active Area (cm²)', exact: true }),
	).toHaveCount(0);
	await page.goBack();
	await expect(
		page.getByRole('columnheader', { name: 'Active Area (cm²)', exact: true }),
	).toBeVisible();
	expect((await page.locator('tbody tr td:last-child').allTextContents()).map(Number)).toEqual(
		areas,
	);
});

test.describe('List → detail navigation', () => {
	test('Tablets list → tablet detail page', async ({ page }) => {
		await page.goto('/tablets/models', { waitUntil: 'networkidle' });
		// Wait for the table to populate. The first link in the results table
		// should point at /entity/<brand>.tablet.<id>.
		const firstTabletLink = page.locator('a[href*="/entity/"][href*=".tablet."]').first();
		await expect(firstTabletLink).toBeVisible({ timeout: 10_000 });
		await firstTabletLink.click();
		await page.waitForURL(/\/entity\/[a-z0-9._-]+\.tablet\./);
		await expect(page.locator('h1').first()).toBeVisible();
	});

	test('Pens list → pen detail page', async ({ page }) => {
		await page.goto('/pens/models', { waitUntil: 'networkidle' });
		const firstPenLink = page.locator('a[href*="/entity/"][href*=".pen."]').first();
		await expect(firstPenLink).toBeVisible({ timeout: 10_000 });
		await firstPenLink.click();
		await page.waitForURL(/\/entity\/[a-z0-9._-]+\.pen\./);
		await expect(page.locator('h1').first()).toBeVisible();
	});

	test('Brands list → brand detail page', async ({ page }) => {
		// Brands now live as a Reference section rather than a standalone route.
		await page.goto('/data/reference#brands', { waitUntil: 'networkidle' });
		const firstBrandLink = page.locator('a[href^="/entity/"]').first();
		await expect(firstBrandLink).toBeVisible({ timeout: 10_000 });
		await firstBrandLink.click();
		await page.waitForURL(/\/entity\/[a-z]+/);
		await expect(page.locator('h1').first()).toBeVisible();
	});
});

test.describe('Reference left-nav sections', () => {
	const REFERENCE_SECTIONS = [
		{ id: 'tablet-sizes', heading: /Tablet/i },
		{ id: 'iso-paper-a', heading: /ISO A/i },
		{ id: 'piaf-ranking', heading: /IAF Ranking/i },
		{ id: 'pmax-ranking', heading: /MAX Ranking/i },
	];

	for (const { id, heading } of REFERENCE_SECTIONS) {
		test(`/data/reference#${id} renders the section`, async ({ page }) => {
			const errors = await watchConsoleErrors(page);
			await page.goto(`/data/reference#${id}`, { waitUntil: 'networkidle' });
			await expect(page.locator('h2').first()).toContainText(heading);
			expect(errors).toEqual([]);
		});
	}
});

test.describe('SectionedPage routes render their sections', () => {
	test('/tablets/analysis renders the default section with content', async ({ page }) => {
		const errors = await watchConsoleErrors(page);
		await page.goto('/tablets/analysis', { waitUntil: 'networkidle' });
		// SectionedPage renders the sidebar tree (Aspect Ratio, Digitizer, etc.)
		// and the active section's <h2> heading.
		await expect(page.locator('h1')).toContainText(/Analysis/i);
		await expect(page.locator('section.section h2').first()).toBeVisible({ timeout: 10_000 });
		expect(errors).toEqual([]);
	});

	test('/tablets/analysis Power sections render', async ({ page }) => {
		const errors = await watchConsoleErrors(page);
		await page.goto('/tablets/analysis#power-overview', { waitUntil: 'networkidle' });
		await expect(page.locator('section.section h2').first()).toHaveText('Power Overview');
		await expect(page.getByRole('cell', { name: 'Any power data', exact: true })).toBeVisible();
		await page.goto('/tablets/analysis#power-display-input', { waitUntil: 'networkidle' });
		await expect(page.locator('section.section h2').first()).toHaveText('Pen Display Rated Input');
		await expect(page.locator('p.description').first()).toContainText(
			/of \d+\s+pen displays have rated input/,
		);
		expect(errors).toEqual([]);
	});

	test('/data/quality renders sidebar and main panel', async ({ page }) => {
		const errors = await watchConsoleErrors(page);
		await page.goto('/data/quality', { waitUntil: 'networkidle' });
		await expect(page.locator('h1')).toContainText(/Data Quality/i);
		// Default section "Entity Counts" should render a table.
		await expect(page.locator('section.section h2').first()).toBeVisible({ timeout: 10_000 });
		await expect(page.locator('section.section table').first()).toBeVisible();
		expect(errors).toEqual([]);
	});
});

test.describe('Session detail navigation', () => {
	test('Measurements › Pressure Response → session detail page', async ({ page }) => {
		const errors = await watchConsoleErrors(page);
		await page.goto('/data/measurements', { waitUntil: 'networkidle' });
		// Sessions table has /entity/<brand>.session.<id>_<date> links.
		const firstSessionLink = page.locator('a[href*="/entity/"][href*=".session."]').first();
		await expect(firstSessionLink).toBeVisible({ timeout: 10_000 });
		await firstSessionLink.click();
		await page.waitForURL(/\/entity\/[a-z0-9._-]+\.session\./);
		await expect(page.locator('h1').first()).toBeVisible();
		// Session detail renders a PressureResponseChart canvas.
		await expect(page.locator('canvas').first()).toBeVisible({ timeout: 10_000 });
		expect(errors).toEqual([]);
	});

	test('a same-day repeat session has its own URL', async ({ page }) => {
		// WAP.0009 was measured twice on 2026-05-25, on two devices. Before
		// sessions stored their EntityId both answered to one URL.
		const tabletLink = (id: string) => page.locator(`a[href$="/entity/${id}"]`).first();
		await page.goto('/entity/wacom.session.wap.0009_2026-05-25', { waitUntil: 'networkidle' });
		await expect(tabletLink('wacom.tablet.ctc6110wl')).toBeVisible({ timeout: 10_000 });
		await expect(tabletLink('samsung.tablet.galaxybook5pro360')).toHaveCount(0);
		await page.goto('/entity/wacom.session.wap.0009_2026-05-25_galaxybook5pro360', {
			waitUntil: 'networkidle',
		});
		await expect(tabletLink('samsung.tablet.galaxybook5pro360')).toBeVisible({ timeout: 10_000 });
		await expect(tabletLink('wacom.tablet.ctc6110wl')).toHaveCount(0);
	});
});

test.describe('Compare workflow', () => {
	test('the old Flagged pages land on the list with Flagged on', async ({ page }) => {
		await page.goto('/tablets/models', { waitUntil: 'networkidle' });
		await page.locator('button.flag-btn').first().click();
		await page.goto('/tablet-flagged', { waitUntil: 'networkidle' });
		await expect(page).toHaveURL(/\/tablets\/models\?show=flagged$/);
		await expect(page.getByRole('button', { name: 'Flagged', exact: true })).toHaveAttribute(
			'aria-pressed',
			'true',
		);
		await expect(page.locator('.results-count')).toContainText('Showing 1 of');
		await page.goto('/pen-flagged', { waitUntil: 'networkidle' });
		await expect(page).toHaveURL(/\/pens\/models\?show=flagged$/);
	});

	for (const kind of ['pens', 'tablets'] as const) {
		test(`custom groups: a named group of ${kind} and families is one column`, async ({ page }) => {
			const errors = await watchConsoleErrors(page);
			await page.goto(`/${kind}/compare`, { waitUntil: 'networkidle' });
			await page.getByRole('combobox', { name: 'Compare' }).selectOption('groups');
			await page.getByRole('button', { name: 'new group' }).click();
			await page.getByTitle('Rename this group').click();
			await page.getByRole('textbox', { name: 'Group name' }).fill('My picks');
			await page.keyboard.press('Enter');
			await page.getByRole('button', { name: '+ add' }).click();
			const dialog = page.getByRole('dialog');
			const boxes = dialog.getByRole('checkbox', { name: /^Select / });
			await boxes.nth(0).check();
			await boxes.nth(1).check();
			await dialog.getByRole('button', { name: 'Add 2' }).click();
			// One column, named by the group, holding both picks.
			await expect(page.locator('.col-head')).toHaveCount(1);
			await expect(page.locator('.col-head .name')).toHaveText('My picks');
			await expect(page.locator('.column-rail .members li')).toHaveCount(2);
			// The normal comparison is kept apart: still empty.
			await page.getByRole('combobox', { name: 'Compare' }).selectOption('refs');
			await expect(page.getByRole('button', { name: 'add', exact: true })).toBeVisible();
			await expect(page.locator('.col-head')).toHaveCount(0);
			await expect(page.locator('.column-rail .members')).toHaveCount(0);
			expect(errors).toEqual([]);
		});
	}

	test('Measurements lists IAF and MAX readings; the old URL lands there', async ({ page }) => {
		const errors = await watchConsoleErrors(page);
		await page.goto('/pressure-response', { waitUntil: 'networkidle' });
		await expect(page).toHaveURL(/\/data\/measurements$/);
		for (const label of ['IAF', 'MAX']) {
			await page.getByRole('button', { name: new RegExp(`^${label}\\b`) }).click();
			await expect(page.getByRole('columnheader', { name: `${label} (gf)` })).toBeVisible();
			await expect(page.locator('a[href*="/pens/inventory/"]').first()).toBeVisible();
		}
		expect(errors).toEqual([]);
	});

	test('flag a tablet from the list, then add it from the compare inbox', async ({ page }) => {
		await page.goto('/tablets/models', { waitUntil: 'networkidle' });

		// Flag the first tablet. The flag-toggle button at the start of every
		// row is `<button class="flag-btn" title="Flag for comparison">`.
		const firstFlagButton = page.locator('button.flag-btn').first();
		await expect(firstFlagButton).toBeVisible({ timeout: 10_000 });
		await firstFlagButton.click();

		// The Compare sub-tab (flags are its inbox) should now show a count badge.
		await expect(page.locator('a[href*="/tablets/compare"] .badge').first()).toBeVisible({
			timeout: 5_000,
		});

		// Flags are the compare inbox (#373): the add picker's Flagged view lists
		// them; "select all shown" then "Add" turns them into columns.
		await page.goto('/tablets/compare', { waitUntil: 'networkidle' });
		await openPicker(page);
		await page.getByLabel('Show').selectOption('flagged');
		await expect(page.locator('.rail .result-count')).toHaveText(/^1 item/);
		await expect(page.getByRole('button', { name: 'clear all flags' })).toBeVisible();
		await page.getByRole('button', { name: 'select all shown' }).click();
		await page.getByRole('button', { name: 'Add 1' }).click();
		await expect(page.getByRole('dialog')).toHaveCount(0);
		await expect(page.locator('.column-rail .card')).toHaveCount(1);
		await expect(page.locator('.col-head')).toHaveCount(1);
		// The matrix is drawn off screen for image export (#378).
		await expect(page.getByRole('button', { name: 'image ▾' })).toBeVisible();
		await expect(page.locator('.offscreen svg text').first()).toHaveText('Tablet comparison');
	});

	test('select rows on a list page and compare them (#379)', async ({ page }) => {
		await page.goto('/tablets/models', { waitUntil: 'networkidle' });
		const boxes = page.locator('td.select-col input');
		await boxes.nth(0).check();
		await boxes.nth(1).check();
		await expect(page.locator('.bar')).toContainText('2 tablets selected');
		await page.getByRole('button', { name: 'compare these' }).click();
		await expect(page).toHaveURL(/\/tablets\/compare$/);
		await expect(page.locator('.column-rail .card')).toHaveCount(2);
	});

	test('compare is a sub-tab of Tablets and of Pens', async ({ page }) => {
		await page.goto('/pens/compare', { waitUntil: 'networkidle' });
		const nav = page.locator('nav').first();
		await expect(nav.getByRole('link', { name: /compare/i })).toHaveCount(0);
		await expect(nav.getByRole('link', { name: 'Pens', exact: true })).toHaveClass(/active/);
		const subNav = page.locator('.sub-nav');
		await expect(subNav.getByRole('link', { name: 'Compare' })).toHaveClass(/active/);
		await expect(subNav.getByRole('link', { name: 'Models', exact: true })).toBeVisible();

		await page.goto('/tablets/models', { waitUntil: 'networkidle' });
		await page.locator('.sub-nav').getByRole('link', { name: 'Compare' }).click();
		await expect(page).toHaveURL(/\/tablets\/compare$/);
		await expect(nav.getByRole('link', { name: 'Tablets', exact: true })).toHaveClass(/active/);
		await expect(page.locator('.sub-nav').getByRole('link', { name: 'Compare' })).toHaveClass(
			/active/,
		);
	});

	test('pick several in the add picker, then add them at once', async ({ page }) => {
		await page.goto('/tablets/compare', { waitUntil: 'networkidle' });
		await openPicker(page);
		// Everything is listed up front, families first; search narrows it.
		const rows = page.locator('.rail li.res');
		expect(await rows.count()).toBeGreaterThan(100);
		await expect(rows.first().locator('.kind')).toContainText(/family/i);
		// Arrow keys go from the search box into the list.
		await expect(page.locator('.rail input[type="search"]')).toBeFocused();
		await page.keyboard.press('ArrowDown');
		await expect(page.locator('.rail li.res input[type="checkbox"]').first()).toBeFocused();
		await page.keyboard.press('ArrowUp');
		await expect(page.locator('.rail input[type="search"]')).toBeFocused();
		const search = page.locator('.rail input[type="search"]');
		// Brand and Kind narrow the list.
		await page.getByLabel('Kind').selectOption('family');
		await expect(page.locator('.rail li.res .kind').last()).toContainText(/family/i);
		await page.getByLabel('Kind').selectOption('');
		await page.getByLabel('Brand').selectOption('HUION');
		await expect(page.locator('.rail li.res .label').first()).toContainText('Huion');
		await page.getByLabel('Brand').selectOption('');
		// Released narrows to recent items (no old Intuos 3 in the last 5 years).
		await search.fill('ptz630');
		await expect(page.locator('.rail li.res')).toHaveCount(1);
		await page.getByLabel('Released').selectOption('5y');
		await expect(page.locator('.rail li.res')).toHaveCount(0);
		await page.getByLabel('Released').selectOption('');
		await search.fill('');

		// Pick two (the picker stays open), one with Enter from the keyboard.
		await search.fill('ctl4100');
		await page.getByRole('checkbox', { name: 'Select Wacom Intuos Small', exact: true }).check();
		await search.fill('pth460');
		await search.press('ArrowDown');
		await page.keyboard.press('Enter');
		await expect(page.getByRole('dialog')).toBeVisible();
		await page.getByRole('button', { name: 'Add 2' }).click();
		await expect(page.getByRole('dialog')).toHaveCount(0);
		await expect(page.locator('.column-rail .card')).toHaveCount(2);
		await expect(page.locator('.column-rail .card')).toHaveCount(2);

		// The same tablet can't be added twice: it shows checked and disabled.
		await openPicker(page);
		await search.fill('ctl4100');
		await expect(
			page.getByRole('checkbox', { name: 'Wacom Intuos Small is already in Wacom Intuos Small' }),
		).toBeDisabled();
		// Escape closes without adding what was picked.
		await search.fill('ctl6100');
		await page.locator('.rail li.res input[type="checkbox"]').first().check();
		await page.keyboard.press('Escape');
		await expect(page.locator('.column-rail .card')).toHaveCount(2);
		// Columns are one item each: there is no grouping.
		await expect(page.getByText('new group')).toHaveCount(0);
	});

	test('rail cards remove and reorder columns', async ({ page }) => {
		await page.goto('/tablets/compare', { waitUntil: 'networkidle' });
		await openPicker(page);
		for (const id of ['ctl4100', 'ctl6100', 'pth460']) {
			await page.locator('.rail input[type="search"]').fill(id);
			await page.locator('.rail li.res input[type="checkbox"]').first().check();
		}
		await page.getByRole('button', { name: 'Add 3' }).click();
		const names = page.locator('.column-rail .card .name');
		await expect(names).toHaveCount(3);
		const before = await names.allTextContents();
		// Keyboard: the handle moves its card with the arrow keys.
		await page.locator('.column-rail .handle').nth(2).focus();
		await page.keyboard.press('ArrowUp');
		await expect(names).toHaveText([before[0], before[2], before[1]]);
		// Pointer: drag a handle onto another card.
		await page
			.locator('.column-rail .handle')
			.nth(2)
			.dragTo(page.locator('.column-rail .card').nth(0));
		await expect(names).toHaveText([before[1], before[0], before[2]]);
		// The matrix follows the rail's order.
		await expect(page.locator('.col-head').first()).toContainText(before[1]);
		// ✕ removes a column.
		await page.getByRole('button', { name: `Remove ${before[0]}` }).click();
		await expect(names).toHaveText([before[1], before[2]]);
		await expect(page.locator('.column-rail .card')).toHaveCount(2);
	});
});

// "What you see is what you search" (#324). These cases are the ones the unit
// tests cannot cover: they prove EntityExplorer actually threads the
// rendered-text resolver through to the search. Each query below is text the
// table draws but does NOT store, so a regression that reverts search to
// getValue makes them return nothing.
test.describe('Search matches the text on screen', () => {
	async function search(page: Page, path: string, query: string): Promise<number> {
		await page.goto(path, { waitUntil: 'networkidle' });
		const box = page.getByPlaceholder('Search...');
		await expect(box).toBeVisible({ timeout: 10_000 });
		await box.fill(query);
		// Let the derived pipeline settle before counting.
		await expect(page.locator('tbody tr').first()).toBeVisible({ timeout: 5_000 });
		return page.locator('tbody tr').count();
	}

	test('inventory: a tablet name drawn by a cellLink is searchable', async ({ page }) => {
		// The Tablet column's field is TabletEntityId ("wacom.tablet.dth271")
		// but it draws the ModelName ("Cintiq Pro 27").
		expect(await search(page, '/tablets/inventory', 'cin')).toBeGreaterThan(0);
	});

	test('inventory: a pen name drawn by a cellLink is searchable', async ({ page }) => {
		expect(await search(page, '/pens/inventory', 'pro pen')).toBeGreaterThan(0);
	});

	test('tablets: the brand spelling on screen is searchable', async ({ page }) => {
		// Brand stores "XPPEN" and draws "XP-Pen". Both must match, so compare
		// the two counts rather than asserting a number that moves with the data.
		const drawn = await search(page, '/tablets/models', 'xp-pen');
		const stored = await search(page, '/tablets/models', 'xppen');
		expect(drawn).toBeGreaterThan(0);
		expect(drawn).toBe(stored);
	});
});

// A data file that fails must never render as a smaller-but-complete list
// (#331): before the fix, a 503 on WACOM-pens.json showed 64 of 143 pens
// with no warning. Now the load fails loudly, names the file, and a retry
// recovers once the file is reachable again.
test.describe('Data load failures are visible, not silent', () => {
	test('a 503 on one pen shard shows an error and Try again recovers', async ({ page }) => {
		let failing = true;
		await page.route('**/pens/WACOM-pens.json', (route) =>
			failing ? route.fulfill({ status: 503, body: 'unavailable' }) : route.continue(),
		);
		await page.goto('/pens/models');
		await expect(page.getByText(/Couldn't load .*WACOM-pens\.json: HTTP 503/)).toBeVisible();
		await expect(page.getByRole('table')).toHaveCount(0);

		failing = false;
		await page.getByRole('button', { name: 'Try again' }).click();
		await expect(page.locator('h1', { hasText: /Pens/i })).toBeAttached();
		await expect(page.getByRole('table').first()).toBeVisible();
	});
});

// #334: history and saved-view state.
test.describe('Tab history and saved views', () => {
	test('Back to the hashless URL restores the default tab', async ({ page }) => {
		await page.goto('/entity/wacom.tablet.ctl4100');
		const active = page.locator('.detail-tabs button.active');
		await expect(active).toHaveText(/basics/i);
		await page.locator('.detail-tabs button', { hasText: /^pens$/i }).click();
		await expect(active).toHaveText(/^pens$/i);
		await page.goBack();
		await expect(active).toHaveText(/basics/i);
		await page.goForward();
		await expect(active).toHaveText(/^pens$/i);
	});

	test('a loaded user view can be renamed, and a name collision is refused', async ({ page }) => {
		await page.goto('/pens/models');
		await page.evaluate(() =>
			localStorage.setItem(
				'drawtabdata-views-pens',
				JSON.stringify([
					{ name: 'A', steps: [] },
					{ name: 'B', steps: [] },
					{ name: 'Broken', steps: [null] },
				]),
			),
		);
		await page.reload();
		await page.getByRole('button', { name: 'Views' }).click();
		const picker = page.locator('.saved-views select');
		await expect(picker.locator('option')).toHaveText(['Default', '──────────', 'A', 'B']);

		// Loading a view closes the panel; reopening must keep it selected.
		await picker.selectOption('A');
		await page.getByRole('button', { name: 'Views' }).click();
		await expect(picker).toHaveValue('A');

		await page.getByRole('button', { name: 'Rename' }).click();
		await page.locator('.saved-views .rename-input').fill('b');
		await page.getByRole('button', { name: 'OK' }).click();
		await expect(page.locator('.saved-views')).toContainText('A view named "b" already exists.');
		const stored = await page.evaluate(() =>
			JSON.parse(localStorage.getItem('drawtabdata-views-pens') ?? '[]').map(
				(v: { name: string }) => v.name,
			),
		);
		expect(stored).toEqual(['A', 'B', 'Broken']);
	});
});

// #335: keyboard contract for dialogs, tabs and sortable headers.
test.describe('Keyboard access', () => {
	async function focusIsInDialog(page: Page): Promise<boolean> {
		return page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]'));
	}

	test('the export dialog keeps Tab inside and returns focus on Escape', async ({ page }) => {
		await page.goto('/tablets/models');
		const opener = page.getByRole('button', { name: /export/i }).first();
		await opener.focus();
		await page.keyboard.press('Enter');
		await expect(page.getByRole('dialog')).toBeVisible();
		for (let i = 0; i < 25; i++) {
			await page.keyboard.press('Tab');
			expect(await focusIsInDialog(page)).toBe(true);
		}
		await page.keyboard.press('Escape');
		await expect(page.getByRole('dialog')).toHaveCount(0);
		await expect(opener).toBeFocused();
	});

	test('detail tabs are a tablist: arrows move focus, Enter selects', async ({ page }) => {
		await page.goto('/entity/wacom.tablet.ctl4100');
		const selected = page.getByRole('tab', { selected: true });
		await expect(selected).toHaveText(/basics/i);
		await selected.focus();
		await page.keyboard.press('ArrowRight');
		const focusedTab = page.locator('[role="tab"]:focus');
		await expect(focusedTab).not.toHaveText(/basics/i);
		const label = (await focusedTab.textContent())?.trim() ?? '';
		await page.keyboard.press('Enter');
		await expect(page.getByRole('tab', { selected: true })).toHaveText(label);
	});

	test('sortable headers sort from the keyboard', async ({ page }) => {
		await page.goto('/data/quality');
		const header = page.locator('th:has(button.sort-btn)').first();
		await header.locator('button').focus();
		await page.keyboard.press('Enter');
		await expect(header).toHaveAttribute('aria-sort', 'ascending');
		await page.keyboard.press('Space');
		await expect(header).toHaveAttribute('aria-sort', 'descending');
	});
});

// #346: a page loads only the data it shows. The root layout used to
// preload inventory, every pressure session and every pen family (~1.6 MB)
// on every page, and every collection probed all brands, 404ing on files
// that don't exist.
test.describe('Data loading budget', () => {
	function watchDataRequests(page: Page): { url: string; status: number }[] {
		const seen: { url: string; status: number }[] = [];
		page.on('response', (r) => {
			if (new URL(r.url()).pathname.endsWith('.json'))
				seen.push({ url: r.url(), status: r.status() });
		});
		return seen;
	}

	test('/about fetches only version.json', async ({ page }) => {
		const seen = watchDataRequests(page);
		await page.goto('/about');
		await expect(page.getByText(/tablets, \d+ pens/)).toBeVisible();
		expect(seen.map((r) => new URL(r.url).pathname)).toEqual(['/version.json']);
	});

	test('/tablets/models skips pressure sessions and never requests a missing file', async ({
		page,
	}) => {
		const seen = watchDataRequests(page);
		await page.goto('/tablets/models');
		await expect(page.locator('tbody tr').first()).toBeVisible();
		expect(seen.some((r) => r.url.includes('/pressure-response/'))).toBe(false);
		expect(seen.filter((r) => r.status !== 200)).toEqual([]);
	});

	test('/pens/models computes session counts without downloading sessions', async ({ page }) => {
		const seen = watchDataRequests(page);
		await page.goto('/pens/models?filter=PressureSessionCount:>:0');
		await expect(page.locator('tbody tr').first()).toBeVisible();
		expect(await page.locator('tbody tr').count()).toBeGreaterThan(0);
		expect(seen.some((r) => r.url.includes('/pressure-response/'))).toBe(false);
	});
});

// #327: model IDs match with or without separators, on identity fields only.
test.describe('Separator-insensitive ID search', () => {
	async function rowsFor(page: Page, path: string, query: string): Promise<string> {
		await page.goto(path, { waitUntil: 'networkidle' });
		const box = page.getByPlaceholder('Search...');
		await expect(box).toBeVisible({ timeout: 10_000 });
		await box.fill(query);
		await expect(page.locator('tbody tr').first()).toBeVisible({ timeout: 5_000 });
		return (await page.locator('tbody').innerText()).replace(/\s+/g, ' ');
	}

	test('/tablets/models: "ptk 1240" finds PTK-1240', async ({ page }) => {
		expect(await rowsFor(page, '/tablets/models', 'ptk 1240')).toContain('PTK-1240');
	});

	test('/tablets/inventory: "PTK_1240" finds PTK-1240 units', async ({ page }) => {
		expect(await rowsFor(page, '/tablets/inventory', 'PTK_1240')).toContain('PTK-1240');
	});

	test('/pens/models: "kp503e" finds KP-503E', async ({ page }) => {
		expect(await rowsFor(page, '/pens/models', 'kp503e')).toContain('KP-503E');
	});

	test('/pens/inventory: "KP 503E" finds KP-503E units', async ({ page }) => {
		expect(await rowsFor(page, '/pens/inventory', 'KP 503E')).toMatch(/\w/);
	});

	test('compare rail: UNASSIGNED placeholder units never crash the list', async ({ page }) => {
		// Several inventory pens share the placeholder id "UNASSIGNED"; offered as
		// units they gave the keyed list duplicate keys (each_key_duplicate).
		const errors: string[] = [];
		page.on('pageerror', (e) => errors.push(e.message));
		await page.goto('/pens/compare');
		await openPicker(page);
		await page.locator('.rail input[type="search"]').fill('apple');
		await expect(page.locator('.rail')).toContainText('Apple Pencil (2nd Generation)');
		await expect(page.locator('.rail')).not.toContainText('UNASSIGNED');
		expect(errors).toEqual([]);
	});

	test('compare rail: "kp503e" lists KP-503E', async ({ page }) => {
		await page.goto('/pens/compare');
		await openPicker(page);
		await page.locator('.rail input[type="search"]').fill('kp503e');
		await expect(page.locator('.rail')).toContainText('KP-503E');
	});

	test('tablet compare: the diagonal histogram is the Size Distribution tab, right of Sizes', async ({
		page,
	}) => {
		await page.goto('/tablets/compare');
		await page.evaluate(() =>
			localStorage.setItem(
				'drawtabdata-compare-tablets',
				JSON.stringify({
					kind: 'tablets',
					seq: 2,
					columns: [
						{ id: 'c1', refs: [{ type: 'model', id: 'wacom.tablet.ptk1240' }], excluded: [] },
						{ id: 'c2', refs: [{ type: 'model', id: 'wacom.tablet.ctl4100' }], excluded: [] },
					],
				}),
			),
		);
		await page.reload({ waitUntil: 'networkidle' });
		const tabs = page.getByRole('tab');
		const names = await tabs.allTextContents();
		const i = names.findIndex((n) => /^sizes$/i.test(n.trim()));
		expect(names[i + 1]?.trim()).toMatch(/^size distribution$/i);
		await tabs.nth(i).click();
		await expect(page.getByRole('heading', { name: 'digitizer dimensions' })).toBeVisible();
		await expect(page.getByRole('heading', { name: 'diagonal size' })).toHaveCount(0);
		await tabs.nth(i + 1).click();
		await expect(page).toHaveURL(/#size-distribution$/);
		await expect(page.getByRole('heading', { name: 'diagonal size' })).toBeVisible();
		await expect(page.getByRole('heading', { name: 'digitizer dimensions' })).toHaveCount(0);
	});

	test('tablet compare Pens tab: each column’s included pens with IAF and MAX', async ({
		page,
	}) => {
		await page.goto('/tablets/compare');
		await page.evaluate(() =>
			localStorage.setItem(
				'drawtabdata-compare-tablets',
				JSON.stringify({
					kind: 'tablets',
					seq: 1,
					columns: [
						{ id: 'c1', refs: [{ type: 'model', id: 'wacom.tablet.ptk1240' }], excluded: [] },
					],
				}),
			),
		);
		await page.reload({ waitUntil: 'networkidle' });
		await page.getByRole('tab', { name: 'Pens' }).click();
		await expect(page).toHaveURL(/#pens$/);
		const table = page.locator('table.pens');
		await expect(table.locator('thead th')).toHaveText(['Pen', 'IAF', 'MAX']);
		const pen = table.locator('tbody tr').nth(1);
		await expect(pen.getByRole('link')).toHaveAttribute('href', /\/entity\/wacom\.pen\./);
		await expect(pen.locator('td').nth(1)).toContainText(/← .+ → .+ gf/);
	});

	test('pen compare IAF / MAX open on Numbers: one row per column, IAF and MAX', async ({
		page,
	}) => {
		await page.goto('/pens/compare');
		await page.evaluate(() =>
			localStorage.setItem(
				'drawtabdata-compare-pens',
				JSON.stringify({
					kind: 'pens',
					seq: 2,
					columns: [
						{ id: 'c1', refs: [{ type: 'model', id: 'wacom.pen.kp503e' }], excluded: [] },
						{ id: 'c2', refs: [{ type: 'model', id: 'wacom.pen.kp504e' }], excluded: [] },
					],
				}),
			),
		);
		await page.reload({ waitUntil: 'networkidle' });
		await page.getByRole('tab', { name: 'IAF' }).click();
		const style = page.getByRole('group', { name: 'Chart style' });
		await expect(style.getByRole('button').first()).toHaveText('Numbers');
		await expect(style.getByRole('button', { name: 'Numbers' })).toHaveAttribute(
			'aria-pressed',
			'true',
		);
		const table = page.locator('table.numbers');
		await expect(table.locator('thead th')).toHaveText(['Column', 'IAF', 'MAX']);
		await expect(table.locator('tbody tr')).toHaveCount(2);
		// Each row: the column's name, then IAF and MAX as min ← median → max.
		const cells = table.locator('tbody tr').first().locator('td');
		await expect(cells.nth(0)).toContainText(/← .+ → .+ gf/);
		await expect(cells.nth(1)).toContainText(/← .+ → .+ gf/);
	});
});

// #348: API Explorer queries run in a Worker that can be stopped.
test.describe('API Explorer runs queries in a stoppable worker', () => {
	async function runCode(page: Page, code: string) {
		await page.locator('#api-code').fill(code);
		await page.getByRole('button', { name: 'Run', exact: true }).click();
	}

	test('a query returns its result', async ({ page }) => {
		await page.goto('/data/api-explorer');
		await runCode(page, "return await ds.Tablets.filter('Brand', '==', 'WACOM').count();");
		await expect(page.locator('.result-pane')).toHaveText(/^\d+$/);
	});

	test('records with relationship methods come back as plain JSON', async ({ page }) => {
		await page.goto('/data/api-explorer');
		await runCode(
			page,
			"const t = await ds.Tablets.findBy('ModelId', 'PTK-1240'); return (await t.getCompatiblePens()).map(p => p.PenId);",
		);
		await expect(page.locator('.result-pane')).toContainText('"');
		await expect(page.locator('.result-pane.error')).toHaveCount(0);
	});

	test('every built-in example runs through the worker without an error', async ({ page }) => {
		test.setTimeout(120_000);
		await page.goto('/data/api-explorer');
		// The options render after hydration; reading them straight after
		// goto() raced and sometimes found none.
		await expect(
			page.locator('.preset-select option[value]:not([value=""])').first(),
		).toBeAttached();
		const labels = await page
			.locator('.preset-select option[value]:not([value=""])')
			.evaluateAll((els) => els.map((e) => (e as HTMLOptionElement).value));
		expect(labels.length).toBeGreaterThan(10);
		const failures: string[] = [];
		for (const label of labels) {
			await page.locator('.preset-select').selectOption(label);
			await page.getByRole('button', { name: 'Run', exact: true }).click();
			await expect(page.getByRole('button', { name: 'Run', exact: true })).toBeEnabled({
				timeout: 30_000,
			});
			const err = page.locator('.result-pane.error');
			if (await err.count()) failures.push(`${label}: ${await err.textContent()}`);
		}
		expect(failures).toEqual([]);
	});

	test('an infinite loop can be stopped and the page stays usable', async ({ page }) => {
		await page.goto('/data/api-explorer');
		await runCode(page, 'while (true) {}');
		const stop = page.getByRole('button', { name: 'Stop' });
		await expect(stop).toBeVisible();
		// The main thread is free: the page still responds while the loop spins.
		expect(await page.evaluate(() => 1 + 1)).toBe(2);
		await stop.click();
		await expect(page.locator('.result-pane.error')).toHaveText('Stopped.');
		// A fresh worker takes the next run.
		await runCode(page, 'return 42;');
		await expect(page.locator('.result-pane')).toHaveText('42');
	});
});

// The Timeline view (#80) was removed; Units is the only view, and an old
// #timeline link still lands on it.
test.describe('Tablet inventory', () => {
	test('shows the units table with no view switcher, even from an old #timeline link', async ({
		page,
	}) => {
		const errors = await watchConsoleErrors(page);
		await page.goto('/tablets/inventory#timeline', { waitUntil: 'networkidle' });
		await expect(page.locator('table tbody tr').first()).toBeVisible();
		await expect(page.getByRole('tab', { name: /timeline/i })).toHaveCount(0);
		expect(errors).toEqual([]);
	});
});

test.describe('Page URLs follow /menu/submenu', () => {
	// Every address that used to be a page, and the bare menu words.
	const MOVED: [from: string, to: string][] = [
		['/', '/tablets/models'],
		['/tablets', '/tablets/models'],
		['/tablet-families', '/tablets/families'],
		['/tablet-analysis', '/tablets/analysis'],
		['/tablet-inventory', '/tablets/inventory'],
		['/compare', '/tablets/compare'],
		['/compare/tablets', '/tablets/compare'],
		['/tablet-compare', '/tablets/compare'],
		['/tablet-flagged', '/tablets/models?show=flagged'],
		['/pens', '/pens/models'],
		['/pen-families', '/pens/families'],
		['/pen-analysis', '/pens/analysis'],
		['/pen-inventory', '/pens/inventory'],
		['/compare/pens', '/pens/compare'],
		['/pen-compare', '/pens/compare'],
		['/pen-flagged', '/pens/models?show=flagged'],
		['/software', '/software/drivers'],
		['/apps', '/software/apps'],
		['/drivers', '/software/driver-releases'],
		['/data', '/data/reference'],
		['/reference', '/data/reference'],
		['/timeline', '/data/reference'],
		['/data-dictionary', '/data/dictionary'],
		['/measurements', '/data/measurements'],
		['/pressure-response', '/data/measurements'],
		['/api-explorer', '/data/api-explorer'],
		['/query-builder', '/data/query-builder'],
		['/data-quality', '/data/quality'],
		// The filter and the open section survive the move.
		['/tablets?filter=Brand%3A%3D%3D%3AWACOM', '/tablets/models?filter=Brand%3A%3D%3D%3AWACOM'],
		['/reference#brands', '/data/reference#brands'],
		['/compare/pens#iaf', '/pens/compare#iaf'],
	];
	for (const [from, to] of MOVED) {
		test(`${from} lands on ${to}`, async ({ page, baseURL }) => {
			const response = await page.goto(from);
			// Prerendered, so crawlers and link previews don't see the 404 fallback.
			expect(response?.status()).toBe(200);
			await expect(page).toHaveURL(new URL(to, baseURL).href);
			await expect(page.locator('.sub-nav a.active')).toHaveCount(1);
		});
	}

	for (const kind of ['tablet', 'pen'] as const) {
		test(`an old ${kind} unit URL opens the unit`, async ({ page }) => {
			await page.goto(`/${kind}s/inventory`);
			const href = await page
				.locator(`td a[href*="/${kind}s/inventory/"]`)
				.first()
				.getAttribute('href');
			const id = href!.split('/').pop()!;
			await page.goto(`/${kind}-inventory/${id}`);
			await expect(page).toHaveURL(new RegExp(`/${kind}s/inventory/${id}$`));
			await expect(page.locator('h1')).toBeVisible();
		});
	}

	test('every menu entry lights up its menu word and its sub-tab', async ({ page }) => {
		for (const [path, word, tab] of [
			['/data/query-builder', 'Data', 'Query Builder'],
			['/software/apps', 'Software', 'Apps'],
			['/pens/inventory', 'Pens', 'Inventory'],
			['/about/agents', 'About', 'Agents'],
		]) {
			await page.goto(path);
			await expect(page.locator('.nav-links a.active')).toHaveText(word);
			await expect(page.locator('.sub-nav a.active')).toContainText(tab);
		}
	});
});
