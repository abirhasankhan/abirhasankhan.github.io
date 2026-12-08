// The 3D island for the /play page: terrain, buildings, scenery, the player
// character and the isometric camera that follows it. Everything is built
// from simple shapes in code, so there are no model files to load.
import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import * as THREE from "three";
import { ZONES, WALK_RADIUS, INTERACT_RANGE, approachPoint } from "./zones";
import { palette } from "./palette";

const CAMERA_OFFSET = new THREE.Vector3(16, 16, 16);
const SPEED = 5.5;
const PLAYER_RADIUS = 0.4;
// Ground directions that match "up" and "right" on screen
const SCREEN_UP = new THREE.Vector3(-1, 0, -1).normalize();
const SCREEN_RIGHT = new THREE.Vector3(1, 0, -1).normalize();
const MOVE_KEYS = {
	w: "up",
	arrowup: "up",
	s: "down",
	arrowdown: "down",
	a: "left",
	arrowleft: "left",
	d: "right",
	arrowright: "right",
};
// Every building turns its door towards the camera
const FACE_CAMERA = Math.PI / 4;

// Seeded random numbers so the island looks the same on every visit
function seeded(seed) {
	let s = seed;
	return () => {
		s = (s * 16807) % 2147483647;
		return (s - 1) / 2147483646;
	};
}

function lerpAngle(from, to, t) {
	let diff = to - from;
	while (diff > Math.PI) diff -= Math.PI * 2;
	while (diff < -Math.PI) diff += Math.PI * 2;
	return from + diff * t;
}

function isTyping(e) {
	return ["INPUT", "TEXTAREA", "SELECT"].includes(e.target?.tagName);
}

// Tree and rock positions around the edge of the island
function useScenery() {
	return useMemo(() => {
		const rand = seeded(42);
		const clearOfBuildings = (x, z, gap) =>
			ZONES.every(
				(zn) =>
					Math.hypot(x - zn.position[0], z - zn.position[2]) >
					zn.radius + gap,
			);
		const trees = [];
		for (let i = 0; i < 600 && trees.length < 26; i++) {
			const a = rand() * Math.PI * 2;
			const r = 8.4 + rand() * 3.6;
			const x = Math.cos(a) * r;
			const z = Math.sin(a) * r;
			// Keep the edge nearest the camera clear so trees never hide the player
			if ((x + z) * Math.SQRT1_2 > 5) continue;
			if (!clearOfBuildings(x, z, 2.2)) continue;
			if (trees.some((t) => Math.hypot(x - t.x, z - t.z) < 1.5)) continue;
			trees.push({
				x,
				z,
				s: 0.8 + rand() * 0.6,
				kind: rand() < 0.5 ? "pine" : "round",
				rot: rand() * Math.PI,
			});
		}
		const rocks = [];
		for (let i = 0; i < 300 && rocks.length < 9; i++) {
			const a = rand() * Math.PI * 2;
			const r = 5 + rand() * 6.5;
			const x = Math.cos(a) * r;
			const z = Math.sin(a) * r;
			if (!clearOfBuildings(x, z, 1.5)) continue;
			if (trees.some((t) => Math.hypot(x - t.x, z - t.z) < 1.2)) continue;
			if (rocks.some((t) => Math.hypot(x - t.x, z - t.z) < 1.5)) continue;
			rocks.push({ x, z, s: 0.25 + rand() * 0.35, rot: rand() * Math.PI });
		}
		return { trees, rocks };
	}, []);
}

// ── Terrain ─────────────────────────────────────────────────────────────────

function Island({ pal, onGround }) {
	return (
		<group>
			<mesh position={[0, -0.6, 0]} receiveShadow onPointerDown={onGround}>
				<cylinderGeometry args={[12.6, 13.2, 1.2, 12]} />
				<meshStandardMaterial color={pal.grass} flatShading />
			</mesh>
			<mesh position={[0, -0.85, 0]} receiveShadow onPointerDown={onGround}>
				<cylinderGeometry args={[13.8, 14.4, 1, 12]} />
				<meshStandardMaterial color={pal.sand} flatShading />
			</mesh>
			<mesh position={[0, -1.05, 0]} rotation={[-Math.PI / 2, 0, 0]}>
				<planeGeometry args={[240, 240]} />
				<meshStandardMaterial color={pal.water} />
			</mesh>
		</group>
	);
}

