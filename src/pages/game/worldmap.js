// The game world's shape: a mainland with the portfolio village in the
// middle, snowy mountains to the north-west, a river running to the sea,
// and two islands (an active volcano and a pine forest) joined by bridges.
// Everything here is plain maths so the 3D scene and the minimap agree.

// Water surface height. The village sits at 0, just above it.
export const SEA = -0.25;
// Half the width of the square terrain mesh
export const WORLD_HALF = 80;

export const VOLCANO = { x: 45, z: -30, r: 15 };
export const PINE_ISLE = { x: 37, z: 37, r: 13 };
const MAINLAND_R = 40;
const VILLAGE_R = 12;
const PEAKS_CENTRE = { x: -24, z: -22 };

// [x, z, height, spread]
const PEAKS = [
	[-25, -24, 9, 4],
	[-16, -30, 7, 3.4],
	[-33, -14, 7.5, 3.6],
	[-21, -15, 4.5, 2.6],
	[-32, -31, 6.5, 3.6],
	[-9, -34, 5, 3],
	[-28, -6, 4, 2.6],
];

// The river runs from the foot of the mountains down to the southern sea
export const RIVER = [
	[-23, -17],
	[-20, -6],
	[-21, 6],
	[-16, 18],
	[-10, 30],
	[-6, 46],
];

// ── Noise ──────────────────────────────────────────────────────────────────

function hash(x, z) {
	let h = (x * 374761393 + z * 668265263) | 0;
	h = Math.imul(h ^ (h >>> 13), 1274126177);
	return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

function valueNoise(x, z) {
	const xi = Math.floor(x);
	const zi = Math.floor(z);
	const xf = x - xi;
	const zf = z - zi;
	const u = xf * xf * (3 - 2 * xf);
	const v = zf * zf * (3 - 2 * zf);
	const a = hash(xi, zi);
	const b = hash(xi + 1, zi);
	const c = hash(xi, zi + 1);
	const d = hash(xi + 1, zi + 1);
	return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

// Layered noise in roughly 0..1
export function fbm(x, z) {
	let sum = 0;
	let amp = 0.5;
	let freq = 1;
	for (let i = 0; i < 4; i++) {
		sum += amp * valueNoise(x * freq, z * freq);
		freq *= 2;
		amp *= 0.5;
	}
	return sum / 0.9375;
}

const smoothstep = (a, b, x) => {
	const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
	return t * t * (3 - 2 * t);
};
const lerp = (a, b, t) => a + (b - a) * t;

function distToSegment(px, pz, ax, az, bx, bz) {
	const dx = bx - ax;
	const dz = bz - az;
	const t = Math.max(
		0,
		Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz)),
	);
	return { d: Math.hypot(px - (ax + dx * t), pz - (az + dz * t)), t };
}

export function riverDistance(x, z) {
	let best = Infinity;
	for (let i = 0; i < RIVER.length - 1; i++) {
		const [ax, az] = RIVER[i];
		const [bx, bz] = RIVER[i + 1];
		best = Math.min(best, distToSegment(x, z, ax, az, bx, bz).d);
	}
	return best;
}

// How far inside an island a point is: 1 at the centre, 0 at the shore
function islandness(x, z, cx, cz, r, seed) {
	const wobble = 0.82 + 0.32 * fbm(x * 0.05 + seed, z * 0.05 - seed);
	return 1 - Math.hypot(x - cx, z - cz) / (r * wobble);
}

// ── Height ─────────────────────────────────────────────────────────────────

