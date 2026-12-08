// Shared state for the sky and weather: the time of day, the weather and
// what the volcano is doing. Effects read it every frame.

export const DAY_SECONDS = 300;
const WEATHER_ORDER = ["clear", "rain", "clear", "snow", "clear", "storm"];

// Shared, mutable world state read by every effect each frame
export function createEnv() {
	return {
		hour: 9,
		night: 0,
		weather: "clear",
		shown: "clear",
		weatherAmt: 0,
		weatherUntil: 40,
		weatherStep: 0,
		rainAmt: 0,
		snowAmt: 0,
		flash: 0,
		eruption: 0,
		region: "village",
		reportedTick: -1,
		reportedWeather: null,
	};
}

export function nextWeather(env, now) {
	env.weatherStep = (env.weatherStep + 1) % WEATHER_ORDER.length;
	env.weather = WEATHER_ORDER[env.weatherStep];
	env.weatherUntil = now + 35 + Math.random() * 30;
}
