/**
 * physics.js
 * Pure, rendering-independent 2D physics calculations for Tidepool Eddy Inclinometer:
 *   - Frame-rate-independent fluid drag & velocity integration
 *   - Cargo center-of-mass (CoM) & load distribution torque calculations
 *   - Uneven coastal path slope & cargo-weighted rig tilt with gradual recovery
 *   - Damped gravity pendulum physics coupled to cargo imbalance
 *   - Safe / moderate / critical balance & load stability evaluation
 */
(function (global) {
    'use strict';

    const Tidepool = (global.Tidepool = global.Tidepool || {});
    const { CONFIG } = Tidepool;

    const DEG_TO_RAD = Math.PI / 180;
    const RAD_TO_DEG = 180 / Math.PI;

    function clamp(value, min, max) {
        return Math.max(min, Math.min(max, value));
    }

    function lerp(start, end, t) {
        return start + (end - start) * t;
    }

    /**
     * Applies frame-rate-independent water drag to a 2D velocity vector.
     * @param {{ vx: number, vy: number }} velocity
     * @param {number} dt - Delta time in seconds
     * @param {number} [dragPer60Fps=CONFIG.PHYSICS.WATER_DRAG]
     */
    function applyWaterDrag(velocity, dt, dragPer60Fps) {
        const baseDrag = typeof dragPer60Fps === 'number' ? dragPer60Fps : CONFIG.PHYSICS.WATER_DRAG;
        const factor = Math.pow(baseDrag, dt * 60);
        velocity.vx *= factor;
        velocity.vy *= factor;
    }

    /**
     * Integrates acceleration into velocity and clamps speed to MAX_SPEED.
     * @param {{ vx: number, vy: number }} velocity
     * @param {number} ax
     * @param {number} ay
     * @param {number} dt
     * @param {number} [maxSpeed=CONFIG.PHYSICS.MAX_SPEED]
     */
    function integrateVelocity(velocity, ax, ay, dt, maxSpeed) {
        const limit = typeof maxSpeed === 'number' ? maxSpeed : CONFIG.PHYSICS.MAX_SPEED;
        velocity.vx += ax * dt;
        velocity.vy += ay * dt;

        const speedSq = velocity.vx * velocity.vx + velocity.vy * velocity.vy;
        if (speedSq > limit * limit) {
            const scale = limit / Math.sqrt(speedSq);
            velocity.vx *= scale;
            velocity.vy *= scale;
        }
    }

    /**
     * Calculates combined rig + cargo Center of Mass (CoM) and load distribution torque.
     * @param {Object} cargoState - { weightKg, centerOffsetX, centerOffsetY }
     * @param {number} rigTiltDeg
     * @returns {{ totalMass: number, weightRatio: number, comX: number, comY: number, loadTiltBiasDeg: number, momentDeg: number, inertiaFactor: number }}
     */
    function computeCargoCenterOfMass(cargoState, rigTiltDeg) {
        const P = CONFIG.PHYSICS;
        const rigMass = P.RIG_BASE_MASS_KG;
        const cargoMass = cargoState && typeof cargoState.weightKg === 'number' ? cargoState.weightKg : 6.0;
        const offsetX = cargoState && typeof cargoState.centerOffsetX === 'number' ? cargoState.centerOffsetX : 0;
        const offsetY = cargoState && typeof cargoState.centerOffsetY === 'number' ? cargoState.centerOffsetY : 0.35;

        const totalMass = rigMass + cargoMass;
        const weightRatio = cargoMass / rigMass;
        const comX = (cargoMass * offsetX) / totalMass;
        const comY = (rigMass * 0.2 + cargoMass * offsetY) / totalMass;

        const rigTiltRad = (rigTiltDeg || 0) * DEG_TO_RAD;
        const loadTiltBiasDeg = comX * P.CARGO_BIAS_GAIN;
        const momentDeg = Math.sin(rigTiltRad) * comY * weightRatio * P.CARGO_MOMENT_GAIN * 20;
        const inertiaFactor = 1 + weightRatio * 0.22;

        return {
            totalMass: totalMass,
            weightRatio: weightRatio,
            comX: comX,
            comY: comY,
            loadTiltBiasDeg: loadTiltBiasDeg,
            momentDeg: momentDeg,
            inertiaFactor: inertiaFactor
        };
    }

    /**
     * Computes updated rig tilt angle (degrees) with cargo weight inertia and
     * gradual recovery (accelerated smoothly when the player counter-steers to correct balance).
     * @param {number} currentBalance - Current tilt in degrees
     * @param {number} targetImpulse - Target tilt angle in degrees
     * @param {number} dt
     * @param {number} [recoveryMultiplier=1]
     * @returns {number}
     */
    function updateInclinometerBalance(currentBalance, targetImpulse, dt, recoveryMultiplier) {
        const maxTilt = CONFIG.PHYSICS.MAX_TILT_DEG;
        const mult = typeof recoveryMultiplier === 'number' ? recoveryMultiplier : 1;
        const recovery = CONFIG.PHYSICS.TILT_RECOVERY * mult;
        const next = lerp(currentBalance, targetImpulse, clamp(recovery * dt, 0, 1));
        return clamp(next, -maxTilt, maxTilt);
    }

    /**
     * Samples the local winding path slope, uneven coastal stone undulation,
     * and cargo load distribution to determine target rig tilt in degrees.
     * @param {number} x
     * @param {number} y
     * @param {number} vx
     * @param {number} vy
     * @param {Object} levelData
     * @param {number} time
     * @param {Object} [comInfo]
     * @returns {{ targetRigTiltDeg: number, slopeDeg: number }}
     */
    function computeTerrainTilt(x, y, vx, vy, levelData, time, comInfo) {
        const maxTilt = CONFIG.PHYSICS.MAX_TILT_DEG;
        const difficulty = levelData && typeof levelData.difficulty === 'number' ? levelData.difficulty : 1;
        const path = levelData && Array.isArray(levelData.windingPath) ? levelData.windingPath : null;

        let pathSlope = 0;
        let pathWeight = 0.25;

        if (path && path.length >= 2) {
            let bestDistSq = Infinity;
            let bestSlope = 0;

            for (let i = 0; i < path.length - 1; i++) {
                const a = path[i];
                const b = path[i + 1];
                const abx = b.x - a.x;
                const aby = b.y - a.y;
                const abLenSq = abx * abx + aby * aby;
                if (abLenSq <= 0.0001) continue;

                const t = clamp(((x - a.x) * abx + (y - a.y) * aby) / abLenSq, 0, 1);
                const closestX = a.x + abx * t;
                const closestY = a.y + aby * t;
                const dx = x - closestX;
                const dy = y - closestY;
                const distSq = dx * dx + dy * dy;

                if (distSq < bestDistSq) {
                    bestDistSq = distSq;
                    bestSlope = Math.abs(abx) > 1 ? clamp(aby / abx, -0.55, 0.55) : 0;
                }
            }

            const dist = Math.sqrt(bestDistSq);
            pathWeight = clamp(1 - dist / 150, 0.25, 1.0);
            pathSlope = bestSlope;
        }

        const speed = Math.sqrt(vx * vx + vy * vy);
        const moveRatio = clamp(speed / CONFIG.PHYSICS.MAX_SPEED, 0.08, 1.0);

        const levelSeed = levelData ? levelData.id : 1;
        const stoneWave =
            Math.sin(x * 0.022 + levelSeed * 1.1) * (4.0 + difficulty * 0.85) +
            Math.cos(x * 0.048 + y * 0.015) * (1.8 + difficulty * 0.35);

        const gentleSwell = Math.sin(time * 1.8) * 1.3;
        const velocityLean = (vx / CONFIG.PHYSICS.MAX_SPEED) * 8.2;

        const loadBias = comInfo ? comInfo.loadTiltBiasDeg : 0;
        const loadMoment = comInfo ? comInfo.momentDeg : 0;
        const weightAmplify = comInfo ? 1 + comInfo.comY * comInfo.weightRatio * 0.25 : 1;

        const slopeDeg = pathSlope * 23 * pathWeight;
        const targetRigTiltDeg = clamp(
            (slopeDeg + stoneWave * moveRatio + velocityLean) * weightAmplify + loadBias + loadMoment + gentleSwell,
            -maxTilt,
            maxTilt
        );

        return {
            targetRigTiltDeg: targetRigTiltDeg,
            slopeDeg: slopeDeg
        };
    }

    /**
     * Advances the hanging plumb-bob pendulum simulation using sub-stepped
     * symplectic Euler integration with gravity, rig motion inertia,
     * cargo imbalance torque, and damping.
     * @param {{ balance: number, plumbBobAngle: number, plumbBobAngularVelocity: number, plumbBobAngularAcceleration: number }} state
     * @param {number} horizontalAccel - Rig horizontal acceleration (px/s^2)
     * @param {number} rigTiltDeltaDeg - Rate of change of rig tilt (deg/s)
     * @param {number} dt - Delta time in seconds
     * @param {Object} [comInfo] - Cargo Center-of-Mass profile
     */
    function stepPendulumPhysics(state, horizontalAccel, rigTiltDeltaDeg, dt, comInfo) {
        if (dt <= 0) return;

        const P = CONFIG.PHYSICS;
        const gOverL = P.PENDULUM_GRAVITY / P.PENDULUM_LENGTH;
        const damping = P.PENDULUM_DAMPING;
        const maxRad = P.PENDULUM_MAX_DEG * DEG_TO_RAD;
        const inertiaFactor = comInfo ? comInfo.inertiaFactor : 1;

        // Subtle pendulum shift induced by asymmetric/heavy cargo imbalance
        const cargoImbalanceTorque = comInfo
            ? (comInfo.comX * 0.32 + (state.balance * DEG_TO_RAD) * comInfo.comY * comInfo.weightRatio * 0.4)
            : 0;

        let theta = state.plumbBobAngle * DEG_TO_RAD;
        let omega = state.plumbBobAngularVelocity * DEG_TO_RAD;
        let alpha = 0;

        const substeps = dt > 0.02 ? 2 : 1;
        const subDt = dt / substeps;

        for (let i = 0; i < substeps; i++) {
            const gravityTorque = -gOverL * Math.sin(theta);
            const inertialKick = -horizontalAccel * P.PENDULUM_ACCEL_GAIN * Math.cos(theta);
            const terrainKick = rigTiltDeltaDeg * DEG_TO_RAD * P.PENDULUM_SLOPE_GAIN;
            const dampingTorque = -damping * omega;

            alpha = (gravityTorque + inertialKick + terrainKick + cargoImbalanceTorque + dampingTorque) / inertiaFactor;
            omega += alpha * subDt;
            theta += omega * subDt;

            if (theta > maxRad) {
                theta = maxRad;
                if (omega > 0) omega *= -0.2;
            } else if (theta < -maxRad) {
                theta = -maxRad;
                if (omega < 0) omega *= -0.2;
            }
        }

        state.plumbBobAngle = theta * RAD_TO_DEG;
        state.plumbBobAngularVelocity = omega * RAD_TO_DEG;
        state.plumbBobAngularAcceleration = alpha * RAD_TO_DEG;
    }

    /**
     * Evaluates rig balance stability and cargo load stability (0..100%),
     * status zone ('safe' | 'moderate' | 'critical'), and unsafe tilt warning.
     * @param {number} rigTiltDeg
     * @param {number} plumbBobAngleDeg
     * @param {Object} levelData
     * @param {Object} [cargoState]
     * @param {Object} [comInfo]
     * @returns {{ balanceStability: number, loadStability: number, balanceZone: string, instabilityWarning: number, unsafeTiltWarning: boolean }}
     */
    function evaluateBalanceStability(rigTiltDeg, plumbBobAngleDeg, levelData, cargoState, comInfo) {
        const P = CONFIG.PHYSICS;
        const criticalLimit = Math.max(
            22,
            levelData && typeof levelData.balanceTolerance === 'number' ? levelData.balanceTolerance : 32
        );

        const relativeDeflection = Math.abs(rigTiltDeg - plumbBobAngleDeg);
        const excursion = Math.abs(rigTiltDeg) * 0.55 + relativeDeflection * 0.45;

        const weightStress = comInfo
            ? 1 + Math.max(0, comInfo.weightRatio - 0.5) * 0.14 + Math.abs(comInfo.comX) * 0.04
            : 1;
        const sensitivity = cargoState && typeof cargoState.sensitivity === 'number' ? cargoState.sensitivity : 1;

        const balanceStability = clamp(100 * (1 - (excursion * weightStress) / criticalLimit), 0, 100);
        const loadStability = clamp(
            100 * (1 - (excursion * (0.72 + sensitivity * 0.25)) / criticalLimit),
            0,
            100
        );

        const minStability = Math.min(balanceStability, loadStability);
        const unsafeTiltWarning = minStability < P.UNSAFE_WARNING_THRESHOLD;

        let zone = 'safe';
        let warning = 0;

        if (minStability < P.STABILITY_MODERATE_MIN) {
            zone = 'critical';
            warning = 1;
        } else if (minStability < P.STABILITY_SAFE_MIN) {
            zone = 'moderate';
            warning = 0.45;
        }

        return {
            balanceStability: balanceStability,
            loadStability: loadStability,
            balanceZone: zone,
            instabilityWarning: warning,
            unsafeTiltWarning: unsafeTiltWarning
        };
    }

    Tidepool.Physics = {
        clamp,
        lerp,
        applyWaterDrag,
        integrateVelocity,
        computeCargoCenterOfMass,
        updateInclinometerBalance,
        computeTerrainTilt,
        stepPendulumPhysics,
        evaluateBalanceStability
    };
})(window);
