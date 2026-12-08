// The dungeon's creatures, built from simple shapes. Each one reads its
// state (position, facing, hit flash, death) from the shared enemy object
// every frame; the game logic lives in DungeonWorld.jsx.
import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";

const WHITE = new THREE.Color("#ffffff");

// Position, facing, hit flash, health bar and death fade for any creature
function Creature({ e, barY, children, onPick }) {
	const group = useRef();
	const body = useRef();
	const bar = useRef();
	const fill = useRef();
	const materials = useRef(null);

	useFrame(({ camera }) => {
		const g = group.current;
		if (!g) return;
		if (e.gone) {
			g.visible = false;
			return;
		}
		g.visible = true;
		g.position.copy(e.pos);
		body.current.rotation.y = e.facing;

		// Remember each material's own glow so the flash can return to it
		if (!materials.current) {
			materials.current = [];
			body.current.traverse((o) => {
				if (o.material?.emissive) {
					materials.current.push({
						m: o.material,
						color: o.material.emissive.clone(),
						intensity: o.material.emissiveIntensity,
						opacity: o.material.opacity,
						transparent: o.material.transparent,
					});
				}
			});
		}
		const flash = e.hitFlash;
		const fade = e.dead ? Math.max(0, 1 - e.deathT / 0.9) : 1;
		for (const it of materials.current) {
			it.m.emissive.copy(it.color).lerp(WHITE, flash);
			it.m.emissiveIntensity = it.intensity + flash * 1.5;
			// Only see-through while fading out: always-transparent solid
			// parts draw in the wrong order and the body looks glitchy
			const transparent = it.transparent || fade < 1;
			if (it.m.transparent !== transparent) {
				it.m.transparent = transparent;
				it.m.needsUpdate = true;
			}
			it.m.opacity = it.opacity * fade;
		}
		const s = e.dead ? 1 + e.deathT * 0.6 : 1 + flash * 0.12;
		body.current.scale.setScalar(s);
		if (e.dead) g.position.y += e.deathT * 1.2;

		// Health bar faces the camera; hidden at full health
		const showBar = !e.dead && e.hp < e.maxHp;
		bar.current.visible = showBar;
		if (showBar) {
			bar.current.quaternion.copy(camera.quaternion);
			fill.current.scale.x = Math.max(0.001, e.hp / e.maxHp);
			fill.current.position.x = -(1 - e.hp / e.maxHp) * 0.5 * barWidth(e);
		}
	});

	const w = barWidth(e);
	return (
		<group
			ref={group}
			onPointerDown={(ev) => {
				ev.stopPropagation();
				onPick?.(e);
			}}
		>
			<group ref={body}>{children}</group>
			<group ref={bar} position={[0, barY, 0]}>
				<mesh>
					<planeGeometry args={[w + 0.08, 0.16]} />
					<meshBasicMaterial color="#111827" depthTest={false} />
				</mesh>
				<mesh ref={fill} position={[0, 0, 0.01]} renderOrder={1}>
					<planeGeometry args={[w, 0.1]} />
					<meshBasicMaterial color="#ef4444" depthTest={false} />
				</mesh>
			</group>
		</group>
	);
}

const barWidth = (e) => (e.type === "golem" ? 1.4 : 0.9);

// ── Ghost: drifts and wobbles, see-through ─────────────────────────────────

export function Ghost({ e, onPick }) {
	const inner = useRef();
	useFrame(({ clock }) => {
		const t = clock.elapsedTime + e.phase;
		inner.current.position.y = 0.35 + Math.sin(t * 2.2) * 0.18;
		inner.current.rotation.z = Math.sin(t * 1.6) * 0.12;
	});
	return (
		<Creature e={e} barY={2.4} onPick={onPick}>
			<group ref={inner}>
				<mesh position={[0, 1.3, 0]} castShadow>
					<sphereGeometry args={[0.55, 16, 12]} />
					<meshStandardMaterial
						color="#e0f2fe"
						emissive="#7dd3fc"
						emissiveIntensity={0.6}
						transparent
						opacity={0.85}
					/>
				</mesh>
				<mesh position={[0, 0.75, 0]} rotation={[Math.PI, 0, 0]}>
					<coneGeometry args={[0.58, 1.1, 12, 1, true]} />
					<meshStandardMaterial
						color="#e0f2fe"
						emissive="#7dd3fc"
						emissiveIntensity={0.6}
						transparent
						opacity={0.75}
						side={THREE.DoubleSide}
					/>
				</mesh>
				{[-0.18, 0.18].map((x) => (
					<mesh key={x} position={[x, 1.38, 0.47]}>
						<sphereGeometry args={[0.09, 8, 8]} />
						<meshBasicMaterial color="#0f172a" />
					</mesh>
				))}
				<mesh position={[0, 1.15, 0.5]}>
					<sphereGeometry args={[0.08, 8, 8]} />
					<meshBasicMaterial color="#0f172a" />
				</mesh>
				{[-1, 1].map((side) => (
					<mesh key={side} position={[side * 0.55, 1.0, 0.15]} rotation={[0, 0, side * 0.9]}>
						<capsuleGeometry args={[0.1, 0.35, 4, 8]} />
						<meshStandardMaterial
							color="#e0f2fe"
							emissive="#7dd3fc"
							emissiveIntensity={0.6}
							transparent
							opacity={0.8}
						/>
					</mesh>
				))}
			</group>
		</Creature>
	);
}

