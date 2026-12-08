// The dungeon behind the Dungeon Tower: the rooms, the Keeper, the
// creatures and the rules of the fight. The game state lives in `save`
// (see state.js) and is updated every frame here; the HUD gets a short
// summary through onHud.
import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import * as THREE from "three";
import { Character, Model } from "../models";
import { CAMERA_OFFSET, MOVE_KEYS, SCREEN_RIGHT, SCREEN_UP, isTyping, lerpAngle } from "../utils";
import {
	BOUNDS,
	CELL,
	CHECKPOINTS,
	GATES,
	KEEPER,
	PORTAL,
	ROOMS,
	isFloor,
	isWalkable,
	roomAt,
} from "./layout";
import { DIALOGUE, OBJECTIVES, STAGE } from "./quest";
import { PLAYER_MAX_HP } from "./state";
import { Dragon, Ghost, Golem, Imp, Slime } from "./Creatures";

const CREATURES = { ghost: Ghost, slime: Slime, imp: Imp, golem: Golem, dragon: Dragon };

const SPEED = 5.2;
const ATTACK_COOLDOWN = 0.42;
const ATTACK_RANGE = 1.7;
// The fire covers a widening strip in front of the dragon, from just in front
// of his chest to BREATH_END, BREATH_WIDTH wide at the start
const BREATH_START = 1.5;
const BREATH_END = 13;
const BREATH_WIDTH = 1;
const BREATH_SPREAD = 0.2;

const tmp = new THREE.Vector3();

// Decorations, and the ones you bump into
const COLUMNS = [
	[-4.5, -4.5],
	[4.5, -4.5],
	[4.5, 4.5],
];
const TOMBS = [
	[-5, -19],
	[-1.5, -19.5],
	[5.5, -19],
	[-6, -25],
	[6, -27.5],
	[-3, -28],
	[3.5, -21.5],
];
const CRYSTALS = [
	[-36, -16, 1.3, "#22d3ee"],
	[-22, -32, 1.1, "#a78bfa"],
	[-36, -32.5, 1.4, "#22d3ee"],
	[-28, -16, 0.9, "#a78bfa"],
	[-21.5, -16.5, 1, "#67e8f9"],
	[-29, -21, 0.8, "#67e8f9"],
];
const LAVA = [
	[-41, -52, 2.2],
	[-20, -53, 1.8],
	[-42, -66, 2],
	[-20, -66, 2.4],
];
const TREASURE = [-31, -68];
const COLLIDERS = [
	...COLUMNS.map(([x, z]) => ({ x, z, r: 0.5 })),
	...TOMBS.map(([x, z]) => ({ x, z, r: 0.55 })),
	...CRYSTALS.map(([x, z, s]) => ({ x, z, r: 0.6 * s })),
	...LAVA.map(([x, z, r]) => ({ x, z, r: r * 0.85 })),
	{ x: KEEPER[0], z: KEEPER[2], r: 0.5 },
	{ x: -4.6, z: 4.6, r: 0.5 },
];

const TORCHES = [
	[-5.4, -5.4, "#fb923c"],
	[5.4, -5.4, "#fb923c"],
	[-7.4, -16.6, "#4ade80"],
	[7.4, -16.6, "#4ade80"],
	[-37.4, -14.6, "#22d3ee"],
	[-45.4, -48.6, "#f97316"],
	[-16.6, -48.6, "#f97316"],
];

function blocked(save, x, z, radius) {
	if (!isWalkable(x, z, save.gates, radius)) return true;
	for (const c of COLLIDERS) {
		if (Math.hypot(x - c.x, z - c.z) < c.r + radius * 0.8) return true;
	}
	return false;
}

// Move if there is room; otherwise slide along one axis
function step(save, pos, dx, dz, radius) {
	if (!blocked(save, pos.x + dx, pos.z + dz, radius)) {
		pos.x += dx;
		pos.z += dz;
	} else if (!blocked(save, pos.x + dx, pos.z, radius)) {
		pos.x += dx;
	} else if (!blocked(save, pos.x, pos.z + dz, radius)) {
		pos.z += dz;
	}
}

// ── Rooms ───────────────────────────────────────────────────────────────────

const FLOOR_COLORS = {
	hall: "#4a4560",
	crypt: "#34443d",
	cavern: "#2f3d55",
	lair: "#4a2f2c",
	corridor: "#3b3849",
};

function useTiles() {
	return useMemo(() => {
		const floors = [];
		const walls = [];
		const floorAt = (x, z) => isFloor(x, z);
		for (let x = BOUNDS.x0 + CELL / 2; x < BOUNDS.x1; x += CELL) {
			for (let z = BOUNDS.z0 + CELL / 2; z < BOUNDS.z1; z += CELL) {
				if (floorAt(x, z)) {
					floors.push({ x, z, room: roomAt(x, z) || "corridor" });
					continue;
				}
				let touches = false;
				for (let i = -1; i <= 1 && !touches; i++)
					for (let j = -1; j <= 1; j++)
						if (floorAt(x + i * CELL, z + j * CELL)) touches = true;
				if (!touches) continue;
				// Walls on the far side (top of the screen) stand tall; near
				// walls stay low so they never hide the player
				const far = floorAt(x + CELL, z) || floorAt(x, z + CELL);
				walls.push({ x, z, h: far ? 3 : 0.6 });
			}
		}
		return { floors, walls };
	}, []);
}

