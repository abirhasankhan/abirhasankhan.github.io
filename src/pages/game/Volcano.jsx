// Mount Ember, the active volcano: a glowing lava lake, lava flows down the
// slopes, a column of smoke, and an eruption every few seconds that throws
// lava bombs and shakes the camera when the player is close.
import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { VOLCANO, heightAt, seeded } from "./worldmap";
import { ribbonGeometry } from "./ribbon";

const LAVA = "#ff5a1f";
const SMOKE_PUFFS = 18;
const BOMBS = 36;
const CRATER_Y = heightAt(VOLCANO.x, VOLCANO.z);
const RIM_Y = heightAt(VOLCANO.x + 2.6, VOLCANO.z);

// Lava flows run straight down the slope from the rim
const FLOWS = [0.5, 2.3, 3.6, 5.2].map((angle) =>
	Array.from({ length: 22 }, (_, i) => {
		const r = 2.4 + i * 0.45;
		const wiggle = Math.sin(i * 0.9 + angle * 3) * 0.12;
		return [
			VOLCANO.x + Math.cos(angle + wiggle) * r,
			VOLCANO.z + Math.sin(angle + wiggle) * r,
		];
	}),
);

export default function Volcano({ env }) {
	const lavaMat = useRef();
	const light = useRef();
	const smoke = useRef([]);
	const bombs = useRef();
	const flows = useMemo(() => FLOWS.map((pts) => ribbonGeometry(pts, 0.38, 0.05)), []);

	const puffs = useMemo(() => {
		const rand = seeded(5);
		return Array.from({ length: SMOKE_PUFFS }, (_, i) => ({
			phase: i / SMOKE_PUFFS,
			dx: rand() - 0.5,
			dz: rand() - 0.5,
			size: 0.8 + rand() * 0.8,
		}));
	}, []);

	const bombState = useMemo(
		() =>
			Array.from({ length: BOMBS }, () => ({
				p: new THREE.Vector3(),
				v: new THREE.Vector3(),
				alive: false,
			})),
		[],
	);
	const nextEruption = useRef(4);
	const rand = useMemo(() => seeded(99), []);
	const dummy = useMemo(() => new THREE.Object3D(), []);

	useFrame(({ clock }, delta) => {
		const t = clock.elapsedTime;
		const dt = Math.min(delta, 0.05);

		// Eruption
		if (t > nextEruption.current) {
			nextEruption.current = t + 8 + rand() * 7;
			env.current.eruption = 1;
			bombState.forEach((b) => {
				const a = rand() * Math.PI * 2;
				const speed = 2 + rand() * 4.5;
				b.p.set(VOLCANO.x, CRATER_Y + 0.5, VOLCANO.z);
				b.v.set(Math.cos(a) * speed, 9 + rand() * 7, Math.sin(a) * speed);
				b.alive = true;
			});
		}
		env.current.eruption = Math.max(0, env.current.eruption - dt * 0.7);
		const burst = env.current.eruption;

		const pulse = 0.5 + 0.5 * Math.sin(t * 2.2);
		lavaMat.current.emissiveIntensity = 1.4 + pulse * 0.8 + burst * 2;
		light.current.intensity = 40 + pulse * 15 + burst * 160;

		// Smoke rises and spreads, darker during an eruption
		puffs.forEach((pf, i) => {
			const mesh = smoke.current[i];
			if (!mesh) return;
			const age = (pf.phase + t * 0.06) % 1;
			mesh.position.set(
				VOLCANO.x + pf.dx * age * 6 + age * 3,
				RIM_Y + 0.6 + age * 9,
				VOLCANO.z + pf.dz * age * 6 - age * 1.5,
			);
			mesh.scale.setScalar(pf.size * (0.6 + age * 2.2));
			mesh.material.opacity = (1 - age) * 0.55;
		});

		// Lava bombs
		bombState.forEach((b, i) => {
			if (b.alive) {
				b.v.y -= 14 * dt;
				b.p.addScaledVector(b.v, dt);
				if (b.p.y < heightAt(b.p.x, b.p.z)) b.alive = false;
			}
			dummy.position.copy(b.p);
			dummy.scale.setScalar(b.alive ? 0.22 : 0);
			dummy.updateMatrix();
			bombs.current.setMatrixAt(i, dummy.matrix);
		});
		bombs.current.instanceMatrix.needsUpdate = true;
	});

	return (
		<group>
			{/* Lava lake in the crater */}
			<mesh position={[VOLCANO.x, CRATER_Y + 0.35, VOLCANO.z]} rotation={[-Math.PI / 2, 0, 0]}>
				<circleGeometry args={[2.3, 20]} />
				<meshStandardMaterial
					ref={lavaMat}
					color={LAVA}
					emissive={LAVA}
					emissiveIntensity={1.6}
				/>
			</mesh>
			{flows.map((geo, i) => (
				<mesh key={i} geometry={geo}>
					<meshStandardMaterial
						color={LAVA}
						emissive="#ff3d00"
						emissiveIntensity={1.3}
						side={THREE.DoubleSide}
					/>
				</mesh>
			))}
			<pointLight
				ref={light}
				position={[VOLCANO.x, CRATER_Y + 2.5, VOLCANO.z]}
				color="#ff7a2e"
				intensity={40}
				distance={34}
				decay={1.6}
			/>
			{puffs.map((pf, i) => (
				<mesh key={i} ref={(m) => (smoke.current[i] = m)}>
					<icosahedronGeometry args={[1, 1]} />
					<meshStandardMaterial
						color="#4b4b52"
						transparent
						opacity={0.5}
						depthWrite={false}
						flatShading
					/>
				</mesh>
			))}
			<instancedMesh ref={bombs} args={[null, null, BOMBS]} frustumCulled={false}>
				<dodecahedronGeometry args={[1, 0]} />
				<meshStandardMaterial color={LAVA} emissive="#ff3d00" emissiveIntensity={2.5} />
			</instancedMesh>
		</group>
	);
}