// Central plaza with paths to every building and a lantern
function Plaza({ pal }) {
	const paths = useMemo(
		() =>
			ZONES.map((zone) => {
				const [x, , z] = zone.position;
				const length = Math.hypot(x, z) - zone.radius + 0.4;
				const dir = Math.atan2(x, z);
				return {
					id: zone.id,
					length,
					rot: dir,
					pos: [
						Math.sin(dir) * (length / 2),
						0.015,
						Math.cos(dir) * (length / 2),
					],
				};
			}),
		[],
	);
	return (
		<group>
			<mesh position={[0, 0.02, 0]} receiveShadow>
				<cylinderGeometry args={[2.6, 2.6, 0.04, 10]} />
				<meshStandardMaterial color={pal.path} flatShading />
			</mesh>
			{paths.map((p) => (
				<mesh
					key={p.id}
					position={p.pos}
					rotation={[0, p.rot, 0]}
					receiveShadow
				>
					<boxGeometry args={[1.1, 0.03, p.length]} />
					<meshStandardMaterial color={pal.path} />
				</mesh>
			))}
			{/* Lantern */}
			<mesh position={[0, 1, 0]} castShadow>
				<cylinderGeometry args={[0.07, 0.09, 2, 6]} />
				<meshStandardMaterial color={pal.wood} />
			</mesh>
			<mesh position={[0, 2.15, 0]}>
				<octahedronGeometry args={[0.28]} />
				<meshStandardMaterial
					color={pal.window}
					emissive={pal.window}
					emissiveIntensity={pal.glow * 1.5}
				/>
			</mesh>
			<pointLight
				position={[0, 2.2, 0]}
				color="#fbbf24"
				intensity={pal.lantern}
				distance={10}
				decay={2}
			/>
		</group>
	);
}

function Tree({ t, pal }) {
	return (
		<group position={[t.x, 0, t.z]} rotation={[0, t.rot, 0]} scale={t.s}>
			<mesh position={[0, 0.45, 0]} castShadow>
				<cylinderGeometry args={[0.12, 0.18, 0.9, 6]} />
				<meshStandardMaterial color={pal.trunk} flatShading />
			</mesh>
			{t.kind === "pine" ? (
				<>
					<mesh position={[0, 1.3, 0]} castShadow>
						<coneGeometry args={[0.8, 1.3, 7]} />
						<meshStandardMaterial color={pal.leaf} flatShading />
					</mesh>
					<mesh position={[0, 2, 0]} castShadow>
						<coneGeometry args={[0.58, 1.05, 7]} />
						<meshStandardMaterial color={pal.leaf2} flatShading />
					</mesh>
				</>
			) : (
				<mesh position={[0, 1.45, 0]} castShadow>
					<icosahedronGeometry args={[0.8, 0]} />
					<meshStandardMaterial color={pal.leaf} flatShading />
				</mesh>
			)}
		</group>
	);
}

function Rock({ r, pal }) {
	return (
		<mesh
			position={[r.x, r.s * 0.4, r.z]}
			rotation={[0.3, r.rot, 0.2]}
			scale={r.s}
			castShadow
			receiveShadow
		>
			<dodecahedronGeometry args={[1, 0]} />
			<meshStandardMaterial color={pal.rock} flatShading />
		</mesh>
	);
}

// ── Buildings ───────────────────────────────────────────────────────────────

function Glow({ pal, ...props }) {
	return (
		<mesh {...props}>
			<boxGeometry args={[0.6, 0.6, 0.05]} />
			<meshStandardMaterial
				color={pal.window}
				emissive={pal.window}
				emissiveIntensity={pal.glow}
			/>
		</mesh>
	);
}

