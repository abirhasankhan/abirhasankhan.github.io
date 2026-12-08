// glTF models used by the game world. They live in public/models (see
// CREDITS.md there) and are loaded only when /play is opened.
import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useAnimations, useGLTF } from "@react-three/drei";
import * as THREE from "three";

const BASE = `${import.meta.env.BASE_URL}models/`;

const MODELS = {
	house: `${BASE}kaykit/house.glb`,
	workshop: `${BASE}city/building-small-b.glb`,
	shop: `${BASE}city/building-small-d.glb`,
	fountain: `${BASE}city/pavement-fountain.glb`,
	gate: `${BASE}arena/wall-gate.glb`,
	banner: `${BASE}arena/banner.glb`,
	trophy: `${BASE}arena/trophy.glb`,
	weaponRack: `${BASE}arena/weapon-rack.glb`,
	tree: `${BASE}arena/tree.glb`,
	character: `${BASE}arena/character-soldier.glb`,
	sword: `${BASE}arena/weapon-sword.glb`,
	column: `${BASE}arena/column.glb`,
	columnBroken: `${BASE}arena/column-damaged.glb`,
	statue: `${BASE}arena/statue.glb`,
	bricks: `${BASE}arena/bricks.glb`,
	grass: `${BASE}platformer/grass.glb`,
	flag: `${BASE}platformer/flag.glb`,
};

Object.values(MODELS).forEach((url) => useGLTF.preload(url));

// A copy of a static model with shadows turned on, centred on its origin
// and standing on the ground. Copies share geometry and materials, so many
// trees cost little.
export function Model({ name, ...props }) {
	const { scene } = useGLTF(MODELS[name]);
	const copy = useMemo(() => {
		const clone = scene.clone(true);
		clone.traverse((o) => {
			if (o.isMesh) {
				o.castShadow = true;
				o.receiveShadow = true;
			}
		});
		const box = new THREE.Box3().setFromObject(clone);
		const centre = box.getCenter(new THREE.Vector3());
		clone.position.set(-centre.x, -box.min.y, -centre.z);
		return clone;
	}, [scene]);
	return (
		<group {...props}>
			<primitive object={copy} />
		</group>
	);
}

// Many copies of one model in a single draw call per part, for forests and
// grass. Each item is { x, y, z, rot, s }.
export function InstancedModel({ name, items, scale = 1, castShadow = true }) {
	const { scene } = useGLTF(MODELS[name]);
	const parts = useMemo(() => {
		scene.updateMatrixWorld(true);
		const box = new THREE.Box3().setFromObject(scene);
		const centre = box.getCenter(new THREE.Vector3());
		const offset = new THREE.Matrix4().makeTranslation(-centre.x, -box.min.y, -centre.z);
		const list = [];
		scene.traverse((o) => {
			if (o.isMesh) {
				list.push({
					geometry: o.geometry,
					material: o.material,
					matrix: offset.clone().multiply(o.matrixWorld),
				});
			}
		});
		return list;
	}, [scene]);

	return parts.map((part, i) => (
		<InstancedPart
			key={i}
			part={part}
			items={items}
			scale={scale}
			castShadow={castShadow}
		/>
	));
}

const tmpMatrix = new THREE.Matrix4();
const tmpQuat = new THREE.Quaternion();
const tmpPos = new THREE.Vector3();
const tmpScale = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

function InstancedPart({ part, items, scale, castShadow }) {
	const ref = useRef();
	useEffect(() => {
		const mesh = ref.current;
		items.forEach((it, i) => {
			tmpPos.set(it.x, it.y, it.z);
			tmpQuat.setFromAxisAngle(UP, it.rot);
			tmpScale.setScalar(it.s * scale);
			tmpMatrix.compose(tmpPos, tmpQuat, tmpScale).multiply(part.matrix);
			mesh.setMatrixAt(i, tmpMatrix);
		});
		mesh.instanceMatrix.needsUpdate = true;
		mesh.computeBoundingSphere();
	}, [items, part, scale]);
	return (
		<instancedMesh
			ref={ref}
			args={[part.geometry, part.material, items.length]}
			castShadow={castShadow}
			receiveShadow
		/>
	);
}

// The player model: idle when standing, running when moving. In the
// dungeon it also swings a sword (attack holds a counter that goes up on
// each swing) and falls over when defeated.
export function Character({ moving, attack, dead, sword = false }) {
	const { scene, animations } = useGLTF(MODELS.character);
	const { scene: swordScene } = useGLTF(MODELS.sword);
	const { actions } = useAnimations(animations, scene);
	const current = useRef(null);
	const lastAttack = useRef(0);
	const swinging = useRef(0);

	useEffect(() => {
		scene.traverse((o) => {
			if (o.isMesh) o.castShadow = true;
		});
	}, [scene]);

	// Sword in the right hand
	useEffect(() => {
		if (!sword) return;
		const arm = scene.getObjectByName("arm-right");
		if (!arm) return;
		const blade = swordScene.clone(true);
		blade.position.set(-0.02, -0.16, 0.1);
		blade.rotation.set(Math.PI / 2, 0, 0);
		blade.scale.setScalar(1.5);
		arm.add(blade);
		return () => arm.remove(blade);
	}, [scene, swordScene, sword]);

	const play = (name, once = false) => {
		const next = actions[name];
		if (!next || current.current === name) return;
		actions[current.current]?.fadeOut(0.12);
		next.reset();
		next.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity);
		next.clampWhenFinished = once;
		next.fadeIn(0.12).play();
		current.current = name;
	};

	useFrame((_, delta) => {
		if (dead?.current) {
			play("die", true);
			return;
		}
		if (attack && attack.current !== lastAttack.current) {
			lastAttack.current = attack.current;
			swinging.current = 0.35;
			actions[current.current]?.fadeOut(0.08);
			current.current = null;
			play("attack-melee-right", true);
		}
		if (swinging.current > 0) {
			swinging.current -= delta;
			return;
		}
		play(moving.current ? "sprint" : "idle");
	});

	return <primitive object={scene} scale={2.2} />;
}
