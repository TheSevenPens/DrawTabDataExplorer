<script lang="ts">
	// The Compare "add" picker: a dialog around the filterable, multi-select list
	// of everything (AddRail, embedded). "Add N" adds the picked items and closes
	// it; Cancel, Escape or a click outside closes it adding nothing.
	import type { ComponentProps } from 'svelte';
	import { modalBehavior } from '$lib/modal-behavior.js';
	import AddRail from './AddRail.svelte';

	type RailProps = Omit<ComponentProps<typeof AddRail>, 'oncancel'>;

	let { title, onclose, ...rail }: { title: string; onclose: () => void } & RailProps = $props();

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
				onconfirm={(refs) => {
					rail.onconfirm(refs);
					onclose();
				}}
				oncancel={onclose}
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
		width: 480px;
		max-width: calc(100vw - 32px);
		/* A fixed height, so filtering doesn't resize the dialog under the
		   pointer; the list inside takes whatever the controls leave. */
		height: 80vh;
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
		flex: 1 1 auto;
		min-height: 0;
		display: flex;
		flex-direction: column;
	}
</style>
