// ===================================================================
// ACOUSTIC STAGE — Humanized tactile thock + Session Fate felt synth
// ===================================================================
// Zero-asset Web Audio engine combining:
//   1. Tactile Layer — uses DaySay's Cherry MX sample pack when decoded
//      (with micro-pitch jitter, speed softening & QWERTY stereo pan),
//      falling back instantly to a warm synthesized Topre/felt thock.
//   2. Musical Layer — driven by `sessionFate` (rolled root × consonant
//      scale × acoustic timbre: felt / kalimba / rhodes / marimba) with
//      analog speed-reactive lowpass filter tracking (slow = warm & cozy,
//      fast = bright & sparkling) routed through a lowpass stereo delay.
//
// Modes:
//   'musical' — Felt Musical (default): humanized tactile + flow-reactive
//               melodic whispers, word resonance & warm Enter/period chords
//   'thock'   — Tactile Only: humanized mechanical + QWERTY stereo pan
//   'dream'   — Dream Synth: full Rez / Tetris Effect harmonic instrument
// ===================================================================

import { rollSessionFate, VOICE_PROFILES } from './sessionFate.js';

const MIN_GAIN = 0.0001;

function rand(min, max) {
	return min + Math.random() * (max - min);
}

function pick(arr) {
	return arr[Math.floor(Math.random() * arr.length)];
}

function clamp(v, lo, hi) {
	return Math.max(lo, Math.min(hi, v));
}

function centsToRatio(cents) {
	return Math.pow(2, cents / 1200);
}

export class AcousticStage {
	/**
	 * @param {object} [options]
	 * @param {'musical' | 'thock' | 'dream'} [options.mode='musical']
	 * @param {object} [options.fate]
	 * @param {string} [options.skyPhase='golden']
	 * @param {() => boolean} [options.isEnabled]
	 * @param {() => boolean} [options.isRadioPlaying]
	 * @param {object | null} [options.typewriterService]
	 */
	constructor(options = {}) {
		this.mode = options.mode || 'musical';
		this.skyPhase = options.skyPhase || 'golden';
		this.fate = options.fate || rollSessionFate({ skyPhase: this.skyPhase });
		this.isEnabledFn = options.isEnabled || (() => true);
		this.isRadioPlayingFn = options.isRadioPlaying || (() => false);
		this.typewriterService = options.typewriterService || null;

		this.ctx = null;
		this.master = null;
		this.delayNode = null;
		this.delaySend = null;
		this.noiseBuffer = null;
		this.scaleIdx = 2; // Markov step-wise melody cursor
		this.activeVoices = 0;
		this.maxVoices = 18;
		this.primeAttempted = false;
		this.pendingTimers = new Set();
	}

	setMode(mode) {
		if (mode === 'musical' || mode === 'thock' || mode === 'dream') {
			this.mode = mode;
		}
	}

	setSkyPhase(phase) {
		if (phase) this.skyPhase = phase;
	}

	setFate(fate) {
		if (!fate) return;
		this.fate = fate;
		this.scaleIdx = 2;
		if (this.delayNode && this.ctx && Number.isFinite(fate.delayTime)) {
			try {
				this.delayNode.delayTime.setTargetAtTime(fate.delayTime, this.ctx.currentTime, 0.05);
			} catch {
				/* ignore */
			}
		}
	}

	warm() {
		if (!this.isEnabledFn()) return;
		if (!this.primeAttempted) {
			this.primeAttempted = true;
			this.typewriterService?.prime?.().catch?.(() => {});
		}
		this.ensureContext();
	}

