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
