/**
 * temperature.js
 * Delta-time temperature simulation handling the complete continuous coastal
 * thermal cycle (normal -> warm expansion -> normal -> cool contraction -> normal).
 * Kept strictly separate from Canvas rendering.
 */
(function (global) {
    'use strict';

    const Tidepool = (global.Tidepool = global.Tidepool || {});
    const { CONFIG, State } = Tidepool;

    function clamp(v, min, max) {
        return Math.max(min, Math.min(max, v));
    }

    function lerp(a, b, t) {
        return a + (b - a) * t;
    }

    /**
     * Computes local thermal zone delta if the player passes near a level thermal vent.
     * @param {Object} levelData
     * @param {{ x: number, y: number }} pos
     * @returns {number}
     */
    function sampleThermalZones(levelData, pos) {
        const zones = levelData && Array.isArray(levelData.thermalZones) ? levelData.thermalZones : [];
        if (zones.length === 0 || !pos) return 0;

        let offset = 0;
        for (let i = 0; i < zones.length; i++) {
            const z = zones[i];
            const cx = z.x + z.width / 2;
            const cy = z.y + z.height / 2;
            const dx = pos.x - cx;
            const dy = pos.y - cy;
            const reach = Math.max(z.width, z.height) * 1.35;
            const dist = Math.hypot(dx, dy);
            if (dist < reach) {
                const influence = 1 - dist / reach;
                offset += (z.deltaTemp || 0) * influence * 0.55;
            }
        }
        return offset;
    }

    /**
     * Derives expansionLevel, contractionLevel, signed thermalFactor, rig dimensions,
     * plumb-bob length/damping, and cargo stability offset smoothly from temperature.
     * @param {number} dt
     * @param {number} baseTemp
     */
    function updateThermalMetrics(dt, baseTemp, levelData) {
        const T = CONFIG.TEMPERATURE;
        const tc = (levelData && levelData.thermalConfig) ? levelData.thermalConfig : {};
        const warmDelta = typeof tc.warmTargetDelta === 'number' ? tc.warmTargetDelta : T.WARM_TARGET_DELTA;
        const coolDelta = typeof tc.coolTargetDelta === 'number' ? tc.coolTargetDelta : T.COOL_TARGET_DELTA;
        const deltaFromBase = State.temperature - baseTemp;

        let targetFactor = 0;
        if (deltaFromBase > T.WARM_TRIGGER_OFFSET) {
            const warmSpan = Math.max(2, warmDelta - T.WARM_TRIGGER_OFFSET);
            targetFactor = clamp((deltaFromBase - T.WARM_TRIGGER_OFFSET) / warmSpan, 0, 1);
        } else if (deltaFromBase < -T.COOL_TRIGGER_OFFSET) {
            const coolSpan = Math.max(2, Math.abs(coolDelta) - T.COOL_TRIGGER_OFFSET);
            targetFactor = -clamp((Math.abs(deltaFromBase) - T.COOL_TRIGGER_OFFSET) / coolSpan, 0, 1);
        }

        const smoothStep = clamp(dt * T.EXPANSION_SMOOTH_RATE, 0, 1);
        State.thermalFactor = lerp(State.thermalFactor, targetFactor, smoothStep);
        State.expansionLevel = clamp(Math.max(0, State.thermalFactor), 0, 1);
        State.contractionLevel = clamp(Math.max(0, -State.thermalFactor), 0, 1);

        // Rig dimension scaling (+expansion / -contraction)
        const rigScaleDelta =
            State.thermalFactor >= 0
                ? State.thermalFactor * T.MAX_RIG_EXPANSION
                : State.thermalFactor * T.MAX_RIG_CONTRACTION;
        State.rigScaleMultiplier = 1 + rigScaleDelta;

        // Plumb-bob length (+stretch / -shrink) and damping (-looser / +stiffer)
        const plumbDelta =
            State.thermalFactor >= 0
                ? State.thermalFactor * T.MAX_PENDULUM_STRETCH
                : State.thermalFactor * T.MAX_PENDULUM_SHRINK;
        State.pendulumLengthMultiplier = 1 + plumbDelta;

        State.thermalDampingFactor = clamp(
            1 - State.expansionLevel * T.MAX_DAMPING_REDUCTION + State.contractionLevel * T.MAX_DAMPING_INCREASE,
            0.75,
            1.35
        );

        // Gentle, fair cargo stability impact for both warm expansion and cool contraction
        State.thermalStabilityOffset =
            State.expansionLevel * T.MAX_STABILITY_OFFSET +
            State.contractionLevel * T.MAX_CONTRACTION_STABILITY_OFFSET;

        // Smoothly animate HUD thermometer column fill
        const rawNorm = getNormalizedTemperature();
        State.thermometerFill = lerp(State.thermometerFill, rawNorm, clamp(dt * 4.5, 0, 1));
    }

    /**
     * Advances the continuous temperature cycle (normal -> warm -> normal -> cool -> normal)
     * using delta time and rate-limited transitions so gameplay stays smooth and fair.
     * @param {number} dt - Delta time in seconds
     * @param {Object} levelData - Active level metadata
     */
    function update(dt, levelData) {
        if (dt <= 0 || State.gameStatus === CONFIG.STATUS.PAUSED) {
            return;
        }

        const E = CONFIG.ENVIRONMENT;
        const T = CONFIG.TEMPERATURE;
        const baseTemp = levelData && typeof levelData.baseTemperature === 'number'
            ? levelData.baseTemperature
            : E.DEFAULT_TEMPERATURE;

        const tc = (levelData && levelData.thermalConfig) ? levelData.thermalConfig : {};

        if (State.gameStatus === CONFIG.STATUS.READY || State.gameStatus === CONFIG.STATUS.MENU) {
            State.thermalPhase = 'normal';
            State.thermalNextExtreme = tc.initialNextExtreme === 'cool' ? 'cool' : 'warm';
            State.thermalPhaseTimer = 0;
            const gentleIdle = baseTemp + Math.sin(State.elapsedTime * 0.6) * 0.35;
            State.temperature = clamp(
                lerp(State.temperature, gentleIdle, clamp(dt * 2.5, 0, 1)),
                E.MIN_TEMPERATURE,
                E.MAX_TEMPERATURE
            );
            updateThermalMetrics(dt, baseTemp, levelData);
            return;
        }

        if (State.gameStatus !== CONFIG.STATUS.PLAYING) {
            return;
        }

        // Advance continuous thermal cycle (respecting per-level thermalConfig)
        State.thermalPhaseTimer += dt;
        const difficultyBoost = levelData && typeof levelData.difficulty === 'number'
            ? (levelData.difficulty - 1) * 0.3
            : 0;
        const normalDur = typeof tc.normalDuration === 'number'
            ? tc.normalDuration
            : Math.max(6.5, T.NORMAL_PHASE_DURATION - difficultyBoost);
        const warmDur = typeof tc.warmDuration === 'number'
            ? tc.warmDuration
            : T.WARM_PHASE_DURATION + difficultyBoost * 0.4;
        const coolDur = typeof tc.coolDuration === 'number'
            ? tc.coolDuration
            : T.COOL_PHASE_DURATION + difficultyBoost * 0.4;
        const warmTargetDelta = typeof tc.warmTargetDelta === 'number' ? tc.warmTargetDelta : T.WARM_TARGET_DELTA;
        const coolTargetDelta = typeof tc.coolTargetDelta === 'number' ? tc.coolTargetDelta : T.COOL_TARGET_DELTA;
        const changeRate = typeof tc.changeRate === 'number' ? tc.changeRate : T.CHANGE_RATE_PER_SEC;

        const prevPhase = State.thermalPhase;
        if (State.thermalPhase === 'normal' && State.thermalPhaseTimer >= normalDur) {
            State.thermalPhase = State.thermalNextExtreme === 'cool' ? 'cool' : 'warm';
            State.thermalPhaseTimer = 0;
        } else if (State.thermalPhase === 'warm' && State.thermalPhaseTimer >= warmDur) {
            State.thermalPhase = 'normal';
            State.thermalNextExtreme = 'cool';
            State.thermalPhaseTimer = 0;
        } else if (State.thermalPhase === 'cool' && State.thermalPhaseTimer >= coolDur) {
            State.thermalPhase = 'normal';
            State.thermalNextExtreme = 'warm';
            State.thermalPhaseTimer = 0;
        }

        if (State.thermalPhase !== prevPhase && Tidepool.Audio && typeof Tidepool.Audio.playThermalShift === 'function') {
            Tidepool.Audio.playThermalShift(State.thermalPhase);
        }

        // Continuous ambient coastal ripple + phase target + thermal zone delta
        const ambientRipple = Math.sin(State.elapsedTime * 0.55) * 0.6;
        const zoneOffset = sampleThermalZones(levelData, State.playerPosition);

        let targetTemp = baseTemp + ambientRipple + zoneOffset;
        if (State.thermalPhase === 'warm') {
            targetTemp += warmTargetDelta;
        } else if (State.thermalPhase === 'cool') {
            targetTemp += coolTargetDelta;
        }

        targetTemp = clamp(targetTemp, E.MIN_TEMPERATURE, E.MAX_TEMPERATURE);

        // Rate-limited smooth temperature drift prevents sudden jarring changes
        const diff = targetTemp - State.temperature;
        const maxStep = changeRate * dt;
        if (Math.abs(diff) <= maxStep) {
            State.temperature = targetTemp;
        } else {
            State.temperature += Math.sign(diff) * maxStep;
        }

        State.temperature = clamp(State.temperature, E.MIN_TEMPERATURE, E.MAX_TEMPERATURE);
        updateThermalMetrics(dt, baseTemp, levelData);
    }

    /**
     * Allows manual/test adjustment of temperature within configured bounds.
     * @param {number} tempCelsius
     * @param {Object} [levelData]
     */
    function setTemperature(tempCelsius, levelData) {
        const E = CONFIG.ENVIRONMENT;
        const baseTemp = levelData && typeof levelData.baseTemperature === 'number'
            ? levelData.baseTemperature
            : E.DEFAULT_TEMPERATURE;
        State.temperature = clamp(tempCelsius, E.MIN_TEMPERATURE, E.MAX_TEMPERATURE);
        updateThermalMetrics(0.5, baseTemp, levelData);
    }

    /**
     * Allows explicit phase switching across 'normal', 'warm', and 'cool'.
     * @param {'normal'|'warm'|'cool'} phase
     */
    function setThermalPhase(phase) {
        if (phase === 'normal' || phase === 'warm' || phase === 'cool') {
            const changed = State.thermalPhase !== phase;
            State.thermalPhase = phase;
            State.thermalPhaseTimer = 0;
            if (changed && Tidepool.Audio && typeof Tidepool.Audio.playThermalShift === 'function') {
                Tidepool.Audio.playThermalShift(phase);
            }
        }
    }

    /**
     * Returns normalized thermometer fill ratio [0, 1] across configured MIN..MAX range.
     * @returns {number}
     */
    function getNormalizedTemperature() {
        const { MIN_TEMPERATURE, MAX_TEMPERATURE } = CONFIG.ENVIRONMENT;
        return clamp(
            (State.temperature - MIN_TEMPERATURE) / Math.max(1, MAX_TEMPERATURE - MIN_TEMPERATURE),
            0,
            1
        );
    }

    Tidepool.Temperature = {
        update,
        setTemperature,
        setThermalPhase,
        getNormalizedTemperature
    };
})(window);
