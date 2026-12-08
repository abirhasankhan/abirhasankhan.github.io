// The open world for the /play page: the village with its four portfolio
// buildings, the player character and the isometric camera that follows
// it. The land is in Terrain.jsx, the volcano in Volcano.jsx and the sky,
// day/night cycle and weather in Environment.jsx.
import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import * as THREE from "three";
import { ZONES, INTERACT_RANGE, approachPoint } from "./zones";
import { palette } from "./palette";
import { Character, Model } from "./models";
import Terrain from "./Terrain";
import Volcano from "./Volcano";
import Environment from "./Environment";
import { createEnv, nextWeather } from "./env";
import {
	LANDMARKS,
	REGIONS,
	VOLCANO,
	getScenery,
	groundY,
	heightAt,
	isWalkable,
	regionAt,
} from "./worldmap";

const CAMERA_OFFSET = new THREE.Vector3(16, 16, 16);
const SPEED = 5.5;
const SPRINT = 1.8;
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
const BUILDING_SPOTS = ZONES.map((z) => ({
	x: z.position[0],
	z: z.position[2],
	r: z.radius,
}));

function lerpAngle(from, to, t) {
	let diff = to - from;
	while (diff > Math.PI) diff -= Math.PI * 2;
	while (diff < -Math.PI) diff += Math.PI * 2;
	return from + diff * t;
}

function isTyping(e) {
	return ["INPUT", "TEXTAREA", "SELECT"].includes(e.target?.tagName);
}

// ── Village ─────────────────────────────────────────────────────────────────

// A warm light that switches on as night falls
function NightLight({ env, intensity, ...props }) {
	const ref = useRef();
	useFrame(() => {
		ref.current.intensity = intensity * env.current.night;
	});
	return <pointLight ref={ref} color="#fbbf24" decay={2} {...props} />;
}

