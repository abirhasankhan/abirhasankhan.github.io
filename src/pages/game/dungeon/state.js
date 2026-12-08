// Everything the dungeon remembers, kept by GamePage so leaving and coming
// back picks up where you left off.
import * as THREE from "three";
import { SPAWNS, START } from "./layout";
import { STAGE } from "./quest";

export const PLAYER_MAX_HP = 100;

const STATS = {
	ghost: { hp: 3, speed: 2.4, reach: 1.1, damage: 12, cooldown: 1.2, sight: 8, radius: 0.5 },
	slime: { hp: 2, speed: 2.7, reach: 1.0, damage: 8, cooldown: 1.0, sight: 7, radius: 0.55 },
	imp: { hp: 2, speed: 3.5, reach: 1.0, damage: 8, cooldown: 0.9, sight: 9, radius: 0.45 },
	golem: { hp: 8, speed: 1.6, reach: 1.7, damage: 20, cooldown: 1.6, sight: 7, radius: 0.9 },
	dragon: { hp: 30, speed: 1.3, reach: 3.4, damage: 15, cooldown: 1.5, sight: 30, radius: 2.2 },
};

export function createSave() {
	return {
		stage: STAGE.MEET,
		ghostsLeft: SPAWNS.filter((s) => s.type === "ghost").length,
		hasKey: false,
		gates: { crypt: false, cavern: false, lair: false },
		player: {
			pos: new THREE.Vector3(...START),
			hp: PLAYER_MAX_HP,
			facing: Math.PI / 4,
			invuln: 0,
			deadT: 0,
		},
		enemies: SPAWNS.map((s, i) => ({
			id: i,
			type: s.type,
			...STATS[s.type],
			maxHp: STATS[s.type].hp,
			pos: new THREE.Vector3(s.at[0], 0, s.at[1]),
			home: new THREE.Vector3(s.at[0], 0, s.at[1]),
			facing: 0,
			phase: i * 1.7,
			aggro: false,
			cd: 0,
			hitFlash: 0,
			knock: new THREE.Vector3(),
			attackT: 0,
			dead: false,
			deathT: 0,
			gone: false,
			state: "stalk",
			stateT: 3,
		})),
		pickups: [],
		dialog: null,
		toast: null,
		complete: false,
	};
}
