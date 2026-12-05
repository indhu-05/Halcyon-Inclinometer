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
     * Smoothly accelerates toward target velocity on active axes and gently
     * decelerates to rest when input is released.
     * @param {{ vx: number, vy: number }} velocity
     * @param {{ x: number, y: number }} inputAxis
     * @param {number} accelRate - Acceleration in px/s^2
     * @param {number} decelRate - Deceleration in px/s^2
     * @param {number} maxSpeed - Max speed in px/s
     * @param {number} dt - Delta time in seconds
     */
    function stepSmoothVelocity(velocity, inputAxis, accelRate, decelRate, maxSpeed, dt) {
        const targetVx = inputAxis.x * maxSpeed;
        const targetVy = inputAxis.y * maxSpeed;

        // Horizontal axis
        if (Math.abs(inputAxis.x) > 0.01) {
            const reversingX = velocity.vx * targetVx < 0;
            const rateX = accelRate * (reversingX ? 1.45 : 1);
            const diffX = targetVx - velocity.vx;
            const stepX = Math.sign(diffX) * Math.min(Math.abs(diffX), rateX * dt);
            velocity.vx += stepX;
        } else {
            const decelX = Math.min(Math.abs(velocity.vx), decelRate * dt);
            velocity.vx -= Math.sign(velocity.vx) * decelX;
            if (Math.abs(velocity.vx) < 1.5) velocity.vx = 0;
        }

        // Vertical axis
        if (Math.abs(inputAxis.y) > 0.01) {
            const reversingY = velocity.vy * targetVy < 0;
            const rateY = accelRate * (reversingY ? 1.45 : 1);
            const diffY = targetVy - velocity.vy;
            const stepY = Math.sign(diffY) * Math.min(Math.abs(diffY), rateY * dt);
            velocity.vy += stepY;
        } else {
            const decelY = Math.min(Math.abs(velocity.vy), decelRate * dt);
            velocity.vy -= Math.sign(velocity.vy) * decelY;
            if (Math.abs(velocity.vy) < 1.5) velocity.vy = 0;
        }

        const speedSq = velocity.vx * velocity.vx + velocity.vy * velocity.vy;
        if (speedSq > maxSpeed * maxSpeed) {
            const scale = maxSpeed / Math.sqrt(speedSq);
            velocity.vx *= scale;
            velocity.vy *= scale;
        }
    }

    /**
     * Samples the vertical target coordinate along a level's winding path for a given x.
     * Enables smooth forward/backward coastal path traversal with Left/Right controls.
     * @param {number} x
     * @param {Array<{ x: number, y: number }>} windingPath
     * @returns {number|null}
     */
    function samplePathTargetY(x, windingPath) {
        if (!Array.isArray(windingPath) || windingPath.length === 0) return null;
        if (windingPath.length === 1 || x <= windingPath[0].x) return windingPath[0].y;

        const last = windingPath[windingPath.length - 1];
        if (x >= last.x) return last.y;

        for (let i = 0; i < windingPath.length - 1; i++) {
            const a = windingPath[i];
            const b = windingPath[i + 1];
            if (x >= a.x && x <= b.x) {
                const span = b.x - a.x;
                const t = span > 0.001 ? clamp((x - a.x) / span, 0, 1) : 0;
                // Smoothstep blend for natural curved path tracking
                const smoothT = t * t * (3 - 2 * t);
                return lerp(a.y, b.y, smoothT);
            }
        }

        return last.y;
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

        return _comOutSet(totalMass, weightRatio, comX, comY, loadTiltBiasDeg, momentDeg, inertiaFactor);
    }

    const _comOut = {
        totalMass: 20, weightRatio: 0.4, comX: 0, comY: 0.25,
        loadTiltBiasDeg: 0, momentDeg: 0, inertiaFactor: 1
    };
    function _comOutSet(totalMass, weightRatio, comX, comY, loadTiltBiasDeg, momentDeg, inertiaFactor) {
        _comOut.totalMass = totalMass;
        _comOut.weightRatio = weightRatio;
        _comOut.comX = comX;
        _comOut.comY = comY;
        _comOut.loadTiltBiasDeg = loadTiltBiasDeg;
        _comOut.momentDeg = momentDeg;
        _comOut.inertiaFactor = inertiaFactor;
        return _comOut;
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
        const effectiveLength = P.PENDULUM_LENGTH * (state.pendulumLengthMultiplier || 1);
        const gOverL = P.PENDULUM_GRAVITY / effectiveLength;
        const damping = P.PENDULUM_DAMPING * (state.thermalDampingFactor || 1);
        const maxRad = P.PENDULUM_MAX_DEG * DEG_TO_RAD;
        const inertiaFactor =
            (comInfo ? comInfo.inertiaFactor : 1) *
            (1 + (state.expansionLevel || 0) * 0.1 - (state.contractionLevel || 0) * 0.08);

        // Subtle pendulum shift induced by asymmetric/heavy cargo imbalance & tidepool eddy currents
        const cargoImbalanceTorque = comInfo
            ? (comInfo.comX * 0.32 + (state.balance * DEG_TO_RAD) * comInfo.comY * comInfo.weightRatio * 0.4)
            : 0;
        const eddyRef = state.eddies;
        const eddyPendulumTorque = eddyRef && eddyRef.currentIntensity > 0.01
            ? (eddyRef.spinTorque * 0.48 + eddyRef.flowX * 0.26) * (eddyRef.inDangerZone ? 1.3 : 1)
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

            alpha = (gravityTorque + inertialKick + terrainKick + cargoImbalanceTorque + eddyPendulumTorque + dampingTorque) / inertiaFactor;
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
     * Computes rig tilt and effective horizontal/centrifugal acceleration from
     * path slope, sharp switchback curvature, uneven terrain roughness, and cargo CoM.
     * @param {Object} pathSample - Sampled route state from Tidepool.Path.sampleAtDistance
     * @param {number} pathSpeed - Signed scalar speed along route (px/s)
     * @param {number} pathAccel - Scalar acceleration along route (px/s^2)
     * @param {Object} levelData
     * @param {number} time
     * @param {Object} [comInfo]
     * @returns {{ targetRigTiltDeg: number, effectivePendulumAccel: number }}
     */
    function computePathTiltAndForces(pathSample, pathSpeed, pathAccel, levelData, time, comInfo, thermalInput, eddyInput) {
        const maxTilt = CONFIG.PHYSICS.MAX_TILT_DEG;
        const difficulty = levelData && typeof levelData.difficulty === 'number' ? levelData.difficulty : 1;
        const speedRatio = clamp(Math.abs(pathSpeed) / CONFIG.PHYSICS.MAX_SPEED, 0, 1);
        const expLevel = typeof thermalInput === 'number'
            ? thermalInput
            : thermalInput && typeof thermalInput.expansionLevel === 'number'
                ? thermalInput.expansionLevel
                : 0;
        const conLevel = thermalInput && typeof thermalInput.contractionLevel === 'number'
            ? thermalInput.contractionLevel
            : 0;

        // 1. Slope tilt along uphill/downhill segments
        const slopeDeg = pathSample ? clamp(pathSample.slopeDeg * 0.58, -24, 24) : 0;

        // 2. Sharp switchback turn lean & centrifugal pendulum kick
        const curvature = pathSample ? pathSample.curvature : 0;
        const turnLeanDeg = clamp(curvature * pathSpeed * (1.45 + expLevel * 0.16 - conLevel * 0.1), -18, 18);
        const turnCentrifugalAccel = curvature * pathSpeed * Math.abs(pathSpeed) * 0.095;

        // 3. Uneven terrain cobblestone bumps (crisper during cool contraction)
        const roughness = pathSample ? pathSample.roughness : 0.1;
        const dist = pathSample ? pathSample.dist : 0;
        const bumpWave =
            (Math.sin(dist * 0.17) * (roughness * (4.8 + difficulty * 0.75)) +
            Math.cos(dist * 0.31) * (roughness * 2.2)) * (1 + conLevel * 0.16);
        const bumpTilt = bumpWave * clamp(speedRatio + 0.1, 0.1, 1.0);
        const bumpAccelKick = Math.cos(dist * 0.17) * roughness * speedRatio * 140 * (1 + conLevel * 0.12);

        // 4. Cargo load bias, CoM overturning moment & velocity lean (amplified mildly by thermal expansion)
        const loadBias = comInfo ? comInfo.loadTiltBiasDeg : 0;
        const loadMoment = comInfo ? comInfo.momentDeg : 0;
        const weightAmplify = (comInfo ? 1 + comInfo.comY * comInfo.weightRatio * 0.22 : 1) * (1 + expLevel * 0.09);
        const velocityLean = clamp((pathSpeed * (pathSample ? pathSample.tangentX : 1)) / CONFIG.PHYSICS.MAX_SPEED, -1, 1) * 7.2;
        const gentleSwell = Math.sin(time * 1.8) * 1.1;

        // 5. Tidepool eddy hydrodynamic torque and lateral current surge
        const edCfg = CONFIG.EDDIES || {};
        const eddyTiltGain = edCfg.RIG_TILT_GAIN || 11.5;
        const dangerMult = eddyInput && eddyInput.inDangerZone ? (edCfg.DANGER_TILT_MULT || 1.45) : 1;
        const eddyTilt = eddyInput && eddyInput.currentIntensity > 0.01
            ? (eddyInput.spinTorque * 0.72 + eddyInput.flowX * 0.45) * eddyTiltGain * dangerMult
            : 0;
        const eddyAccelKick = eddyInput && eddyInput.currentIntensity > 0.01
            ? (eddyInput.flowX * 85 + eddyInput.spinTorque * 55) * dangerMult
            : 0;

        const targetRigTiltDeg = clamp(
            (slopeDeg + turnLeanDeg + bumpTilt + velocityLean) * weightAmplify + loadBias + loadMoment + gentleSwell + eddyTilt,
            -maxTilt,
            maxTilt
        );

        const tangentAccelX = pathAccel * (pathSample ? pathSample.tangentX : 1);
        const effectivePendulumAccel = tangentAccelX + turnCentrifugalAccel + bumpAccelKick + eddyAccelKick;

        return {
            targetRigTiltDeg: targetRigTiltDeg,
            effectivePendulumAccel: effectivePendulumAccel
        };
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
    function evaluateBalanceStability(rigTiltDeg, plumbBobAngleDeg, levelData, cargoState, comInfo, motionInfo) {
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

        let motionStress = 1;
        if (motionInfo) {
            const speedRatio = clamp((motionInfo.speed || 0) / P.MAX_SPEED, 0, 1);
            const reversing = (motionInfo.vx || 0) * (motionInfo.inputX || 0) < -18 ? 0.16 : 0;
            const turnStress = Math.min(0.22, Math.abs(motionInfo.curvature || 0) * (motionInfo.speed || 0) * 0.025);
            const roughStress = (motionInfo.roughness || 0) * speedRatio * 0.14;
            motionStress = 1 + speedRatio * 0.14 + reversing + turnStress + roughStress;
        }

        const balanceStability = clamp(100 * (1 - (excursion * weightStress) / criticalLimit), 0, 100);
        const loadStability = clamp(
            100 * (1 - (excursion * (0.72 + sensitivity * 0.25) * motionStress) / criticalLimit),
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

        _stabilityOut.balanceStability = balanceStability;
        _stabilityOut.loadStability = loadStability;
        _stabilityOut.balanceZone = zone;
        _stabilityOut.instabilityWarning = warning;
        _stabilityOut.unsafeTiltWarning = unsafeTiltWarning;
        return _stabilityOut;
    }

    const _stabilityOut = {
        balanceStability: 100,
        loadStability: 100,
        balanceZone: 'safe',
        instabilityWarning: 0,
        unsafeTiltWarning: false
    };

    Tidepool.Physics = {
        clamp,
        lerp,
        applyWaterDrag,
        stepSmoothVelocity,
        samplePathTargetY,
        integrateVelocity,
        computeCargoCenterOfMass,
        updateInclinometerBalance,
        computeTerrainTilt,
        computePathTiltAndForces,
        stepPendulumPhysics,
        evaluateBalanceStability
    };
})(window);
