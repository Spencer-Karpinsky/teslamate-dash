<script lang="ts">
	import ChevronLeft from '@lucide/svelte/icons/chevron-left';
	let { href, label }: { href: string; label: string } = $props();
</script>

<a class="back" {href}><ChevronLeft size={22} strokeWidth={2.25} />{label}</a>

<style>
	.back {
		display: inline-flex;
		align-items: center;
		gap: 0;
		margin: calc(10px + env(safe-area-inset-top)) 0 -6px -6px;
		min-height: var(--tap);
		font-size: 17px;
		color: var(--accent);
	}

	.back:active {
		opacity: 0.5;
	}
</style>