// ── Slime: a bouncing blob ─────────────────────────────────────────────────

export function Slime({ e, onPick }) {
	const blob = useRef();
	useFrame(({ clock }) => {
		const t = clock.elapsedTime * 5 + e.phase;
		const hop = Math.abs(Math.sin(t));
		blob.current.position.y = hop * 0.35;
		blob.current.scale.set(1 + (1 - hop) * 0.15, 0.85 + hop * 0.25, 1 + (1 - hop) * 0.15);
	});
	return (
		<Creature e={e} barY={1.5} onPick={onPick}>
			<group ref={blob}>
				<mesh position={[0, 0.45, 0]} scale={[1, 0.8, 1]} castShadow>
					<sphereGeometry args={[0.6, 16, 12]} />
					<meshStandardMaterial
						color="#4ade80"
						emissive="#16a34a"
						emissiveIntensity={0.4}
						transparent
						opacity={0.88}
						roughness={0.2}
					/>
				</mesh>
				{[-0.2, 0.2].map((x) => (
					<mesh key={x} position={[x, 0.6, 0.48]}>
						<sphereGeometry args={[0.1, 8, 8]} />
						<meshBasicMaterial color="#052e16" />
					</mesh>
				))}
			</group>
		</Creature>
	);
}

// ── Imp: a little flying demon ─────────────────────────────────────────────

export function Imp({ e, onPick }) {
	const inner = useRef();
	const wings = useRef([]);
	useFrame(({ clock }) => {
		const t = clock.elapsedTime + e.phase;
		inner.current.position.y = 0.9 + Math.sin(t * 4) * 0.15;
		const flap = Math.sin(t * 18) * 0.7;
		wings.current.forEach((w, i) => {
			if (w) w.rotation.y = (i ? 1 : -1) * (0.4 + flap);
		});
	});
	const red = (
		<meshStandardMaterial color="#dc2626" emissive="#7f1d1d" emissiveIntensity={0.4} flatShading />
	);
	return (
		<Creature e={e} barY={2.2} onPick={onPick}>
			<group ref={inner}>
				<mesh position={[0, 0.3, 0]} castShadow>
					<boxGeometry args={[0.5, 0.6, 0.4]} />
					{red}
				</mesh>
				<mesh position={[0, 0.85, 0]} castShadow>
					<sphereGeometry args={[0.32, 10, 8]} />
					{red}
				</mesh>
				{[-1, 1].map((side) => (
					<mesh key={side} position={[side * 0.2, 1.18, 0]} rotation={[0, 0, -side * 0.4]}>
						<coneGeometry args={[0.07, 0.3, 6]} />
						<meshStandardMaterial color="#fde68a" emissive="#000000" />
					</mesh>
				))}
				{[-0.12, 0.12].map((x) => (
					<mesh key={x} position={[x, 0.9, 0.28]}>
						<sphereGeometry args={[0.06, 6, 6]} />
						<meshBasicMaterial color="#fde047" />
					</mesh>
				))}
				{[0, 1].map((i) => (
					<group key={i} ref={(w) => (wings.current[i] = w)} position={[0, 0.5, -0.15]}>
						<mesh position={[(i ? 1 : -1) * 0.45, 0, 0]}>
							<planeGeometry args={[0.8, 0.5]} />
							<meshStandardMaterial
								color="#7f1d1d"
								emissive="#450a0a"
								side={THREE.DoubleSide}
							/>
						</mesh>
					</group>
				))}
				<mesh position={[0, 0.05, -0.35]} rotation={[-0.9, 0, 0]}>
					<coneGeometry args={[0.05, 0.6, 6]} />
					{red}
				</mesh>
			</group>
		</Creature>
	);
}

