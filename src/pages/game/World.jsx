// The 3D island for the /play page: terrain, buildings, scenery, the player
// character and the isometric camera that follows it. The Dungeon Tower at
// the back leads to the dungeon (see dungeon/). Sky, day/night and weather
// are in Environment.jsx.
import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import * as THREE from "three";
import {
	ENTERABLE,
	INTERACT_RANGE,
	WALK_RADIUS,
	ZONES,
	approachPoint,
} from "./zones";
import { palette } from "./palette";
import { Character, Model } from "./models";
import Environment from "./Environment";
import { createEnv, nextWeather } from "./env";
import {
	CAMERA_OFFSET,
	MOVE_KEYS,
	SCREEN_RIGHT,
	SCREEN_UP,
	isTyping,
	lerpAngle,
	seeded,
} from "./utils";

const SPEED = 5.5;
const PLAYER_RADIUS = 0.4;
// Every building turns its door towards the camera
const FACE_CAMERA = Math.PI / 4;

// Tree and rock positions around the edge of the island
function useScenery() {
	return useMemo(() => {
		const rand = seeded(42);
		const clearOfBuildings = (x, z, gap) =>
			ENTERABLE.every(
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
		const tufts = [];
		for (let i = 0; i < 400 && tufts.length < 40; i++) {
			const a = rand() * Math.PI * 2;
			const r = 3 + rand() * 9;
			const x = Math.cos(a) * r;
			const z = Math.sin(a) * r;
			if (!clearOfBuildings(x, z, 0.6)) continue;
			tufts.push({ x, z, s: 0.9 + rand() * 0.8, rot: rand() * Math.PI });
		}
		return { trees, rocks, tufts };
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
			{/* Fountain */}
			<Model name="fountain" scale={2.2} position={[0, 0.02, 0]} />
			<pointLight
				position={[0, 2, 0]}
				color="#fbbf24"
				intensity={pal.lantern}
				distance={10}
				decay={2}
			/>
		</group>
	);
}

function Tree({ t }) {
	return (
		<Model
			name="tree"
			position={[t.x, 0, t.z]}
			rotation={[0, t.rot, 0]}
			scale={t.s * 1.5}
		/>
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

// Profile: a cosy cabin with a fenced yard
function CharacterHouse() {
	return <Model name="house" scale={2.5} rotation={[0, Math.PI / 2, 0]} />;
}

// Experience: a guild gate with banners, a trophy and a weapon rack
function QuestBoard() {
	return (
		<>
			<Model name="gate" scale={2.6} />
			<Model name="banner" scale={2} position={[-1.75, 0, 0.3]} />
			<Model name="banner" scale={2} position={[1.75, 0, 0.3]} />
			<Model name="trophy" scale={1.6} position={[0, 2.6, 0]} />
			<Model name="weaponRack" scale={1.6} position={[1.3, 0, 1.2]} />
		</>
	);
}

// Projects: a two-storey workshop
function ProjectHall() {
	return <Model name="workshop" scale={3.3} />;
}

// Contact: a little shop with an awning, a mailbox and a flag
function PostOffice({ pal }) {
	return (
		<>
			<Model name="shop" scale={2.9} />
			<group position={[1.15, 0, 1.75]}>
				<mesh position={[0, 0.5, 0]} castShadow>
					<cylinderGeometry args={[0.07, 0.07, 1, 6]} />
					<meshStandardMaterial color={pal.trunk} />
				</mesh>
				<mesh position={[0, 1.15, 0]} castShadow>
					<boxGeometry args={[0.5, 0.45, 0.7]} />
					<meshStandardMaterial color={pal.mail} flatShading />
				</mesh>
			</group>
			<Model name="flag" scale={1.6} position={[-1.3, 0, 1.6]} />
		</>
	);
}

// The Dungeon Tower: dark stone, a glowing door and a beacon on top
function DungeonTower({ pal }) {
	const orb = useRef();
	useFrame(({ clock }) => {
		const t = clock.elapsedTime;
		orb.current.position.y = 7.3 + Math.sin(t * 1.5) * 0.15;
		orb.current.rotation.y = t * 0.8;
	});
	const stone = "#4b4f63";
	const glow = "#a855f7";
	return (
		<>
			<mesh position={[0, 0.4, 0]} castShadow receiveShadow>
				<cylinderGeometry args={[1.9, 2.1, 0.8, 8]} />
				<meshStandardMaterial color="#3a3d4e" flatShading />
			</mesh>
			<mesh position={[0, 3.2, 0]} castShadow receiveShadow>
				<cylinderGeometry args={[1.25, 1.55, 5, 8]} />
				<meshStandardMaterial color={stone} flatShading />
			</mesh>
			{Array.from({ length: 8 }, (_, i) => {
				const a = (i / 8) * Math.PI * 2;
				return (
					<mesh
						key={i}
						position={[Math.cos(a) * 1.3, 5.95, Math.sin(a) * 1.3]}
						rotation={[0, -a, 0]}
						castShadow
					>
						<boxGeometry args={[0.45, 0.5, 0.35]} />
						<meshStandardMaterial color={stone} flatShading />
					</mesh>
				);
			})}
			<mesh position={[0, 6.6, 0]} castShadow>
				<coneGeometry args={[1.05, 1.6, 8]} />
				<meshStandardMaterial color="#312e81" flatShading />
			</mesh>
			<mesh ref={orb} position={[0, 7.3, 0]}>
				<octahedronGeometry args={[0.32]} />
				<meshStandardMaterial color={glow} emissive={glow} emissiveIntensity={2.5} />
			</mesh>
			{/* Door and windows face the camera */}
			<mesh position={[0, 1.2, 1.52]}>
				<boxGeometry args={[0.9, 1.6, 0.08]} />
				<meshStandardMaterial color={glow} emissive={glow} emissiveIntensity={1.6} />
			</mesh>
			{[2.9, 4.3].map((y) => (
				<mesh key={y} position={[0, y, 1.38]}>
					<boxGeometry args={[0.3, 0.55, 0.06]} />
					<meshStandardMaterial color={pal.window} emissive="#c084fc" emissiveIntensity={1.2} />
				</mesh>
			))}
			<pointLight position={[0, 1.4, 2.4]} color={glow} intensity={6} distance={6} decay={2} />
		</>
	);
}

const BUILDINGS = {
	profile: { Body: CharacterHouse, labelY: 3.2 },
	quests: { Body: QuestBoard, labelY: 4.1 },
	projects: { Body: ProjectHall, labelY: 6 },
	mailbox: { Body: PostOffice, labelY: 3.3 },
	dungeon: { Body: DungeonTower, labelY: 8.4 },
};

function Building({ zone, pal, dark, isNear, onSelect }) {
	const { Body, labelY } = BUILDINGS[zone.id];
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
				<Body pal={pal} />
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
	const movingRef = useRef(false);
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
		movingRef.current = moving;

		// Which building, if any, is close enough to enter
		let nearest = null;
		let best = Infinity;
		for (const zone of ENTERABLE) {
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
					<Character moving={movingRef} />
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

// ── World ───────────────────────────────────────────────────────────────────

// Start beside the lantern, clear of the building labels
const START = [-1.6, 0, 0.4];

export default function World({
	dark,
	paused,
	nearZone,
	apiRef,
	onNear,
	onEnter,
	onClock,
	onWeather,
	start,
}) {
	const pal = palette(false);
	const env = useRef(null);
	if (!env.current) env.current = createEnv();
	const clock = useThree((s) => s.clock);
	const posRef = useRef(new THREE.Vector3(...(start || START)));
	const targetRef = useRef(null);
	const pendingRef = useRef(null);
	const { trees, rocks, tufts } = useScenery();

	const colliders = useMemo(
		() => [
			...ENTERABLE.map((z) => ({ x: z.position[0], z: z.position[2], r: z.radius })),
			...trees.map((t) => ({ x: t.x, z: t.z, r: 0.4 * t.s })),
			...rocks.map((r) => ({ x: r.x, z: r.z, r: r.s * 0.9 })),
			// Fountain
			{ x: 0, z: 0, r: 1.3 },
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
		const [ax, , az] = approachPoint(ENTERABLE.find((z) => z.id === id));
		pendingRef.current = id;
		walkTo(ax, az);
	};

	// Lets the HUD's quick-travel buttons move the player
	useEffect(() => {
		apiRef.current = {
			travelTo(id) {
				const [ax, , az] = approachPoint(ENTERABLE.find((z) => z.id === id));
				posRef.current.set(ax, 0, az);
				targetRef.current = null;
				pendingRef.current = null;
			},
			skipTime() {
				const e = env.current;
				e.hour = e.night > 0.5 ? 7 : 19.5;
			},
			cycleWeather() {
				nextWeather(env.current, clock.elapsedTime);
			},
		};
	}, [apiRef, clock]);

	return (
		<>
			<Environment env={env} focusRef={posRef} onClock={onClock} onWeather={onWeather} />

			<Island pal={pal} onGround={handleGround} />
			<Plaza pal={pal} />
			{trees.map((t, i) => (
				<Tree key={i} t={t} />
			))}
			{tufts.map((t, i) => (
				<Model
					key={i}
					name="grass"
					position={[t.x, 0, t.z]}
					rotation={[0, t.rot, 0]}
					scale={t.s}
				/>
			))}
			{rocks.map((r, i) => (
				<Rock key={i} r={r} pal={pal} />
			))}
			{ENTERABLE.map((zone) => (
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
			<CameraRig posRef={posRef} />
		</>
	);
}
