import test from 'node:test';
import assert from 'node:assert/strict';
import {
	TypingTelemetry,
	rollSessionFate,
	buildScaleFrequencies,
	VOICE_PROFILES,
	DRIFT_PROFILES
} from '../src/v3/index.js';

test('TypingTelemetry ramps flow with cadence, decays smoothly on pause, and supports tutor judgements', () => {
	let clock = 1000;
	const telemetry = new TypingTelemetry({ now: () => clock });
	const events = [];
	telemetry.subscribe((type, payload) => events.push({ type, payload }));

	for (const ch of 'morning coffee!') {
		clock += 70;
		telemetry.recordStroke({ key: ch, char: ch });
	}

	assert.ok(telemetry.flow > 0.55);
	assert.ok(telemetry.wpm > 80);

	const peak = telemetry.flow;
	clock += 1200;
	for (let i = 0; i < 40; i++) {
		clock += 50;
		telemetry.tick(0.05);
	}
	assert.ok(telemetry.flow < peak * 0.5);

	telemetry.emitJudgement('perfect', { x: 120, y: 80 });
	assert.equal(events[events.length - 1].type, 'judgement');
});

test('rollSessionFate rolls valid warm scales, profiles, and avoids back-to-back repeats', () => {
	const a = rollSessionFate({ skyPhase: 'dusk' });
	assert.ok(a.scale.length >= 8);
	assert.ok(a.scale.every((hz) => Number.isFinite(hz) && hz >= 120 && hz <= 1800));
	assert.ok(VOICE_PROFILES[a.timbreId]);
	assert.ok(DRIFT_PROFILES[a.driftId]);

	const b = rollSessionFate({ skyPhase: 'dawn', previous: a });
	assert.notEqual(b.rootName, a.rootName);
	assert.notEqual(b.timbreId, a.timbreId);
	assert.equal(buildScaleFrequencies(69, [0])[0], 440);
});