function CharacterHouse({ pal }) {
	return (
		<>
			<mesh position={[0, 1.1, 0]} castShadow receiveShadow>
				<boxGeometry args={[3, 2.2, 2.8]} />
				<meshStandardMaterial color={pal.wall} flatShading />
			</mesh>
			<mesh position={[0, 2.95, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
				<coneGeometry args={[2.6, 1.5, 4]} />
				<meshStandardMaterial color={pal.roof} flatShading />
			</mesh>
			<mesh position={[0.8, 3.1, -0.5]} castShadow>
				<boxGeometry args={[0.4, 0.9, 0.4]} />
				<meshStandardMaterial color={pal.rock} />
			</mesh>
			<mesh position={[0, 0.65, 1.41]}>
				<boxGeometry args={[0.8, 1.3, 0.06]} />
				<meshStandardMaterial color={pal.wood} />
			</mesh>
			<Glow pal={pal} position={[-0.95, 1.4, 1.41]} />
			<Glow pal={pal} position={[0.95, 1.4, 1.41]} />
			<Glow pal={pal} position={[1.51, 1.4, 0]} rotation={[0, Math.PI / 2, 0]} />
		</>
	);
}

const PAPERS = [
	[-1, 2.25, 0.12],
	[0, 2.4, -0.06],
	[1, 2.2, 0.08],
	[-0.5, 1.45, -0.05],
	[0.7, 1.45, 0.05],
];

function QuestBoard({ pal }) {
	return (
		<>
			{[-1.5, 1.5].map((x) => (
				<mesh key={x} position={[x, 1.4, 0]} castShadow>
					<cylinderGeometry args={[0.1, 0.12, 2.8, 6]} />
					<meshStandardMaterial color={pal.trunk} flatShading />
				</mesh>
			))}
			<mesh position={[0, 1.9, 0]} castShadow receiveShadow>
				<boxGeometry args={[3.4, 2, 0.16]} />
				<meshStandardMaterial color={pal.wood} flatShading />
			</mesh>
			<mesh position={[0, 3, 0]} castShadow>
				<boxGeometry args={[3.8, 0.18, 0.7]} />
				<meshStandardMaterial color={pal.roof2} flatShading />
			</mesh>
			{PAPERS.map(([x, y, rz], i) => (
				<mesh key={i} position={[x, y, 0.09]} rotation={[0, 0, rz]}>
					<boxGeometry args={[0.7, 0.8, 0.02]} />
					<meshStandardMaterial
						color={i === 1 ? pal.accent : pal.paper}
						emissive={i === 1 ? pal.accent : "#000000"}
						emissiveIntensity={i === 1 ? pal.glow * 0.6 : 0}
					/>
				</mesh>
			))}
		</>
	);
}

function ProjectHall({ pal }) {
	return (
		<>
			<mesh position={[0, 0.15, 0]} receiveShadow castShadow>
				<boxGeometry args={[4.4, 0.3, 3.6]} />
				<meshStandardMaterial color={pal.path} flatShading />
			</mesh>
			<mesh position={[0, 1.5, -0.3]} castShadow receiveShadow>
				<boxGeometry args={[3.6, 2.4, 2.6]} />
				<meshStandardMaterial color={pal.wallAlt} flatShading />
			</mesh>
			{[-1.6, -0.55, 0.55, 1.6].map((x) => (
				<mesh key={x} position={[x, 1.5, 1.4]} castShadow>
					<cylinderGeometry args={[0.16, 0.18, 2.4, 8]} />
					<meshStandardMaterial color={pal.wall} flatShading />
				</mesh>
			))}
			<mesh position={[0, 2.85, 0]} castShadow>
				<boxGeometry args={[4.4, 0.3, 3.6]} />
				<meshStandardMaterial color={pal.wall} flatShading />
			</mesh>
			<mesh position={[0, 3, -0.2]} castShadow>
				<sphereGeometry args={[1.1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2]} />
				<meshStandardMaterial color={pal.roof2} flatShading />
			</mesh>
			<mesh position={[0, 1.1, 1.01]}>
				<boxGeometry args={[1, 1.6, 0.06]} />
				<meshStandardMaterial color={pal.wood} />
			</mesh>
			<mesh position={[0, 2.25, 1.01]}>
				<boxGeometry args={[2, 0.35, 0.06]} />
				<meshStandardMaterial
					color={pal.accent}
					emissive={pal.accent}
					emissiveIntensity={pal.glow * 0.8}
				/>
			</mesh>
		</>
	);
}

function PostOffice({ pal }) {
	return (
		<>
			<mesh position={[0, 0.95, -0.2]} castShadow receiveShadow>
				<boxGeometry args={[2.6, 1.9, 2.2]} />
				<meshStandardMaterial color={pal.wall} flatShading />
			</mesh>
			<mesh position={[0, 2.5, -0.2]} rotation={[0, Math.PI / 4, 0]} castShadow>
				<coneGeometry args={[2.2, 1.2, 4]} />
				<meshStandardMaterial color={pal.roof2} flatShading />
			</mesh>
			<mesh position={[-0.5, 0.6, 0.91]}>
				<boxGeometry args={[0.8, 1.2, 0.06]} />
				<meshStandardMaterial color={pal.wood} />
			</mesh>
			<mesh position={[0.55, 1.35, 0.91]}>
				<boxGeometry args={[0.9, 0.55, 0.06]} />
				<meshStandardMaterial
					color={pal.paper}
					emissive={pal.window}
					emissiveIntensity={pal.glow * 0.4}
				/>
			</mesh>
			{/* Mailbox */}
			<group position={[1.1, 0, 1.4]}>
				<mesh position={[0, 0.5, 0]} castShadow>
					<cylinderGeometry args={[0.07, 0.07, 1, 6]} />
					<meshStandardMaterial color={pal.trunk} />
				</mesh>
				<mesh position={[0, 1.15, 0]} castShadow>
					<boxGeometry args={[0.5, 0.45, 0.7]} />
					<meshStandardMaterial color={pal.mail} flatShading />
				</mesh>
				<mesh position={[0.28, 1.35, 0]}>
					<boxGeometry args={[0.05, 0.3, 0.12]} />
					<meshStandardMaterial color={pal.accent} />
				</mesh>
			</group>
		</>
	);
}

const MODELS = {
	profile: { Model: CharacterHouse, labelY: 4.4 },
	quests: { Model: QuestBoard, labelY: 3.7 },
	projects: { Model: ProjectHall, labelY: 4.6 },
	mailbox: { Model: PostOffice, labelY: 3.3 },
};

function Building({ zone, pal, dark, isNear, onSelect }) {
	const { Model, labelY } = MODELS[zone.id];
	const [x, , z] = zone.position;
	return (
		<group position={[x, 0, z]}>
			<group
				rotation={[0, FACE_CAMERA, 0]}
				onPointerDown={(e) => {
					e.stopPropagation();
					onSelect(zone.id);
				}}
				onPointerOver={(e) => {
					e.stopPropagation();
					document.body.style.cursor = "pointer";
				}}
				onPointerOut={() => {
					document.body.style.cursor = "";
				}}
			>
				<Model pal={pal} />
			</group>
			{isNear && (
				<mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.04, 0]}>
					<ringGeometry args={[zone.radius + 0.3, zone.radius + 0.55, 40]} />
					<meshBasicMaterial color={pal.accent} transparent opacity={0.75} />
				</mesh>
			)}
			<Html
				position={[0, labelY, 0]}
				center
				zIndexRange={[10, 0]}
				style={{ pointerEvents: "none" }}
			>
				<div
					className={`whitespace-nowrap px-2 py-1 rounded font-mono text-xs font-bold border-2 shadow-lg transition-transform duration-200 ${
						dark
							? "bg-gray-900/85 border-green-400 text-green-300"
							: "bg-white/90 border-purple-400 text-purple-700"
					} ${isNear ? "scale-125" : ""}`}
				>
					{zone.emoji} {zone.label}
					{isNear && (
						<span className={dark ? "text-cyan-300" : "text-pink-600"}>
							{" "}
							· [E]
						</span>
					)}
				</div>
			</Html>
		</group>
	);
}

