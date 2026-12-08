// The four buildings on the island and the portfolio section each one opens.
// Positions form a diamond on screen: the camera looks from +x/+z, so
// screen-up is the (-1, 0, -1) direction and screen-right is (1, 0, -1).

export const ISLAND_RADIUS = 13;
// How far from the centre the player may walk
export const WALK_RADIUS = 11.6;
// Distance from a building's edge at which its "enter" prompt appears
export const INTERACT_RANGE = 1.8;

export const ZONES = [
	{
		id: "profile",
		name: "Character House",
		label: "PROFILE",
		emoji: "🏠",
		desc: "About me, education and skills",
		position: [-5, 0, 5],
		radius: 2.2,
	},
	{
		id: "quests",
		name: "Quest Board",
		label: "EXPERIENCE",
		emoji: "📜",
		desc: "Work experience",
		position: [-4.3, 0, -4.3],
		radius: 1.9,
	},
	{
		id: "projects",
		name: "Project Hall",
		label: "PROJECTS",
		emoji: "🏛️",
		desc: "Things I've built",
		position: [5, 0, -5],
		radius: 2.6,
	},
	{
		id: "mailbox",
		name: "Post Office",
		label: "CONTACT",
		emoji: "📮",
		desc: "Send me a message",
		position: [4.3, 0, 4.3],
		radius: 2.0,
	},
];

// Point just in front of a building's door. Every building faces the
// camera (+x/+z), so the door is on that side.
export function approachPoint(zone, extra = 0.9) {
	const [x, , z] = zone.position;
	const d = (zone.radius + extra) * Math.SQRT1_2;
	return [x + d, 0, z + d];
}

// The tower at the back of the island leads into the dungeon
export const DUNGEON = {
	id: "dungeon",
	name: "Dungeon Tower",
	label: "DUNGEON",
	emoji: "🗼",
	desc: "Enter the dungeon",
	position: [-10, 0, -3],
	radius: 1.7,
};

// Everything the player can walk up to and enter
export const ENTERABLE = [...ZONES, DUNGEON];