export function heightAt(x, z) {
	const land = Math.max(
		islandness(x, z, 0, 0, MAINLAND_R, 3),
		islandness(x, z, VOLCANO.x, VOLCANO.z, VOLCANO.r, 11),
		islandness(x, z, PINE_ISLE.x, PINE_ISLE.z, PINE_ISLE.r, 17),
	);

	let h;
	if (land <= 0) {
		// Sea floor slopes away from the shore
		h = SEA - 0.2 - Math.min(1.5, -land * 4);
	} else {
		h = SEA - 0.2 + smoothstep(0, 0.12, land) * 0.55;
		// Rolling hills inland
		h += Math.max(0, fbm(x * 0.07, z * 0.07) - 0.45) * 2.2 * smoothstep(0.12, 0.4, land);
	}

	// Mountains
	const rough = 0.75 + 0.5 * fbm(x * 0.15 + 40, z * 0.15);
	for (const [px, pz, ph, spread] of PEAKS) {
		const d2 = (x - px) ** 2 + (z - pz) ** 2;
		h += ph * Math.exp(-d2 / (2 * spread * spread)) * rough;
	}

	// Volcano cone with a crater at the top
	const dv = Math.hypot(x - VOLCANO.x, z - VOLCANO.z);
	if (dv < 13) {
		let cone = 11 * Math.pow(1 - dv / 13, 1.25);
		if (dv < 2.6) cone -= (2.6 - dv) * 1.6;
		h += cone;
	}

	// River carved below the water line
	if (land > 0) {
		const dr = riverDistance(x, z);
		h = lerp(SEA - 0.5, h, smoothstep(1.3, 3.2, dr));
	}

	// Flat village in the middle
	const d0 = Math.hypot(x, z);
	h = lerp(h, 0, smoothstep(VILLAGE_R + 5, VILLAGE_R, d0));

	return h;
}

// ── Bridges ────────────────────────────────────────────────────────────────

// A straight bridge from the mainland coast to an island's coast, along
// the line from the village to the island's centre
function islandBridge(island) {
	const len = Math.hypot(island.x, island.z);
	const dx = island.x / len;
	const dz = island.z / len;
	const dry = (d) => heightAt(dx * d, dz * d) > SEA + 0.12;
	let d = 0;
	while (dry(d)) d += 0.25;
	const start = d - 1.2;
	while (!dry(d)) d += 0.25;
	const end = d + 1.2;
	return { a: [dx * start, dz * start], b: [dx * end, dz * end] };
}

export const BRIDGES = [
	// Village path west over the river
	{ a: [-25, 3], b: [-16.5, 3] },
	islandBridge(VOLCANO),
	islandBridge(PINE_ISLE),
];
const BRIDGE_HALF_WIDTH = 0.95;

function bridgeEndHeight(x, z) {
	return Math.max(heightAt(x, z), SEA + 0.15);
}

// The bridge under a point, with its deck height there
export function bridgeAt(x, z) {
	for (const br of BRIDGES) {
		const { d, t } = distToSegment(x, z, br.a[0], br.a[1], br.b[0], br.b[1]);
		if (d < BRIDGE_HALF_WIDTH) {
			const ha = bridgeEndHeight(...br.a);
			const hb = bridgeEndHeight(...br.b);
			return { bridge: br, y: lerp(ha, hb, t) + 0.35 * Math.sin(Math.PI * t) + 0.08 };
		}
	}
	return null;
}

// ── Walking ────────────────────────────────────────────────────────────────

// Too steep above this height: mountain tops and the upper volcano
const MAX_WALK_HEIGHT = 3.3;

export function isWalkable(x, z) {
	if (bridgeAt(x, z)) return true;
	const h = heightAt(x, z);
	return h > SEA + 0.08 && h < MAX_WALK_HEIGHT;
}

export function groundY(x, z) {
	const b = bridgeAt(x, z);
	if (b) return b.y;
	return Math.max(heightAt(x, z), SEA);
}

// ── Regions ────────────────────────────────────────────────────────────────

export const REGIONS = {
	village: { name: "Portfolio Village", emoji: "🏡" },
	plains: { name: "Greenwild Plains", emoji: "🌾" },
	river: { name: "Willow River", emoji: "🌊" },
	peaks: { name: "Frost Peaks", emoji: "🏔️" },
	volcano: { name: "Mount Ember", emoji: "🌋" },
	isle: { name: "Pine Isle", emoji: "🌲" },
};

