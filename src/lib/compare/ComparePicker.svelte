<script lang="ts">
	// The Compare "add" picker: a dialog around the search + flagged inbox
	// (AddRail, embedded). Picking something adds it and closes the dialog;
	// "+ add all" on the flagged inbox does the same for every flag.
	import type { ComponentProps } from 'svelte';
	import { modalBehavior } from '$lib/modal-behavior.js';
	import AddRail from './AddRail.svelte';

	type RailProps = ComponentProps<typeof AddRail>;

	let {
		title,
		onclose,
		...rail
	}: { title: string; onclose: () => void } & Omit<RailProps, 'embedded'> = $props();

	let dialog: HTMLDivElement | undefined = $state();

	// Land in the search box, not on the close button.
	$effect(() => {
		requestAnimationFrame(() =>
			dialog?.querySelector<HTMLInputElement>('input[type=search]')?.focus(),
		);
	});

	function onBackdropClick(e: MouseEvent) {
		if (e.target === e.currentTarget) onclose();
	}
</script>

<!-- Backdrop = "click outside to close"; Escape is the keyboard path
	 (modalBehavior, which also keeps Tab inside the dialog). -->
<!-- svelte-ignore a11y_click_events_have_key_events -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="backdrop" onclick={onBackdropClick}>
	<div
		class="dialog"
		role="dialog"
		aria-modal="true"
		aria-label={title}
		tabindex="-1"
		bind:this={dialog}
		use:modalBehavior={{ onclose }}
	>
		<div class="dialog-header">
			<h2>{title}</h2>
			<button type="button" class="close-btn" onclick={onclose} aria-label="Close">✕</button>
		</div>
		<div class="dialog-body">
			<AddRail
				{...rail}
				embedded
				onadd={(ref) => {
					rail.onadd(ref);
					onclose();
				}}
				onaddto={(ref, id) => {
					rail.onaddto(ref, id);
					onclose();
				}}
			/>
		</div>
	</div>
</div>

<style>
	.backdrop {
		position: fixed;
		inset: 0;
		background: rgba(0, 0, 0, 0.35);
		z-index: 500;
		display: flex;
		align-items: flex-start;
		justify-content: center;
		padding-top: 10vh;
	}

	/* Square panel, no shadow — see ModalRoot. */
	.dialog {
		background: var(--bg-card);
		border: 1px solid var(--border);
		border-radius: var(--radius);
		width: 440px;
		max-width: calc(100vw - 32px);
		max-height: 80vh;
		display: flex;
		flex-direction: column;
	}

	.dialog-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 14px 16px 10px;
		border-bottom: 1px solid var(--border-light);
	}

	.dialog-header h2 {
		margin: 0;
		font-size: var(--type-heading);
		font-weight: var(--weight-display);
		letter-spacing: var(--track-tight);
		color: var(--text);
	}

	.close-btn {
		background: none;
		border: none;
		font-size: var(--type-caption);
		color: var(--text-muted);
		cursor: pointer;
		padding: 2px 6px;
	}

	.close-btn:hover {
		color: var(--text);
	}

	.dialog-body {
		padding: 12px 16px 16px;
		overflow-y: auto;
	}
</style>