function Tiles() {
	const { floors, walls } = useTiles();
	const floorRef = useRef();
	const wallRef = useRef();
	useEffect(() => {
		const m = new THREE.Matrix4();
		const c = new THREE.Color();
		floors.forEach((f, i) => {
			m.makeTranslation(f.x, -0.15, f.z);
			floorRef.current.setMatrixAt(i, m);
			c.set(FLOOR_COLORS[f.room]).offsetHSL(0, 0, ((i * 7919) % 5) * 0.012 - 0.024);
			floorRef.current.setColorAt(i, c);
		});
		floorRef.current.instanceMatrix.needsUpdate = true;
		floorRef.current.instanceColor.needsUpdate = true;
		floorRef.current.computeBoundingSphere();
		walls.forEach((w, i) => {
			m.makeScale(1, w.h, 1).setPosition(w.x, w.h / 2, w.z);
			wallRef.current.setMatrixAt(i, m);
		});
		wallRef.current.instanceMatrix.needsUpdate = true;
		wallRef.current.computeBoundingSphere();
	}, [floors, walls]);

	return (
		<>
			<instancedMesh ref={floorRef} args={[null, null, floors.length]} receiveShadow>
				<boxGeometry args={[CELL - 0.06, 0.3, CELL - 0.06]} />
				<meshStandardMaterial roughness={0.9} />
			</instancedMesh>
			<instancedMesh ref={wallRef} args={[null, null, walls.length]} castShadow receiveShadow>
				<boxGeometry args={[CELL, 1, CELL]} />
				<meshStandardMaterial color="#2a2738" roughness={0.95} flatShading />
			</instancedMesh>
		</>
	);
}

function Gate({ id, save }) {
	const ref = useRef();
	const [x0, z0, x1, z1] = GATES[id].rect;
	const alongX = x1 - x0 > z1 - z0;
	const length = alongX ? x1 - x0 : z1 - z0;
	const bars = Math.round(length / 0.5);
	useFrame((_, delta) => {
		const target = save.gates[id] ? -3.2 : 0;
		ref.current.position.y = THREE.MathUtils.lerp(ref.current.position.y, target, 1 - Math.exp(-delta * 2));
		ref.current.visible = ref.current.position.y > -3.1;
	});
	return (
		<group ref={ref} position={[(x0 + x1) / 2, 0, (z0 + z1) / 2]}>
			<group rotation={[0, alongX ? 0 : Math.PI / 2, 0]}>
				{Array.from({ length: bars }, (_, i) => (
					<mesh key={i} position={[-length / 2 + (i + 0.5) * (length / bars), 1.3, 0]} castShadow>
						<cylinderGeometry args={[0.07, 0.07, 2.6, 6]} />
						<meshStandardMaterial color="#1f2937" metalness={0.6} roughness={0.4} />
					</mesh>
				))}
				{[0.5, 2.4].map((y) => (
					<mesh key={y} position={[0, y, 0]} castShadow>
						<boxGeometry args={[length, 0.16, 0.16]} />
						<meshStandardMaterial color="#111827" metalness={0.6} />
					</mesh>
				))}
				<mesh position={[0, 1.45, 0.1]}>
					<octahedronGeometry args={[0.22]} />
					<meshStandardMaterial color="#c084fc" emissive="#a855f7" emissiveIntensity={2} />
				</mesh>
			</group>
		</group>
	);
}

function Torch({ x, z, color }) {
	const light = useRef();
	const flame = useRef();
	const seed = x * 3.1 + z;
	useFrame(({ clock }) => {
		const t = clock.elapsedTime * 9 + seed;
		const f = 0.85 + Math.sin(t) * 0.08 + Math.sin(t * 2.3) * 0.07;
		light.current.intensity = 9 * f;
		flame.current.scale.set(1, f * 1.2, 1);
	});
	return (
		<group position={[x, 0, z]}>
			<mesh position={[0, 1.1, 0]} castShadow>
				<cylinderGeometry args={[0.07, 0.1, 2.2, 6]} />
				<meshStandardMaterial color="#3f2a1d" />
			</mesh>
			<mesh ref={flame} position={[0, 2.35, 0]}>
				<coneGeometry args={[0.18, 0.5, 8]} />
				<meshStandardMaterial color={color} emissive={color} emissiveIntensity={3} />
			</mesh>
			<pointLight ref={light} position={[0, 2.6, 0]} color={color} distance={12} decay={1.8} />
		</group>
	);
}