// ── Player ──────────────────────────────────────────────────────────────────

const tmpMove = new THREE.Vector3();
const tmpToTarget = new THREE.Vector3();

function Player({
	pal,
	paused,
	posRef,
	targetRef,
	pendingRef,
	colliders,
	onNear,
	onEnter,
}) {
	const group = useRef();
	const body = useRef();
	const marker = useRef();
	const held = useRef(new Set());
	const nearRef = useRef(null);
	const lastDist = useRef(Infinity);
	const stuckFor = useRef(0);

	// Keyboard movement (ignored while typing in a form)
	useEffect(() => {
		const down = (e) => {
			if (isTyping(e)) return;
			const dir = MOVE_KEYS[e.key.toLowerCase()];
			if (!dir) return;
			held.current.add(dir);
			if (e.key.startsWith("Arrow")) e.preventDefault();
		};
		const up = (e) => {
			const dir = MOVE_KEYS[e.key.toLowerCase()];
			if (dir) held.current.delete(dir);
		};
		const clear = () => held.current.clear();
		window.addEventListener("keydown", down);
		window.addEventListener("keyup", up);
		window.addEventListener("blur", clear);
		return () => {
			window.removeEventListener("keydown", down);
			window.removeEventListener("keyup", up);
			window.removeEventListener("blur", clear);
		};
	}, []);

	useEffect(() => {
		if (paused) held.current.clear();
	}, [paused]);

	useFrame((state, delta) => {
		const dt = Math.min(delta, 0.05);
		const pos = posRef.current;
		const keys = held.current;
		tmpMove.set(0, 0, 0);

		if (!paused) {
			if (keys.has("up")) tmpMove.add(SCREEN_UP);
			if (keys.has("down")) tmpMove.sub(SCREEN_UP);
			if (keys.has("right")) tmpMove.add(SCREEN_RIGHT);
			if (keys.has("left")) tmpMove.sub(SCREEN_RIGHT);
		}

		if (tmpMove.lengthSq() > 0) {
			// Keyboard overrides click-to-move
			tmpMove.normalize();
			targetRef.current = null;
			pendingRef.current = null;
		} else if (!paused && targetRef.current) {
			tmpToTarget.copy(targetRef.current).sub(pos).setY(0);
			const dist = tmpToTarget.length();
			// Give up if something blocks the way
			stuckFor.current = dist > lastDist.current - 0.005 ? stuckFor.current + dt : 0;
			lastDist.current = dist;
			if (dist < 0.15 || stuckFor.current > 0.5) {
				targetRef.current = null;
				stuckFor.current = 0;
				lastDist.current = Infinity;
			} else {
				tmpMove.copy(tmpToTarget).divideScalar(dist);
			}
		}

		const moving = tmpMove.lengthSq() > 0;
		if (moving) {
			pos.addScaledVector(tmpMove, SPEED * dt);
			// Slide around buildings, trees and rocks
			for (const c of colliders) {
				const dx = pos.x - c.x;
				const dz = pos.z - c.z;
				const min = c.r + PLAYER_RADIUS;
				const d = Math.hypot(dx, dz);
				if (d < min && d > 0.0001) {
					pos.x = c.x + (dx / d) * min;
					pos.z = c.z + (dz / d) * min;
				}
			}
			const fromCentre = Math.hypot(pos.x, pos.z);
			if (fromCentre > WALK_RADIUS) pos.multiplyScalar(WALK_RADIUS / fromCentre);
			group.current.rotation.y = lerpAngle(
				group.current.rotation.y,
				Math.atan2(tmpMove.x, tmpMove.z),
				1 - Math.exp(-dt * 12),
			);
		}

		group.current.position.copy(pos);
		body.current.position.y = moving
			? Math.abs(Math.sin(state.clock.elapsedTime * 12)) * 0.1
			: THREE.MathUtils.lerp(body.current.position.y, 0, 0.2);

		// Which building, if any, is close enough to enter
		let nearest = null;
		let best = Infinity;
		for (const zone of ZONES) {
			const d =
				Math.hypot(pos.x - zone.position[0], pos.z - zone.position[2]) -
				zone.radius;
			if (d < INTERACT_RANGE && d < best) {
				best = d;
				nearest = zone.id;
			}
		}
		if (nearest !== nearRef.current) {
			nearRef.current = nearest;
			onNear(nearest);
		}

		// Arrived at a building that was clicked
		if (pendingRef.current && pendingRef.current === nearest && best < 1) {
			const id = pendingRef.current;
			pendingRef.current = null;
			targetRef.current = null;
			onEnter(id);
		}

		const target = targetRef.current;
		marker.current.visible = !!target;
		if (target) {
			marker.current.position.set(target.x, 0.05, target.z);
			marker.current.scale.setScalar(
				1 + 0.15 * Math.sin(state.clock.elapsedTime * 6),
			);
		}
	});

	return (
		<>
			<group ref={group}>
				<group ref={body}>
					<mesh position={[0, 0.62, 0]} castShadow>
						<capsuleGeometry args={[0.3, 0.5, 4, 8]} />
						<meshStandardMaterial color={pal.player} flatShading />
					</mesh>
					<mesh position={[0, 1.28, 0]} castShadow>
						<sphereGeometry args={[0.27, 12, 10]} />
						<meshStandardMaterial color={pal.skin} flatShading />
					</mesh>
					<mesh position={[0, 1.4, 0]}>
						<cylinderGeometry args={[0.285, 0.285, 0.08, 12]} />
						<meshStandardMaterial color={pal.accent2} />
					</mesh>
					{[-0.1, 0.1].map((x) => (
						<mesh key={x} position={[x, 1.3, 0.24]}>
							<sphereGeometry args={[0.04, 6, 6]} />
							<meshBasicMaterial color="#111827" />
						</mesh>
					))}
					<mesh position={[0, 0.75, -0.3]} castShadow>
						<boxGeometry args={[0.38, 0.42, 0.18]} />
						<meshStandardMaterial color={pal.wood} flatShading />
					</mesh>
				</group>
				<mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]}>
					<circleGeometry args={[0.45, 20]} />
					<meshBasicMaterial color="#000000" transparent opacity={0.25} />
				</mesh>
			</group>
			<mesh ref={marker} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
				<ringGeometry args={[0.25, 0.4, 24]} />
				<meshBasicMaterial color={pal.accent} transparent opacity={0.8} />
			</mesh>
		</>
	);
}

