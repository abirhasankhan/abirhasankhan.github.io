// The ground of the game world: the terrain mesh coloured by biome, the sea,
// the bridges, paths and all the scattered trees, rocks and grass.
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import {
	BRIDGES,
	SEA,
	WORLD_HALF,
	bridgeAt,
	colorAt,
	heightAt,
	getScenery,
} from "./worldmap";
import { InstancedModel } from "./models";
import { ribbonGeometry } from "./ribbon";

const SEGMENTS = 220;

function useTerrainGeometry() {
	return useMemo(() => {
		const geo = new THREE.PlaneGeometry(
			WORLD_HALF * 2,
			WORLD_HALF * 2,
			SEGMENTS,
			SEGMENTS,
		);
		geo.rotateX(-Math.PI / 2);
		const pos = geo.attributes.position;
		const colors = new Float32Array(pos.count * 3);
		for (let i = 0; i < pos.count; i++) {
			const x = pos.getX(i);
			const z = pos.getZ(i);
			const h = heightAt(x, z);
			pos.setY(i, h);
			const [r, g, b] = colorAt(x, z, h);
			colors[i * 3] = r;
			colors[i * 3 + 1] = g;
			colors[i * 3 + 2] = b;
		}
		geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
		geo.computeVertexNormals();
		return geo;
	}, []);
}

// Dirt path from the village to the river bridge
const WEST_PATH = Array.from({ length: 30 }, (_, i) => [-2.4 - i * 0.5, 3]);

function Bridge({ bridge, pal }) {
	const planks = useMemo(() => {
		const [ax, az] = bridge.a;
		const [bx, bz] = bridge.b;
		const len = Math.hypot(bx - ax, bz - az);
		const count = Math.ceil(len / 0.42);
		const angle = Math.atan2(bx - ax, bz - az);
		return Array.from({ length: count + 1 }, (_, i) => {
			const t = i / count;
			const x = ax + (bx - ax) * t;
			const z = az + (bz - az) * t;
			return { x, z, y: bridgeAt(x, z)?.y ?? heightAt(x, z), angle, i };
		});
	}, [bridge]);

	return (
		<group>
			{planks.map((p) => (
				<mesh
					key={p.i}
					position={[p.x, p.y - 0.06, p.z]}
					rotation={[0, p.angle, 0]}
					castShadow
					receiveShadow
				>
					<boxGeometry args={[1.9, 0.1, 0.38]} />
					<meshStandardMaterial color={p.i % 2 ? pal.wood : pal.trunk} />
				</mesh>
			))}
			{planks
				.filter((p) => p.i % 3 === 0)
				.map((p) =>
					[-0.95, 0.95].map((side) => (
						<mesh
							key={`${p.i}${side}`}
							position={[
								p.x + Math.cos(p.angle) * side,
								p.y + 0.25,
								p.z - Math.sin(p.angle) * side,
							]}
							castShadow
						>
							<cylinderGeometry args={[0.06, 0.07, 0.75, 6]} />
							<meshStandardMaterial color={pal.trunk} />
						</mesh>
					)),
				)}
		</group>
	);
}

function Rocks({ rocks }) {
	const ref = useRef();
	useEffect(() => {
		const mesh = ref.current;
		const m = new THREE.Matrix4();
		const q = new THREE.Quaternion();
		const e = new THREE.Euler();
		const grey = new THREE.Color("#9ca3af");
		const dark = new THREE.Color("#3f3634");
		rocks.forEach((r, i) => {
			e.set(0.3, r.rot, 0.2);
			q.setFromEuler(e);
			m.compose(
				new THREE.Vector3(r.x, r.y + r.s * 0.35, r.z),
				q,
				new THREE.Vector3(r.s, r.s, r.s),
			);
			mesh.setMatrixAt(i, m);
			mesh.setColorAt(i, r.dark ? dark : grey);
		});
		mesh.instanceMatrix.needsUpdate = true;
		mesh.instanceColor.needsUpdate = true;
		mesh.computeBoundingSphere();
	}, [rocks]);
	return (
		<instancedMesh ref={ref} args={[null, null, rocks.length]} castShadow receiveShadow>
			<dodecahedronGeometry args={[1, 0]} />
			<meshStandardMaterial flatShading />
		</instancedMesh>
	);
}

export default function Terrain({ pal, buildings, onGround }) {
	const geometry = useTerrainGeometry();
	const { trees, rocks, tufts } = getScenery(buildings);
	const westPath = useMemo(() => ribbonGeometry(WEST_PATH, 1.1), []);

	return (
		<group>
			<mesh geometry={geometry} receiveShadow onPointerDown={onGround}>
				<meshStandardMaterial vertexColors flatShading roughness={0.95} />
			</mesh>
			{/* Sea and river surface */}
			<mesh
				position={[0, SEA, 0]}
				rotation={[-Math.PI / 2, 0, 0]}
				onPointerDown={onGround}
			>
				<planeGeometry args={[600, 600]} />
				<meshStandardMaterial
					color={pal.water}
					transparent
					opacity={0.82}
					roughness={0.25}
					metalness={0.1}
				/>
			</mesh>
			<mesh geometry={westPath} receiveShadow>
				<meshStandardMaterial color={pal.path} />
			</mesh>
			{BRIDGES.map((b, i) => (
				<Bridge key={i} bridge={b} pal={pal} />
			))}
			<InstancedModel name="tree" items={trees} scale={1.5} />
			<InstancedModel name="grass" items={tufts} castShadow={false} />
			<Rocks rocks={rocks} />
		</group>
	);
}
