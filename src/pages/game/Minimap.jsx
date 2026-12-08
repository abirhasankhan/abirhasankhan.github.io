// Round minimap in the HUD, turned 45° so "up" matches the camera view.
// Click to walk somewhere; click a discovered landmark to travel there.
import { useEffect, useMemo, useRef } from "react";
import { LANDMARKS, REGIONS, SEA, colorAt, heightAt } from "./worldmap";
import { ZONES } from "./zones";

const RES = 140;
// World distance from the centre to the map's edge
const RANGE = 72;
const C = Math.SQRT1_2;

// World [x, z] to pixels from the map centre, after the 45° turn
function toScreen(x, z, size) {
	const u = (x / RANGE) * (size / 2);
	const v = (z / RANGE) * (size / 2);
	return [C * u - C * v, C * u + C * v];
}

function toWorld(sx, sy, size) {
	const u = C * sx + C * sy;
	const v = -C * sx + C * sy;
	return [(u / (size / 2)) * RANGE, (v / (size / 2)) * RANGE];
}

export default function Minimap({ api, discovered, size, dark }) {
	const base = useRef();
	const overlay = useRef();

	// Terrain picture, drawn once
	useEffect(() => {
		const ctx = base.current.getContext("2d");
		const img = ctx.createImageData(RES, RES);
		for (let j = 0; j < RES; j++) {
			for (let i = 0; i < RES; i++) {
				const x = ((i + 0.5) / RES) * 2 * RANGE - RANGE;
				const z = ((j + 0.5) / RES) * 2 * RANGE - RANGE;
				const h = heightAt(x, z);
				const c = h < SEA ? [0.2, 0.52, 0.8] : colorAt(x, z, h);
				const o = (j * RES + i) * 4;
				img.data[o] = c[0] * 255;
				img.data[o + 1] = c[1] * 255;
				img.data[o + 2] = c[2] * 255;
				img.data[o + 3] = 255;
			}
		}
		ctx.putImageData(img, 0, 0);
	}, []);

	// Player position, redrawn every frame
	useEffect(() => {
		let raf;
		const draw = () => {
			const ctx = overlay.current?.getContext("2d");
			const pos = api.current?.getPos();
			if (ctx && pos) {
				ctx.clearRect(0, 0, RES, RES);
				const px = ((pos.x + RANGE) / (2 * RANGE)) * RES;
				const pz = ((pos.z + RANGE) / (2 * RANGE)) * RES;
				ctx.fillStyle = "#facc15";
				ctx.strokeStyle = "#111827";
				ctx.lineWidth = 1.5;
				ctx.beginPath();
				ctx.arc(px, pz, 3.4, 0, Math.PI * 2);
				ctx.fill();
				ctx.stroke();
			}
			raf = requestAnimationFrame(draw);
		};
		draw();
		return () => cancelAnimationFrame(raf);
	}, [api]);

	const markers = useMemo(
		() => [
			...LANDMARKS.filter((l) => l.id !== "village").map((l) => ({
				key: l.id,
				at: toScreen(l.label[0], l.label[1], size),
				text: discovered.has(l.id) ? REGIONS[l.id].emoji : "?",
				title: discovered.has(l.id) ? `Travel to ${REGIONS[l.id].name}` : "Undiscovered",
			})),
			...ZONES.map((z) => ({
				key: z.id,
				at: toScreen(z.position[0], z.position[2], size),
				dot: true,
			})),
		],
		[discovered, size],
	);

	const onClick = (e) => {
		const rect = e.currentTarget.getBoundingClientRect();
		const sx = e.clientX - rect.left - size / 2;
		const sy = e.clientY - rect.top - size / 2;
		const [x, z] = toWorld(sx, sy, size);
		// Fast travel to a discovered landmark, otherwise walk there
		const landmark = LANDMARKS.find(
			(l) => discovered.has(l.id) && Math.hypot(l.label[0] - x, l.label[1] - z) < 8,
		);
		if (landmark) api.current?.teleport(...landmark.spot);
		else api.current?.walkTo(x, z);
	};

	return (
		<div
			className={`relative rounded-full overflow-hidden border-2 shadow-lg cursor-crosshair ${
				dark ? "border-green-400" : "border-purple-400"
			}`}
			style={{ width: size, height: size, background: "#3385cc" }}
			onClick={onClick}
			role="button"
			aria-label="Map: click to walk there, or click a discovered place to travel"
		>
			{[base, overlay].map((ref, i) => (
				<canvas
					key={i}
					ref={ref}
					width={RES}
					height={RES}
					className="absolute inset-0 w-full h-full"
					style={{ transform: "rotate(45deg)" }}
				/>
			))}
			{markers.map((m) => (
				<span
					key={m.key}
					title={m.title}
					className={`absolute -translate-x-1/2 -translate-y-1/2 pointer-events-none ${
						m.dot
							? "w-1.5 h-1.5 rounded-full bg-white border border-gray-800"
							: "text-[13px] leading-none font-bold text-white drop-shadow"
					}`}
					style={{ left: size / 2 + m.at[0], top: size / 2 + m.at[1] }}
				>
					{m.text}
				</span>
			))}
		</div>
	);
}