// ── Stone Golem: slow, heavy hitter, guards the Rune Key ───────────────────

export function Golem({ e, onPick }) {
	const arms = useRef([]);
	useFrame(({ clock }) => {
		const swing = e.attackT > 0 ? -1.6 * e.attackT * 3 : Math.sin(clock.elapsedTime * 3 + e.phase) * 0.3;
		arms.current.forEach((a, i) => {
			if (a) a.rotation.x = i ? swing : -swing * 0.6;
		});
	});
	const stone = <meshStandardMaterial color="#78716c" emissive="#000000" flatShading />;
	return (
		<Creature e={e} barY={3.4} onPick={onPick}>
			<mesh position={[0, 1.4, 0]} castShadow>
				<boxGeometry args={[1.4, 1.3, 0.9]} />
				{stone}
			</mesh>
			<mesh position={[0, 2.35, 0.05]} castShadow>
				<boxGeometry args={[0.75, 0.65, 0.7]} />
				{stone}
			</mesh>
			{[-0.17, 0.17].map((x) => (
				<mesh key={x} position={[x, 2.4, 0.41]}>
					<boxGeometry args={[0.14, 0.08, 0.02]} />
					<meshStandardMaterial color="#22d3ee" emissive="#22d3ee" emissiveIntensity={2} />
				</mesh>
			))}
			{/* Rune on the chest */}
			<mesh position={[0, 1.5, 0.46]}>
				<octahedronGeometry args={[0.16]} />
				<meshStandardMaterial color="#facc15" emissive="#facc15" emissiveIntensity={1.5} />
			</mesh>
			{[-1, 1].map((side, i) => (
				<group key={side} ref={(a) => (arms.current[i] = a)} position={[side * 0.95, 1.85, 0]}>
					<mesh position={[0, -0.6, 0]} castShadow>
						<boxGeometry args={[0.45, 1.3, 0.45]} />
						{stone}
					</mesh>
				</group>
			))}
			{[-0.38, 0.38].map((x) => (
				<mesh key={x} position={[x, 0.4, 0]} castShadow>
					<boxGeometry args={[0.5, 0.8, 0.55]} />
					{stone}
				</mesh>
			))}
		</Creature>
	);
}

// ── Ignarok the Bug Dragon ─────────────────────────────────────────────────

const FLAMES = 60;

