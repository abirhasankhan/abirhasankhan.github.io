// pages/Portfolio.jsx
import { useState } from "react";
import { useOutletContext } from "react-router-dom";

import HeroSection from "../components/HeroSection";
import AboutSection from "../components/AboutSection";
import ProjectsSection from "../components/ProjectsSection";
import ContactSection from "../components/ContactSection";
import FireflyLayer from "../components/FireflyLayer";

const Portfolio = () => {
	// Active-section tracking and scrolling live in App
	const { darkMode, scrollToSection } = useOutletContext();
	// eslint-disable-next-line no-unused-vars -- used by the commented-out firefly toggle/counter below
	const [firefliesOn, setFirefliesOn] = useState(true);
	// eslint-disable-next-line no-unused-vars
	const [firefliesCount, setFirefliesCount] = useState(20);

	return (
		<div
			className={`min-h-screen transition-all duration-500 ${
				darkMode
					? "bg-gray-900 text-green-400"
					: "bg-amber-50 text-purple-900"
			}`}
		>
			{/* Firefly Toggle */}
			{/* <button
				className="fixed top-4 right-4 z-50 px-4 py-2 text-xs font-semibold rounded bg-black/50 text-white"
				onClick={() => setFirefliesOn((prev) => !prev)}
			>
				{firefliesOn
					? "Catch All Fireflies 🪰"
					: "Release Fireflies ✨"}
			</button> */}

			{/* Firefly Count */}
			{/* <p className="fixed top-4 left-4 z-50 bg-black/40 px-3 py-1 text-white text-xs rounded">
				🪰 Fireflies caught: {20 - firefliesCount}
			</p> */}

			{/* Fireflies */}
			<FireflyLayer
				darkMode={darkMode}
				enabled={firefliesOn}
				onUpdateCount={(count) => setFirefliesCount(count)}
			/>

			{/* Retro Grid Background */}
			<div className="fixed inset-0 opacity-10 pointer-events-none">
				<div
					className={`w-full h-full ${
						darkMode
							? "bg-gradient-to-br from-purple-900 via-blue-900 to-teal-900"
							: "bg-gradient-to-br from-pink-300 via-purple-300 to-indigo-400"
					}`}
					style={{
						backgroundImage: `linear-gradient(${
							darkMode ? "#10b981" : "#8b5cf6"
						} 1px, transparent 1px), linear-gradient(90deg, ${
							darkMode ? "#10b981" : "#8b5cf6"
						} 1px, transparent 1px)`,
						backgroundSize: "50px 50px",
					}}
				></div>
			</div>

			<HeroSection
				darkMode={darkMode}
				scrollToSection={scrollToSection}
			/>
			<AboutSection darkMode={darkMode} />
			<ProjectsSection darkMode={darkMode} />
			<ContactSection darkMode={darkMode} />

			<style>{`
				@keyframes slideIn {
					from {
						width: 0%;
					}
					to {
						width: var(--target-width);
					}
				}
				@keyframes fadeIn {
					from {
						opacity: 0;
						transform: translateY(20px);
					}
					to {
						opacity: 1;
						transform: translateY(0);
					}
				}
				.animate-fade-in {
					animation: fadeIn 1s ease-out;
				}
			`}</style>
		</div>
	);
};

export default Portfolio;