function Decor() {
	return (
		<>
			{COLUMNS.map(([x, z], i) => (
				<Model key={i} name="column" scale={2.2} position={[x, 0, z]} />
			))}
			<Model name="statue" scale={2} position={[-4.6, 0, 4.6]} rotation={[0, Math.PI * 0.75, 0]} />
			<Model name="banner" scale={2.2} position={[-1.5, 0, -5.6]} />
			<Model name="banner" scale={2.2} position={[-5.6, 0, 1.5]} rotation={[0, Math.PI / 2, 0]} />
			{TOMBS.map(([x, z], i) => (
				<group key={i} position={[x, 0, z]} rotation={[0, (i % 3) * 0.25 - 0.25, 0]}>
					<mesh position={[0, 0.55, 0]} castShadow>
						<boxGeometry args={[0.8, 1.1, 0.3]} />
						<meshStandardMaterial color="#6b7280" flatShading />
					</mesh>
					<mesh position={[0, 1.1, 0]} castShadow>
						<cylinderGeometry args={[0.4, 0.4, 0.3, 12, 1, false, 0, Math.PI]} />
						<meshStandardMaterial color="#6b7280" flatShading />
					</mesh>
				</group>
			))}
			<Model name="columnBroken" scale={2.2} position={[7, 0, -29]} />
			<Model name="columnBroken" scale={2.2} position={[-7, 0, -17]} />
			<pointLight position={[0, 4, -23]} color="#4ade80" intensity={18} distance={18} decay={1.6} />
			{CRYSTALS.map(([x, z, s, color], i) => (
				<group key={i} position={[x, 0, z]} scale={s}>
					{[
						[0, 1.1, 0, 0],
						[0.45, 0.7, 0.2, 0.5],
						[-0.4, 0.6, -0.1, -0.5],
					].map(([cx, h, cz, tilt], j) => (
						<mesh key={j} position={[cx, h, cz]} rotation={[0, 0, tilt]} scale={[0.4, h * 1.4, 0.4]} castShadow>
							<octahedronGeometry args={[1, 0]} />
							<meshStandardMaterial
								color={color}
								emissive={color}
								emissiveIntensity={0.9}
								transparent
								opacity={0.9}
								flatShading
							/>
						</mesh>
					))}
				</group>
			))}
			<pointLight position={[-29, 4, -24]} color="#38bdf8" intensity={20} distance={22} decay={1.5} />
			<Model name="bricks" scale={2} position={[-24, 0, -30]} />
			<Model name="bricks" scale={1.6} position={[-35, 0, -24]} rotation={[0, 1, 0]} />
			{LAVA.map(([x, z, r], i) => (
				<mesh key={i} position={[x, 0.03, z]} rotation={[-Math.PI / 2, 0, 0]}>
					<circleGeometry args={[r, 16]} />
					<meshStandardMaterial color="#ff5a1f" emissive="#ff3d00" emissiveIntensity={1.6} />
				</mesh>
			))}
			<pointLight position={[-31, 5, -58]} color="#f97316" intensity={30} distance={30} decay={1.4} />
			<group position={[TREASURE[0], 0, TREASURE[1]]}>
				<mesh position={[0, 0.3, 0]} castShadow>
					<coneGeometry args={[1.8, 0.8, 12]} />
					<meshStandardMaterial color="#facc15" metalness={0.7} roughness={0.3} emissive="#a16207" emissiveIntensity={0.4} />
				</mesh>
				<Model name="trophy" scale={1.4} position={[0.3, 0.5, 0.2]} />
			</group>
			{TORCHES.map(([x, z, color], i) => (
				<Torch key={i} x={x} z={z} color={color} />
			))}
			{Object.entries(ROOMS).map(([id, room]) => {
				const [x0, z0] = room.rect;
				return (
					<Html key={id} position={[x0 + 1.5, 3.6, z0 + 1]} zIndexRange={[9, 0]} style={{ pointerEvents: "none" }}>
						<div className="whitespace-nowrap font-mono text-[10px] font-bold text-purple-200/80 tracking-widest">
							{room.name.toUpperCase()}
						</div>
					</Html>
				);
			})}
		</>
	);
}

// ── Characters you don't fight ─────────────────────────────────────────────

