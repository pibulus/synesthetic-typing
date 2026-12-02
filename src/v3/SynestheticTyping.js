// ===================================================================
// SYNESTHETIC TYPING ENGINE v3 — Unified Visual, Acoustic & Atmosphere Core
// ===================================================================
// Drop-in zero-dependency facade wiring:
//   1. TypingTelemetry   (continuous flow physics, WPM, semantic events)
//   2. VisualStage       (single HiDPI Canvas 2D pooled particles + ribbon)
//   3. AcousticStage     (humanized mechanical + Weightless felt/dream synth)
//   4. AtmosphereBridge  (pushes --typing-flow / --typing-pulse / --typing-hue
//                         & caret coordinates to CSS; auto-sleeps when idle)
//
// Safe on mobile virtual keyboards (beforeinput fallback with 34ms dedup guard),
// zero DOM mutations when measuring caret (preserves undo stack & IME), and
// respects prefers-reduced-motion cleanly.
// ===================================================================

import { TypingTelemetry } from './TypingTelemetry.js';
import { VisualStage } from './VisualStage.js';
import { AcousticStage } from './AcousticStage.js';
import { rollSessionFate } from './sessionFate.js';

const INPUT_GUARD_MS = 34;

/**
 * Measure exact visual caret point inside a contenteditable or input element
 * WITHOUT mutating the DOM (safe for undo history and mobile IME).
 * @param {HTMLElement} el
 * @returns {{ x: number, y: number }}
 */
export function getCaretPoint(el) {
	if (!el || typeof window === 'undefined') return { x: 0, y: 0 };

	if (el.isContentEditable) {
		const sel = window.getSelection();
		if (sel && sel.rangeCount > 0) {
			const range = sel.getRangeAt(0).cloneRange();
			let rects = range.getClientRects();
			if (rects.length > 0) {
				const r = rects[rects.length - 1];
				if (r.left || r.top) return { x: r.right, y: r.top + r.height * 0.5 };
			}
			// Expand 1 char backward on the cloned range to measure glyph box cleanly
			if (range.startContainer.nodeType === Node.TEXT_NODE && range.startOffset > 0) {
				range.setStart(range.startContainer, range.startOffset - 1);
				rects = range.getClientRects();
				if (rects.length > 0) {
					const r = rects[rects.length - 1];
					return { x: r.right, y: r.top + r.height * 0.5 };
				}
			}
			const r = range.getBoundingClientRect();
			if (r.left || r.top) return { x: r.left, y: r.top + (r.height || 24) * 0.5 };
		}
	}

	const box = el.getBoundingClientRect();
	return { x: box.left + 18, y: box.top + 22 };
}

export class SynestheticTyping {
	/**
	 * @param {object} options
	 * @param {HTMLElement} options.editorEl
	 * @param {HTMLCanvasElement} [options.canvas]
	 * @param {HTMLElement} [options.atmosphereTarget]
	 * @param {string} [options.themeName='peach']
	 * @param {string} [options.skyPhase='golden']
	 * @param {'musical' | 'thock' | 'dream'} [options.soundMode='musical']
	 * @param {boolean} [options.visualsEnabled=true]
	 * @param {() => boolean} [options.isSoundEnabled]
	 * @param {() => boolean} [options.isRadioPlaying]
	 * @param {object | null} [options.typewriterService]
	 * @param {(state: { flow: number, tier: string, wpm: number, caret: { x: number, y: number } | null }) => void} [options.onFrame]
	 */
	constructor(options = {}) {
		this.editorEl = options.editorEl || null;
		this.atmosphereTarget = options.atmosphereTarget || null;
		this.onFrame = options.onFrame || null;

		this.skyPhase = options.skyPhase || 'golden';
		this.fate = options.fate || rollSessionFate({ skyPhase: this.skyPhase });

		this.telemetry = new TypingTelemetry();
		this.visuals = options.canvas
			? new VisualStage(options.canvas, {
					themeName: options.themeName || 'peach',
					fate: this.fate,
					enabled: options.visualsEnabled ?? true
				})
			: null;
		this.acoustics = new AcousticStage({
			mode: options.soundMode || 'musical',
			skyPhase: this.skyPhase,
			fate: this.fate,
			isEnabled: options.isSoundEnabled,
			isRadioPlaying: options.isRadioPlaying,
			typewriterService: options.typewriterService
		});

		this.visualsEnabled = options.visualsEnabled ?? true;
		this.paused = false;
		this.rafId = null;
		this.lastFrameAt = 0;
		this.lastKeydownAt = 0;
		this.lastCaret = null;
		this.lastTier = 'still';
		this.lastActive = false;

		this.telemetry.subscribe((type, payload) => {
			if (type === 'stroke') {
				if (this.visualsEnabled) this.visuals?.onStroke(payload);
				this.acoustics?.onStroke(payload);
			} else if (type === 'judgement') {
				if (this.visualsEnabled) this.visuals?.onJudgement(payload);
			}
		});
	}

	warm() {
		this.acoustics?.warm();
	}

	setTheme(themeName, customColors = null) {
		this.visuals?.setTheme(themeName, customColors);
	}

	setSkyPhase(phase) {
		if (phase) this.skyPhase = phase;
		this.acoustics?.setSkyPhase(phase);
	}

	getFate() {
		return this.fate;
	}

	/**
	 * Roll a fresh Session Fate (new key, scale, acoustic timbre, drift & charms).
	 * @param {{ previewSound?: boolean }} [opts]
	 */
	rerollFate({ previewSound = false } = {}) {
		this.fate = rollSessionFate({
			skyPhase: this.skyPhase,
			previous: this.fate
		});
		this.visuals?.setFate(this.fate);
		this.acoustics?.setFate(this.fate);
		if (previewSound) {
			this.acoustics?.playTuningChord();
		}
		return this.fate;
	}

