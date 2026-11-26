<script lang="ts">
	// Leaflet map, loaded only in the browser. Muted tiles that follow light and dark mode.
	import 'leaflet/dist/leaflet.css';
	import { page } from '$app/state';

	type Point = [number, number];
	let {
		route = [],
		marker = null,
		height = 220,
		interactive = true
	}: { route?: Point[]; marker?: Point | null; height?: number; interactive?: boolean } = $props();

	let el: HTMLDivElement;

	$effect(() => {
		const tiles = page.data.map as { tileUrl: string; attribution: string };
		const pts = route;
		const pin = marker;
		let map: import('leaflet').Map | undefined;
		let cancelled = false;

		import('leaflet').then(({ default: L }) => {
			if (cancelled) return;
			map = L.map(el, {
				zoomControl: interactive,
				attributionControl: true,
				dragging: interactive,
				scrollWheelZoom: false,
				touchZoom: interactive,
				doubleClickZoom: interactive,
				boxZoom: false,
				keyboard: interactive
			});
			// Tile servers such as OpenStreetMap refuse requests with no Referer (403). Send only the
			// site's origin to the tile server; every other request keeps the page's no-referrer policy.
			L.tileLayer(tiles.tileUrl, { attribution: tiles.attribution, maxZoom: 19, referrerPolicy: 'origin' }).addTo(map);
			const accent = getComputedStyle(el).getPropertyValue('--accent').trim() || '#007aff';

			if (pts.length > 1) {
				const line = L.polyline(pts, { color: accent, weight: 4, opacity: 0.9, lineCap: 'round', lineJoin: 'round' }).addTo(map);
				const dot = (p: Point, fill: string) =>
					L.circleMarker(p, { radius: 6, color: '#fff', weight: 2, fillColor: fill, fillOpacity: 1 }).addTo(map!);
				dot(pts[0], '#34c759');
				dot(pts[pts.length - 1], '#ff3b30');
				map.fitBounds(line.getBounds(), { padding: [24, 24] });
			} else if (pin) {
				L.circleMarker(pin, { radius: 9, color: '#fff', weight: 3, fillColor: accent, fillOpacity: 1 }).addTo(map);
				map.setView(pin, 15);
			} else {
				map.setView([0, 0], 1);
			}
		});

		return () => {
			cancelled = true;
			map?.remove();
		};
	});
</script>

<div class="map" bind:this={el} style:height="{height}px"></div>

<style>
	.map {
		width: 100%;
		border-radius: var(--radius);
		overflow: hidden;
		background: var(--fill);
		isolation: isolate;
		z-index: 0;
	}

	/* Calmer tiles: slightly desaturated by day, inverted and dimmed at night. */
	.map :global(.leaflet-tile-pane) {
		filter: saturate(0.6) contrast(0.95);
	}

	@media (prefers-color-scheme: dark) {
		.map :global(.leaflet-tile-pane) {
			filter: invert(1) hue-rotate(180deg) saturate(0.35) brightness(0.85) contrast(0.9);
		}
		.map :global(.leaflet-control-attribution) {
			background: rgba(0, 0, 0, 0.55);
			color: rgba(255, 255, 255, 0.7);
		}
		.map :global(.leaflet-control-attribution a) {
			color: rgba(255, 255, 255, 0.85);
		}
	}

	.map :global(.leaflet-control-zoom) {
		border: none;
		box-shadow: 0 1px 6px rgba(0, 0, 0, 0.15);
		border-radius: 10px;
		overflow: hidden;
	}

	.map :global(.leaflet-control-zoom a) {
		background: var(--card-raised);
		color: var(--label);
		border-color: var(--separator);
	}

	.map :global(.leaflet-control-attribution) {
		font-size: 10px;
	}
</style>