function Keeper({ save }) {
	const ref = useRef();
	const mark = useRef();
	useFrame(({ clock }) => {
		const t = clock.elapsedTime;
		ref.current.position.y = 0.15 + Math.sin(t * 1.6) * 0.1;
		const hasNews = save.stage === STAGE.MEET || save.stage === STAGE.RETURN;
		mark.current.visible = hasNews;
		mark.current.position.y = 3.1 + Math.sin(t * 3) * 0.12;
	});
	return (
		<group position={KEEPER} rotation={[0, Math.PI / 4, 0]}>
			<group ref={ref}>
				<mesh position={[0, 0.9, 0]} castShadow>
					<coneGeometry args={[0.65, 1.8, 10]} />
					<meshStandardMaterial color="#4c1d95" emissive="#2e1065" emissiveIntensity={0.5} flatShading />
				</mesh>
				<mesh position={[0, 1.95, 0]} castShadow>
					<sphereGeometry args={[0.3, 12, 10]} />
					<meshStandardMaterial color="#e9d5ff" emissive="#c4b5fd" emissiveIntensity={0.6} />
				</mesh>
				<mesh position={[0, 2.2, -0.05]} castShadow>
					<coneGeometry args={[0.42, 0.8, 10]} />
					<meshStandardMaterial color="#5b21b6" flatShading />
				</mesh>
				<mesh position={[0.6, 1.2, 0.2]} castShadow>
					<cylinderGeometry args={[0.04, 0.05, 2.4, 6]} />
					<meshStandardMaterial color="#78350f" />
				</mesh>
				<mesh position={[0.6, 2.5, 0.2]}>
					<octahedronGeometry args={[0.16]} />
					<meshStandardMaterial color="#67e8f9" emissive="#22d3ee" emissiveIntensity={2.5} />
				</mesh>
				<pointLight position={[0.6, 2.6, 0.4]} color="#67e8f9" intensity={4} distance={6} decay={2} />
			</group>
			<mesh ref={mark} position={[0, 3.1, 0]}>
				<octahedronGeometry args={[0.2]} />
				<meshStandardMaterial color="#facc15" emissive="#facc15" emissiveIntensity={2} />
			</mesh>
			<Html position={[0, 3.6, 0]} center zIndexRange={[10, 0]} style={{ pointerEvents: "none" }}>
				<div className="whitespace-nowrap px-2 py-0.5 rounded font-mono text-[11px] font-bold border bg-gray-900/80 border-purple-400 text-purple-200">
					🧙 THE KEEPER
				</div>
			</Html>
		</group>
	);
}

function Portal() {
	const ring = useRef();
	const disc = useRef();
	useFrame(({ clock }) => {
		const t = clock.elapsedTime;
		ring.current.rotation.z = t * 0.8;
		disc.current.material.emissiveIntensity = 1.4 + Math.sin(t * 3) * 0.4;
	});
	return (
		<group position={PORTAL} rotation={[0, Math.PI / 4, 0]}>
			<group position={[0, 1.4, 0]}>
				<mesh ref={ring}>
					<torusGeometry args={[1.1, 0.14, 8, 24]} />
					<meshStandardMaterial color="#a855f7" emissive="#9333ea" emissiveIntensity={1.5} flatShading />
				</mesh>
				<mesh ref={disc}>
					<circleGeometry args={[1, 24]} />
					<meshStandardMaterial color="#c084fc" emissive="#7c3aed" transparent opacity={0.7} side={THREE.DoubleSide} />
				</mesh>
			</group>
			<pointLight position={[0, 1.4, 0.8]} color="#a855f7" intensity={6} distance={7} decay={2} />
			<Html position={[0, 3, 0]} center zIndexRange={[10, 0]} style={{ pointerEvents: "none" }}>
				<div className="whitespace-nowrap px-2 py-0.5 rounded font-mono text-[11px] font-bold border bg-gray-900/80 border-purple-400 text-purple-200">
					🌀 PORTAL HOME
				</div>
			</Html>
		</group>
	);
}

function Pickups({ save }) {
	const group = useRef();
	useFrame(({ clock }) => {
		const t = clock.elapsedTime;
		group.current.children.forEach((child, i) => {
			const p = save.pickups[i];
			if (!p) return;
			child.visible = !p.taken;
			child.position.set(p.x, 0.8 + Math.sin(t * 3 + i) * 0.15, p.z);
			child.rotation.y = t * 2;
		});
	});
	return (
		<group ref={group}>
			{save.pickups.map((p) => (
				<group key={p.id}>
					{p.kind === "heart" && (
						<mesh scale={0.35}>
							<octahedronGeometry args={[1, 0]} />
							<meshStandardMaterial color="#f43f5e" emissive="#e11d48" emissiveIntensity={1.2} />
						</mesh>
					)}
					{p.kind === "key" && (
						<group scale={0.8}>
							<mesh position={[0, 0.35, 0]}>
								<torusGeometry args={[0.25, 0.08, 8, 16]} />
								<meshStandardMaterial color="#facc15" emissive="#ca8a04" emissiveIntensity={1.4} metalness={0.6} />
							</mesh>
							<mesh position={[0, -0.15, 0]}>
								<boxGeometry args={[0.1, 0.7, 0.1]} />
								<meshStandardMaterial color="#facc15" emissive="#ca8a04" emissiveIntensity={1.4} metalness={0.6} />
							</mesh>
							<pointLight color="#facc15" intensity={4} distance={4} />
						</group>
					)}
					{p.kind === "crystal" && (
						<group>
							<mesh scale={[0.5, 0.9, 0.5]}>
								<octahedronGeometry args={[1, 0]} />
								<meshStandardMaterial color="#67e8f9" emissive="#22d3ee" emissiveIntensity={2} flatShading />
							</mesh>
							<pointLight color="#22d3ee" intensity={8} distance={8} />
						</group>
					)}
				</group>
			))}
		</group>
	);
}

// ── Player ──────────────────────────────────────────────────────────────────

