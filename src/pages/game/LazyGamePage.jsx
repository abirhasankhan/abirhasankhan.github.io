// Loads the game only when /play is opened, so three.js stays out of the
// main site bundle.
import { Suspense, lazy } from "react";

const GamePage = lazy(() => import("./GamePage"));

export default function LazyGamePage() {
	return (
		<Suspense
			fallback={
				<div className="fixed inset-0 flex items-center justify-center bg-gray-900 text-green-400 font-mono animate-pulse">
					[LOADING WORLD...]
				</div>
			}
		>
			<GamePage />
		</Suspense>
	);
}
