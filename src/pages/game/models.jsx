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

// The player model: idle when standing, walking when moving
export function Character({ moving }) {
	const { scene, animations } = useGLTF(MODELS.character);
	const { actions } = useAnimations(animations, scene);
	const current = useRef(null);

	useEffect(() => {
		scene.traverse((o) => {
			if (o.isMesh) o.castShadow = true;
		});
	}, [scene]);

	useFrame(() => {
		const name = moving.current ? "sprint" : "idle";
		if (current.current === name) return;
		const next = actions[name] ?? actions.walk;
		if (!next) return;
		actions[current.current]?.fadeOut(0.2);
		next.reset().fadeIn(0.2).play();
		current.current = name;
	});

	return <primitive object={scene} scale={2.2} />;
}