function Plaza({ pal, env }) {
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
			<NightLight env={env} position={[0, 2, 0]} intensity={16} distance={11} />
		</group>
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

const BUILDINGS = {
	profile: { Body: CharacterHouse, labelY: 3.2 },
	quests: { Body: QuestBoard, labelY: 4.1 },
	projects: { Body: ProjectHall, labelY: 6 },
	mailbox: { Body: PostOffice, labelY: 3.3 },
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

// Move if the ground there is walkable; otherwise slide along one axis
function tryMove(pos, dx, dz) {
	if (isWalkable(pos.x + dx, pos.z + dz)) {
		pos.x += dx;
		pos.z += dz;
		return true;
	}
	if (isWalkable(pos.x + dx, pos.z)) {
		pos.x += dx;
		return true;
	}
	if (isWalkable(pos.x, pos.z + dz)) {
		pos.z += dz;
		return true;
	}
	return false;
}

function Player({
	pal,
	env,
	paused,
	posRef,
	targetRef,
	pendingRef,
	colliders,
	onNear,
	onEnter,
	onRegion,
}) {
	const group = useRef();
	const movingRef = useRef(false);
	const marker = useRef();
	const held = useRef(new Set());
	const sprint = useRef(false);
	const nearRef = useRef(null);
	const lastDist = useRef(Infinity);
	const stuckFor = useRef(0);
	const regionTimer = useRef(0);

	// Keyboard movement (ignored while typing in a form); Shift to run
	useEffect(() => {
		const down = (e) => {
			if (isTyping(e)) return;
			if (e.key === "Shift") sprint.current = true;
			const dir = MOVE_KEYS[e.key.toLowerCase()];
			if (!dir) return;
			held.current.add(dir);
			if (e.key.startsWith("Arrow")) e.preventDefault();
		};
		const up = (e) => {
			if (e.key === "Shift") sprint.current = false;
			const dir = MOVE_KEYS[e.key.toLowerCase()];
			if (dir) held.current.delete(dir);
		};
		const clear = () => {
			held.current.clear();
			sprint.current = false;
		};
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

		let far = false;
		if (tmpMove.lengthSq() > 0) {
			// Keyboard overrides click-to-move
			tmpMove.normalize();
			targetRef.current = null;
			pendingRef.current = null;
		} else if (!paused && targetRef.current) {
			tmpToTarget.copy(targetRef.current).sub(pos).setY(0);
			const dist = tmpToTarget.length();
			far = dist > 12;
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
			// Long click-to-move trips run automatically
			const speed = SPEED * (sprint.current || far ? SPRINT : 1);
			tryMove(pos, tmpMove.x * speed * dt, tmpMove.z * speed * dt);
			// Slide around buildings, trees and rocks
			for (const c of colliders) {
				const dx = pos.x - c.x;
				if (dx > 3 || dx < -3) continue;
				const dz = pos.z - c.z;
				const min = c.r + PLAYER_RADIUS;
				const d = Math.hypot(dx, dz);
				if (d < min && d > 0.0001) {
					const nx = c.x + (dx / d) * min;
					const nz = c.z + (dz / d) * min;
					if (isWalkable(nx, nz)) {
						pos.x = nx;
						pos.z = nz;
					}
				}
			}
			group.current.rotation.y = lerpAngle(
				group.current.rotation.y,
				Math.atan2(tmpMove.x, tmpMove.z),
				1 - Math.exp(-dt * 12),
			);
		}

		// Follow the ground, bridges included
		pos.y = THREE.MathUtils.lerp(pos.y, groundY(pos.x, pos.z), 1 - Math.exp(-dt * 18));
		group.current.position.copy(pos);
		movingRef.current = moving;

		// Which region the player is in
		regionTimer.current -= dt;
		if (regionTimer.current <= 0) {
			regionTimer.current = 0.25;
			const region = regionAt(pos.x, pos.z);
			if (region !== env.current.region) {
				env.current.region = region;
				onRegion(region);
			}
		}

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
			marker.current.position.set(target.x, groundY(target.x, target.z) + 0.05, target.z);
			marker.current.scale.setScalar(
				1 + 0.15 * Math.sin(state.clock.elapsedTime * 6),
			);
		}
	});

	return (
		<>
			<group ref={group}>
				<Character moving={movingRef} />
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

// ── Camera and labels ───────────────────────────────────────────────────────

function CameraRig({ posRef, env }) {
	const { camera, size } = useThree();
	const focus = useRef(posRef.current.clone());

	// Zoom to fit the screen: closer on desktop, wider on phones
	useEffect(() => {
		camera.zoom = THREE.MathUtils.clamp(Math.min(size.width, size.height) / 16, 22, 54);
		camera.far = 400;
		camera.updateProjectionMatrix();
	}, [camera, size]);

	useFrame((_, delta) => {
		const k = 1 - Math.exp(-Math.min(delta, 0.05) * 4);
		focus.current.lerp(posRef.current, k);
		camera.position.copy(focus.current).add(CAMERA_OFFSET);
		// The ground shakes near an erupting volcano
		const p = posRef.current;
		const near = Math.max(0, 1 - Math.hypot(p.x - VOLCANO.x, p.z - VOLCANO.z) / 32);
		const shake = env.current.eruption * near * 0.35;
		if (shake > 0.001) {
			camera.position.x += (Math.random() - 0.5) * shake;
			camera.position.y += (Math.random() - 0.5) * shake;
		}
		camera.lookAt(focus.current);
	});
	return null;
}

// Floating region names, so there is always somewhere to head for
function LandmarkLabels({ dark }) {
	const labels = useMemo(
		() =>
			LANDMARKS.filter((l) => l.id !== "village").map((l) => {
				const [x, z] = l.label;
				const y = Math.max(heightAt(x, z), heightAt(x + 2.6, z), 0) + 2.2;
				return { ...l, x, y, z };
			}),
		[],
	);
	return labels.map((l) => (
		<Html
			key={l.id}
			position={[l.x, l.y, l.z]}
			center
			zIndexRange={[9, 0]}
			style={{ pointerEvents: "none" }}
		>
			<div
				className={`whitespace-nowrap px-2 py-0.5 rounded-full font-mono text-[11px] font-bold border shadow ${
					dark
						? "bg-gray-900/70 border-cyan-400/60 text-cyan-200"
						: "bg-white/80 border-purple-300 text-purple-700"
				}`}
			>
				{REGIONS[l.id].emoji} {REGIONS[l.id].name.toUpperCase()}
			</div>
		</Html>
	));
}

// ── World ───────────────────────────────────────────────────────────────────

// Start beside the fountain, clear of the building labels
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
	onRegion,
}) {
	const pal = palette(false);
	const posRef = useRef(new THREE.Vector3(...START));
	const targetRef = useRef(null);
	const pendingRef = useRef(null);
	const env = useRef(null);
	if (!env.current) env.current = createEnv();
	const clock = useThree((s) => s.clock);

	const colliders = useMemo(() => {
		const { trees, rocks } = getScenery(BUILDING_SPOTS);
		return [
			...BUILDING_SPOTS,
			...trees.map((t) => ({ x: t.x, z: t.z, r: 0.35 * t.s })),
			...rocks.map((r) => ({ x: r.x, z: r.z, r: r.s * 0.9 })),
			// Fountain
			{ x: 0, z: 0, r: 1.3 },
		];
	}, []);

	const walkTo = (x, z) => {
		targetRef.current = new THREE.Vector3(x, 0, z);
		pendingRef.current = null;
	};

	const handleGround = (e) => {
		if (paused) return;
		e.stopPropagation();
		walkTo(e.point.x, e.point.z);
	};

	const selectZone = (id) => {
		if (paused) return;
		if (id === nearZone) {
			onEnter(id);
			return;
		}
		const [ax, , az] = approachPoint(ZONES.find((z) => z.id === id));
		walkTo(ax, az);
		pendingRef.current = id;
	};

	// Lets the HUD move the player, change the time and the weather
	useEffect(() => {
		const teleport = (x, z) => {
			posRef.current.set(x, groundY(x, z), z);
			targetRef.current = null;
			pendingRef.current = null;
		};
		apiRef.current = {
			travelTo(id) {
				const [ax, , az] = approachPoint(ZONES.find((z) => z.id === id));
				teleport(ax, az);
			},
			teleport,
			walkTo(x, z) {
				targetRef.current = new THREE.Vector3(x, 0, z);
				pendingRef.current = null;
			},
			getPos: () => posRef.current,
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
			<Terrain pal={pal} buildings={BUILDING_SPOTS} onGround={handleGround} />
			<Volcano env={env} />
			<Plaza pal={pal} env={env} />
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
			<LandmarkLabels dark={dark} />

			<Player
				pal={pal}
				env={env}
				paused={paused}
				posRef={posRef}
				targetRef={targetRef}
				pendingRef={pendingRef}
				colliders={colliders}
				onNear={onNear}
				onEnter={onEnter}
				onRegion={onRegion}
			/>
			<CameraRig posRef={posRef} env={env} />
		</>
	);
}
