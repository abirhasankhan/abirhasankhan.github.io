// Sky, light and weather. A full day lasts DAY_SECONDS: the sun rises and
// sets, the sky turns orange at dusk, the moon lights the night and
// fireflies come out. The weather changes on its own between clear, rain,
// thunderstorms and snow, and it always snows up in the Frost Peaks.
import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { seeded } from "./worldmap";
import { DAY_SECONDS, nextWeather } from "./env";


const SKY = {
	day: new THREE.Color("#8fd3f4"),
	night: new THREE.Color("#0b1324"),
	dusk: new THREE.Color("#f59e6b"),
	overcastDay: new THREE.Color("#8a99ab"),
	overcastNight: new THREE.Color("#111827"),
	flash: new THREE.Color("#e0e7ff"),
};
const SUN = {
	day: new THREE.Color("#fff4e0"),
	dusk: new THREE.Color("#ffb070"),
	moon: new THREE.Color("#93c5fd"),
};

const smoothstep = (a, b, x) => {
	const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
	return t * t * (3 - 2 * t);
};

const tmpColor = new THREE.Color();
const sunDir = new THREE.Vector3();

export default function Environment({ env, focusRef, onClock, onWeather }) {
	const fog = useRef();
	const bg = useRef();
	const ambient = useRef();
	const hemi = useRef();
	const sun = useRef();
	const target = useRef();

	useEffect(() => {
		sun.current.target = target.current;
	}, []);

	useFrame((state, delta) => {
		const e = env.current;
		const dt = Math.min(delta, 0.05);
		const now = state.clock.elapsedTime;

		// Time of day: sunrise at 6:00, sunset at 18:00
		e.hour = (e.hour + (dt * 24) / DAY_SECONDS) % 24;
		const sunH = Math.sin(((e.hour - 6) / 24) * Math.PI * 2);
		const day = smoothstep(-0.12, 0.25, sunH);
		const dusk = Math.exp(-((sunH / 0.22) ** 2));
		e.night = 1 - day;

		// Weather: fade the current kind out before the next one fades in
		if (now > e.weatherUntil) nextWeather(e, now);
		if (e.shown !== e.weather) {
			e.weatherAmt = Math.max(0, e.weatherAmt - dt * 0.35);
			if (e.weatherAmt === 0) e.shown = e.weather;
		} else {
			const goal = e.shown === "clear" ? 0 : 1;
			e.weatherAmt += Math.sign(goal - e.weatherAmt) * Math.min(Math.abs(goal - e.weatherAmt), dt * 0.3);
		}
		const amt = e.shown === "clear" ? 0 : e.weatherAmt;
		const cold = e.region === "peaks";
		const snowy = e.shown === "snow" || cold;
		e.snowAmt = Math.max(snowy ? amt : 0, cold ? 0.45 : 0);
		e.rainAmt = snowy ? 0 : amt;

		if (e.shown === "storm" && amt > 0.6 && Math.random() < dt * 0.3) e.flash = 1;
		e.flash = Math.max(0, e.flash - dt * 3.5);

		// Sky and fog
		tmpColor.copy(SKY.night).lerp(SKY.day, day).lerp(SKY.dusk, dusk * 0.55);
		tmpColor.lerp(day > 0.5 ? SKY.overcastDay : SKY.overcastNight, amt * 0.6);
		tmpColor.lerp(SKY.flash, e.flash * 0.6);
		bg.current.copy(tmpColor);
		fog.current.color.copy(tmpColor);
		fog.current.near = 48 - amt * 20;
		fog.current.far = 120 - amt * 50;

		// Sun by day, moon by night, both following the player for shadows
		const focus = focusRef.current;
		const angle = ((e.hour - 6) / 24) * Math.PI * 2;
		if (day > 0.02) sunDir.set(Math.cos(angle) * 0.9, Math.max(sunH, 0.18), 0.5);
		else sunDir.set(-Math.cos(angle) * 0.9, Math.max(-sunH, 0.3), -0.3);
		sunDir.normalize();
		sun.current.position.copy(focus).addScaledVector(sunDir, 40);
		target.current.position.copy(focus);
		target.current.updateMatrixWorld();
		sun.current.intensity = day * 1.9 * (1 - amt * 0.55) + (1 - day) * 0.55;
		sun.current.color.copy(SUN.moon).lerp(SUN.day, day).lerp(SUN.dusk, dusk * 0.6);

		ambient.current.intensity = (0.28 + day * 0.27) * (1 - amt * 0.15) + e.flash * 2.5;
		hemi.current.intensity = 0.3 + day * 0.25;

		// Tell the HUD about the time (every 10 game minutes) and the weather
		const tick = Math.floor(e.hour * 6);
		if (tick !== e.reportedTick) {
			e.reportedTick = tick;
			onClock(e.hour, e.night > 0.5);
		}
		if (e.weather !== e.reportedWeather) {
			e.reportedWeather = e.weather;
			onWeather(e.weather);
		}
	});

	return (
		<>
			<color ref={bg} attach="background" args={["#8fd3f4"]} />
			<fog ref={fog} attach="fog" args={["#8fd3f4", 48, 120]} />
			<ambientLight ref={ambient} intensity={0.7} />
			<hemisphereLight ref={hemi} args={["#bae6fd", "#4d7c4a", 0.6]} />
			<directionalLight
				ref={sun}
				castShadow
				shadow-mapSize={[2048, 2048]}
				shadow-camera-left={-28}
				shadow-camera-right={28}
				shadow-camera-top={28}
				shadow-camera-bottom={-28}
				shadow-camera-near={1}
				shadow-camera-far={90}
				shadow-bias={-0.0006}
			/>
			<object3D ref={target} />
			<Rain env={env} focusRef={focusRef} />
			<Snow env={env} focusRef={focusRef} />
			<Fireflies env={env} focusRef={focusRef} />
		</>
	);
}

