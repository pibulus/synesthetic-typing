// ===================================================================
// VISUAL STAGE — HiDPI Canvas 2D pooled physics particle & ribbon layer
// ===================================================================
// Designed paper-first for warm cream (#fffef7) using Flexoki-calibrated
// pigments (no `mix-blend-mode: screen` washout). Auto-sleeps at 0% CPU
// when particles and flow return to rest.
//
// Whimsical progression driven by `flow` (0..1):
//   gentle     → quiet theme-tinted ink motes
//   warm       → hand-drawn 4-point astroid sparkles + buoyant pollen
//   flowing    → Flexoki Kodachrome prism blooms + petals, crescents,
//                rare tiny music notes & a soft silk caret ribbon
//   sparkstorm → luminous prism comet tail + rare paper ghost-echoes
// ===================================================================

import { DRIFT_PROFILES, GLYPH_FAMILIES } from './sessionFate.js';

// Flexoki-calibrated warm pigments — stay vibrant on #fffef7 cotton paper
const PRISM_PIGMENTS = [
	'#da702c', // persimmon
	'#d0a215', // marigold
	'#ce5d97', // dusty rose
	'#8b7ec8', // soft iris
	'#3aa99f', // muted teal
	'#879a39', // warm sage
	'#4385be', // horizon blue
	'#e8704a' // kodachrome coral
];

// Curated theme pigment families matching DaySay's 5 Soft Neo Toybrut vibes
const THEME_PALETTES = {
	peach: ['#f59e4b', '#f6a785', '#e8704a', '#d0a215', '#ce5d97'],
	mint: ['#3bb6a0', '#57c9a6', '#879a39', '#4385be', '#d0a215'],
	bubblegum: ['#ff6aa8', '#ff8fca', '#b49ae6', '#f59e4b', '#3aa99f'],
	lavender: ['#9b7ad8', '#b49ae6', '#ce5d97', '#4385be', '#57c9a6'],
	gilded: ['#d9982f', '#e6b54c', '#e8704a', '#ce5d97', '#3aa99f']
};

function rand(min, max) {
	return min + Math.random() * (max - min);
}

function pick(arr) {
	return arr[Math.floor(Math.random() * arr.length)];
}

function clamp(v, lo, hi) {
	return Math.max(lo, Math.min(hi, v));
}

export class VisualStage {
	constructor(canvas, options = {}) {
		this.canvas = canvas;
		this.ctx = canvas?.getContext?.('2d') || null;
		this.particles = [];
		this.pool = [];
		this.ribbonPoints = [];
		this.maxParticles = options.maxParticles ?? 240;
		this.themeName = options.themeName || 'peach';
		this.customColors = options.colors || null;
		this.drift = options.fate?.drift || DRIFT_PROFILES.buoyant;
		this.glyphs = options.fate?.glyphs || GLYPH_FAMILIES.celestial;
		this.enabled = options.enabled ?? true;
		this.dpr = 1;
		this.w = 0;
		this.h = 0;

		this._onResize = () => this.resize();
		if (typeof window !== 'undefined' && this.canvas) {
			this.resize();
			window.addEventListener('resize', this._onResize, { passive: true });
			window.visualViewport?.addEventListener('resize', this._onResize, { passive: true });
		}
	}

	resize() {
		if (!this.canvas || !this.ctx || typeof window === 'undefined') return;
		const rect = this.canvas.getBoundingClientRect();
		this.w = rect.width || window.innerWidth;
		this.h = rect.height || window.innerHeight;
		const isNarrow = this.w < 768;
		this.dpr = Math.min(window.devicePixelRatio || 1, isNarrow ? 1.5 : 2);
		this.maxParticles = isNarrow ? 110 : 240;
		this.canvas.width = Math.round(this.w * this.dpr);
		this.canvas.height = Math.round(this.h * this.dpr);
		this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
	}

	setTheme(themeName, customColors = null) {
		this.themeName = themeName || 'peach';
		this.customColors = Array.isArray(customColors) && customColors.length ? customColors : null;
	}

	setFate(fate) {
		if (!fate) return;
		this.drift = fate.drift || DRIFT_PROFILES.buoyant;
		this.glyphs = fate.glyphs || GLYPH_FAMILIES.celestial;
	}

	setEnabled(enabled) {
		this.enabled = Boolean(enabled);
		if (!this.enabled) this.clear();
	}

