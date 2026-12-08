import * as THREE from "three";
import { SEA, heightAt } from "./worldmap";

// A flat strip laid over the ground along a list of [x, z] points
export function ribbonGeometry(points, width, lift = 0.04) {
	const verts = [];
	const index = [];
	for (let i = 0; i < points.length; i++) {
		const [x, z] = points[i];
		const [nx, nz] = points[Math.min(i + 1, points.length - 1)];
		const [px, pz] = points[Math.max(i - 1, 0)];
		let dx = nx - px;
		let dz = nz - pz;
		const len = Math.hypot(dx, dz) || 1;
		dx /= len;
		dz /= len;
		const ox = -dz * (width / 2);
		const oz = dx * (width / 2);
		for (const side of [-1, 1]) {
			const vx = x + ox * side;
			const vz = z + oz * side;
			verts.push(vx, Math.max(heightAt(vx, vz), SEA) + lift, vz);
		}
		if (i > 0) {
			const a = (i - 1) * 2;
			index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
		}
	}
	const geo = new THREE.BufferGeometry();
	geo.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
	geo.setIndex(index);
	geo.computeVertexNormals();
	return geo;
}