export function Dragon({ e, onPick }) {
	const wingL = useRef();
	const wingR = useRef();
	const tail = useRef([]);
	const neck = useRef();
	const eyes = useRef([]);
	const flames = useRef();
	const flameState = useMemo(
		() =>
			Array.from({ length: FLAMES }, (_, i) => ({
				age: i / FLAMES,
				spread: [Math.random() - 0.5, Math.random() - 0.5],
			})),
		[],
	);
	const dummy = useMemo(() => new THREE.Object3D(), []);

	const wingShape = useMemo(() => {
		const s = new THREE.Shape();
		s.moveTo(0, 0);
		s.lineTo(3.2, 1.4);
		s.lineTo(2.6, 0.2);
		s.lineTo(3.4, -0.6);
		s.lineTo(1.6, -0.4);
		s.lineTo(1.2, -1.2);
		s.lineTo(0, -0.6);
		return new THREE.ShapeGeometry(s);
	}, []);

	useFrame(({ clock }, delta) => {
		const t = clock.elapsedTime;
		const flap = Math.sin(t * (e.state === "windup" ? 9 : 4)) * 0.5;
		wingL.current.rotation.z = 0.3 + flap;
		wingR.current.rotation.z = -0.3 - flap;
		tail.current.forEach((seg, i) => {
			if (seg) seg.rotation.y = Math.sin(t * 2 - i * 0.6) * 0.25;
		});
		// Rear up before breathing fire
		const rear = e.state === "windup" ? 0.5 : e.state === "fire" ? 0.15 : 0;
		neck.current.rotation.x = THREE.MathUtils.lerp(neck.current.rotation.x, -rear, 0.15);
		const glow = e.state === "windup" ? 3 + Math.sin(t * 30) : 1.2;
		eyes.current.forEach((m) => m && (m.emissiveIntensity = glow));

		// Fire breath: particles stream from the mouth along the facing
		const breathing = e.state === "fire" && !e.dead;
		flames.current.visible = breathing;
		if (breathing) {
			flameState.forEach((f, i) => {
				f.age = (f.age + delta * 1.6) % 1;
				// From the mouth, down to the ground in front of the dragon,
				// then rolling along it (matches the damage zone in DungeonWorld)
				const drop = Math.min(1, f.age * 3);
				dummy.position.set(
					f.spread[0] * (0.6 + f.age * 4),
					0.4 + (1 - drop) * 3.4 + f.spread[1] * 0.6,
					3.8 + f.age * 8.5,
				);
				dummy.scale.setScalar(0.25 + f.age * 0.9);
				dummy.updateMatrix();
				flames.current.setMatrixAt(i, dummy.matrix);
			});
			flames.current.instanceMatrix.needsUpdate = true;
		}
	});

	const scale = (
		<meshStandardMaterial color="#9f1239" emissive="#000000" flatShading roughness={0.6} />
	);
	const belly = <meshStandardMaterial color="#fbbf24" emissive="#000000" flatShading />;
	const wingMat = (
		<meshStandardMaterial color="#4c0519" emissive="#000000" side={THREE.DoubleSide} flatShading />
	);

	return (
		<Creature e={e} barY={6} onPick={onPick}>
			{/* Body */}
			<mesh position={[0, 2, 0]} scale={[1.6, 1.2, 2.6]} castShadow>
				<sphereGeometry args={[1, 14, 10]} />
				{scale}
			</mesh>
			<mesh position={[0, 1.55, 0.2]} scale={[1.2, 0.8, 2]} castShadow>
				<sphereGeometry args={[1, 12, 8]} />
				{belly}
			</mesh>
			{/* Legs */}
			{[
				[-1, 1.2],
				[1, 1.2],
				[-1, -1.2],
				[1, -1.2],
			].map(([x, z]) => (
				<mesh key={`${x}${z}`} position={[x * 1.1, 0.6, z]} castShadow>
					<boxGeometry args={[0.55, 1.2, 0.6]} />
					{scale}
				</mesh>
			))}
			{/* Neck and head */}
			<group ref={neck} position={[0, 2.6, 2]}>
				<mesh position={[0, 0.7, 0.6]} rotation={[0.7, 0, 0]} castShadow>
					<cylinderGeometry args={[0.45, 0.65, 1.8, 8]} />
					{scale}
				</mesh>
				<group position={[0, 1.4, 1.5]}>
					<mesh castShadow>
						<boxGeometry args={[1.1, 0.8, 1.5]} />
						{scale}
					</mesh>
					<mesh position={[0, -0.35, 0.55]} castShadow>
						<boxGeometry args={[0.9, 0.25, 1]} />
						{belly}
					</mesh>
					{[-1, 1].map((side, i) => (
						<group key={side}>
							<mesh position={[side * 0.35, 0.65, -0.4]} rotation={[-0.6, 0, side * 0.3]}>
								<coneGeometry args={[0.13, 0.8, 6]} />
								<meshStandardMaterial color="#fef3c7" emissive="#000000" />
							</mesh>
							<mesh position={[side * 0.3, 0.15, 0.7]}>
								<boxGeometry args={[0.2, 0.12, 0.1]} />
								<meshStandardMaterial
									ref={(m) => (eyes.current[i] = m)}
									color="#fde047"
									emissive="#facc15"
									emissiveIntensity={1.2}
								/>
							</mesh>
						</group>
					))}
				</group>
			</group>
			{/* Wings */}
			<group ref={wingL} position={[-0.9, 3, 0.2]}>
				<mesh geometry={wingShape} rotation={[Math.PI / 2, Math.PI, 0]} castShadow>
					{wingMat}
				</mesh>
			</group>
			<group ref={wingR} position={[0.9, 3, 0.2]}>
				<mesh geometry={wingShape} rotation={[Math.PI / 2, 0, 0]} castShadow>
					{wingMat}
				</mesh>
			</group>
			{/* Tail */}
			<group position={[0, 1.8, -2.3]}>
				{[0, 1, 2, 3].map((i) => (
					<group key={i} ref={(seg) => (tail.current[i] = seg)} position={[0, -0.1 * i, -0.9 * i]}>
						<mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -0.45]} castShadow>
							<coneGeometry args={[0.55 - i * 0.12, 1.2, 8]} />
							{scale}
						</mesh>
					</group>
				))}
			</group>
			{/* Fire breath */}
			<instancedMesh ref={flames} args={[null, null, FLAMES]} frustumCulled={false}>
				<icosahedronGeometry args={[1, 0]} />
				<meshBasicMaterial color="#fb923c" transparent opacity={0.75} />
			</instancedMesh>
		</Creature>
	);
}