// ── Camera and effects ──────────────────────────────────────────────────────

function CameraRig({ posRef }) {
	const { camera, size } = useThree();
	const focus = useRef(posRef.current.clone());

	// Zoom to fit the screen: closer on desktop, wider on phones
	useEffect(() => {
		camera.zoom = THREE.MathUtils.clamp(
			Math.min(size.width, size.height) / 15,
			24,
			58,
		);
		camera.updateProjectionMatrix();
	}, [camera, size]);

	useFrame((_, delta) => {
		const k = 1 - Math.exp(-Math.min(delta, 0.05) * 4);
		focus.current.lerp(posRef.current, k);
		camera.position.copy(focus.current).add(CAMERA_OFFSET);
		camera.lookAt(focus.current);
	});
	return null;
}

function Fireflies({ color, count = 70 }) {
	const points = useRef();
	const seeds = useMemo(() => {
		const rand = seeded(7);
		return Array.from({ length: count }, () => {
			const a = rand() * Math.PI * 2;
			const r = Math.sqrt(rand()) * 12;
			return [Math.cos(a) * r, 0.4 + rand() * 2.6, Math.sin(a) * r, rand() * 6.28];
		});
	}, [count]);
	const positions = useMemo(() => new Float32Array(count * 3), [count]);

	useFrame(({ clock }) => {
		const t = clock.elapsedTime;
		seeds.forEach(([x, y, z, p], i) => {
			positions[i * 3] = x + Math.sin(t * 0.6 + p) * 0.6;
			positions[i * 3 + 1] = y + Math.sin(t * 1.3 + p * 2) * 0.3;
			positions[i * 3 + 2] = z + Math.cos(t * 0.5 + p) * 0.6;
		});
		points.current.geometry.attributes.position.needsUpdate = true;
	});

	return (
		<points ref={points}>
			<bufferGeometry>
				<bufferAttribute
					attach="attributes-position"
					count={count}
					array={positions}
					itemSize={3}
				/>
			</bufferGeometry>
			{/* Orthographic camera: size is in pixels, so turn attenuation off */}
			<pointsMaterial
				color={color}
				size={5}
				sizeAttenuation={false}
				transparent
				opacity={0.9}
				depthWrite={false}
				blending={THREE.AdditiveBlending}
			/>
		</points>
	);
}