	setSoundMode(mode) {
		this.acoustics?.setMode(mode);
	}

	setVisualsEnabled(enabled) {
		this.visualsEnabled = Boolean(enabled);
		this.visuals?.setEnabled(this.visualsEnabled);
		if (!this.visualsEnabled) {
			this.pushAtmosphere(0, 0, null);
		}
	}

	setPaused(paused) {
		this.paused = Boolean(paused);
		if (this.paused) {
			this.visuals?.clear();
			this.telemetry.reset();
			this.pushAtmosphere(0, 0, null);
		}
	}

	/**
	 * Handle desktop/hardware keyboard `keydown` — schedules caret read on the
	 * next animation frame AFTER the character lands so sparks sit on the ink.
	 * @param {KeyboardEvent} e
	 */
	handleKeydown(e) {
		if (this.paused || !e || e.defaultPrevented || e.isComposing) return;
		if (e.metaKey || e.ctrlKey || e.altKey) return;

		const key = e.key;
		const isPrintable = key && key.length === 1;
		const isSpecial = key === 'Enter' || key === 'Backspace' || key === 'Delete';
		if (!isPrintable && !isSpecial) return;

		this.lastKeydownAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
		const isDelete = key === 'Backspace' || key === 'Delete';

		// Unlock Web Audio synchronously inside the user-gesture call stack (critical on iOS Safari)
		this.acoustics?.warm();

		this._triggerStroke({ key, char: isPrintable ? key : '', isDelete });
	}

	/**
	 * Mobile virtual keyboard fallback (`beforeinput`) when `keydown` sends
	 * `Unidentified` or skips key events. Deduped by 34ms guard.
	 * @param {InputEvent} e
	 */
	handleBeforeInput(e) {
		if (this.paused || !e || e.defaultPrevented || e.isComposing) return;
		const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
		if (now - this.lastKeydownAt < INPUT_GUARD_MS) return;

		let key = '';
		let isDelete = false;
		if (
			e.inputType === 'deleteContentBackward' ||
			e.inputType === 'deleteContentForward' ||
			e.inputType === 'deleteByCut'
		) {
			key = 'Backspace';
			isDelete = true;
		} else if (e.inputType === 'insertParagraph' || e.inputType === 'insertLineBreak') {
			key = 'Enter';
		} else if (
			(e.inputType === 'insertText' || e.inputType === 'insertCompositionText') &&
			e.data
		) {
			key = e.data[e.data.length - 1];
		} else {
			return;
		}

		this.lastKeydownAt = now;
		this.acoustics?.warm();
		this._triggerStroke({ key, char: isDelete || key === 'Enter' ? '' : key, isDelete });
	}

	handlePaste() {
		if (this.paused) return;
		this._triggerStroke({ key: 'Enter', char: '', isPaste: true });
	}

	_triggerStroke({ key, char, isDelete = false, isPaste = false }) {
		if (typeof requestAnimationFrame === 'undefined') return;
		requestAnimationFrame(() => {
			if (this.paused || !this.editorEl) return;
			const caret = getCaretPoint(this.editorEl);
			this.lastCaret = caret;
			this.telemetry.recordStroke({ key, char, caret, isDelete, isPaste });
			this.ensureLoop();
		});
	}

	pushAtmosphere(flow, pulse, caret) {
		const visualFlow = this.visualsEnabled ? flow : 0;
		const visualPulse = this.visualsEnabled ? pulse : 0;

		if (this.atmosphereTarget) {
			const s = this.atmosphereTarget.style;
			s.setProperty('--typing-flow', visualFlow.toFixed(3));
			s.setProperty('--typing-pulse', visualPulse.toFixed(3));
			s.setProperty('--typing-hue', `${(visualFlow * 16).toFixed(1)}deg`);
			if (this.visualsEnabled && caret) {
				s.setProperty('--caret-x', `${Math.round(caret.x)}px`);
				s.setProperty('--caret-y', `${Math.round(caret.y)}px`);
			}
		}

		// Notify Svelte ONLY when tier or active-flow state flips (avoids 60fps re-renders!)
		const tier = this.visualsEnabled ? this.telemetry.getTier() : 'still';
		const active = visualFlow > 0.04;
		if (tier !== this.lastTier || active !== this.lastActive) {
			this.lastTier = tier;
			this.lastActive = active;
			this.onFrame?.({
				flow: visualFlow,
				tier,
				active,
				wpm: this.telemetry.wpm,
				caret
			});
		}
	}

	ensureLoop() {
		if (this.rafId || typeof requestAnimationFrame === 'undefined') return;
		this.lastFrameAt = performance.now();

		const tick = (now) => {
			const dt = Math.max(0, Math.min(0.05, (now - this.lastFrameAt) / 1000));
			this.lastFrameAt = now;

			const flow = this.telemetry.tick(dt);
			const hasVisuals = this.visualsEnabled ? (this.visuals?.updateAndRender(dt) ?? false) : false;

			this.pushAtmosphere(flow, this.telemetry.pulse, this.lastCaret);

			if (hasVisuals || flow > 0.004 || this.telemetry.pulse > 0.004) {
				this.rafId = requestAnimationFrame(tick);
			} else {
				this.rafId = null;
				this.pushAtmosphere(0, 0, this.lastCaret);
			}
		};

		this.rafId = requestAnimationFrame(tick);
	}

	destroy() {
		if (this.rafId && typeof cancelAnimationFrame !== 'undefined') {
			cancelAnimationFrame(this.rafId);
			this.rafId = null;
		}
		this.visuals?.destroy();
		this.acoustics?.destroy();
		this.pushAtmosphere(0, 0, null);
	}
}

export default SynestheticTyping;
