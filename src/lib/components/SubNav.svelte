<script lang="ts">
	import { page } from '$app/state';
	import { base } from '$app/paths';
	import type { ResolvedPathname } from '$app/types';

	let { tabs }: { tabs: { href: string; label: string; badge?: number }[] } = $props();
</script>

<div class="sub-nav">
	{#each tabs as t (t.href)}
		{@const tabHref = `${base}${t.href}` as ResolvedPathname}
		<a href={tabHref} class:active={page.url.pathname === base + t.href}
			><span class="chrome-word" data-label={t.label}>{t.label}</span
			>{#if t.badge !== undefined && t.badge > 0}<span class="badge">{t.badge}</span>{/if}</a
		>
	{/each}
</div>

<style>
	/* The Nav word list one step down the scale: the same active state —
	   full ink and semi-bold (.chrome-word, +layout.svelte) — with the
	   accent reserved for the badge. It
	   sits on its own full-bleed band, one step lighter than the Nav's;
	   directly after the Nav it cancels the Nav's bottom margin to join it. */
	.sub-nav {
		display: flex;
		gap: 20px;
		margin: 0 -24px 11px;
		padding: 9px 24px 11px;
		background: var(--chrome-sub-bg);
		flex-wrap: wrap;
	}
	:global(nav) + .sub-nav {
		margin-top: -11px;
	}
	a {
		padding: 0;
		font-size: var(--type-subhead);
		font-weight: 400;
		letter-spacing: var(--track-tight);
		text-transform: lowercase;
		color: var(--chrome-text-dim);
		text-decoration: none;
		background: transparent;
		transition: color 120ms ease-out;
	}
	a:hover {
		color: var(--chrome-text-muted);
	}
	a.active {
		color: var(--chrome-text);
	}
	.badge {
		display: inline-block;
		margin-left: 6px;
		padding: 0 6px;
		font-size: var(--type-micro);
		font-weight: 700;
		line-height: 16px;
		background: var(--accent);
		color: var(--accent-contrast);
		border-radius: var(--radius);
		vertical-align: middle;
	}
</style>