export function regionAt(x, z) {
	if (Math.hypot(x - VOLCANO.x, z - VOLCANO.z) < VOLCANO.r + 2) return "volcano";
	if (Math.hypot(x - PINE_ISLE.x, z - PINE_ISLE.z) < PINE_ISLE.r + 2) return "isle";
	if (Math.hypot(x, z) < VILLAGE_R + 4) return "village";
	if (Math.hypot(x - PEAKS_CENTRE.x, z - PEAKS_CENTRE.z) < 17) return "peaks";
	if (riverDistance(x, z) < 5) return "river";
	return "plains";
}

// Where fast travel drops you, and where each region's name floats
export const LANDMARKS = [
	{ id: "village", spot: [-1.6, 0.4], label: [0, 0] },
	{ id: "river", spot: [-14.5, 3], label: [-20.5, 3] },
	{ id: "peaks", spot: [-14, -18], label: [-24, -24] },
	{ id: "volcano", spot: BRIDGES[1].b, label: [VOLCANO.x, VOLCANO.z] },
	{ id: "isle", spot: BRIDGES[2].b, label: [PINE_ISLE.x, PINE_ISLE.z] },
	{ id: "plains", spot: [18, 14], label: [18, 14] },
];

// ── Colours ────────────────────────────────────────────────────────────────

const C = {
	sand: [0.91, 0.85, 0.63],
	wetSand: [0.74, 0.66, 0.45],
	grass: [0.42, 0.74, 0.34],
	grassDark: [0.28, 0.58, 0.3],
	frost: [0.8, 0.88, 0.84],
	rock: [0.55, 0.56, 0.6],
	snow: [0.95, 0.97, 0.99],
	basalt: [0.24, 0.2, 0.19],
	ash: [0.15, 0.13, 0.13],
	village: [0.5, 0.78, 0.4],
};

const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

export function colorAt(x, z, h = heightAt(x, z)) {
	if (h < SEA + 0.02) return C.wetSand;
	if (h < SEA + 0.16 && !bridgeAt(x, z)) return C.sand;

	const dv = Math.hypot(x - VOLCANO.x, z - VOLCANO.z);
	if (dv < 13) return mix(C.basalt, C.ash, smoothstep(2, 10, h));

	const cold = smoothstep(19, 10, Math.hypot(x - PEAKS_CENTRE.x, z - PEAKS_CENTRE.z));
	if (h > 4.2 - cold * (0.6 + 0.8 * fbm(x * 0.3, z * 0.3))) return C.snow;
	if (h > 2.4) return mix(C.rock, C.snow, smoothstep(3.6, 4.6, h) * cold);

	const n = fbm(x * 0.12 + 9, z * 0.12);
	let col = mix(C.grass, C.grassDark, n);
	if (Math.hypot(x, z) < VILLAGE_R) col = mix(col, C.village, 0.6);
	col = mix(col, C.frost, cold * 0.7);
	return mix(col, C.rock, smoothstep(1.6, 2.4, h));
}

// ── Scenery placement ──────────────────────────────────────────────────────

export function seeded(seed) {
	let s = seed;
	return () => {
		s = (s * 16807) % 2147483647;
		return (s - 1) / 2147483646;
	};
}

function nearBridge(x, z, gap) {
	return BRIDGES.some(
		(br) => distToSegment(x, z, br.a[0], br.a[1], br.b[0], br.b[1]).d < gap,
	);
}

let scenery = null;

