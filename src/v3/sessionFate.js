// ===================================================================
// SESSION FATE — generative tuning roller for SynestheticTyping v3
// ===================================================================
// Every writing session rolls a fresh, guaranteed-sweet musical & visual
// tuning from a curated parameter space (warm "couch brown" D3–A3 roots,
// consonant pentatonic/lydian/maj9/dorian/hirajoshi scales, 4 tactile
// acoustic timbres, 4 particle drift physics profiles, and 4 rare charm
// glyph families). Uses crypto entropy when available.
// ===================================================================

// Warm middle-low roots (MIDI note numbers: C4=60, D3=50..A3=57)
const ROOTS = [
	{ name: 'C', midi: 48 },
	{ name: 'D', midi: 50 },
	{ name: 'Eb', midi: 51 },
	{ name: 'F', midi: 53 },
	{ name: 'G', midi: 55 },
	{ name: 'A', midi: 57 },
	{ name: 'Bb', midi: 58 }
];

// Curated consonant scales (semitone offsets across ~2 octaves — zero ugly clashes)
const MODES = {
	pentatonic: {
		label: 'major penta',
		intervals: [0, 2, 4, 7, 9, 12, 14, 16, 19, 21]
	},
	lydian: {
		label: 'lydian',
		intervals: [0, 2, 4, 6, 7, 9, 11, 12, 14, 16]
	},
	maj9: {
		label: 'maj9',
		intervals: [0, 2, 4, 7, 11, 12, 14, 16, 19, 23]
	},
	dorian: {
		label: 'dorian',
		intervals: [0, 2, 3, 7, 9, 12, 14, 15, 19, 21]
	},
	hirajoshi: {
		label: 'hirajoshi',
		intervals: [0, 2, 3, 7, 8, 12, 14, 15, 19, 20]
	}
};

// Gentle sky-phase weighting (adds atmospheric intuition without locking variety)
const SKY_MODE_WEIGHTS = {
	dawn: ['lydian', 'pentatonic', 'maj9', 'hirajoshi'],
	morning: ['pentatonic', 'lydian', 'maj9'],
	afternoon: ['maj9', 'pentatonic', 'lydian', 'dorian'],
	golden: ['maj9', 'lydian', 'dorian', 'pentatonic'],
	dusk: ['dorian', 'hirajoshi', 'maj9', 'lydian'],
	night: ['hirajoshi', 'dorian', 'lydian', 'pentatonic']
};

// 4 warm acoustic timbre profiles (Weightless-inspired zero-asset synthesis)
export const VOICE_PROFILES = {
	felt: {
		id: 'felt',
		label: 'felt',
		attack: 0.012,
		decayMul: 1.0,
		baseLowpass: 1350,
		flowLowpass: 1850,
		delaySend: 0.38,
		bendCents: 0,
		partials: [
			{ r: 1, g: 1, t: 'sine' },
			{ r: 2, g: 0.14, t: 'triangle' },
			{ r: 0.5, g: 0.18, t: 'sine' }
		]
	},
	kalimba: {
		id: 'kalimba',
		label: 'kalimba',
		attack: 0.005,
		decayMul: 0.78,
		baseLowpass: 1750,
		flowLowpass: 2200,
		delaySend: 0.34,
		bendCents: -8,
		partials: [
			{ r: 1, g: 1, t: 'sine' },
			{ r: 2.75, g: 0.14, t: 'sine' },
			{ r: 2, g: 0.08, t: 'triangle' }
		]
	},
	rhodes: {
		id: 'rhodes',
		label: 'rhodes',
		attack: 0.008,
		decayMul: 1.22,
		baseLowpass: 1600,
		flowLowpass: 2300,
		delaySend: 0.48,
		bendCents: 0,
		partials: [
			{ r: 1, g: 1, t: 'sine' },
			{ r: 2, g: 0.22, t: 'sine' },
			{ r: 3.01, g: 0.07, t: 'sine' }
		]
	},
	marimba: {
		id: 'marimba',
		label: 'marimba',
		attack: 0.004,
		decayMul: 0.68,
		baseLowpass: 1400,
		flowLowpass: 1900,
		delaySend: 0.26,
		bendCents: -14,
		partials: [
			{ r: 1, g: 1, t: 'triangle' },
			{ r: 3.98, g: 0.09, t: 'sine' },
			{ r: 0.5, g: 0.12, t: 'sine' }
		]
	}
};