	ensureContext() {
		if (typeof window === 'undefined' || !this.isEnabledFn()) return null;
		const AC = window.AudioContext || window.webkitAudioContext;
		if (!AC) return null;

		try {
			if (!this.ctx || this.ctx.state === 'closed') {
				this.ctx = new AC();
				this.master = this.ctx.createGain();
				this.master.gain.value = 0.72;

				if (typeof this.ctx.createDynamicsCompressor === 'function') {
					const comp = this.ctx.createDynamicsCompressor();
					comp.threshold.value = -19;
					comp.knee.value = 18;
					comp.ratio.value = 4;
					comp.attack.value = 0.003;
					comp.release.value = 0.08;
					this.master.connect(comp);
					comp.connect(this.ctx.destination);
				} else {
					this.master.connect(this.ctx.destination);
				}

				// 20-line lowpass stereo shimmer delay (zero external impulse files)
				const delay = this.ctx.createDelay(0.6);
				delay.delayTime.value = this.fate?.delayTime ?? 0.24;
				const fb = this.ctx.createGain();
				fb.gain.value = 0.27;
				const lp = this.ctx.createBiquadFilter();
				lp.type = 'lowpass';
				lp.frequency.value = 2000;
				const wet = this.ctx.createGain();
				wet.gain.value = 0.23;

				delay.connect(lp);
				lp.connect(fb);
				fb.connect(delay);
				lp.connect(wet);
				wet.connect(this.master);
				this.delayNode = delay;
				this.delaySend = delay;

				// Pre-bake 55ms decaying noise burst for instant zero-asset Topre thock
				const len = Math.floor(this.ctx.sampleRate * 0.055);
				this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
				const data = this.noiseBuffer.getChannelData(0);
				for (let i = 0; i < len; i++) {
					data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.22));
				}
			}