	pickColor(flow) {
		const themeCols = this.customColors || THEME_PALETTES[this.themeName] || THEME_PALETTES.peach;
		// Low flow: calm theme pigments. Higher flow: prism blooms organically!
		const prismChance = clamp((flow - 0.28) * 1.35, 0, 0.78);
		if (Math.random() < prismChance) return pick(PRISM_PIGMENTS);
		return pick(themeCols);
	}

	spawn(opts) {
		if (!this.enabled || this.particles.length >= this.maxParticles) return;
		const p = this.pool.pop() || {};
		p.x = opts.x;
		p.y = opts.y;
		p.vx = opts.vx ?? 0;
		p.vy = opts.vy ?? 0;
		p.drag = opts.drag ?? 0.94;
		p.gravity = opts.gravity ?? -18; // gentle upward buoyancy
		p.size = opts.size ?? 5;
		p.endSize = opts.endSize ?? p.size * 0.24;
		p.alpha = opts.alpha ?? 0.85;
		p.color = opts.color ?? '#f59e4b';
		p.shape = opts.shape ?? 'dot'; // dot | sparkle4 | ring | petal | crescent | glyph | ghost
		p.glyph = opts.glyph ?? '';
		p.rot = opts.rot ?? rand(0, Math.PI * 2);
		p.vrot = opts.vrot ?? rand(-2.1, 2.1);
		p.wobbleAmp = opts.wobbleAmp ?? rand(8, 28);
		p.wobbleFreq = opts.wobbleFreq ?? rand(3, 6.8);
		p.phase = rand(0, Math.PI * 2);
		p.life = 0;
		p.maxLife = opts.maxLife ?? rand(0.55, 1.05);
		p.twinkle = opts.twinkle ?? Math.random() < 0.55;
		this.particles.push(p);
	}

