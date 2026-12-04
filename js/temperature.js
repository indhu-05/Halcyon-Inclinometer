/**
 * temperature.js
 * Delta-time temperature simulation and thermal expansion calculations
 * for Tidepool Eddy Inclinometer.
 * Kept strictly separate from rendering and prepared for Phase 12 contraction.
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
     * Derives normalized expansion level, signed thermal factor, rig scale multiplier,
     * pendulum length multiplier, damping factor, and cargo stability offset from temperature.
     * Supports negative thermalFactor for Phase 12 contraction integration.
     * @param {number} dt
     * @param {number} baseTemp
     */
    function updateExpansionMetrics(dt, baseTemp) {
        const T = CONFIG.TEMPERATURE;
        const deltaFromBase = State.temperature - baseTemp;

        let targetFactor = 0;
        if (deltaFromBase > T.WARM_TRIGGER_OFFSET) {
            const span = Math.max(2, T.WARM_TARGET_DELTA - T.WARM_TRIGGER_OFFSET);
            targetFactor = clamp((deltaFromBase - T.WARM_TRIGGER_OFFSET) / span, 0, 1);
        } else if (deltaFromBase < -T.WARM_TRIGGER_OFFSET) {
            // Phase 12 contraction hook (negative thermalFactor)
            const coolSpan = Math.max(2, Math.abs(T.COOL_TARGET_DELTA) - T.WARM_TRIGGER_OFFSET);
            targetFactor = -clamp((Math.abs(deltaFromBase) - T.WARM_TRIGGER_OFFSET) / coolSpan, 0, 1);
        }

        const smoothStep = clamp(dt * T.EXPANSION_SMOOTH_RATE, 0, 1);
        State.thermalFactor = lerp(State.thermalFactor, targetFactor, smoothStep);
        State.expansionLevel = clamp(Math.max(0, State.thermalFactor), 0, 1);

        // Positive factor expands rig & lengthens plumb-bob; negative factor prepared for contraction
        State.rigScaleMultiplier = 1 + State.thermalFactor * T.MAX_RIG_EXPANSION;
        State.pendulumLengthMultiplier = 1 + State.thermalFactor * T.MAX_PENDULUM_STRETCH;
        State.thermalDampingFactor = clamp(1 - State.expansionLevel * T.MAX_DAMPING_REDUCTION, 0.75, 1.25);
        State.thermalStabilityOffset = State.expansionLevel * T.MAX_STABILITY_OFFSET;
    }

    /**
     * Advances continuous temperature phases and expansion state using delta time.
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

        if (State.gameStatus === CONFIG.STATUS.READY || State.gameStatus === CONFIG.STATUS.MENU) {
            State.thermalPhase = 'normal';
            State.thermalPhaseTimer = 0;
            const gentleIdle = baseTemp + Math.sin(State.elapsedTime * 0.6) * 0.35;
            State.temperature = clamp(
                lerp(State.temperature, gentleIdle, clamp(dt * 2.5, 0, 1)),
                E.MIN_TEMPERATURE,
                E.MAX_TEMPERATURE
            );
            updateExpansionMetrics(dt, baseTemp);
            return;
        }

        if (State.gameStatus !== CONFIG.STATUS.PLAYING) {
            return;
        }

        // Advance phase timer & cycle smoothly between 'normal' and 'warm'
        State.thermalPhaseTimer += dt;
        const difficultyBoost = levelData && typeof levelData.difficulty === 'number'
            ? (levelData.difficulty - 1) * 0.35
            : 0;
        const normalDur = Math.max(7.5, T.NORMAL_PHASE_DURATION - difficultyBoost);
        const warmDur = T.WARM_PHASE_DURATION + difficultyBoost * 0.5;

        if (State.thermalPhase === 'normal' && State.thermalPhaseTimer >= normalDur) {
            State.thermalPhase = 'warm';
            State.thermalPhaseTimer = 0;
        } else if (State.thermalPhase === 'warm' && State.thermalPhaseTimer >= warmDur) {
            State.thermalPhase = 'normal';
            State.thermalPhaseTimer = 0;
        }

        // Continuous ambient coastal ripple + phase target + thermal zone delta
        const ambientRipple = Math.sin(State.elapsedTime * 0.55) * 0.65;
        const zoneOffset = sampleThermalZones(levelData, State.playerPosition);

        let targetTemp = baseTemp + ambientRipple + zoneOffset;
        if (State.thermalPhase === 'warm') {
            targetTemp += T.WARM_TARGET_DELTA;
        } else if (State.thermalPhase === 'cool') {
            targetTemp += T.COOL_TARGET_DELTA;
        }

        targetTemp = clamp(targetTemp, E.MIN_TEMPERATURE, E.MAX_TEMPERATURE);

        // Smooth gradual temperature approach
        const diff = targetTemp - State.temperature;
        const maxStep = T.CHANGE_RATE_PER_SEC * dt;
        if (Math.abs(diff) <= maxStep) {
            State.temperature = targetTemp;
        } else {
            State.temperature += Math.sign(diff) * maxStep;
        }

        State.temperature = clamp(State.temperature, E.MIN_TEMPERATURE, E.MAX_TEMPERATURE);
        updateExpansionMetrics(dt, baseTemp);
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
        updateExpansionMetrics(0.5, baseTemp);
    }

    /**
     * Allows explicit phase switching (supports Phase 12 'cool' integration).
     * @param {'normal'|'warm'|'cool'} phase
     */
    function setThermalPhase(phase) {
        if (phase === 'normal' || phase === 'warm' || phase === 'cool') {
            State.thermalPhase = phase;
            State.thermalPhaseTimer = 0;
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