// Trees, rocks and grass tufts, placed the same way on every visit
export function getScenery(buildings) {
	if (scenery) return scenery;
	const rand = seeded(42);
	const clearOfBuildings = (x, z, gap) =>
		buildings.every((b) => Math.hypot(x - b.x, z - b.z) > b.r + gap);
	const trees = [];
	const grid = new Map();
	const key = (x, z) => `${Math.floor(x / 2)},${Math.floor(z / 2)}`;
	const crowded = (x, z) => {
		for (let i = -1; i <= 1; i++)
			for (let j = -1; j <= 1; j++) {
				const cell = grid.get(`${Math.floor(x / 2) + i},${Math.floor(z / 2) + j}`);
				if (cell?.some((t) => Math.hypot(x - t.x, z - t.z) < 1.7)) return true;
			}
		return false;
	};

	for (let i = 0; i < 20000 && trees.length < 380; i++) {
		const x = (rand() * 2 - 1) * 70;
		const z = (rand() * 2 - 1) * 70;
		const h = heightAt(x, z);
		if (h < SEA + 0.35 || h > 2.6) continue;
		const region = regionAt(x, z);
		if (region === "volcano") continue;
		if (Math.hypot(x, z) < 14.5) continue;
		// Forests grow in patches; Pine Isle is all forest
		const density = region === "isle" ? 0.3 : 0.53;
		if (fbm(x * 0.06 + 5, z * 0.06 + 5) < density) continue;
		if (riverDistance(x, z) < 3.6 || nearBridge(x, z, 3)) continue;
		if (crowded(x, z)) continue;
		const t = { x, y: h, z, s: 0.8 + rand() * 0.7, rot: rand() * Math.PI * 2 };
		trees.push(t);
		const k = key(x, z);
		grid.set(k, [...(grid.get(k) || []), t]);
	}

	// A ring of trees around the village, as before
	for (let i = 0; i < 600 && trees.length < 410; i++) {
		const a = rand() * Math.PI * 2;
		const r = 8.6 + rand() * 4;
		const x = Math.cos(a) * r;
		const z = Math.sin(a) * r;
		if ((x + z) * Math.SQRT1_2 > 5) continue;
		if (!clearOfBuildings(x, z, 2.2) || crowded(x, z)) continue;
		if (Math.abs(z - 3) < 1.6 && x < 0) continue; // path to the west bridge
		const t = { x, y: 0, z, s: 0.8 + rand() * 0.6, rot: rand() * Math.PI * 2 };
		trees.push(t);
		const k = key(x, z);
		grid.set(k, [...(grid.get(k) || []), t]);
	}

	const rocks = [];
	for (let i = 0; i < 5000 && rocks.length < 120; i++) {
		const x = (rand() * 2 - 1) * 70;
		const z = (rand() * 2 - 1) * 70;
		const h = heightAt(x, z);
		if (h < SEA + 0.1 || h > 3.2) continue;
		if (!clearOfBuildings(x, z, 1.5) || nearBridge(x, z, 2)) continue;
		if (Math.hypot(x, z) < 12 && rand() < 0.7) continue;
		if (crowded(x, z) || rocks.some((r) => Math.hypot(x - r.x, z - r.z) < 1.5)) continue;
		rocks.push({
			x,
			y: h,
			z,
			s: 0.25 + rand() * 0.45,
			rot: rand() * Math.PI,
			dark: regionAt(x, z) === "volcano",
		});
	}

	const tufts = [];
	for (let i = 0; i < 8000 && tufts.length < 500; i++) {
		const x = (rand() * 2 - 1) * 70;
		const z = (rand() * 2 - 1) * 70;
		const h = heightAt(x, z);
		if (h < SEA + 0.25 || h > 1.8) continue;
		const region = regionAt(x, z);
		if (region === "volcano" || region === "peaks") continue;
		if (!clearOfBuildings(x, z, 0.6) || nearBridge(x, z, 1.2)) continue;
		tufts.push({ x, y: h, z, s: 0.9 + rand() * 0.8, rot: rand() * Math.PI });
	}

	scenery = { trees, rocks, tufts };
	return scenery;
}
