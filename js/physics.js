/**
 * physics.js
 * Reusable fluid dynamics, damping, and inclinometer tilt math helpers.
 * Designed as the clean foundation for Phase 02 currents, eddies, and buoyancy.
 */
(function (global) {
    'use strict';

    const Tidepool = (global.Tidepool = global.Tidepool || {});
    const { CONFIG } = Tidepool;

    /**
     * Clamps a numeric value between min and max.
     * @param {number} value
     * @param {number} min
     * @param {number} max
     * @returns {number}
     */
    function clamp(value, min, max) {
        return Math.max(min, Math.min(max, value));
    }

    /**
     * Linearly interpolates from start to end by t in [0, 1].
     * @param {number} start
     * @param {number} end
     * @param {number} t
     * @returns {number}
     */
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
     * Computes updated inclinometer balance angle (degrees) based on horizontal
     * motion and natural self-righting recovery.
     * @param {number} currentBalance - Current tilt in degrees
     * @param {number} targetImpulse - Desired tilt influence in degrees
     * @param {number} dt
     * @returns {number}
     */
    function updateInclinometerBalance(currentBalance, targetImpulse, dt) {
        const maxTilt = CONFIG.PHYSICS.MAX_TILT_DEG;
        const recovery = CONFIG.PHYSICS.TILT_RECOVERY;
        const next = lerp(currentBalance, targetImpulse, clamp(recovery * dt, 0, 1));
        return clamp(next, -maxTilt, maxTilt);
    }

    Tidepool.Physics = {
        clamp,
        lerp,
        applyWaterDrag,
        integrateVelocity,
        updateInclinometerBalance
    };
})(window);