// 4 subtle particle physics personalities (every roll stays readable & airy)
export const DRIFT_PROFILES = {
	buoyant: {
		id: 'buoyant',
		gravityMin: -28,
		gravityMax: -10,
		windX: -8,
		wobbleMin: 12,
		wobbleMax: 30,
		angleMin: -Math.PI * 0.94,
		angleMax: -Math.PI * 0.08
	},
	breeze: {
		id: 'breeze',
		gravityMin: -18,
		gravityMax: -4,
		windX: 28,
		wobbleMin: 16,
		wobbleMax: 38,
		angleMin: -Math.PI * 0.72,
		angleMax: -Math.PI * 0.05
	},
	firefly: {
		id: 'firefly',
		gravityMin: -14,
		gravityMax: 2,
		windX: 0,
		wobbleMin: 26,
		wobbleMax: 52,
		angleMin: -Math.PI * 0.98,
		angleMax: -Math.PI * 0.04
	},
	fountain: {
		id: 'fountain',
		gravityMin: 32,
		gravityMax: 68,
		windX: -6,
		wobbleMin: 8,
		wobbleMax: 20,
		angleMin: -Math.PI * 0.84,
		angleMax: -Math.PI * 0.18
	}
};

export const GLYPH_FAMILIES = {
	celestial: ['✦', '✧', '˚', '☾'],
	botanical: ['✿', '❀', '˚', '✦'],
	musical: ['♪', '♫', '✧', '˚'],
	ink: ['·', '◦', '✦', '⟡']
};

/**
 * Real-entropy unit random [0, 1) using Web Crypto when available.
 * @returns {number}
 */
export function entropyRandom() {
	try {
		if (typeof globalThis.crypto?.getRandomValues === 'function') {
			const buf = new Uint32Array(1);
			globalThis.crypto.getRandomValues(buf);
			return buf[0] / 0x100000000;
		}
	} catch {
		/* fallback */
	}
	return Math.random();
}

function pickRandom(arr, rng = entropyRandom) {
	return arr[Math.floor(rng() * arr.length)];
}

/**
 * Convert a MIDI root + semitone interval array into exact Hz frequencies.
 * @param {number} rootMidi
 * @param {number[]} intervals
 * @returns {number[]}
 */
export function buildScaleFrequencies(rootMidi, intervals) {
	return intervals.map((semi) =>
		Number((440 * Math.pow(2, (rootMidi + semi - 69) / 12)).toFixed(2))
	);
}

/**
 * Roll a fresh, guaranteed-lush session tuning (key + scale + timbre + drift + charms).
 * Optionally avoids repeating the exact previous root/timbre when re-rolling mid-session.
 *
 * @param {{ skyPhase?: string, previous?: { rootName?: string, timbreId?: string } | null, rng?: () => number }} [opts]
 */
export function rollSessionFate({
	skyPhase = 'golden',
	previous = null,
	rng = entropyRandom
} = {}) {
	const modePool = SKY_MODE_WEIGHTS[skyPhase] || Object.keys(MODES);
	const modeId = pickRandom(modePool, rng);
	const mode = MODES[modeId] || MODES.pentatonic;

	const rootCandidates = previous?.rootName
		? ROOTS.filter((r) => r.name !== previous.rootName)
		: ROOTS;
	const root = pickRandom(rootCandidates.length ? rootCandidates : ROOTS, rng);

	const timbreIds = Object.keys(VOICE_PROFILES);
	const timbreCandidates = previous?.timbreId
		? timbreIds.filter((t) => t !== previous.timbreId)
		: timbreIds;
	const timbreId = pickRandom(timbreCandidates.length ? timbreCandidates : timbreIds, rng);

	const driftId = pickRandom(Object.keys(DRIFT_PROFILES), rng);
	const glyphFamilyId = pickRandom(Object.keys(GLYPH_FAMILIES), rng);

	// Subtle per-session stereo shimmer delay (190ms–275ms) & slight prism hue offset
	const delayTime = Number((0.19 + rng() * 0.085).toFixed(3));
	const scale = buildScaleFrequencies(root.midi, mode.intervals);

	return {
		rootName: root.name,
		rootMidi: root.midi,
		modeId,
		modeLabel: mode.label,
		timbreId,
		timbre: VOICE_PROFILES[timbreId],
		driftId,
		drift: DRIFT_PROFILES[driftId],
		glyphFamilyId,
		glyphs: GLYPH_FAMILIES[glyphFamilyId],
		delayTime,
		scale,
		label: `${root.name} ${mode.label} · ${VOICE_PROFILES[timbreId].label}`
	};
}

export default rollSessionFate;
