// The dungeon's HUD: health, the quest tracker, the dragon's health bar,
// dialogue, prompts and an attack button for touch screens.
import { Swords, LogOut } from "lucide-react";
import { OBJECTIVES, STAGE } from "./quest";
import { PLAYER_MAX_HP } from "./state";

const panel = "bg-gray-950/80 border-2 border-purple-500/70 text-purple-100 rounded-lg";

export default function DungeonHud({ hud, api, onLeave }) {
	if (!hud) return null;
	const hpPct = (hud.hp / PLAYER_MAX_HP) * 100;
	const objective =
		hud.stage === STAGE.GHOSTS
			? `${OBJECTIVES[hud.stage]} (${3 - hud.ghostsLeft}/3)`
			: OBJECTIVES[hud.stage];

	return (
		<>
			{/* Red flash when hurt */}
			<div
				className="absolute inset-0 z-20 pointer-events-none transition-opacity duration-150"
				style={{
					opacity: hud.hurt ? 1 : 0,
					boxShadow: "inset 0 0 120px 30px rgba(220, 38, 38, 0.55)",
				}}
			/>

			{/* Health and quest */}
			<div className="absolute top-0 left-0 z-30 p-3 sm:p-4 font-mono pointer-events-none w-[min(22rem,70vw)]">
				<div className={`${panel} px-3 py-2`}>
					<div className="flex items-center justify-between text-xs font-bold">
						<span>❤️ HP</span>
						<span>
							{hud.hp}/{PLAYER_MAX_HP}
						</span>
					</div>
					<div className="mt-1 h-2.5 rounded bg-gray-800 overflow-hidden">
						<div
							className="h-full transition-all duration-200"
							style={{
								width: `${hpPct}%`,
								background: hpPct > 50 ? "#22c55e" : hpPct > 25 ? "#eab308" : "#ef4444",
							}}
						/>
					</div>
					<div className="mt-2 text-[10px] tracking-widest text-purple-300">
						📜 QUEST · {hud.room.toUpperCase()}
					</div>
					<div className="text-xs sm:text-sm font-bold leading-snug">{objective}</div>
					{hud.hasKey && hud.stage <= STAGE.GATE && (
						<div className="text-[11px] text-yellow-300 mt-0.5">🗝️ Rune Key</div>
					)}
				</div>
			</div>

			{/* Leave */}
			<div className="absolute top-0 right-0 z-30 p-3 sm:p-4 font-mono">
				<button
					onClick={onLeave}
					className={`${panel} flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-bold hover:text-white hover:scale-105 transition`}
				>
					<LogOut size={16} />
					<span className="hidden sm:inline">[LEAVE DUNGEON]</span>
				</button>
			</div>

			{/* Dragon's health */}
			{hud.boss && (
				<div className="absolute top-24 sm:top-6 left-1/2 -translate-x-1/2 z-30 w-[min(28rem,80vw)] font-mono pointer-events-none">
					<div className="text-center text-xs sm:text-sm font-bold text-red-300 drop-shadow">
						🐉 IGNAROK THE BUG DRAGON
					</div>
					<div className="mt-1 h-3 rounded border border-red-900 bg-gray-900 overflow-hidden">
						<div
							className="h-full bg-gradient-to-r from-red-600 to-orange-400 transition-all duration-200"
							style={{ width: `${(hud.boss.hp / hud.boss.max) * 100}%` }}
						/>
					</div>
				</div>
			)}

			{/* Short messages */}
			{hud.toast && !hud.dialog && (
				<div className="absolute top-1/3 left-1/2 -translate-x-1/2 z-30 font-mono pointer-events-none">
					<div className={`${panel} px-4 py-2 text-sm sm:text-base font-bold text-center`}>
						{hud.toast}
					</div>
				</div>
			)}

			{hud.dead && (
				<div className="absolute inset-0 z-30 flex items-center justify-center pointer-events-none">
					<div className="font-mono text-3xl sm:text-5xl font-bold text-red-500 drop-shadow-lg animate-pulse">
						DEFEATED
					</div>
				</div>
			)}

			{/* Dialogue */}
			{hud.dialog && (
				<div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-40 w-[min(40rem,94vw)] font-mono">
					<button
						onClick={() => api.current?.advanceDialog()}
						className={`${panel} w-full text-left px-4 sm:px-5 py-3 sm:py-4 shadow-2xl hover:border-purple-300 transition`}
					>
						<div className="text-xs sm:text-sm font-bold text-yellow-300">{hud.dialog.speaker}</div>
						<div className="mt-1 text-sm sm:text-base leading-relaxed">{hud.dialog.text}</div>
						<div className="mt-2 text-right text-[10px] sm:text-xs text-purple-300 animate-pulse">
							{hud.dialog.last ? "[E] close" : "[E] next ▶"}
						</div>
					</button>
				</div>
			)}

			{/* Prompt */}
			{hud.prompt && !hud.dialog && (
				<div className="absolute bottom-24 left-1/2 -translate-x-1/2 z-30 font-mono">
					<button
						onClick={() => api.current?.interact()}
						className={`${panel} px-4 py-2 font-bold text-sm sm:text-base animate-bounce`}
					>
						{hud.prompt}
					</button>
				</div>
			)}

			{/* Attack */}
			{!hud.dialog && (
				<div className="absolute bottom-4 right-4 z-30 flex flex-col items-center gap-1 font-mono">
					<button
						onPointerDown={(e) => {
							e.preventDefault();
							api.current?.attack();
						}}
						className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-red-700/90 border-4 border-red-300 text-white flex items-center justify-center shadow-xl active:scale-90 transition"
						aria-label="Attack"
					>
						<Swords size={30} />
					</button>
					<span className="hidden sm:block text-[10px] text-purple-200">SPACE</span>
				</div>
			)}
			{!hud.dialog && (
				<div className="hidden sm:block absolute bottom-4 left-4 z-30 font-mono text-[11px] text-purple-200/80 pointer-events-none">
					WASD / click to move · SPACE attack · E talk
				</div>
			)}
		</>
	);
}
