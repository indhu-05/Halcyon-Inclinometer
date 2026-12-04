/**
 * Tidepool Eddy Inclinometer - Water Currents & Eddy Mechanics (Phase 13)
 * Simulates animated swirling tidepool eddies, directional ocean currents,
 * movement/stability disturbances, dangerous eddy zones, and pre-allocated water particles.
 * Separates simulation state updates (Eddies.update) from Canvas rendering (Eddies.render).
 */
(function (global) {
    'use strict';

    const Tidepool = (global.Tidepool = global.Tidepool || {});
    const { CONFIG, State, Path } = Tidepool;

    const MAX_PARTICLES = (CONFIG.EDDIES && CONFIG.EDDIES.MAX_PARTICLES) || 42;
    const TWO_PI = Math.PI * 2;

    // Pre-allocated particle pool to avoid per-frame GC allocations
    const particlePool = [];
    for (let i = 0; i < MAX_PARTICLES; i++) {
        particlePool.push({
            active: false,
            eddyIndex: 0,
            angle: 0,
            distRatio: 0.5,
            speed: 1.2,
            size: 2.2,
            alpha: 0.6,
            life: 0,
            maxLife: 1.5
        });
    }

    let simTime = 0;

    function clamp(val, min, max) {
        return Math.max(min, Math.min(max, val));
    }

    function resolveBasePosition(spec, route) {
        if (typeof spec.frac === 'number' && route && Path && typeof Path.sampleAtDistance === 'function') {
            const dist = clamp(spec.frac, 0.05, 0.95) * route.totalLength;
            const sample = Path.sampleAtDistance(route, dist);
            const laneOffset = spec.laneOffset || 0;
            return {
                x: sample.x + sample.normalX * laneOffset,
                y: sample.y + sample.normalY * laneOffset
            };
        }
        return {
            x: typeof spec.x === 'number' ? spec.x : 640,
            y: typeof spec.y === 'number' ? spec.y : 360
        };
    }

    function spawnParticle(p, eddyCount, indexOffset) {
        if (eddyCount <= 0) {
            p.active = false;
            return;
        }
        p.active = true;
        p.eddyIndex = indexOffset % eddyCount;
        p.angle = ((indexOffset * 1.6180339) % 1) * TWO_PI + Math.random() * 0.6;
        p.distRatio = 0.22 + Math.random() * 0.76;
        p.speed = 1.05 + Math.random() * 1.35;
        p.size = 1.6 + Math.random() * 2.2;
        p.alpha = 0.35 + Math.random() * 0.45;
        p.maxLife = 1.4 + Math.random() * 1.6;
        p.life = Math.random() * p.maxLife;
    }

    function resetEddyState() {
        const ed = State.eddies;
        if (!ed) return;
        ed.inEddy = false;
        ed.inDangerZone = false;
        ed.flowX = 0;
        ed.flowY = 0;
        ed.currentIntensity = 0;
        ed.flowAngleDeg = 0;
        ed.spinTorque = 0;
        ed.stabilityPenalty = 0;
        ed.dangerMessage = '';
    }

    const Eddies = {
        resetForLevel(levelData) {
            simTime = 0;
            const ed = State.eddies;
            if (!ed) return;

            const specs = (levelData && Array.isArray(levelData.eddies)) ? levelData.eddies : [];
            const route = (levelData && levelData.route) ? levelData.route : null;

            const activeList = [];
            for (let i = 0; i < specs.length; i++) {
                const s = specs[i];
                const base = resolveBasePosition(s, route);
                const radius = clamp(s.radius || 54, 30, 110);
                const spin = s.spin === -1 ? -1 : 1;
                const strength = clamp(typeof s.strength === 'number' ? s.strength : 0.55, 0.15, 1.35);
                const pattern = s.pattern || 'stationary';
                const danger = Boolean(s.danger);

                activeList.push({
                    id: s.id || ('eddy-' + (i + 1)),
                    baseX: base.x,
                    baseY: base.y,
                    x: base.x,
                    y: base.y,
                    baseRadius: radius,
                    radius: radius,
                    spin: spin,
                    strength: strength,
                    pattern: pattern,
                    danger: danger,
                    driftAxis: s.driftAxis || 'x',
                    driftAmp: typeof s.driftAmp === 'number' ? s.driftAmp : 26,
                    driftSpeed: typeof s.driftSpeed === 'number' ? s.driftSpeed : 0.85,
                    phaseOffset: typeof s.phaseOffset === 'number' ? s.phaseOffset : i * 1.35,
                    currentScale: 1,
                    playerProximity: 0
                });
            }

            ed.activeList = activeList;
            ed.activeCount = activeList.length;
            resetEddyState();

            for (let i = 0; i < MAX_PARTICLES; i++) {
                spawnParticle(particlePool[i], activeList.length, i);
            }
        },

        update(dt, levelData, playerPos) {
            const ed = State.eddies;
            if (!ed) return;

            if (State.gameStatus !== CONFIG.STATUS.PLAYING) {
                return;
            }

            const clampedDt = Math.min(dt, 0.05);
            simTime += clampedDt;

            const list = ed.activeList || [];
            ed.activeCount = list.length;

            if (list.length === 0) {
                resetEddyState();
                return;
            }

            let totalFlowX = 0;
            let totalFlowY = 0;
            let maxIntensity = 0;
            let totalTorque = 0;
            let totalPenalty = 0;
            let inEddy = false;
            let inDangerZone = false;

            const px = playerPos ? playerPos.x : -9999;
            const py = playerPos ? playerPos.y : -9999;

            for (let i = 0; i < list.length; i++) {
                const e = list[i];
                const t = simTime * e.driftSpeed + e.phaseOffset;

                // Update animated pattern position and effective radius/intensity
                let pulseFactor = 1;
                if (e.pattern === 'oscillating') {
                    const offset = Math.sin(t) * e.driftAmp;
                    if (e.driftAxis === 'y') {
                        e.x = e.baseX;
                        e.y = e.baseY + offset;
                    } else if (e.driftAxis === 'diag') {
                        e.x = e.baseX + offset * 0.72;
                        e.y = e.baseY + offset * 0.65;
                    } else {
                        e.x = e.baseX + offset;
                        e.y = e.baseY;
                    }
                    e.radius = e.baseRadius;
                } else if (e.pattern === 'orbiting') {
                    e.x = e.baseX + Math.cos(t) * e.driftAmp;
                    e.y = e.baseY + Math.sin(t) * (e.driftAmp * 0.72);
                    e.radius = e.baseRadius;
                } else if (e.pattern === 'pulsing') {
                    e.x = e.baseX;
                    e.y = e.baseY;
                    const wave = Math.sin(t * 1.45);
                    pulseFactor = 0.78 + 0.36 * (0.5 + 0.5 * wave);
                    e.radius = e.baseRadius * (0.9 + 0.16 * wave);
                } else {
                    e.x = e.baseX;
                    e.y = e.baseY;
                    e.radius = e.baseRadius;
                }
                e.currentScale = pulseFactor;

                // Evaluate current vector at player position
                const dx = px - e.x;
                const dy = py - e.y;
                const dist = Math.hypot(dx, dy);
                const influenceRadius = e.radius * 1.38;

                if (dist < influenceRadius) {
                    const normDist = dist / influenceRadius;
                    const falloff = Math.pow(1 - normDist, 1.35);
                    const effStrength = e.strength * pulseFactor;
                    e.playerProximity = clamp(falloff, 0, 1);

                    // Unit radial vector pointing from eddy center to player
                    const invDist = dist > 0.001 ? 1 / dist : 0;
                    const rx = dist > 0.001 ? dx * invDist : 1;
                    const ry = dist > 0.001 ? dy * invDist : 0;

                    // Tangential swirl vector based on spin (+1 CW/CCW on screen)
                    const tx = -ry * e.spin;
                    const ty = rx * e.spin;

                    // Gentle inward/outward vortex pull: stronger pull inside danger vortices
                    const radialBias = e.danger ? -0.32 : -0.14;
                    const dirX = tx + rx * radialBias;
                    const dirY = ty + ry * radialBias;
                    const dirMag = Math.hypot(dirX, dirY) || 1;

                    const localIntensity = clamp(falloff * effStrength, 0, 1.35);
                    totalFlowX += (dirX / dirMag) * localIntensity;
                    totalFlowY += (dirY / dirMag) * localIntensity;
                    totalTorque += e.spin * localIntensity;

                    if (localIntensity > maxIntensity) {
                        maxIntensity = localIntensity;
                    }

                    if (dist <= e.radius * 1.15) {
                        inEddy = true;
                    }

                    // Danger zone triggers near the inner turbulent core of a danger eddy
                    if (e.danger && dist <= e.radius * 0.72) {
                        inDangerZone = true;
                        totalPenalty += falloff * effStrength * 1.15;
                    } else if (dist <= e.radius * 0.92) {
                        totalPenalty += falloff * effStrength * 0.35;
                    }
                } else {
                    e.playerProximity = 0;
                }
            }

            // Advance pre-allocated swirling particle pool
            for (let i = 0; i < MAX_PARTICLES; i++) {
                const p = particlePool[i];
                if (!p.active || p.eddyIndex >= list.length) {
                    spawnParticle(p, list.length, i);
                    continue;
                }
                const e = list[p.eddyIndex];
                p.life += clampedDt;
                if (p.life >= p.maxLife) {
                    spawnParticle(p, list.length, i);
                    continue;
                }
                const angularSpeed = e.spin * p.speed * (0.75 + e.strength * 0.85) * (1.25 - p.distRatio * 0.45);
                p.angle += angularSpeed * clampedDt;
                p.distRatio -= clampedDt * (e.danger ? 0.14 : 0.08);
                if (p.distRatio < 0.16) {
                    p.distRatio = 0.88 + Math.random() * 0.1;
                }
            }

            const netFlowMag = Math.hypot(totalFlowX, totalFlowY);
            ed.inEddy = inEddy;
            ed.inDangerZone = inDangerZone;
            ed.flowX = clamp(totalFlowX, -1.5, 1.5);
            ed.flowY = clamp(totalFlowY, -1.5, 1.5);
            ed.currentIntensity = clamp(Math.max(maxIntensity, netFlowMag * 0.9), 0, 1.35);
            ed.flowAngleDeg = netFlowMag > 0.04 ? (Math.atan2(totalFlowY, totalFlowX) * 180) / Math.PI : 0;
            ed.spinTorque = clamp(totalTorque, -1.5, 1.5);
            ed.stabilityPenalty = clamp(totalPenalty, 0, 1.5);
            ed.dangerMessage = inDangerZone
                ? 'DANGER EDDY CORE — STEER OUT OF TURBULENT VORTEX!'
                : (inEddy && ed.currentIntensity > 0.65 ? 'Strong tidepool current — steady the rig' : '');
        },

        render(ctx, time) {
            const ed = State.eddies;
            const list = (ed && ed.activeList) ? ed.activeList : [];
            if (list.length === 0) return;

            ctx.save();

            for (let i = 0; i < list.length; i++) {
                const e = list[i];
                const r = e.radius;
                const danger = e.danger;
                const proximityBoost = e.playerProximity > 0 ? e.playerProximity * 0.15 : 0;
                const spinDir = e.spin;
                const phase = time * spinDir * (1.05 + e.strength * 0.45) + e.phaseOffset;

                // 1. Tidepool water basin gradient
                const grad = ctx.createRadialGradient(e.x, e.y, r * 0.12, e.x, e.y, r * 1.25);
                if (danger) {
                    grad.addColorStop(0, 'rgba(13, 148, 136, 0.34)');
                    grad.addColorStop(0.55, 'rgba(56, 189, 248, 0.18)');
                    grad.addColorStop(0.82, 'rgba(249, 115, 22, 0.14)');
                    grad.addColorStop(1, 'rgba(14, 116, 144, 0)');
                } else {
                    grad.addColorStop(0, 'rgba(20, 184, 166, 0.24)');
                    grad.addColorStop(0.6, 'rgba(56, 189, 248, 0.14)');
                    grad.addColorStop(1, 'rgba(56, 189, 248, 0)');
                }

                ctx.fillStyle = grad;
                ctx.beginPath();
                ctx.arc(e.x, e.y, r * 1.25, 0, TWO_PI);
                ctx.fill();

                // 2. Concentric expanding ripples
                for (let rp = 0; rp < 2; rp++) {
                    const rippleProgress = ((time * (0.42 + e.strength * 0.15) + rp * 0.5 + i * 0.2) % 1);
                    const rippleR = r * (0.38 + rippleProgress * 0.8);
                    const rippleAlpha = (1 - rippleProgress) * (0.24 + proximityBoost);
                    ctx.strokeStyle = danger
                        ? 'rgba(251, 146, 60, ' + rippleAlpha.toFixed(3) + ')'
                        : 'rgba(103, 232, 249, ' + rippleAlpha.toFixed(3) + ')';
                    ctx.lineWidth = 1.3;
                    ctx.beginPath();
                    ctx.arc(e.x, e.y, rippleR, 0, TWO_PI);
                    ctx.stroke();
                }

                // 3. Swirling current arcs + directional arrowheads
                const arcCount = danger ? 4 : 3;
                for (let ring = 0; ring < arcCount; ring++) {
                    const ringRadius = r * (0.34 + ring * 0.21);
                    const startA = phase + ring * 1.45;
                    const sweep = 1.65;
                    const endA = startA + sweep * spinDir;

                    ctx.strokeStyle = danger && ring === 0
                        ? 'rgba(249, 115, 22, ' + (0.62 + proximityBoost).toFixed(2) + ')'
                        : 'rgba(125, 211, 252, ' + (0.26 + (arcCount - ring) * 0.08 + proximityBoost).toFixed(2) + ')';
                    ctx.lineWidth = danger && ring === 0 ? 2.4 : 1.7;
                    ctx.lineCap = 'round';
                    ctx.beginPath();
                    ctx.arc(e.x, e.y, ringRadius, startA, endA, spinDir < 0);
                    ctx.stroke();

                    // Directional current arrowhead at arc tip
                    if (ring === 1 || ring === 2) {
                        const tipX = e.x + Math.cos(endA) * ringRadius;
                        const tipY = e.y + Math.sin(endA) * ringRadius;
                        const tangentAngle = endA + spinDir * (Math.PI * 0.5);
                        const arrowLen = 6;
                        ctx.fillStyle = danger
                            ? 'rgba(253, 186, 116, 0.85)'
                            : 'rgba(165, 243, 252, 0.78)';
                        ctx.beginPath();
                        ctx.moveTo(
                            tipX + Math.cos(tangentAngle) * arrowLen,
                            tipY + Math.sin(tangentAngle) * arrowLen
                        );
                        ctx.lineTo(
                            tipX + Math.cos(tangentAngle + 2.45) * (arrowLen * 0.78),
                            tipY + Math.sin(tangentAngle + 2.45) * (arrowLen * 0.78)
                        );
                        ctx.lineTo(
                            tipX + Math.cos(tangentAngle - 2.45) * (arrowLen * 0.78),
                            tipY + Math.sin(tangentAngle - 2.45) * (arrowLen * 0.78)
                        );
                        ctx.closePath();
                        ctx.fill();
                    }
                }

                // 4. Danger core ring (clearly recognizable coral-amber vortex)
                if (danger) {
                    const pulse = 0.75 + 0.25 * Math.sin(time * 5.2 + i);
                    ctx.save();
                    ctx.strokeStyle = 'rgba(249, 115, 22, ' + (0.55 * pulse + proximityBoost).toFixed(2) + ')';
                    ctx.lineWidth = 2.0;
                    ctx.setLineDash([6, 5]);
                    ctx.beginPath();
                    ctx.arc(e.x, e.y, r * 0.72, 0, TWO_PI);
                    ctx.stroke();
                    ctx.restore();

                    // Subtle vortex eye
                    ctx.fillStyle = 'rgba(234, 88, 12, ' + (0.28 * pulse).toFixed(2) + ')';
                    ctx.beginPath();
                    ctx.arc(e.x, e.y, r * 0.24, 0, TWO_PI);
                    ctx.fill();
                } else {
                    ctx.fillStyle = 'rgba(45, 212, 191, 0.2)';
                    ctx.beginPath();
                    ctx.arc(e.x, e.y, r * 0.16, 0, TWO_PI);
                    ctx.fill();
                }
            }

            // 5. Render pre-allocated water particle motes
            for (let i = 0; i < MAX_PARTICLES; i++) {
                const p = particlePool[i];
                if (!p.active || p.eddyIndex >= list.length) continue;
                const e = list[p.eddyIndex];
                const dist = e.radius * p.distRatio;
                const px = e.x + Math.cos(p.angle) * dist;
                const py = e.y + Math.sin(p.angle) * dist;
                const lifeFade = Math.sin((p.life / p.maxLife) * Math.PI);
                const alpha = p.alpha * lifeFade;
                if (alpha <= 0.03) continue;

                ctx.fillStyle = e.danger && p.distRatio < 0.68
                    ? 'rgba(253, 186, 116, ' + alpha.toFixed(2) + ')'
                    : 'rgba(165, 243, 252, ' + alpha.toFixed(2) + ')';
                ctx.beginPath();
                ctx.arc(px, py, p.size, 0, TWO_PI);
                ctx.fill();
            }

            ctx.restore();
        }
    };

    Tidepool.Eddies = Eddies;
})(window);