// ── World ───────────────────────────────────────────────────────────────────

// Start beside the lantern, clear of the building labels
const START = [-1.6, 0, 0.4];

export default function World({ dark, paused, nearZone, apiRef, onNear, onEnter }) {
	const pal = palette(dark);
	const posRef = useRef(new THREE.Vector3(...START));
	const targetRef = useRef(null);
	const pendingRef = useRef(null);
	const { trees, rocks } = useScenery();

	const colliders = useMemo(
		() => [
			...ZONES.map((z) => ({ x: z.position[0], z: z.position[2], r: z.radius })),
			...trees.map((t) => ({ x: t.x, z: t.z, r: 0.4 * t.s })),
			...rocks.map((r) => ({ x: r.x, z: r.z, r: r.s * 0.9 })),
			{ x: 0, z: 0, r: 0.2 },
		],
		[trees, rocks],
	);

	const walkTo = (x, z) => {
		targetRef.current = new THREE.Vector3(x, 0, z);
	};

	const handleGround = (e) => {
		if (paused) return;
		e.stopPropagation();
		pendingRef.current = null;
		walkTo(e.point.x, e.point.z);
	};

	const selectZone = (id) => {
		if (paused) return;
		if (id === nearZone) {
			onEnter(id);
			return;
		}
		const [ax, , az] = approachPoint(ZONES.find((z) => z.id === id));
		pendingRef.current = id;
		walkTo(ax, az);
	};

	// Lets the HUD's quick-travel buttons move the player
	useEffect(() => {
		apiRef.current = {
			travelTo(id) {
				const [ax, , az] = approachPoint(ZONES.find((z) => z.id === id));
				posRef.current.set(ax, 0, az);
				targetRef.current = null;
				pendingRef.current = null;
			},
		};
	}, [apiRef]);

	return (
		<>
			<ambientLight intensity={pal.ambient} />
			<hemisphereLight args={[pal.hemiSky, pal.hemiGround, 0.6]} />
			<directionalLight
				position={[10, 18, 6]}
				intensity={pal.sun}
				color={pal.sunColor}
				castShadow
				shadow-mapSize={[2048, 2048]}
				shadow-camera-left={-18}
				shadow-camera-right={18}
				shadow-camera-top={18}
				shadow-camera-bottom={-18}
				shadow-bias={-0.0005}
			/>

			<Island pal={pal} onGround={handleGround} />
			<Plaza pal={pal} />
			{trees.map((t, i) => (
				<Tree key={i} t={t} pal={pal} />
			))}
			{rocks.map((r, i) => (
				<Rock key={i} r={r} pal={pal} />
			))}
			{ZONES.map((zone) => (
				<Building
					key={zone.id}
					zone={zone}
					pal={pal}
					dark={dark}
					isNear={nearZone === zone.id}
					onSelect={selectZone}
				/>
			))}

			<Player
				pal={pal}
				paused={paused}
				posRef={posRef}
				targetRef={targetRef}
				pendingRef={pendingRef}
				colliders={colliders}
				onNear={onNear}
				onEnter={onEnter}
			/>
			{dark && <Fireflies color={pal.accent} />}
			<CameraRig posRef={posRef} />
		</>
	);
}