			if (this.ctx.state === 'suspended') {
				this.ctx.resume().catch(() => {});
				// Never queue oscillators into a suspended context (avoids activeVoices deadlock
				// and stacked chord blasts on resume). Next stroke plays cleanly once running.
				return null;
			}
			return this.ctx.state === 'running' ? this.ctx : null;
		} catch {
			return null;
		}
	}

	playSynthThock(pan = 0, flow = 0, variant = 'letter') {
		const ac = this.ensureContext();
		if (!ac || this.activeVoices >= this.maxVoices) return;
		const now = ac.currentTime;

		// Faster typing softens raw click slightly & lifts brightness gently
		const speedDuck = 1 - flow * 0.24;
		const pitchJitter = 1 + rand(-0.045, 0.045) + flow * 0.03;

		let output = this.master;
		if (typeof ac.createStereoPanner === 'function') {
			const panner = ac.createStereoPanner();
			panner.pan.value = clamp(pan, -0.35, 0.35);
			panner.connect(this.master);
			output = panner;
		}

		// 1. Keycap bottom-out body (warm woody/Topre pitch droop)
		const osc = ac.createOscillator();
		const bodyGain = ac.createGain();
		osc.type = variant === 'space' ? 'sine' : 'triangle';

		const baseFreq =
			variant === 'space' ? 132 : variant === 'enter' ? 158 : variant === 'delete' ? 118 : 206;
		osc.frequency.setValueAtTime(baseFreq * pitchJitter, now);
		osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.44 * pitchJitter, now + 0.042);

		const lvl =
			(variant === 'space' ? 0.13 : variant === 'enter' ? 0.15 : 0.09) *
			speedDuck *
			rand(0.88, 1.12);
		bodyGain.gain.setValueAtTime(MIN_GAIN, now);
		bodyGain.gain.exponentialRampToValueAtTime(lvl, now + 0.004);
		bodyGain.gain.exponentialRampToValueAtTime(MIN_GAIN, now + 0.055);

		osc.connect(bodyGain);
		bodyGain.connect(output);
		this.activeVoices++;
		osc.addEventListener(
			'ended',
			() => {
				this.activeVoices = Math.max(0, this.activeVoices - 1);
				osc.disconnect();
				bodyGain.disconnect();
				if (output !== this.master) output.disconnect();
			},
			{ once: true }
		);
		osc.start(now);
		osc.stop(now + 0.065);

		// 2. Soft felt-switch transient
		if (this.noiseBuffer) {
			const noise = ac.createBufferSource();
			noise.buffer = this.noiseBuffer;
			const bp = ac.createBiquadFilter();
			bp.type = 'bandpass';
			bp.frequency.value =
				(variant === 'space' ? 940 : variant === 'delete' ? 820 : 1820) * pitchJitter;
			bp.Q.value = 1.6;
			const nGain = ac.createGain();
			nGain.gain.setValueAtTime(0.068 * speedDuck * rand(0.85, 1.15), now);
			nGain.gain.exponentialRampToValueAtTime(MIN_GAIN, now + 0.032);

			noise.connect(bp);
			bp.connect(nGain);
			nGain.connect(output);
			noise.addEventListener(
				'ended',
				() => {
					noise.disconnect();
					bp.disconnect();
					nGain.disconnect();
				},
				{ once: true }
			);
			noise.start(now);
			noise.stop(now + 0.04);
		}
	}

	playTactile(key, pan, flow, kind) {
		const variant =
			kind === 'word'
				? 'space'
				: kind === 'newline'
					? 'enter'
					: kind === 'delete'
						? 'delete'
						: 'letter';

		// Prefer DaySay's real Cherry MX sample pack when decoded, with humanization!
		if (this.typewriterService?.isLoaded?.()) {
			const speedDuck = 1 - flow * 0.26;
			const modeGain = this.mode === 'dream' ? 0.55 : 0.92;
			Promise.resolve(
				this.typewriterService.playKey(key || 'a', {
					playbackRate: 1 + rand(-0.045, 0.045) + flow * 0.025,
					gainMultiplier: speedDuck * modeGain * rand(0.88, 1.12),
					pan
				})
			).catch(() => {});
			return;
		}

		// Instant zero-asset Topre fallback while samples decode (or offline)
		if (!this.primeAttempted) {
			this.primeAttempted = true;
			this.typewriterService?.prime?.().catch?.(() => {});
		}
		this.playSynthThock(pan, this.mode === 'dream' ? Math.min(1, flow + 0.45) : flow, variant);
	}

	playMusicalNote(
		freq,
		{ pan = 0, gain = 0.048, duration = 0.36, flow = 0, chime = false, sendDelay = null } = {}
	) {
		const ac = this.ensureContext();
		if (!ac || this.activeVoices >= this.maxVoices) return;
		const now = ac.currentTime;

		const timbre = this.fate?.timbre || VOICE_PROFILES.felt;
		const finalDuration = Math.max(0.12, duration * (timbre.decayMul || 1));

		// Auto-duck musical notes gently when SomaFM radio is playing
		const radioDuck = this.isRadioPlayingFn() ? 0.55 : 1.0;
		const finalGain = Math.max(MIN_GAIN, gain * radioDuck);

		let output = this.master;
		if (typeof ac.createStereoPanner === 'function') {
			const panner = ac.createStereoPanner();
			panner.pan.value = clamp(pan, -0.45, 0.45);
			panner.connect(this.master);
			output = panner;
		}

		// Speed-reactive analog lowpass filter tracking: slow = cozy, fast = sparkling!
		const startCutoff = clamp(
			(timbre.baseLowpass || 1400) + flow * (timbre.flowLowpass || 1900) + (chime ? 900 : 0),
			900,
			4600
		);
		const lp = ac.createBiquadFilter();
		lp.type = 'lowpass';
		lp.frequency.setValueAtTime(startCutoff, now);
		lp.frequency.exponentialRampToValueAtTime(
			Math.max(580, startCutoff * 0.38),
			now + finalDuration
		);
		lp.connect(output);

		let sendNode = null;
		const effectiveSend = (sendDelay ?? timbre.delaySend ?? 0.36) * (0.85 + flow * 0.35);
		if (this.delaySend && effectiveSend > 0) {
			sendNode = ac.createGain();
			sendNode.gain.value = clamp(effectiveSend * radioDuck, 0, 0.65);
			lp.connect(sendNode);
			sendNode.connect(this.delaySend);
		}

		const partials = chime
			? [
					{ r: 1, g: 1, t: 'sine' },
					{ r: 2, g: 0.22, t: 'sine' },
					{ r: 3.01, g: 0.06, t: 'sine' }
				]
			: timbre.partials || VOICE_PROFILES.felt.partials;

		const env = ac.createGain();
		env.gain.setValueAtTime(MIN_GAIN, now);
		env.gain.exponentialRampToValueAtTime(finalGain, now + (timbre.attack || 0.01));
		env.gain.exponentialRampToValueAtTime(MIN_GAIN, now + finalDuration);
		env.connect(lp);

		const detune = rand(-7, 7);
		let remaining = partials.length;
		this.activeVoices += remaining;

		partials.forEach(({ r, g, t }) => {
			const osc = ac.createOscillator();
			const pg = ac.createGain();
			osc.type = t;
			const startFreq = freq * r;
			osc.frequency.setValueAtTime(startFreq, now);
			if (timbre.bendCents) {
				osc.frequency.exponentialRampToValueAtTime(
					startFreq * centsToRatio(timbre.bendCents),
					now + Math.min(0.12, finalDuration)
				);
			}
			osc.detune.value = detune;
			pg.gain.value = g;
			osc.connect(pg);
			pg.connect(env);
			osc.addEventListener(
				'ended',
				() => {
					this.activeVoices = Math.max(0, this.activeVoices - 1);
					remaining--;
					osc.disconnect();
					pg.disconnect();
					if (remaining === 0) {
						env.disconnect();
						lp.disconnect();
						sendNode?.disconnect();
						if (output !== this.master) output.disconnect();
					}
				},
				{ once: true }
			);
			osc.start(now);
			osc.stop(now + finalDuration + 0.04);
		});
	}

	/**
	 * Play a soft 3-note tuning chord so you immediately hear a newly rolled Session Fate.
	 */
	playTuningChord() {
		if (!this.isEnabledFn() || this.mode === 'thock') return;
		this.warm();
		const scale = this.fate?.scale;
		if (!scale?.length) return;
		const notes = [scale[0], scale[2] || scale[1], scale[4] || scale[3]];
		notes.forEach((f, idx) => {
			this.schedule(() => {
				this.playMusicalNote(f, {
					pan: (idx - 1) * 0.22,
					gain: 0.044,
					duration: 0.62,
					flow: 0.45,
					chime: idx === 2,
					sendDelay: 0.46
				});
			}, idx * 58);
		});
	}

	nextScaleFreq(flow = 0, leap = false) {
		const scale = this.fate?.scale || [293.66, 329.63, 392.0, 440.0, 493.88, 587.33];
		const step = leap ? pick([-2, 2, 3]) : pick([-1, 1, 1, 0, -1, 2]);
		// Higher flow unlocks the luminous upper octave of the rolled scale
		const maxIdx =
			flow > 0.62 ? scale.length - 1 : flow > 0.32 ? scale.length - 3 : scale.length - 5;
		this.scaleIdx = clamp(this.scaleIdx + step, 0, Math.max(2, maxIdx));
		return scale[this.scaleIdx];
	}

	schedule(fn, delayMs) {
		const id = setTimeout(() => {
			this.pendingTimers.delete(id);
			fn();
		}, delayMs);
		this.pendingTimers.add(id);
	}

	onStroke(ctx) {
		if (!this.isEnabledFn()) return;
		const { kind, key, pan, flow, isVowel } = ctx;

		// 1. Tactile click/thock layer
		this.playTactile(key, pan, flow, kind);

		if (this.mode === 'thock') return;

		const scale = this.fate?.scale || [293.66, 329.63, 392.0, 440.0, 493.88, 587.33];

		// 2. Musical layer
		if (kind === 'delete') {
			this.playMusicalNote(scale[0] * 0.5, {
				pan,
				gain: 0.025,
				duration: 0.16,
				flow: 0,
				sendDelay: 0.1
			});
			return;
		}

		if (kind === 'newline' || kind === 'paste') {
			// Warm resolving 3-note arpeggio chord bloom
			[scale[0], scale[2], scale[4]].forEach((f, idx) => {
				this.schedule(() => {
					this.playMusicalNote(f, {
						pan: (idx - 1) * 0.22,
						gain: 0.04 + flow * 0.022,
						duration: 0.72,
						flow,
						chime: idx === 2 && flow > 0.5,
						sendDelay: 0.5
					});
				}, idx * 48);
			});
			return;
		}

		if (kind === 'punctuation') {
			if (key === '!') {
				this.playMusicalNote(scale[scale.length - 1], {
					pan,
					gain: 0.052,
					duration: 0.54,
					flow: Math.min(1, flow + 0.3),
					chime: true,
					sendDelay: 0.52
				});
				this.schedule(() => {
					this.playMusicalNote(scale[4], {
						pan: -pan,
						gain: 0.038,
						duration: 0.46,
						flow,
						sendDelay: 0.38
					});
				}, 44);
			} else if (key === '?') {
				this.playMusicalNote(scale[3], {
					pan,
					gain: 0.042,
					duration: 0.34,
					flow,
					sendDelay: 0.38
				});
				this.schedule(() => {
					this.playMusicalNote(scale[5], {
						pan: pan + 0.14,
						gain: 0.042,
						duration: 0.46,
						flow: Math.min(1, flow + 0.2),
						chime: true,
						sendDelay: 0.44
					});
				}, 65);
			} else {
				this.playMusicalNote(scale[0], {
					pan: 0,
					gain: 0.044,
					duration: 0.5,
					flow,
					sendDelay: 0.36
				});
			}
			return;
		}

		if (kind === 'word') {
			const f = this.nextScaleFreq(flow, flow > 0.55);
			this.playMusicalNote(f, {
				pan,
				gain: 0.032 + flow * 0.03,
				duration: 0.42 + flow * 0.22,
				flow,
				chime: flow > 0.65
			});
			// High-flow harmonic grace shimmer on word completions
			if (flow > 0.72 && Math.random() < 0.45) {
				const graceFreq = scale[Math.min(scale.length - 1, this.scaleIdx + 2)];
				this.schedule(() => {
					this.playMusicalNote(graceFreq, {
						pan: -pan * 0.6,
						gain: 0.024 + flow * 0.016,
						duration: 0.48,
						flow,
						chime: true,
						sendDelay: 0.52
					});
				}, 38);
			}
			return;
		}

		if (this.mode === 'dream') {
			const f = this.nextScaleFreq(flow, false);
			this.playMusicalNote(f, {
				pan,
				gain: 0.032 + flow * 0.026,
				duration: 0.28 + flow * 0.24,
				flow,
				chime: flow > 0.62
			});
		} else if (this.mode === 'musical') {
			// Cadence-gated melodic whispers: intimate at slow pace, singing in flow!
			const prob = flow < 0.2 ? 0.08 : isVowel ? 0.34 + flow * 0.44 : 0.08 + flow * 0.26;
			if (Math.random() < prob) {
				const f = this.nextScaleFreq(flow, false);
				this.playMusicalNote(f, {
					pan,
					gain: 0.022 + flow * 0.032,
					duration: 0.34 + flow * 0.28,
					flow,
					chime: flow > 0.72 && Math.random() < 0.46
				});
			}
		}
	}

	destroy() {
		this.pendingTimers.forEach((id) => clearTimeout(id));
		this.pendingTimers.clear();
		this.activeVoices = 0;
		if (this.ctx && this.ctx.state !== 'closed') {
			this.ctx.close().catch(() => {});
		}
		this.ctx = null;
		this.master = null;
		this.delayNode = null;
		this.delaySend = null;
	}
}

export default AcousticStage;
