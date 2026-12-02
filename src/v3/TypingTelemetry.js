// ===================================================================
// TYPING TELEMETRY — continuous flow physics & semantic stroke brain
// ===================================================================
// Pure JS (zero DOM/Audio dependencies) so the exact same module powers
// DaySay's Focus Mode, synesthetic-typing v3, and any future Typing Tutor.
//
// Tracks real-time momentum (`flow`: 0..1) with a natural ember cooldown,
// WPM, rhythm steadiness, word length, QWERTY spatial stereo pan, and
// semantic key classification (letter, vowel, word, punctuation, newline,
// delete, paste).
// ===================================================================

const QWERTY_COLUMNS = [
	'1qaz',
	'2wsx',
	'3edc',
	'4rfv',
	'5tgb',
	'6yhn',
	'7ujm',
	'8ik,',
	'9ol.',
	'0p;/'
];

const QWERTY_PAN = {};
QWERTY_COLUMNS.forEach((col, i) => {
	const pan = ((i / (QWERTY_COLUMNS.length - 1)) * 2 - 1) * 0.28;
	for (const ch of col) QWERTY_PAN[ch] = pan;
});

const PUNCTUATION = new Set(['.', '!', '?', ',', ';', ':']);
const VOWELS = new Set(['a', 'e', 'i', 'o', 'u']);

function clamp(v, lo, hi) {
	return Math.max(lo, Math.min(hi, v));
}

function nowMs() {
	return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

export class TypingTelemetry {
	constructor(options = {}) {
		this.graceHoldMs = options.graceHoldMs ?? 650;
		this.coolRate = options.coolRate ?? 0.5;
		this.now = options.now || nowMs;

		this.flow = 0; // 0..1 continuous momentum
		this.pulse = 0; // 0..1 instantaneous stroke impulse
		this.wpm = 0;
		this.combo = 0;
		this.wordLen = 0;
		this.keystrokes = 0;
		this.intervals = [];
		this.lastStrokeAt = 0;
		this.listeners = new Set();
	}

	/**
	 * Subscribe to normalized typing telemetry events (`stroke`, `judgement`).
	 * @param {(type: string, payload: object) => void} fn
	 * @returns {() => void} unsubscribe
	 */
	subscribe(fn) {
		this.listeners.add(fn);
		return () => this.listeners.delete(fn);
	}

	emit(type, payload) {
		for (const fn of this.listeners) fn(type, payload);
	}

	/**
	 * Record a keystroke or paste event and emit a normalized stroke context.
	 * @param {{ key?: string, char?: string, caret?: { x: number, y: number } | null, isDelete?: boolean, isPaste?: boolean }} input
	 */
	recordStroke({ key = '', char = '', caret = null, isDelete = false, isPaste = false } = {}) {
		const now = this.now();
		const dt = this.lastStrokeAt ? now - this.lastStrokeAt : 420;
		this.lastStrokeAt = now;

		if (!isDelete && dt > 25 && dt < 2200) {
			this.intervals.push(dt);
			if (this.intervals.length > 14) this.intervals.shift();
		}

		const avgDt = this.intervals.length
			? this.intervals.reduce((a, b) => a + b, 0) / this.intervals.length
			: 420;
		this.wpm = this.intervals.length >= 2 ? Math.round(clamp(60000 / (avgDt * 5), 0, 180)) : 0;

		if (!isDelete) {
			const speedBoost = clamp(1 - (dt - 65) / 520, 0.14, 1);
			const gain = 0.048 + speedBoost * 0.076;
			this.flow = clamp(this.flow + gain * (1 - this.flow * 0.34), 0, 1);
			this.pulse = 1;
			this.combo++;
			this.keystrokes++;
		} else {
			this.flow = clamp(this.flow * 0.94, 0, 1);
			this.wordLen = Math.max(0, this.wordLen - 1);
		}

		const ch = String(char || key || '').toLowerCase();
		const pan = QWERTY_PAN[ch] ?? (Math.random() - 0.5) * 0.22;
		const isVowel = VOWELS.has(ch);
		const isSpace = key === ' ' || char === ' ';
		const isEnter = key === 'Enter';
		const isPunct = PUNCTUATION.has(key) || PUNCTUATION.has(char);

		let kind = 'letter';
		if (isPaste) kind = 'paste';
		else if (isDelete) kind = 'delete';
		else if (isEnter) kind = 'newline';
		else if (isSpace) kind = 'word';
		else if (isPunct) kind = 'punctuation';

		const completedWordLen = isSpace || isEnter || isPunct ? this.wordLen : 0;
		if (isSpace || isEnter || isPunct) this.wordLen = 0;
		else if (!isDelete && key.length === 1) this.wordLen++;

		const ctx = {
			key,
			char: char || key,
			kind,
			isVowel,
			pan,
			caret,
			flow: this.flow,
			tier: this.getTier(),
			wpm: this.wpm,
			combo: this.combo,
			wordLen: completedWordLen,
			dt,
			timestamp: now
		};

		this.emit('stroke', ctx);
		return ctx;
	}

	/**
	 * Tutor / rhythm-game hook (hit-confirm / miss feedback).
	 * @param {'hit' | 'perfect' | 'miss'} type
	 * @param {{ x: number, y: number } | null} caret
	 */
	emitJudgement(type, caret = null) {
		this.emit('judgement', { type, caret, flow: this.flow, combo: this.combo });
	}

	/**
	 * Advance continuous ember decay by `dtSec` seconds.
	 * @param {number} dtSec
	 * @returns {number} updated flow (0..1)
	 */
	tick(dtSec) {
		const idleMs = this.lastStrokeAt ? this.now() - this.lastStrokeAt : 9999;
		const rate = idleMs > this.graceHoldMs ? this.coolRate : 0.14;
		this.flow = Math.max(
			0,
			this.flow - this.flow * rate * dtSec - (idleMs > 900 ? 0.04 * dtSec : 0)
		);
		this.pulse = Math.max(0, this.pulse - this.pulse * 8.5 * dtSec);

		if (idleMs > 2400) {
			this.wpm = Math.max(0, Math.round(this.wpm * (1 - 2.2 * dtSec)));
			if (idleMs > 3200) {
				this.combo = 0;
				this.intervals.length = 0;
			}
		}

		return this.flow;
	}

	/**
	 * Human-readable atmospheric tier for subtle telemetry or styling.
	 * @returns {'still' | 'gentle' | 'warm' | 'flowing' | 'sparkstorm'}
	 */
	getTier() {
		if (this.flow < 0.06) return 'still';
		if (this.flow < 0.28) return 'gentle';
		if (this.flow < 0.56) return 'warm';
		if (this.flow < 0.8) return 'flowing';
		return 'sparkstorm';
	}

	reset() {
		this.flow = 0;
		this.pulse = 0;
		this.wpm = 0;
		this.combo = 0;
		this.wordLen = 0;
		this.intervals.length = 0;
		this.lastStrokeAt = 0;
	}
}

export default TypingTelemetry;
