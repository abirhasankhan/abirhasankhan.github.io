// /play: an isometric island where each building opens part of the
// portfolio, and a Dungeon Tower that leads to a quest with monsters and a
// dragon. The island is World.jsx, the dungeon is dungeon/; this file holds
// the HUDs, the content panels and the switch between the two.
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Canvas } from "@react-three/fiber";
import {
	Cloud,
	CloudLightning,
	CloudRain,
	Home,
	Moon,
	Snowflake,
	Sun,
	X,
} from "lucide-react";

import World from "./World";
import { DUNGEON, ENTERABLE, ZONES, approachPoint } from "./zones";
import DungeonWorld from "./dungeon/DungeonWorld";
import DungeonHud from "./dungeon/DungeonHud";
import { createSave } from "./dungeon/state";
import {
	ProfileCards,
	SkillArsenal,
	ExperienceTimeline,
} from "../../components/AboutSection";
import ProjectsSection from "../../components/ProjectsSection";
import ContactSection from "../../components/ContactSection";

const WEATHER = {
	clear: { label: "Clear", icon: <Cloud size={16} /> },
	rain: { label: "Rain", icon: <CloudRain size={16} /> },
	storm: { label: "Storm", icon: <CloudLightning size={16} /> },
	snow: { label: "Snow", icon: <Snowflake size={16} /> },
};

