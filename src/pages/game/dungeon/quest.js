// The dungeon's story. Each stage has an objective for the quest tracker;
// some begin with a few lines of dialogue.

export const STAGE = {
	MEET: 0,
	GHOSTS: 1,
	KEY: 2,
	GATE: 3,
	DRAGON: 4,
	CRYSTAL: 5,
	RETURN: 6,
	DONE: 7,
};

export const OBJECTIVES = [
	"Talk to the Keeper",
	"Banish the ghosts of the Haunted Crypt",
	"Defeat the Stone Golem and take the Rune Key",
	"Open the Dragon's Gate",
	"Slay Ignarok the Bug Dragon",
	"Pick up the Code Crystal",
	"Bring the Code Crystal back to the Keeper",
	"Quest complete! Take the portal home",
];

const KEEPER = "The Keeper";

export const DIALOGUE = {
	intro: [
		[KEEPER, "Welcome, traveller. I am the Keeper of this tower."],
		[
			KEEPER,
			"Ignarok the Bug Dragon has stolen the Code Crystal, the heart that powers Abir's portfolio.",
		],
		[
			KEEPER,
			"Without it, ghosts of legacy code haunt the crypt and bugs crawl through the caverns.",
		],
		[
			KEEPER,
			"Banish the three ghosts beyond this gate. Swing your sword with Space, or the ⚔ button.",
		],
	],
	ghostsDone: [
		[KEEPER, "The crypt falls silent. A gate grinds open to the west..."],
		[
			KEEPER,
			"The Stone Golem in the Crystal Cavern guards the Rune Key. Beware the slimes and imps!",
		],
	],
	key: [["Rune Key", "You picked up the Rune Key. It hums near the Dragon's Gate to the north."]],
	gate: [
		["Dragon's Gate", "The Rune Key turns. The gate opens... and something huge roars below."],
		[KEEPER, "Ignarok breathes fire after a mighty roar. Step aside when you hear it!"],
	],
	dragonDown: [["Ignarok", "Nooo... my beautiful bugs... The Code Crystal falls from its claws."]],
	crystal: [["Code Crystal", "The Code Crystal is yours! Bring it back to the Keeper."]],
	victory: [
		[KEEPER, "You did it! The Code Crystal is safe and the portfolio shines again."],
		[KEEPER, "You have earned the title of Dragon Slayer. Take the portal home, hero."],
	],
	defeated: [[KEEPER, "You were defeated... but my magic has brought you back. Try again!"]],
};