// ── Particles that follow the player ───────────────────────────────────────

const AREA = 26;

function useOffsets(count, seed, top) {
	return useMemo(() => {
		const rand = seeded(seed);
		return Array.from({ length: count }, () => [
			(rand() * 2 - 1) * AREA,
			rand() * top,
			(rand() * 2 - 1) * AREA,
			rand() * Math.PI * 2,
		]);
	}, [count, seed, top]);
}

const RAIN_COUNT = 1600;

function Rain({ env, focusRef }) {
	const ref = useRef();
	const drops = useOffsets(RAIN_COUNT, 3, 22);
	const positions = useMemo(() => new Float32Array(RAIN_COUNT * 6), []);

	useFrame((_, delta) => {
		const amt = env.current.rainAmt;
		const line = ref.current;
		line.visible = amt > 0.01;
		if (!line.visible) return;
		const dt = Math.min(delta, 0.05);
		const f = focusRef.current;
		const storm = env.current.shown === "storm";
		drops.forEach((d, i) => {
			d[1] -= dt * (storm ? 30 : 22);
			if (d[1] < -2) d[1] += 24;
			const x = f.x + d[0];
			const y = f.y + d[1];
			const z = f.z + d[2];
			positions.set([x, y, z, x + 0.15, y + 0.8, z + 0.08], i * 6);
		});
		line.geometry.attributes.position.needsUpdate = true;
		line.geometry.setDrawRange(0, Math.floor(RAIN_COUNT * amt) * 2);
	});

	return (
		<lineSegments ref={ref} frustumCulled={false}>
			<bufferGeometry>
				<bufferAttribute
					attach="attributes-position"
					count={RAIN_COUNT * 2}
					array={positions}
					itemSize={3}
				/>
			</bufferGeometry>
			<lineBasicMaterial color="#b4cdf5" transparent opacity={0.6} />
		</lineSegments>
	);
}

const SNOW_COUNT = 1800;

function Snow({ env, focusRef }) {
	const ref = useRef();
	const flakes = useOffsets(SNOW_COUNT, 4, 20);
	const positions = useMemo(() => new Float32Array(SNOW_COUNT * 3), []);

	useFrame(({ clock }, delta) => {
		const amt = env.current.snowAmt;
		const pts = ref.current;
		pts.visible = amt > 0.01;
		if (!pts.visible) return;
		const dt = Math.min(delta, 0.05);
		const t = clock.elapsedTime;
		const f = focusRef.current;
		flakes.forEach((d, i) => {
			d[1] -= dt * 2.4;
			if (d[1] < -2) d[1] += 22;
			positions[i * 3] = f.x + d[0] + Math.sin(t * 0.8 + d[3]) * 0.6;
			positions[i * 3 + 1] = f.y + d[1];
			positions[i * 3 + 2] = f.z + d[2] + Math.cos(t * 0.6 + d[3]) * 0.6;
		});
		pts.geometry.attributes.position.needsUpdate = true;
		pts.geometry.setDrawRange(0, Math.floor(SNOW_COUNT * amt));
	});

	return (
		<points ref={ref} frustumCulled={false}>
			<bufferGeometry>
				<bufferAttribute
					attach="attributes-position"
					count={SNOW_COUNT}
					array={positions}
					itemSize={3}
				/>
			</bufferGeometry>
			{/* Orthographic camera: size is in pixels, so turn attenuation off */}
			<pointsMaterial color="#ffffff" size={4} sizeAttenuation={false} transparent opacity={0.95} />
		</points>
	);
}

const FIREFLY_COUNT = 70;

function Fireflies({ env, focusRef }) {
	const ref = useRef();
	const flies = useOffsets(FIREFLY_COUNT, 7, 3);
	const positions = useMemo(() => new Float32Array(FIREFLY_COUNT * 3), []);

	useFrame(({ clock }) => {
		const e = env.current;
		const opacity = e.night * (1 - e.weatherAmt) * 0.9;
		const pts = ref.current;
		pts.visible = opacity > 0.02;
		if (!pts.visible) return;
		pts.material.opacity = opacity;
		const t = clock.elapsedTime;
		const f = focusRef.current;
		flies.forEach(([x, y, z, p], i) => {
			positions[i * 3] = f.x + x * 0.6 + Math.sin(t * 0.6 + p) * 0.6;
			positions[i * 3 + 1] = f.y + 0.4 + y + Math.sin(t * 1.3 + p * 2) * 0.3;
			positions[i * 3 + 2] = f.z + z * 0.6 + Math.cos(t * 0.5 + p) * 0.6;
		});
		pts.geometry.attributes.position.needsUpdate = true;
	});

	return (
		<points ref={ref} frustumCulled={false}>
			<bufferGeometry>
				<bufferAttribute
					attach="attributes-position"
					count={FIREFLY_COUNT}
					array={positions}
					itemSize={3}
				/>
			</bufferGeometry>
			<pointsMaterial
				color="#fde68a"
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