function formatClock(hour) {
	const h = Math.floor(hour);
	const m = Math.floor((hour - h) * 6) * 10;
	return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

// What each building shows when entered
const PANELS = {
	profile: ({ darkMode }) => (
		<>
			<ProfileCards darkMode={darkMode} />
			<SkillArsenal darkMode={darkMode} />
		</>
	),
	quests: ({ darkMode }) => <ExperienceTimeline darkMode={darkMode} />,
	projects: ({ darkMode }) => <ProjectsSection darkMode={darkMode} />,
	mailbox: ({ darkMode }) => <ContactSection darkMode={darkMode} />,
};

function ZonePanel({ zone, darkMode, onClose }) {
	const Content = PANELS[zone.id];
	return (
		<div
			className="fixed inset-0 z-40 flex items-center justify-center p-3 sm:p-6 bg-black/60 backdrop-blur-sm"
			onClick={onClose}
		>
			<div
				role="dialog"
				aria-modal="true"
				aria-label={zone.name}
				onClick={(e) => e.stopPropagation()}
				className={`relative w-full max-w-6xl max-h-[92vh] flex flex-col rounded-lg border-2 shadow-2xl ${
					darkMode
						? "bg-gray-900 border-green-400 text-green-400"
						: "bg-amber-50 border-purple-400 text-purple-900"
				}`}
			>
				<div
					className={`flex items-center justify-between px-4 sm:px-6 py-3 border-b-2 font-mono ${
						darkMode ? "border-green-400/40" : "border-purple-300"
					}`}
				>
					<div>
						<div className="text-lg sm:text-2xl font-bold">
							{zone.emoji} {zone.name.toUpperCase()}
						</div>
						<div
							className={`text-xs ${darkMode ? "text-gray-400" : "text-gray-500"}`}
						>
							{zone.desc}
						</div>
					</div>
					<button
						onClick={onClose}
						className={`flex items-center gap-1 px-3 py-1.5 rounded font-bold text-sm transition ${
							darkMode
								? "bg-gray-800 hover:bg-gray-700 text-red-400"
								: "bg-white hover:bg-purple-100 text-red-600"
						}`}
						aria-label="Close"
					>
						<X size={16} /> [ESC]
					</button>
				</div>
				<div className="overflow-y-auto px-3 sm:px-6 py-6">
					<Content darkMode={darkMode} />
				</div>
			</div>
		</div>
	);
}

export default function GamePage() {
	// Follows the in-game clock: the HUD goes dark at night
	const [darkMode, setDarkMode] = useState(false);
	const [clock, setClock] = useState(9);
	const [weather, setWeather] = useState("clear");
	const [nearZone, setNearZone] = useState(null);
	const [openZone, setOpenZone] = useState(null);
	const [visited, setVisited] = useState(() => new Set());
	const [showHelp, setShowHelp] = useState(true);
	// "island" or "dungeon", with a fade to black in between
	const [realm, setRealm] = useState("island");
	const [fading, setFading] = useState(false);
	const [islandStart, setIslandStart] = useState(null);
	const [dungeonHud, setDungeonHud] = useState(null);
	const [dragonSlayer, setDragonSlayer] = useState(false);
	const worldApi = useRef(null);
	const dungeonApi = useRef(null);
	const dungeonSave = useRef(null);

	const handleClock = useCallback((hour, night) => {
		setClock(hour);
		setDarkMode(night);
	}, []);

	const switchRealm = useCallback((next) => {
		setFading(true);
		setTimeout(() => {
			if (next === "dungeon" && !dungeonSave.current) dungeonSave.current = createSave();
			if (next === "island") setIslandStart(approachPoint(DUNGEON, 1.2));
			setNearZone(null);
			setOpenZone(null);
			setRealm(next);
			setTimeout(() => setFading(false), 250);
		}, 600);
	}, []);

	const enterZone = useCallback(
		(id) => {
			setShowHelp(false);
			if (id === DUNGEON.id) {
				switchRealm("dungeon");
				return;
			}
			setOpenZone(id);
			setVisited((prev) => new Set(prev).add(id));
		},
		[switchRealm],
	);

	const closeZone = useCallback(() => setOpenZone(null), []);

	const travelTo = (id) => {
		worldApi.current?.travelTo(id);
		enterZone(id);
	};

	// On the island: E / Enter opens the nearby building, Esc closes a panel
	useEffect(() => {
		if (realm !== "island") return;
		const onKey = (e) => {
			if (["INPUT", "TEXTAREA", "SELECT"].includes(e.target?.tagName)) return;
			if (e.key === "Escape" && openZone) {
				closeZone();
			} else if (
				!openZone &&
				nearZone &&
				(e.key.toLowerCase() === "e" ||
					(e.key === "Enter" && e.target === document.body))
			) {
				enterZone(nearZone);
			}
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, [realm, openZone, nearZone, enterZone, closeZone]);

	// Hide the controls hint after a while
	useEffect(() => {
		if (!showHelp) return;
		const timer = setTimeout(() => setShowHelp(false), 9000);
		return () => clearTimeout(timer);
	}, [showHelp]);

	useEffect(() => () => (document.body.style.cursor = ""), []);

	const open = ZONES.find((z) => z.id === openZone);
	const near = ENTERABLE.find((z) => z.id === nearZone);
	const explored = visited.size === ZONES.length;
	const inDungeon = realm === "dungeon";

	const chip = darkMode
		? "bg-gray-900/80 border-green-400 text-green-300"
		: "bg-white/85 border-purple-400 text-purple-700";
	const chipButton = `${chip} transition hover:scale-105 ${
		darkMode ? "hover:text-cyan-300" : "hover:text-pink-600"
	}`;

	return (
		<div
			className="fixed inset-0 overflow-hidden select-none"
			style={{ background: inDungeon ? "#07060d" : darkMode ? "#0b1324" : "#8fd3f4" }}
		>
			<Canvas
				shadows
				orthographic
				dpr={[1, 2]}
				gl={{ alpha: true, antialias: true }}
				camera={{ position: [16, 16, 17.6], zoom: 40, near: 0.1, far: 300 }}
			>
				{/* Models stream in; the HUD is usable meanwhile */}
				<Suspense fallback={null}>
					{inDungeon ? (
						<DungeonWorld
							key="dungeon"
							save={dungeonSave.current}
							paused={fading}
							apiRef={dungeonApi}
							onHud={setDungeonHud}
							onExit={() => switchRealm("island")}
							onComplete={() => setDragonSlayer(true)}
						/>
					) : (
						<World
							key={`island-${islandStart ? "back" : "start"}`}
							dark={darkMode}
							paused={!!openZone || fading}
							nearZone={nearZone}
							apiRef={worldApi}
							onNear={setNearZone}
							onEnter={enterZone}
							onClock={handleClock}
							onWeather={setWeather}
							start={islandStart}
						/>
					)}
				</Suspense>
			</Canvas>

			{inDungeon ? (
				<DungeonHud
					hud={dungeonHud}
					api={dungeonApi}
					onLeave={() => switchRealm("island")}
				/>
			) : (
				<>
					{/* Top bar */}
					<div className="absolute top-0 inset-x-0 z-30 flex items-start justify-between gap-2 p-3 sm:p-4 font-mono pointer-events-none">
						<div className={`pointer-events-auto px-3 py-2 rounded-lg border-2 ${chip}`}>
							<div className="text-sm sm:text-lg font-bold">
								{"<"}ABIR_KHAN{"/>"} WORLD
							</div>
							<div className="text-[10px] sm:text-xs opacity-80">
								Explored {visited.size}/{ZONES.length}
								{explored && " · 🏆"}
								{dragonSlayer && " · 🐉 Dragon Slayer"}
							</div>
						</div>
						<div className="pointer-events-auto flex gap-2">
							<button
								onClick={() => worldApi.current?.skipTime()}
								className={`flex items-center gap-1.5 px-2.5 py-2 rounded-lg border-2 text-xs sm:text-sm font-bold ${chipButton}`}
								aria-label={darkMode ? "Skip to morning" : "Skip to night"}
								title={darkMode ? "Skip to morning" : "Skip to night"}
							>
								{darkMode ? <Moon size={16} /> : <Sun size={16} />}
								{formatClock(clock)}
							</button>
							<button
								onClick={() => worldApi.current?.cycleWeather()}
								className={`flex items-center gap-1.5 px-2.5 py-2 rounded-lg border-2 text-xs sm:text-sm font-bold ${chipButton}`}
								aria-label={`Weather: ${WEATHER[weather].label}. Change weather`}
								title="Change weather"
							>
								{WEATHER[weather].icon}
								<span className="hidden sm:inline">{WEATHER[weather].label}</span>
							</button>
							<Link
								to="/"
								className={`flex items-center gap-1 px-3 py-2 rounded-lg border-2 text-xs sm:text-sm font-bold ${chipButton}`}
							>
								<Home size={16} />
								<span className="hidden sm:inline">[CLASSIC VIEW]</span>
							</Link>
						</div>
					</div>

					{/* Controls hint */}
					{showHelp && !openZone && !near && (
						<div
							className={`absolute bottom-28 sm:bottom-24 left-1/2 -translate-x-1/2 z-30 w-[90%] sm:w-auto px-4 py-2 rounded-lg border-2 font-mono text-xs sm:text-sm text-center ${chip}`}
						>
							<span className="hidden sm:inline">WASD / arrow keys or click to move · </span>
							<span className="sm:hidden">Tap to move · </span>
							walk up to a building and press [E] · the 🗼 tower leads to a dungeon
						</div>
					)}

					{/* Enter prompt */}
					{near && !openZone && (
						<button
							onClick={() => enterZone(near.id)}
							className={`absolute bottom-28 sm:bottom-24 left-1/2 -translate-x-1/2 z-30 px-5 py-3 rounded-lg border-2 font-mono font-bold text-sm sm:text-base animate-bounce ${chipButton}`}
						>
							[E] ENTER {near.name.toUpperCase()}
						</button>
					)}

					{/* Quick travel */}
					<div className="absolute bottom-0 inset-x-0 z-30 p-3 sm:p-4 flex justify-center pointer-events-none">
						<div
							className={`pointer-events-auto flex flex-wrap justify-center gap-1.5 sm:gap-2 px-2 py-2 rounded-lg border-2 font-mono ${chip}`}
						>
							<span className="hidden md:flex items-center px-2 text-xs opacity-70">
								QUICK TRAVEL
							</span>
							{ENTERABLE.map((zone) => (
								<button
									key={zone.id}
									onClick={() => travelTo(zone.id)}
									className={`px-2 sm:px-3 py-1.5 rounded text-xs sm:text-sm font-bold transition hover:scale-105 ${
										darkMode
											? "bg-gray-800 hover:bg-gray-700"
											: "bg-purple-100 hover:bg-purple-200"
									} ${visited.has(zone.id) ? "opacity-70" : ""}`}
								>
									{zone.emoji} {zone.label}
									{visited.has(zone.id) && " ✓"}
								</button>
							))}
						</div>
					</div>

					{open && <ZonePanel zone={open} darkMode={darkMode} onClose={closeZone} />}
				</>
			)}

			{/* Fade between the island and the dungeon */}
			<div
				className="absolute inset-0 z-50 bg-black flex items-center justify-center font-mono text-purple-200 text-lg sm:text-2xl font-bold transition-opacity duration-500"
				style={{ opacity: fading ? 1 : 0, pointerEvents: fading ? "auto" : "none" }}
			>
				{inDungeon ? "Returning to the island..." : "Entering the dungeon..."}
			</div>
		</div>
	);
}
