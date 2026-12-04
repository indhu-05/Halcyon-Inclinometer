/**
 * physics.js
 * Pure, rendering-independent 2D physics calculations for Tidepool Eddy Inclinometer:
 *   - Frame-rate-independent fluid drag & velocity integration
 *   - Uneven coastal path slope & terrain tilt estimation
 *   - Damped gravity pendulum physics for the hanging plumb-bob
 *   - Safe / moderate / critical balance stability evaluation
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
     * Computes updated rig tilt angle (degrees) toward a target angle with smooth recovery.
     * @param {number} currentBalance - Current tilt in degrees
     * @param {number} targetImpulse - Target tilt angle in degrees
     * @param {number} dt
     * @returns {number}
     */
    function updateInclinometerBalance(currentBalance, targetImpulse, dt) {
        const maxTilt = CONFIG.PHYSICS.MAX_TILT_DEG;
        const recovery = CONFIG.PHYSICS.TILT_RECOVERY;
        const next = lerp(currentBalance, targetImpulse, clamp(recovery * dt, 0, 1));
        return clamp(next, -maxTilt, maxTilt);
    }

    /**
     * Samples the local winding path slope and uneven coastal stone undulation
     * beneath the rig to determine natural terrain tilt in degrees.
     * @param {number} x
     * @param {number} y
     * @param {number} vx
     * @param {number} vy
     * @param {Object} levelData
     * @param {number} time
     * @returns {{ targetRigTiltDeg: number, slopeDeg: number }}
     */
    function computeTerrainTilt(x, y, vx, vy, levelData, time) {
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

        // Uneven coastal stone ridges & gentle swell undulation across the cove
        const levelSeed = levelData ? levelData.id : 1;
        const stoneWave =
            Math.sin(x * 0.022 + levelSeed * 1.1) * (4.2 + difficulty * 0.9) +
            Math.cos(x * 0.048 + y * 0.015) * (2.0 + difficulty * 0.35);

        const gentleSwell = Math.sin(time * 1.8) * 1.4;
        const velocityLean = (vx / CONFIG.PHYSICS.MAX_SPEED) * 8.5;

        const slopeDeg = pathSlope * 24 * pathWeight;
        const targetRigTiltDeg = clamp(
            slopeDeg + stoneWave * moveRatio + velocityLean + gentleSwell,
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
     * symplectic Euler integration with gravity, inertia from rig motion, and damping.
     * @param {{ plumbBobAngle: number, plumbBobAngularVelocity: number, plumbBobAngularAcceleration: number }} state
     * @param {number} horizontalAccel - Rig horizontal acceleration (px/s^2)
     * @param {number} rigTiltDeltaDeg - Rate of change of rig tilt (deg/s)
     * @param {number} dt - Delta time in seconds
     */
    function stepPendulumPhysics(state, horizontalAccel, rigTiltDeltaDeg, dt) {
        if (dt <= 0) return;

        const P = CONFIG.PHYSICS;
        const gOverL = P.PENDULUM_GRAVITY / P.PENDULUM_LENGTH;
        const damping = P.PENDULUM_DAMPING;
        const maxRad = P.PENDULUM_MAX_DEG * DEG_TO_RAD;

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

            alpha = gravityTorque + inertialKick + terrainKick + dampingTorque;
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
     * Evaluates safe/moderate/critical balance stability (0..100%) from current
     * rig tilt, plumb-bob swing, and active level's balanceTolerance.
     * @param {number} rigTiltDeg
     * @param {number} plumbBobAngleDeg
     * @param {Object} levelData
     * @returns {{ balanceStability: number, balanceZone: string, instabilityWarning: number }}
     */
    function evaluateBalanceStability(rigTiltDeg, plumbBobAngleDeg, levelData) {
        const P = CONFIG.PHYSICS;
        const criticalLimit = Math.max(22, levelData && typeof levelData.balanceTolerance === 'number' ? levelData.balanceTolerance : 32);

        // Relative scale deflection plus absolute rig lean
        const relativeDeflection = Math.abs(rigTiltDeg - plumbBobAngleDeg);
        const excursion = Math.abs(rigTiltDeg) * 0.55 + relativeDeflection * 0.45;

        const stability = clamp(100 * (1 - excursion / criticalLimit), 0, 100);

        let zone = 'safe';
        let warning = 0;

        if (stability < P.STABILITY_MODERATE_MIN) {
            zone = 'critical';
            warning = 1;
        } else if (stability < P.STABILITY_SAFE_MIN) {
            zone = 'moderate';
            warning = 0.45;
        }

        return {
            balanceStability: stability,
            balanceZone: zone,
            instabilityWarning: warning
        };
    }

    Tidepool.Physics = {
        clamp,
        lerp,
        applyWaterDrag,
        integrateVelocity,
        updateInclinometerBalance,
        computeTerrainTilt,
        stepPendulumPhysics,
        evaluateBalanceStability
    };
})(window);