	onStroke(ctx) {
		if (!this.enabled || !ctx?.caret) return;
		const { caret, flow, kind, key, char, wordLen } = ctx;
		const { x, y } = caret;

		// Soft silk caret ribbon when in flow (skips line-wrap jumps during draw)
		if (flow > 0.4 && kind !== 'delete') {
			this.ribbonPoints.push({
				x,
				y: y + 4,
				life: 0,
				maxLife: 0.42 + flow * 0.36,
				color: this.pickColor(flow),
				width: 1.4 + flow * 2.4
			});
			if (this.ribbonPoints.length > 26) this.ribbonPoints.shift();
		}

		if (kind === 'delete') {
			// Forgiving warm inward-collapsing dust puff
			for (let i = 0; i < 4; i++) {
				const a = rand(0, Math.PI * 2);
				const r = rand(10, 22);
				this.spawn({
					x: x + Math.cos(a) * r,
					y: y + Math.sin(a) * r,
					vx: -Math.cos(a) * rand(22, 46),
					vy: -Math.sin(a) * rand(22, 46),
					drag: 0.88,
					gravity: 8,
					size: rand(2.5, 4.5),
					color: '#b7a99a',
					alpha: 0.52,
					shape: 'dot',
					maxLife: rand(0.28, 0.44)
				});
			}
			return;
		}

		if (kind === 'newline' || kind === 'paste') {
			// Enter / Paste: warm horizon shimmer wave that lets the line breathe
			const count = (kind === 'paste' ? 14 : 9) + Math.floor(flow * 10);
			for (let i = 0; i < count; i++) {
				const spreadX = rand(-44, 128);
				this.spawn({
					x: x + spreadX * 0.25,
					y: y + rand(-8, 6),
					vx: spreadX * rand(0.75, 1.55),
					vy: rand(-42, -10),
					drag: 0.92,
					gravity: -10,
					size: rand(3.5, 8.5),
					color: this.pickColor(Math.min(1, flow + 0.3)),
					alpha: rand(0.65, 0.95),
					shape: pick(['sparkle4', 'sparkle4', 'dot', 'petal', 'crescent']),
					maxLife: rand(0.65, 1.28)
				});
			}
			this.spawn({
				x,
				y,
				size: 6,
				endSize: 44 + flow * 32,
				color: this.pickColor(Math.min(1, flow + 0.2)),
				alpha: 0.36,
				shape: 'ring',
				maxLife: 0.62
			});
			return;
		}

		if (kind === 'punctuation') {
			if (key === '!') {
				// Exclamation: celebratory upward spark fountain
				for (let i = 0; i < 11 + Math.floor(flow * 7); i++) {
					const angle = rand(-Math.PI * 0.84, -Math.PI * 0.16);
					const spd = rand(56, 165);
					this.spawn({
						x: x + rand(-4, 4),
						y: y - 6,
						vx: Math.cos(angle) * spd,
						vy: Math.sin(angle) * spd,
						drag: 0.93,
						gravity: 112,
						size: rand(4, 9.5),
						color: this.pickColor(Math.min(1, flow + 0.35)),
						alpha: 0.94,
						shape: pick(['sparkle4', 'sparkle4', 'petal', 'dot']),
						maxLife: rand(0.62, 1.15)
					});
				}
			} else if (key === '?') {
				// Question: playful curling swirl of crescents & sparkles
				for (let i = 0; i < 8; i++) {
					const a = (i / 8) * Math.PI * 2 + rand(-0.2, 0.2);
					this.spawn({
						x: x + Math.cos(a) * 6,
						y: y + Math.sin(a) * 6 - 4,
						vx: Math.cos(a + 1.1) * rand(34, 74),
						vy: Math.sin(a + 1.1) * rand(34, 74) - 24,
						drag: 0.94,
						gravity: -22,
						wobbleAmp: rand(22, 42),
						size: rand(3.5, 7.5),
						color: this.pickColor(Math.min(1, flow + 0.25)),
						alpha: 0.86,
						shape: pick(['crescent', 'sparkle4', 'dot']),
						maxLife: rand(0.7, 1.15)
					});
				}
			} else {
				// Period / comma: quiet ink-drop ripple + 3 gentle motes
				this.spawn({
					x,
					y: y + 4,
					size: 4,
					endSize: 30 + flow * 20,
					color: this.pickColor(flow),
					alpha: 0.4,
					shape: 'ring',
					maxLife: 0.58
				});
				for (let i = 0; i < 3; i++) {
					this.spawn({
						x: x + rand(-8, 8),
						y: y + rand(-6, 4),
						vx: rand(-22, 22),
						vy: rand(-38, -14),
						size: rand(3, 6),
						color: this.pickColor(Math.min(1, flow + 0.15)),
						shape: pick(['sparkle4', 'dot']),
						maxLife: rand(0.55, 0.9)
					});
				}
			}
			return;
		}

		if (kind === 'word') {
			// Spacebar: organic sunlight "exhale" scaled by word length & flow
			const count = clamp(2 + Math.floor(wordLen * 0.35 + flow * 4), 2, 9);
			for (let i = 0; i < count; i++) {
				this.spawn({
					x: x + rand(-18, 6),
					y: y + rand(-14, 4),
					vx: rand(-34, 24),
					vy: rand(-62, -18) * (0.7 + flow * 0.55),
					drag: 0.95,
					gravity: -18,
					wobbleAmp: rand(16, 36),
					size: rand(3, 6.5 + flow * 4),
					color: this.pickColor(Math.min(1, flow + 0.12)),
					alpha: rand(0.55, 0.9),
					shape:
						Math.random() < 0.46 + flow * 0.34 ? 'sparkle4' : pick(['dot', 'petal', 'crescent']),
					maxLife: rand(0.66, 1.24)
				});
			}
			// Rare whimsical floating micro-glyph from this session's rolled charm set!
			if (flow > 0.42 && Math.random() < 0.24 + flow * 0.28) {
				this.spawn({
					x: x + rand(-10, 6),
					y: y - 12,
					vx: rand(-16, 16) + this.drift.windX * 0.45,
					vy: rand(-48, -24),
					drag: 0.96,
					gravity: -12,
					wobbleAmp: rand(this.drift.wobbleMin, this.drift.wobbleMax),
					size: rand(11, 15),
					color: this.pickColor(Math.min(1, flow + 0.25)),
					alpha: 0.74,
					shape: 'glyph',
					glyph: pick(this.glyphs),
					rot: rand(-0.25, 0.25),
					vrot: rand(-0.6, 0.6),
					maxLife: rand(0.85, 1.3),
					twinkle: false
				});
			}
			return;
		}

		// ── Regular letter keystroke: stochastic, buoyant, lifted above ascender line ──
		const isNarrow = this.w > 0 && this.w < 768;
		const baseCount = isNarrow
			? flow < 0.35
				? 1
				: Math.random() < 0.65
					? 1
					: 2
			: flow < 0.22
				? Math.random() < 0.72
					? 1
					: 2
				: Math.floor(1 + flow * 3.2 + (Math.random() < 0.4 ? 1 : 0));

		for (let i = 0; i < baseCount; i++) {
			const angle = rand(this.drift.angleMin, this.drift.angleMax);
			const speed = rand(28, 62 + flow * 92);
			const isSparkle = Math.random() < 0.24 + flow * 0.56;
			const isPetal = !isSparkle && flow > 0.48 && Math.random() < 0.28;

			this.spawn({
				x: x + rand(-10, 6),
				y: y - rand(10, 20),
				vx: Math.cos(angle) * speed + this.drift.windX,
				vy: Math.sin(angle) * speed - rand(14, 28),
				drag: rand(0.92, 0.96),
				gravity: rand(this.drift.gravityMin, this.drift.gravityMax),
				wobbleAmp: rand(this.drift.wobbleMin, this.drift.wobbleMax),
				size: isSparkle ? rand(4.5, 7 + flow * 6.5) : rand(2.2, 4.6 + flow * 3.4),
				color: this.pickColor(flow),
				alpha: rand(0.55, 0.92),
				shape: isSparkle ? 'sparkle4' : isPetal ? 'petal' : 'dot',
				maxLife: rand(0.46, 0.86 + flow * 0.46)
			});
		}

		// Subtle paper-friendly ghost letter echo ONLY on desktop high flow (keeps mobile prose ultra-clean)
		if (!isNarrow && flow > 0.66 && char && char.length === 1 && Math.random() < 0.26) {
			this.spawn({
				x: x - 4,
				y: y - 14,
				vx: rand(-16, 12),
				vy: rand(-40, -22),
				drag: 0.95,
				gravity: -10,
				size: rand(13, 17),
				color: this.pickColor(flow),
				alpha: 0.34,
				shape: 'ghost',
				glyph: char,
				rot: rand(-0.16, 0.16),
				vrot: rand(-0.35, 0.35),
				maxLife: rand(0.52, 0.82),
				twinkle: false
			});
		}

		// Occasional soft micro-ring on accented strokes (never every single key)
		if (flow > 0.32 && Math.random() < 0.16 + flow * 0.14) {
			this.spawn({
				x,
				y,
				size: 3,
				endSize: rand(18, 34 + flow * 16),
				color: this.pickColor(flow),
				alpha: 0.24 + flow * 0.16,
				shape: 'ring',
				maxLife: rand(0.36, 0.56)
			});
		}
	}

