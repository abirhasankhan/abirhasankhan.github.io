import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { HashRouter as Router, Routes, Route } from "react-router-dom";

import "./index.css";
import App from "./App";
import Portfolio from "./pages/Portfolio";
import Jobakun from "./pages/Jobakun";
import SprozPlayerPage from "./pages/wp-plugin/SprozPlayerPage";


createRoot(document.getElementById("root")).render(
	<StrictMode>
		<Router>
			<Routes>
				<Route path="/" element={<App />}>
					{/* One-page portfolio */}
					<Route index element={<Portfolio />} />

					{/* {Plugin route} */}
					<Route
						path="/sproz-music-player"
						element={<SprozPlayerPage />}
					/>
				</Route>

				{/* Standalone page: has its own navbar and audio, so it sits outside the App layout */}
				<Route path="/jobakun" element={<Jobakun />} />
			</Routes>
		</Router>
	</StrictMode>,
);
