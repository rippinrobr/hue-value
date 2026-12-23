<script lang="ts">
	// The photo, with a circle over the area being read. Tap, drag, or use the arrow keys. Command
	// or Ctrl with the mouse wheel, or a trackpad pinch, changes the circle's size.
	import { circleRadius, resized } from './circle';

	let {
		image,
		spot = $bindable(),
		size = $bindable()
	}: {
		image: ImageData;
		spot: { x: number; y: number };
		/** The circle's width, as a percentage of the photo's longer side. */
		size: number;
	} = $props();

	const radius = $derived(circleRadius(image, size));

	let canvas: HTMLCanvasElement;

	$effect(() => {
		canvas.width = image.width;
		canvas.height = image.height;
		canvas.getContext('2d')?.putImageData(image, 0, 0);
	});

	const within = (v: number, max: number) => Math.max(0, Math.min(max - 1, v));
	const move = (x: number, y: number) =>
		(spot = { x: within(x, image.width), y: within(y, image.height) });

	function read(event: PointerEvent) {
		if (event.type === 'pointerdown') canvas.setPointerCapture(event.pointerId);
		else if (!event.buttons) return;
		const box = canvas.getBoundingClientRect();
		move(
			((event.clientX - box.left) / box.width) * image.width,
			((event.clientY - box.top) / box.height) * image.height
		);
	}

	function wheel(event: WheelEvent) {
		// On its own the wheel still scrolls the page.
		if (!event.metaKey && !event.ctrlKey) return;
		event.preventDefault();
		size = resized(size, event);
	}

	function key(event: KeyboardEvent) {
		const step = Math.max(image.width, image.height) * (event.shiftKey ? 0.05 : 0.01);
		const by = {
			ArrowLeft: [-step, 0],
			ArrowRight: [step, 0],
			ArrowUp: [0, -step],
			ArrowDown: [0, step]
		}[event.key];
		if (!by) return;
		event.preventDefault();
		move(spot.x + by[0], spot.y + by[1]);
	}
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
<div
	class="photo"
	role="application"
	aria-label="Photo. The arrow keys move the circle."
	tabindex="0"
	style:--ratio={image.width / image.height}
	onkeydown={key}
	onwheel={wheel}
>
	<canvas bind:this={canvas} onpointerdown={read} onpointermove={read}></canvas>
	<span
		class="spot"
		style:left="{(spot.x / image.width) * 100}%"
		style:top="{(spot.y / image.height) * 100}%"
		style:width="{((2 * radius) / image.width) * 100}%"
	></span>
</div>

<style>
	/* As wide as it can be while leaving room for the gauges under it. */
	.photo {
		position: relative;
		width: min(100%, calc(var(--room, 46svh) * var(--ratio)));
		margin: 0 auto;
		overflow: hidden;
	}

	.photo:focus-visible {
		outline: 3px solid var(--text);
		outline-offset: 3px;
	}

	canvas {
		display: block;
		width: 100%;
		cursor: crosshair;
		touch-action: none;
	}

	/* What's inside the ring is what's read. */
	.spot {
		position: absolute;
		box-sizing: content-box;
		aspect-ratio: 1;
		border: 3px solid #fff;
		border-radius: 50%;
		box-shadow:
			0 0 0 1.5px rgb(0 0 0 / 0.6),
			inset 0 0 0 1px rgb(0 0 0 / 0.6);
		transform: translate(-50%, -50%);
		pointer-events: none;
		forced-color-adjust: none;
	}
</style>
