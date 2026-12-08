// The dungeon's floor plan: four rooms joined by corridors, climbing up the
// screen (the camera looks from +x/+z, so "up" is towards -x/-z).
//
//   Entrance Hall  →  Haunted Crypt  →  Crystal Cavern  →  Dragon's Lair
//
// Gates between rooms open as the quest moves on. Everything is on a 2-unit
// grid so floors and walls can be laid out as tiles.

export const CELL = 2;

// [x0, z0, x1, z1] in world units
export const ROOMS = {
	hall: { name: "Entrance Hall", rect: [-6, -6, 6, 6] },
	crypt: { name: "Haunted Crypt", rect: [-8, -30, 8, -16] },
	cavern: { name: "Crystal Cavern", rect: [-38, -34, -20, -14] },
	lair: { name: "Dragon's Lair", rect: [-46, -70, -16, -48] },
};

// Corridors reach one unit into each room so the gaps close up
const CORRIDORS = [
	[-2, -17, 2, -5],
	[-21, -26, -7, -22],
	[-32, -49, -26, -33],
];

export const GATES = {
	crypt: { rect: [-2, -8, 2, -6], label: "Crypt Gate" },
	cavern: { rect: [-10, -26, -8, -22], label: "Cavern Gate" },
	lair: { rect: [-32, -36, -26, -34], label: "Dragon's Gate" },
};

export const AREAS = [...Object.values(ROOMS).map((r) => r.rect), ...CORRIDORS];

export const BOUNDS = { x0: -48, z0: -72, x1: 8, z1: 8 };

const inRect = (x, z, [x0, z0, x1, z1], margin = 0) =>
	x > x0 + margin && x < x1 - margin && z > z0 + margin && z < z1 - margin;

export function isFloor(x, z) {
	return AREAS.some((r) => inRect(x, z, r));
}

// Inside the walls and not blocked by a closed gate
export function isWalkable(x, z, openGates, margin = 0.45) {
	if (!AREAS.some((r) => inRect(x, z, r, margin))) return false;
	for (const [id, gate] of Object.entries(GATES)) {
		if (!openGates[id] && inRect(x, z, gate.rect, -0.45)) return false;
	}
	return true;
}

export function roomAt(x, z) {
	for (const [id, room] of Object.entries(ROOMS)) {
		if (inRect(x, z, room.rect)) return id;
	}
	return null;
}

export const START = [0.5, 0, 3.5];
export const KEEPER = [-3, 0, -2.5];
export const PORTAL = [4.2, 0, -1];

// Where you come back after being defeated, by quest stage
const HALL = [0.5, 3.5];
const CRYPT = [0, -18.5];
const CAVERN = [-22, -24];
const LAIR = [-29, -45];
export const CHECKPOINTS = [HALL, CRYPT, CAVERN, CAVERN, LAIR, LAIR, HALL, HALL];

export const SPAWNS = [
	{ type: "ghost", at: [-4, -21] },
	{ type: "ghost", at: [4, -24] },
	{ type: "ghost", at: [0, -27] },
	{ type: "slime", at: [-24, -18] },
	{ type: "slime", at: [-26, -29] },
	{ type: "slime", at: [-33, -20] },
	{ type: "imp", at: [-30, -25] },
	{ type: "imp", at: [-34, -30] },
	{ type: "golem", at: [-33, -31.5] },
	{ type: "dragon", at: [-31, -62] },
];