	onJudgement({ type, caret }) {
		if (!this.enabled || !caret) return;
		const { x, y } = caret;
		if (type === 'perfect' || type === 'hit') {
			const n = type === 'perfect' ? 6 : 2;
			for (let i = 0; i < n; i++) {
				const a = rand(0, Math.PI * 2);
				this.spawn({
					x,
					y,
					vx: Math.cos(a) * rand(42, 108),
					vy: Math.sin(a) * rand(42, 108) - 20,
					size: rand(5, 9),
					color: '#3aa99f',
					alpha: 0.9,
					shape: 'sparkle4',
					maxLife: rand(0.45, 0.72)
				});
			}
		} else if (type === 'miss') {
			this.spawn({
				x,
				y,
				size: 6,
				endSize: 28,
				color: '#c98a5e',
				alpha: 0.55,
				shape: 'ring',
				maxLife: 0.34
			});
		}
	}

	/**
	 * Step physics and render current frame.
	 * @param {number} dt seconds since previous frame
	 * @returns {boolean} true if any particles/ribbons remain alive
	 */
	updateAndRender(dt) {
		const ctx = this.ctx;
		if (!ctx) return false;

		ctx.clearRect(0, 0, this.w, this.h);

		// 1. Caret silk ribbon
		if (this.ribbonPoints.length > 0) {
			for (let i = this.ribbonPoints.length - 1; i >= 0; i--) {
				this.ribbonPoints[i].life += dt;
				if (this.ribbonPoints[i].life >= this.ribbonPoints[i].maxLife) {
					this.ribbonPoints.splice(i, 1);
				}
			}
			if (this.ribbonPoints.length > 1) {
				ctx.save();
				ctx.lineCap = 'round';
				ctx.lineJoin = 'round';
				for (let i = 1; i < this.ribbonPoints.length; i++) {
					const a = this.ribbonPoints[i - 1];
					const b = this.ribbonPoints[i];
					if (Math.hypot(b.x - a.x, b.y - a.y) > 140) continue; // skip line-wraps
					const t = 1 - b.life / b.maxLife;
					ctx.strokeStyle = b.color;
					ctx.globalAlpha = t * t * 0.28;
					ctx.lineWidth = b.width * t;
					ctx.beginPath();
					ctx.moveTo(a.x, a.y);
					ctx.lineTo(b.x, b.y);
					ctx.stroke();
				}
				ctx.restore();
			}
		}

		// 2. Pooled physics particles
		for (let i = this.particles.length - 1; i >= 0; i--) {
			const p = this.particles[i];
			p.life += dt;
			if (p.life >= p.maxLife) {
				this.particles.splice(i, 1);
				this.pool.push(p);
				continue;
			}

			const progress = p.life / p.maxLife;
			const easeOut = 1 - Math.pow(1 - progress, 3);
			const dragPow = Math.pow(p.drag, dt * 60);

			p.vx *= dragPow;
			p.vy = p.vy * dragPow + p.gravity * dt;
			p.x += p.vx * dt + Math.sin(p.life * p.wobbleFreq + p.phase) * p.wobbleAmp * dt;
			p.y += p.vy * dt;
			p.rot += p.vrot * dt;

			const fadeIn = Math.min(1, progress * 7);
			const fadeOut = 1 - Math.pow(progress, 1.85);
			const twinkleMul = p.twinkle ? 0.65 + 0.35 * Math.sin(p.life * 22 + p.phase) : 1;
			const alpha = p.alpha * fadeIn * fadeOut * twinkleMul;
			if (alpha <= 0.01) continue;

			ctx.save();
			ctx.globalAlpha = alpha;
			ctx.translate(p.x, p.y);
			ctx.rotate(p.rot);

			if (p.shape === 'ring') {
				const r = p.size + (p.endSize - p.size) * easeOut;
				ctx.strokeStyle = p.color;
				ctx.lineWidth = Math.max(0.8, 2.2 * (1 - progress));
				ctx.beginPath();
				ctx.arc(0, 0, r * 0.5, 0, Math.PI * 2);
				ctx.stroke();
			} else if (p.shape === 'sparkle4') {
				const s =
					(p.size + (p.endSize - p.size) * easeOut) * (0.85 + 0.25 * Math.sin(progress * Math.PI));
				ctx.fillStyle = p.color;
				ctx.beginPath();
				ctx.moveTo(0, -s);
				ctx.quadraticCurveTo(0, 0, s, 0);
				ctx.quadraticCurveTo(0, 0, 0, s);
				ctx.quadraticCurveTo(0, 0, -s, 0);
				ctx.quadraticCurveTo(0, 0, 0, -s);
				ctx.closePath();
				ctx.fill();
				// Warm paper gleam core (never harsh #fff)
				ctx.fillStyle = '#fffef7';
				ctx.globalAlpha = alpha * 0.7;
				ctx.beginPath();
				ctx.arc(0, 0, Math.max(0.8, s * 0.16), 0, Math.PI * 2);
				ctx.fill();
			} else if (p.shape === 'petal') {
				const s = p.size * (1 - progress * 0.4);
				ctx.fillStyle = p.color;
				ctx.beginPath();
				ctx.ellipse(0, 0, s * 0.75, s * 0.38, 0, 0, Math.PI * 2);
				ctx.fill();
			} else if (p.shape === 'crescent') {
				const s = p.size * (1 - progress * 0.35);
				ctx.strokeStyle = p.color;
				ctx.lineWidth = 1.6;
				ctx.lineCap = 'round';
				ctx.beginPath();
				ctx.arc(0, 0, s * 0.65, -0.8, 1.8);
				ctx.stroke();
			} else if (p.shape === 'glyph' || p.shape === 'ghost') {
				ctx.fillStyle = p.color;
				ctx.font = `600 ${p.size}px ui-monospace, "JetBrains Mono", monospace`;
				ctx.textAlign = 'center';
				ctx.textBaseline = 'middle';
				ctx.fillText(p.glyph, 0, 0);
			} else {
				// Concentric soft pigment dot (zero per-frame radialGradient GC churn)
				const r = Math.max(0.9, (p.size + (p.endSize - p.size) * easeOut) * 0.5);
				ctx.fillStyle = p.color;
				ctx.globalAlpha = alpha * 0.28;
				ctx.beginPath();
				ctx.arc(0, 0, r * 1.7, 0, Math.PI * 2);
				ctx.fill();
				ctx.globalAlpha = alpha;
				ctx.beginPath();
				ctx.arc(0, 0, r * 0.85, 0, Math.PI * 2);
				ctx.fill();
			}

			ctx.restore();
		}

		return this.particles.length > 0 || this.ribbonPoints.length > 0;
	}

	clear() {
		this.particles.length = 0;
		this.ribbonPoints.length = 0;
		if (this.ctx) this.ctx.clearRect(0, 0, this.w, this.h);
	}

	destroy() {
		this.clear();
		if (typeof window !== 'undefined') {
			window.removeEventListener('resize', this._onResize);
			window.visualViewport?.removeEventListener('resize', this._onResize);
		}
	}
}

export default VisualStage;
