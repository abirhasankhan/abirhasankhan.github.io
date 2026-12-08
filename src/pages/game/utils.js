// Helpers shared by the island and the dungeon.
import * as THREE from "three";

export const CAMERA_OFFSET = new THREE.Vector3(16, 16, 16);
// Ground directions that match "up" and "right" on screen
export const SCREEN_UP = new THREE.Vector3(-1, 0, -1).normalize();
export const SCREEN_RIGHT = new THREE.Vector3(1, 0, -1).normalize();
export const MOVE_KEYS = {
	w: "up",
	arrowup: "up",
	s: "down",
	arrowdown: "down",
	a: "left",
	arrowleft: "left",
	d: "right",
	arrowright: "right",
};

// Seeded random numbers so places look the same on every visit
export function seeded(seed) {
	let s = seed;
	return () => {
		s = (s * 16807) % 2147483647;
		return (s - 1) / 2147483646;
	};
}

export function lerpAngle(from, to, t) {
	let diff = to - from;
	while (diff > Math.PI) diff -= Math.PI * 2;
	while (diff < -Math.PI) diff += Math.PI * 2;
	return from + diff * t;
}

export function isTyping(e) {
	return ["INPUT", "TEXTAREA", "SELECT"].includes(e.target?.tagName);
}