function Player({ save, moving, attack, dead }) {
	const group = useRef();
	const slash = useRef();
	useFrame(() => {
		const p = save.player;
		group.current.position.copy(p.pos);
		group.current.rotation.y = p.facing;
		// Blink while briefly invulnerable after a hit
		group.current.visible = p.deadT > 0 || p.invuln <= 0 || Math.floor(p.invuln * 20) % 2 === 0;
		const s = slash.current;
		s.visible = p.slashT > 0;
		if (s.visible) {
			s.material.opacity = p.slashT / 0.2;
			s.rotation.z = -1.2 + (1 - p.slashT / 0.2) * 1.6;
		}
	});
	return (
		<group ref={group}>
			<Character moving={moving} attack={attack} dead={dead} sword />
			<mesh ref={slash} position={[0, 1, 0.4]} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
				<ringGeometry args={[1, 1.6, 20, 1, 0, Math.PI * 0.9]} />
				<meshBasicMaterial color="#e0f2fe" transparent opacity={0.8} side={THREE.DoubleSide} />
			</mesh>
		</group>
	);
}

// ── World ───────────────────────────────────────────────────────────────────

export default function DungeonWorld({ save, paused, apiRef, onHud, onExit, onComplete }) {
	const { camera, size } = useThree();
	const held = useRef(new Set());
	const target = useRef(null);
	const moving = useRef(false);
	const attackCount = useRef(0);
	const dead = useRef(false);
	const attackCd = useRef(0);
	const wantAttack = useRef(false);
	const focus = useRef(save.player.pos.clone());
	const hudKey = useRef("");
	const pickupId = useRef(100);
	const moon = useRef();
	const moonTarget = useRef();
	// Lets the frame loop ask React to draw newly dropped pickups
	const [, setDrops] = useState(0);
	const forceRender = () => setDrops((n) => n + 1);

	const say = (key, after) => {
		save.dialog = { lines: DIALOGUE[key], index: 0, after };
	};
	const toast = (text) => {
		save.toast = { text, t: 2.2 };
	};
	const drop = (kind, x, z) => {
		save.pickups.push({ id: pickupId.current++, kind, x, z, taken: false });
		forceRender();
	};

	// What happens when a conversation ends
	const afterDialog = (after) => {
		if (after === "intro") {
			save.stage = STAGE.GHOSTS;
			save.gates.crypt = true;
			toast("The Crypt Gate opens");
		} else if (after === "victory") {
			save.stage = STAGE.DONE;
			save.complete = true;
			onComplete?.();
		}
	};

	const advanceDialog = () => {
		const d = save.dialog;
		if (!d) return;
		d.index += 1;
		if (d.index >= d.lines.length) {
			save.dialog = null;
			afterDialog(d.after);
		}
	};

	const near = (pos, [x, , z], r) => Math.hypot(pos.x - x, pos.z - z) < r;

	const interact = () => {
		if (save.dialog) return advanceDialog();
		const p = save.player.pos;
		if (near(p, KEEPER, 2.4)) {
			if (save.stage === STAGE.MEET) return say("intro", "intro");
			if (save.stage === STAGE.RETURN) return say("victory", "victory");
			if (save.stage === STAGE.DONE) return say("victory");
			// Otherwise a reminder of the current task
			save.dialog = {
				lines: [["The Keeper", `Your task: ${OBJECTIVES[save.stage].toLowerCase()}. Be brave, hero!`]],
				index: 0,
			};
			return;
		}
		if (near(p, PORTAL, 2)) onExit();
	};

	// Keys: move, Space to attack, E / Enter to talk or use the portal
	useEffect(() => {
		const down = (e) => {
			if (isTyping(e)) return;
			const dir = MOVE_KEYS[e.key.toLowerCase()];
			if (dir) {
				held.current.add(dir);
				if (e.key.startsWith("Arrow")) e.preventDefault();
				return;
			}
			if (e.key === " " || e.key.toLowerCase() === "j") {
				e.preventDefault();
				if (save.dialog) advanceDialog();
				else wantAttack.current = true;
			} else if (e.key.toLowerCase() === "e" || e.key === "Enter") {
				interact();
			}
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
	});

	useEffect(() => {
		apiRef.current = {
			attack: () => (wantAttack.current = true),
			interact,
			advanceDialog,
		};
	});

	// Zoom to fit the screen
	useEffect(() => {
		camera.zoom = THREE.MathUtils.clamp(Math.min(size.width, size.height) / 16, 26, 56);
		camera.updateProjectionMatrix();
	}, [camera, size]);

	useEffect(() => {
		moon.current.target = moonTarget.current;
	}, []);

	const hurtPlayer = (amount) => {
		const p = save.player;
		if (p.invuln > 0 || p.deadT > 0) return;
		p.hp = Math.max(0, p.hp - amount);
		p.invuln = 0.7;
		p.hurtT = 0.35;
		if (p.hp === 0) p.deadT = 2;
	};

	const killEnemy = (e) => {
		e.dead = true;
		e.deathT = 0;
		if (e.type === "ghost") {
			save.ghostsLeft -= 1;
			if (save.ghostsLeft > 0) toast(`Ghost banished! ${save.ghostsLeft} left`);
			else {
				save.stage = STAGE.KEY;
				save.gates.cavern = true;
				say("ghostsDone");
			}
		}
		if (e.type === "golem") {
			drop("key", e.pos.x, e.pos.z);
			toast("The golem crumbles... a key glints on the floor");
		} else if (e.type === "dragon") {
			drop("crystal", e.pos.x, e.pos.z);
			save.stage = STAGE.CRYSTAL;
			say("dragonDown");
		} else if (Math.random() < 0.4) {
			drop("heart", e.pos.x, e.pos.z);
		}
	};

	useFrame((state, delta) => {
		const dt = Math.min(delta, 0.05);
		const p = save.player;
		const frozen = paused || !!save.dialog;

		// ── Player ──
		p.invuln = Math.max(0, p.invuln - dt);
		p.hurtT = Math.max(0, (p.hurtT || 0) - dt);
		p.slashT = Math.max(0, (p.slashT || 0) - dt);
		attackCd.current -= dt;
		if (save.toast) {
			save.toast.t -= dt;
			if (save.toast.t <= 0) save.toast = null;
		}

		if (p.deadT > 0) {
			dead.current = true;
			moving.current = false;
			p.deadT -= dt;
			if (p.deadT <= 0) {
				// Back to the last checkpoint at full health
				const [cx, cz] = CHECKPOINTS[save.stage];
				p.pos.set(cx, 0, cz);
				p.hp = PLAYER_MAX_HP;
				p.invuln = 1.5;
				dead.current = false;
				target.current = null;
				save.enemies.forEach((e) => {
					if (!e.dead) {
						e.aggro = false;
						e.hp = e.maxHp;
						e.pos.copy(e.home);
						e.knock.set(0, 0, 0);
						e.cd = 0;
						e.state = "stalk";
						e.stateT = 3;
					}
				});
				say("defeated");
			}
		} else if (!frozen) {
			tmp.set(0, 0, 0);
			const keys = held.current;
			if (keys.has("up")) tmp.add(SCREEN_UP);
			if (keys.has("down")) tmp.sub(SCREEN_UP);
			if (keys.has("right")) tmp.add(SCREEN_RIGHT);
			if (keys.has("left")) tmp.sub(SCREEN_RIGHT);
			if (tmp.lengthSq() > 0) {
				tmp.normalize();
				target.current = null;
			} else if (target.current) {
				tmp.copy(target.current).sub(p.pos).setY(0);
				const d = tmp.length();
				if (d < 0.2) target.current = null;
				else tmp.divideScalar(d);
			}
			moving.current = tmp.lengthSq() > 0;
			if (moving.current) {
				const before = p.pos.clone();
				step(save, p.pos, tmp.x * SPEED * dt, tmp.z * SPEED * dt, 0.4);
				if (target.current && before.distanceTo(p.pos) < SPEED * dt * 0.2) target.current = null;
				p.facing = lerpAngle(p.facing, Math.atan2(tmp.x, tmp.z), 1 - Math.exp(-dt * 14));
			}

			// Sword swing: turn to the nearest enemy and hit everything in front
			if (wantAttack.current && attackCd.current <= 0) {
				attackCd.current = ATTACK_COOLDOWN;
				attackCount.current += 1;
				p.slashT = 0.2;
				let nearest = null;
				let best = 3.5;
				for (const e of save.enemies) {
					if (e.dead) continue;
					const d = e.pos.distanceTo(p.pos) - e.radius;
					if (d < best) {
						best = d;
						nearest = e;
					}
				}
				if (nearest) p.facing = Math.atan2(nearest.pos.x - p.pos.x, nearest.pos.z - p.pos.z);
				for (const e of save.enemies) {
					if (e.dead) continue;
					const dx = e.pos.x - p.pos.x;
					const dz = e.pos.z - p.pos.z;
					const d = Math.hypot(dx, dz);
					if (d - e.radius > ATTACK_RANGE) continue;
					const diff = Math.abs(lerpAngle(0, Math.atan2(dx, dz) - p.facing, 1));
					if (diff > 1.4 && d > e.radius + 0.5) continue;
					e.hp -= 1;
					e.hitFlash = 1;
					e.aggro = true;
					if (e.type !== "dragon" && e.type !== "golem") e.knock.set(dx, 0, dz).normalize().multiplyScalar(7);
					if (e.hp <= 0) killEnemy(e);
				}
			}
		}
		wantAttack.current = false;

		// ── Enemies ──
		const room = roomAt(p.pos.x, p.pos.z);
		for (const e of save.enemies) {
			if (e.gone) continue;
			e.hitFlash = Math.max(0, e.hitFlash - dt * 5);
			e.attackT = Math.max(0, e.attackT - dt);
			if (e.dead) {
				e.deathT += dt;
				if (e.deathT > 0.9) e.gone = true;
				continue;
			}
			if (frozen || p.deadT > 0) continue;
			e.cd -= dt;
			// Knockback
			if (e.knock.lengthSq() > 0.01) {
				step(save, e.pos, e.knock.x * dt, e.knock.z * dt, e.radius);
				e.knock.multiplyScalar(Math.exp(-dt * 10));
			}
			const dx = p.pos.x - e.pos.x;
			const dz = p.pos.z - e.pos.z;
			const d = Math.hypot(dx, dz);
			// Creatures guard their own room: they chase you there and in the
			// corridors next to it, and wander home when you leave
			const homeRoom = roomAt(e.home.x, e.home.z);
			const inReach = room === homeRoom || (room === null && d < e.sight);
			if (!e.aggro && d < e.sight && room === homeRoom) e.aggro = true;
			if (e.aggro && !inReach) e.aggro = false;
			if (!e.aggro) {
				const hx = e.home.x - e.pos.x;
				const hz = e.home.z - e.pos.z;
				const hd = Math.hypot(hx, hz);
				if (hd > 0.3) {
					step(save, e.pos, (hx / hd) * e.speed * 0.6 * dt, (hz / hd) * e.speed * 0.6 * dt, e.radius * 0.8);
					e.facing = lerpAngle(e.facing, Math.atan2(hx, hz), 1 - Math.exp(-dt * 6));
				}
				if (e.type === "dragon") e.state = "stalk";
				continue;
			}

			const face = Math.atan2(dx, dz);
			if (e.type === "dragon") {
				e.stateT -= dt;
				if (e.state === "stalk") {
					e.facing = lerpAngle(e.facing, face, 1 - Math.exp(-dt * 3));
					if (d > e.reach) step(save, e.pos, (dx / d) * e.speed * dt, (dz / d) * e.speed * dt, e.radius);
					else if (e.cd <= 0) {
						e.cd = e.cooldown;
						e.attackT = 0.3;
						hurtPlayer(e.damage);
					}
					if (e.stateT <= 0) {
						e.state = "windup";
						e.stateT = 0.9;
						toast("Ignarok roars! Get out of the way!");
					}
				} else if (e.state === "windup") {
					e.facing = lerpAngle(e.facing, face, 1 - Math.exp(-dt * 6));
					if (e.stateT <= 0) {
						e.state = "fire";
						e.stateT = 1.6;
						e.tick = 0;
					}
				} else if (e.state === "fire") {
					e.facing = lerpAngle(e.facing, face, 1 - Math.exp(-dt * 0.8));
					e.tick -= dt;
					// Inside the flames? Measure along and across the dragon's facing
					const fx = Math.sin(e.facing);
					const fz = Math.cos(e.facing);
					const along = dx * fx + dz * fz;
					const across = Math.abs(dx * fz - dz * fx);
					const burning =
						along > BREATH_START &&
						along < BREATH_END &&
						across < BREATH_WIDTH + along * BREATH_SPREAD;
					if (e.tick <= 0 && burning) {
						e.tick = 0.4;
						hurtPlayer(14);
					}
					if (e.stateT <= 0) {
						e.state = "stalk";
						e.stateT = 3.5 + Math.random() * 2;
					}
				}
				continue;
			}

			e.facing = lerpAngle(e.facing, face, 1 - Math.exp(-dt * 8));
			if (d > e.reach + e.radius * 0.5) {
				step(save, e.pos, (dx / d) * e.speed * dt, (dz / d) * e.speed * dt, e.radius * 0.8);
			} else if (e.cd <= 0) {
				e.cd = e.cooldown;
				e.attackT = 0.3;
				hurtPlayer(e.damage);
			}
		}
		// Keep creatures from stacking on top of each other
		for (let i = 0; i < save.enemies.length; i++) {
			const a = save.enemies[i];
			if (a.dead) continue;
			for (let j = i + 1; j < save.enemies.length; j++) {
				const b = save.enemies[j];
				if (b.dead) continue;
				const dx = b.pos.x - a.pos.x;
				const dz = b.pos.z - a.pos.z;
				const d = Math.hypot(dx, dz);
				const min = a.radius + b.radius;
				if (d < min && d > 0.001) {
					const push = (min - d) / 2;
					a.pos.x -= (dx / d) * push;
					a.pos.z -= (dz / d) * push;
					b.pos.x += (dx / d) * push;
					b.pos.z += (dz / d) * push;
				}
			}
		}

		// The player can't walk into the big creatures
		if (p.deadT <= 0) {
			for (const e of save.enemies) {
				if (e.dead || e.radius < 0.8) continue;
				const dx = p.pos.x - e.pos.x;
				const dz = p.pos.z - e.pos.z;
				const d = Math.hypot(dx, dz);
				const min = e.radius + 0.4;
				if (d < min) {
					const nx = d > 0.001 ? dx / d : 1;
					const nz = d > 0.001 ? dz / d : 0;
					step(save, p.pos, nx * (min - d), nz * (min - d), 0.4);
				}
			}
		}

		// ── Pickups, gates and the story ──
		for (const it of save.pickups) {
			if (it.taken || Math.hypot(it.x - p.pos.x, it.z - p.pos.z) > 1.1) continue;
			it.taken = true;
			if (it.kind === "heart") {
				p.hp = Math.min(PLAYER_MAX_HP, p.hp + 25);
				toast("+25 HP");
			} else if (it.kind === "key") {
				save.hasKey = true;
				save.stage = STAGE.GATE;
				say("key");
			} else if (it.kind === "crystal") {
				save.stage = STAGE.RETURN;
				say("crystal");
			}
		}
		if (save.stage === STAGE.GATE && save.hasKey) {
			const [x0, z0, x1, z1] = GATES.lair.rect;
			if (Math.hypot(p.pos.x - (x0 + x1) / 2, p.pos.z - (z0 + z1) / 2) < 4) {
				save.gates.lair = true;
				save.stage = STAGE.DRAGON;
				say("gate");
			}
		}
		// The Keeper greets you when you first walk up
		if (save.stage === STAGE.MEET && !save.dialog && near(p.pos, KEEPER, 2.2) && !save.greeted) {
			save.greeted = true;
			say("intro", "intro");
		}

		// ── Camera and moonlight follow the player ──
		const k = 1 - Math.exp(-dt * 4);
		focus.current.lerp(p.pos, k);
		state.camera.position.copy(focus.current).add(CAMERA_OFFSET);
		state.camera.lookAt(focus.current);
		moon.current.position.set(focus.current.x + 6, 20, focus.current.z + 10);
		moonTarget.current.position.copy(focus.current);
		moonTarget.current.updateMatrixWorld();

		// ── HUD summary, sent only when something changes ──
		const dragon = save.enemies.find((e) => e.type === "dragon");
		let prompt = null;
		if (!save.dialog && p.deadT <= 0) {
			if (near(p.pos, KEEPER, 2.4)) prompt = "[E] Talk to the Keeper";
			else if (near(p.pos, PORTAL, 2)) prompt = "[E] Return to the island";
		}
		const line = save.dialog?.lines[save.dialog.index];
		const hud = {
			hp: Math.ceil(p.hp),
			stage: save.stage,
			ghostsLeft: save.ghostsLeft,
			hasKey: save.hasKey,
			dead: p.deadT > 0,
			hurt: p.hurtT > 0,
			prompt,
			room: room ? ROOMS[room].name : "Corridor",
			toast: save.toast?.text || null,
			dialog: line
				? { speaker: line[0], text: line[1], last: save.dialog.index === save.dialog.lines.length - 1 }
				: null,
			boss:
				dragon && dragon.aggro && !dragon.dead
					? { hp: Math.max(0, dragon.hp), max: dragon.maxHp }
					: null,
		};
		const key = JSON.stringify(hud);
		if (key !== hudKey.current) {
			hudKey.current = key;
			onHud(hud);
		}
	});

	const pickEnemy = (e) => {
		if (e.dead) return;
		if (e.pos.distanceTo(save.player.pos) - e.radius < ATTACK_RANGE) wantAttack.current = true;
		else target.current = e.pos.clone();
	};

	return (
		<>
			<color attach="background" args={["#07060d"]} />
			<fog attach="fog" args={["#07060d", 40, 75]} />
			<ambientLight intensity={0.45} color="#a5b4fc" />
			<hemisphereLight args={["#6d5bd0", "#1c1917", 0.45]} />
			<directionalLight
				ref={moon}
				intensity={0.7}
				color="#c7d2fe"
				castShadow
				shadow-mapSize={[2048, 2048]}
				shadow-camera-left={-24}
				shadow-camera-right={24}
				shadow-camera-top={24}
				shadow-camera-bottom={-24}
				shadow-bias={-0.0006}
			/>
			<object3D ref={moonTarget} />

			<Tiles />
			{/* Click the floor to walk */}
			<mesh
				rotation={[-Math.PI / 2, 0, 0]}
				position={[(BOUNDS.x0 + BOUNDS.x1) / 2, 0.01, (BOUNDS.z0 + BOUNDS.z1) / 2]}
				onPointerDown={(e) => {
					if (paused || save.dialog) return;
					e.stopPropagation();
					target.current = new THREE.Vector3(e.point.x, 0, e.point.z);
				}}
			>
				<planeGeometry args={[BOUNDS.x1 - BOUNDS.x0, BOUNDS.z1 - BOUNDS.z0]} />
				<meshBasicMaterial transparent opacity={0} depthWrite={false} />
			</mesh>
			{Object.keys(GATES).map((id) => (
				<Gate key={id} id={id} save={save} />
			))}
			<Decor />
			<Keeper save={save} />
			<Portal />
			<Pickups save={save} />
			{save.enemies.map((e) => {
				const Body = CREATURES[e.type];
				return <Body key={e.id} e={e} onPick={pickEnemy} />;
			})}
			<Player save={save} moving={moving} attack={attackCount} dead={dead} />
		</>
	);
}
