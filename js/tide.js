/**
 * tide.js
 * Moon-tide countdown, rising coastal tide level, moon-phase telemetry,
 * timed low-lying route closures, alternative safe-lane guidance, and
 * animated tidal floodwater rendering (Phase 14).
 */
(function (global) {
    'use strict';

    const Tidepool = (global.Tidepool = global.Tidepool || {});
    const { CONFIG, State, StateActions, Path } = Tidepool;

    const TWO_PI = Math.PI * 2;
    const _combinedBlocked = [];
    const _closureWrapperPool = [];

    function clamp(val, min, max) {
        return Math.max(min, Math.min(max, val));
    }

    function traceRoundRect(ctx, x, y, w, h, r) {
        const radius = Math.min(r, w * 0.5, h * 0.5);
        ctx.beginPath();
        if (typeof ctx.roundRect === 'function') {
            ctx.roundRect(x, y, w, h, radius);
        } else {
            ctx.moveTo(x + radius, y);
            ctx.arcTo(x + w, y, x + w, y + h, radius);
            ctx.arcTo(x + w, y + h, x, y + h, radius);
            ctx.arcTo(x, y + h, x, y, radius);
            ctx.arcTo(x, y, x + w, y, radius);
            ctx.closePath();
        }
    }

    function triggerFailure(reason) {
        if (!State.tide) return;
        State.tide.failureReason = reason || 'HIGH TIDE SUBMERGED THE COASTAL ROUTE';
        State.tide.objectiveReached = false;

        if (Tidepool.Input && typeof Tidepool.Input.clearInputs === 'function') {
            Tidepool.Input.clearInputs();
        }
        StateActions.setGameStatus(CONFIG.STATUS.GAME_OVER);
        if (Tidepool.Menu && typeof Tidepool.Menu.syncOverlayWithStatus === 'function') {
            Tidepool.Menu.syncOverlayWithStatus();
        }
        if (Tidepool.Audio && typeof Tidepool.Audio.playFailure === 'function') {
            Tidepool.Audio.playFailure();
        } else if (Tidepool.Audio && typeof Tidepool.Audio.playLocked === 'function') {
            Tidepool.Audio.playLocked();
        }
    }

    const Tide = {
        /**
         * Initializes moon-tide parameters and resolves low-lying route closures
         * onto the active level's route geometry.
         * @param {Object} levelData
         */
        resetForLevel(levelData) {
            const tideCfg = CONFIG.TIDE || {};
            const baseWaterY = typeof tideCfg.BASE_WATER_Y === 'number' ? tideCfg.BASE_WATER_Y : 646;
            const duration = (levelData && typeof levelData.tideDuration === 'number')
                ? Math.max(15, levelData.tideDuration)
                : CONFIG.ENVIRONMENT.DEFAULT_TIDE_TIMER;

            const custom = (levelData && levelData.tideConfig) ? levelData.tideConfig : {};
            const route = levelData ? levelData.route : null;
            const specs = Array.isArray(custom.closures) ? custom.closures : [];

            const closures = [];
            for (let i = 0; i < specs.length; i++) {
                const s = specs[i];
                const frac = clamp(typeof s.frac === 'number' ? s.frac : 0.5, 0.08, 0.94);
                const dist = route ? route.totalLength * frac : 0;
                const sample = (route && Path && typeof Path.sampleAtDistance === 'function')
                    ? Path.sampleAtDistance(route, dist)
                    : { x: 640, y: 480, tangentX: 1, tangentY: 0, normalX: 0, normalY: 1 };

                const blockedLane = s.blockedLane || 'bottom';
                const sideSign = blockedLane === 'top' ? -1 : blockedLane === 'bottom' ? 1 : 0;
                const laneOffset = sideSign * 11;
                const cx = sample.x + sample.normalX * laneOffset;
                const cy = sample.y + sample.normalY * laneOffset;

                const triggerProgress = clamp(typeof s.triggerProgress === 'number' ? s.triggerProgress : 0.65, 0.15, 0.98);
                const warningLead = clamp(
                    typeof s.warningLead === 'number' ? s.warningLead : (tideCfg.WARNING_LEAD_RATIO || 0.16),
                    0.06,
                    0.35
                );

                closures.push({
                    id: 'lvl' + (levelData ? levelData.id : 1) + '_tide_' + i,
                    dist: dist,
                    frac: frac,
                    halfSpan: typeof s.halfSpan === 'number' ? s.halfSpan : 32,
                    blockedLane: blockedLane,
                    safeLane: s.safeLane || (blockedLane === 'bottom' ? 'top' : blockedLane === 'top' ? 'bottom' : null),
                    triggerProgress: triggerProgress,
                    warningProgress: Math.max(0.02, triggerProgress - warningLead),
                    label: s.label || 'Low Causeway',
                    x: sample.x,
                    y: sample.y,
                    cx: cx,
                    cy: cy,
                    tangentX: sample.tangentX,
                    tangentY: sample.tangentY,
                    normalX: sample.normalX,
                    normalY: sample.normalY,
                    angle: Math.atan2(sample.tangentY, sample.tangentX),
                    state: 'open',
                    floodAmount: 0,
                    secondsLeft: duration * triggerProgress,
                    warningPlayed: false
                });
            }

            State.tideTimer = duration;
            State.tide = {
                duration: duration,
                remaining: duration,
                progress: 0,
                levelPct: 0,
                waterSurfaceY: baseWaterY,
                moonPhaseName: custom.moonPhaseName || 'Waxing Crescent',
                moonIllumination: typeof custom.moonIllumination === 'number' ? custom.moonIllumination : 0.35,
                tidalPullLabel: custom.tidalPullLabel || 'Gentle Tide',
                closures: closures,
                warningActive: false,
                urgentWarning: false,
                hasBlockedAhead: false,
                trappedTimer: 0,
                nextClosureSec: null,
                warningMessage: '',
                failureReason: '',
                objectiveReached: false
            };
        },

        /**
         * Advances the moon-tide countdown, updates rising floodwater height,
         * activates timed route closures & warnings, and checks tide-expiry failure.
         * @param {number} dt
         * @param {Object} levelData
         */
        update(dt, levelData) {
            const tide = State.tide;
            if (!tide || State.gameStatus !== CONFIG.STATUS.PLAYING) {
                return;
            }

            const clampedDt = Math.min(dt, 0.05);
            const tideCfg = CONFIG.TIDE || {};
            const baseWaterY = typeof tideCfg.BASE_WATER_Y === 'number' ? tideCfg.BASE_WATER_Y : 646;
            const custom = (levelData && levelData.tideConfig) ? levelData.tideConfig : {};
            const maxFloodRisePx = typeof custom.maxFloodRisePx === 'number'
                ? custom.maxFloodRisePx
                : (tideCfg.MAX_FLOOD_RISE_PX || 185);

            State.tideTimer = Math.max(0, State.tideTimer - clampedDt);
            tide.remaining = State.tideTimer;
            tide.progress = clamp(1 - tide.remaining / Math.max(1, tide.duration), 0, 1);
            tide.levelPct = Math.round(tide.progress * 100);
            tide.waterSurfaceY = baseWaterY - tide.progress * maxFloodRisePx;

            let warningActive = false;
            let urgentWarning = false;
            let hasBlockedAhead = false;
            let trappedAhead = false;
            let nextClosureSec = null;
            let bestMessage = '';

            const playerDist = State.pathDistance || 0;
            const closures = tide.closures || [];

            for (let i = 0; i < closures.length; i++) {
                const c = closures[i];
                const remainingFrac = Math.max(0, c.triggerProgress - tide.progress);
                c.secondsLeft = remainingFrac * tide.duration;

                if (tide.progress >= c.triggerProgress) {
                    const justClosed = c.state !== 'closed';
                    c.state = 'closed';
                    c.floodAmount = Math.min(1, c.floodAmount + clampedDt * 2.1);

                    if (justClosed && playerDist <= c.dist + c.halfSpan + 80) {
                        if (Tidepool.Audio && typeof Tidepool.Audio.playRouteBlocked === 'function') {
                            Tidepool.Audio.playRouteBlocked();
                        }
                    }

                    // Only count as blocking/trapping ahead if the player hasn't crossed it yet
                    if (playerDist < c.dist - c.halfSpan) {
                        if (c.blockedLane === 'full') {
                            hasBlockedAhead = true;
                            trappedAhead = true;
                            urgentWarning = true;
                            bestMessage = c.label.toUpperCase() + ' SUBMERGED \u2014 PATH CLOSED!';
                        } else if (!bestMessage) {
                            warningActive = true;
                            const safeWord = c.safeLane === 'top' ? 'UPPER' : 'LOWER';
                            bestMessage = c.label.toUpperCase() + ' FLOODED \u2014 TAKE SAFE ' + safeWord + ' PATH';
                        }
                    } else if (c.blockedLane !== 'full' && playerDist <= c.dist + c.halfSpan && !bestMessage) {
                        warningActive = true;
                        const safeWord = c.safeLane === 'top' ? 'UPPER' : 'LOWER';
                        bestMessage = 'TIDAL WASH ACTIVE \u2014 KEEP TO ' + safeWord + ' LANE';
                    }
                } else if (tide.progress >= c.warningProgress) {
                    c.state = 'warning';
                    const warnRatio = (tide.progress - c.warningProgress) / Math.max(0.01, c.triggerProgress - c.warningProgress);
                    c.floodAmount = Math.max(c.floodAmount, warnRatio * 0.35);

                    if (!c.warningPlayed && playerDist <= c.dist + c.halfSpan) {
                        c.warningPlayed = true;
                        if (Tidepool.Audio && typeof Tidepool.Audio.playWarning === 'function') {
                            Tidepool.Audio.playWarning();
                        }
                    }

                    if (playerDist <= c.dist + c.halfSpan) {
                        warningActive = true;
                        if (nextClosureSec === null || c.secondsLeft < nextClosureSec) {
                            nextClosureSec = c.secondsLeft;
                        }
                        if (c.blockedLane === 'full') {
                            urgentWarning = true;
                            bestMessage = 'TIDE CLOSING ' + c.label.toUpperCase() + ' IN ' + Math.ceil(c.secondsLeft) + 's!';
                        } else if (!bestMessage) {
                            bestMessage = c.label.toUpperCase() + ' FLOODING IN ' + Math.ceil(c.secondsLeft) + 's';
                        }
                    }
                } else {
                    c.state = 'open';
                    c.floodAmount = 0;
                }
            }

            if (tide.remaining <= (tideCfg.CRITICAL_TIMER_SEC || 8)) {
                urgentWarning = true;
                if (!bestMessage) {
                    bestMessage = 'HIGH MOON-TIDE IMMINENT \u2014 REACH BEACON!';
                }
            } else if (tide.remaining <= (tideCfg.URGENT_TIMER_SEC || 18)) {
                warningActive = true;
            }

            tide.warningActive = warningActive;
            tide.urgentWarning = urgentWarning;
            tide.hasBlockedAhead = hasBlockedAhead;
            tide.nextClosureSec = nextClosureSec;
            tide.warningMessage = bestMessage;

            if (trappedAhead) {
                tide.trappedTimer += clampedDt;
            } else {
                tide.trappedTimer = Math.max(0, tide.trappedTimer - clampedDt * 2);
            }

            // Trigger fair level failure when tide closes the path ahead or expires before goal
            if (tide.remaining <= 0) {
                triggerFailure('HIGH TIDE SUBMERGED THE COASTAL ROUTE');
                return;
            }
            if (tide.trappedTimer >= (tideCfg.TRAPPED_FAIL_DELAY || 1.1)) {
                triggerFailure(bestMessage || 'COASTAL CAUSEWAY SEALED BY RISING TIDE');
            }
        },

        /**
         * Combines static rockslide blockades with currently flooded tide closures
         * for unified handling by Collision.checkBlockedPathSections.
         * @param {Object} levelData
         * @returns {Array<Object>}
         */
        getBlockedSectionsForPlayer(levelData) {
            const base = (levelData && Array.isArray(levelData.blockedSections))
                ? levelData.blockedSections
                : null;
            const tide = State.tide;
            _combinedBlocked.length = 0;

            if (base) {
                for (let i = 0; i < base.length; i++) {
                    _combinedBlocked.push(base[i]);
                }
            }

            if (!tide || !Array.isArray(tide.closures) || tide.closures.length === 0) {
                return _combinedBlocked;
            }

            let poolIdx = 0;
            for (let i = 0; i < tide.closures.length; i++) {
                const c = tide.closures[i];
                if (c.state === 'closed') {
                    let wrapper = _closureWrapperPool[poolIdx];
                    if (!wrapper) {
                        wrapper = { id: '', dist: 0, halfSpan: 0, blockedLane: 'bottom', label: '', cx: 0, cy: 0, isTideClosure: true };
                        _closureWrapperPool[poolIdx] = wrapper;
                    }
                    wrapper.id = c.id;
                    wrapper.dist = c.dist;
                    wrapper.halfSpan = c.halfSpan;
                    wrapper.blockedLane = c.blockedLane;
                    wrapper.label = c.label + ' (Flooded)';
                    wrapper.cx = c.cx;
                    wrapper.cy = c.cy;
                    wrapper.isTideClosure = true;
                    _combinedBlocked.push(wrapper);
                    poolIdx += 1;
                }
            }
            return _combinedBlocked;
        },

        /**
         * Renders the rising coastal tidewater across the lower basin as the countdown advances.
         * @param {CanvasRenderingContext2D} ctx
         * @param {Object} levelData
         * @param {number} time
         */
        renderWaterBackdrop(ctx, levelData, time) {
            const tide = State.tide;
            if (!tide || tide.progress <= 0.01) return;

            const { LOGICAL_WIDTH: W, LOGICAL_HEIGHT: H } = CONFIG.CANVAS;
            const waterY = clamp(tide.waterSurfaceY, 160, H);
            if (waterY >= H - 2) return;

            ctx.save();

            // Translucent rising ocean-blue tide layer with soft animated swell
            ctx.beginPath();
            ctx.moveTo(0, H);
            ctx.lineTo(0, waterY);
            for (let x = 0; x <= W; x += 28) {
                const swell = Math.sin(x * 0.02 + time * 2.2) * 3.8 + Math.cos(x * 0.037 - time * 1.4) * 2.0;
                ctx.lineTo(x, waterY + swell);
            }
            ctx.lineTo(W, H);
            ctx.closePath();

            const alphaBoost = 0.14 + tide.progress * 0.22;
            const floodGrad = ctx.createLinearGradient(0, waterY - 8, 0, H);
            floodGrad.addColorStop(0, 'rgba(56, 189, 248, ' + (alphaBoost * 0.85).toFixed(3) + ')');
            floodGrad.addColorStop(0.35, 'rgba(20, 118, 148, ' + alphaBoost.toFixed(3) + ')');
            floodGrad.addColorStop(1, 'rgba(11, 52, 74, ' + Math.min(0.48, alphaBoost + 0.14).toFixed(3) + ')');
            ctx.fillStyle = floodGrad;
            ctx.fill();

            // Rising tide foam crest line
            ctx.beginPath();
            for (let x = 0; x <= W; x += 28) {
                const swell = Math.sin(x * 0.02 + time * 2.2) * 3.8 + Math.cos(x * 0.037 - time * 1.4) * 2.0;
                if (x === 0) ctx.moveTo(x, waterY + swell);
                else ctx.lineTo(x, waterY + swell);
            }
            ctx.strokeStyle = 'rgba(224, 247, 255, ' + (0.34 + tide.progress * 0.34).toFixed(2) + ')';
            ctx.lineWidth = 2.0;
            ctx.stroke();

            ctx.restore();
        },

        /**
         * Renders animated warning ripples, safe-lane guides, and flooded water patches
         * directly over low-lying coastal route sections.
         * @param {CanvasRenderingContext2D} ctx
         * @param {Object} levelData
         * @param {number} time
         */
        renderRouteTideOverlays(ctx, levelData, time) {
            const tide = State.tide;
            const closures = tide && Array.isArray(tide.closures) ? tide.closures : [];
            if (closures.length === 0) return;

            ctx.save();
            for (let i = 0; i < closures.length; i++) {
                const c = closures[i];
                if (c.state === 'open') continue;

                const isClosed = c.state === 'closed';
                const pulse = 0.72 + 0.28 * Math.sin(time * (isClosed ? 3.5 : 6.2) + i);

                ctx.save();
                ctx.translate(c.x, c.y);
                ctx.rotate(c.angle);

                const spanW = c.halfSpan * 2;
                const laneOffsetY = c.blockedLane === 'top' ? -11 : c.blockedLane === 'bottom' ? 11 : 0;
                const waterH = c.blockedLane === 'full' ? 42 : 22;

                if (!isClosed) {
                    // Warning state: ocean-blue pulsing surge indicator & countdown tag
                    ctx.fillStyle = 'rgba(56, 189, 248, ' + (0.16 * pulse).toFixed(3) + ')';
                    ctx.strokeStyle = 'rgba(125, 211, 252, ' + (0.72 * pulse).toFixed(3) + ')';
                    ctx.lineWidth = 1.8;
                    ctx.setLineDash([6, 4]);
                    ctx.beginPath();
                    traceRoundRect(ctx, -c.halfSpan, laneOffsetY - waterH / 2, spanW, waterH, 8);
                    ctx.fill();
                    ctx.stroke();
                    ctx.setLineDash([]);
                } else {
                    // Closed state: animated swirling coastal water covering the blocked low route/lane
                    const alpha = (0.52 + 0.2 * c.floodAmount);
                    const grad = ctx.createLinearGradient(0, laneOffsetY - waterH / 2, 0, laneOffsetY + waterH / 2);
                    grad.addColorStop(0, 'rgba(56, 189, 248, ' + (alpha * 0.85).toFixed(2) + ')');
                    grad.addColorStop(0.5, 'rgba(14, 116, 144, ' + alpha.toFixed(2) + ')');
                    grad.addColorStop(1, 'rgba(12, 74, 110, ' + (alpha * 0.92).toFixed(2) + ')');

                    ctx.fillStyle = grad;
                    traceRoundRect(ctx, -c.halfSpan, laneOffsetY - waterH / 2, spanW, waterH, 9);
                    ctx.fill();

                    // Animated wave crests inside flooded route zone
                    ctx.strokeStyle = 'rgba(224, 247, 255, 0.72)';
                    ctx.lineWidth = 1.6;
                    for (let w = -1; w <= 1; w += 2) {
                        ctx.beginPath();
                        for (let lx = -c.halfSpan + 4; lx <= c.halfSpan - 4; lx += 8) {
                            const wy = laneOffsetY + w * 4 + Math.sin(lx * 0.25 - time * 5.2 + w) * 2.2;
                            if (lx === -c.halfSpan + 4) ctx.moveTo(lx, wy);
                            else ctx.lineTo(lx, wy);
                        }
                        ctx.stroke();
                    }

                    // Crisp ocean-blue boundary barrier stroke
                    ctx.strokeStyle = c.blockedLane === 'full' ? '#38bdf8' : '#7dd3fc';
                    ctx.lineWidth = 1.8;
                    traceRoundRect(ctx, -c.halfSpan, laneOffsetY - waterH / 2, spanW, waterH, 9);
                    ctx.stroke();
                }

                // Alternative safe-lane indicator when one lane remains dry & passable
                if (c.safeLane && c.blockedLane !== 'full') {
                    const safeY = c.safeLane === 'top' ? -13 : 13;
                    ctx.strokeStyle = 'rgba(110, 231, 183, ' + (0.65 * pulse).toFixed(2) + ')';
                    ctx.lineWidth = 1.8;
                    ctx.setLineDash([5, 4]);
                    ctx.beginPath();
                    ctx.moveTo(-c.halfSpan + 4, safeY);
                    ctx.lineTo(c.halfSpan - 4, safeY);
                    ctx.stroke();
                    ctx.setLineDash([]);
                }

                ctx.restore();

                // World-space upright badge (unrotated for effortless readability)
                ctx.save();
                const badgeY = c.y - 26;
                if (!isClosed) {
                    const sec = Math.max(1, Math.ceil(c.secondsLeft));
                    ctx.fillStyle = 'rgba(12, 58, 82, 0.88)';
                    ctx.strokeStyle = '#38bdf8';
                    ctx.lineWidth = 1.4;
                    traceRoundRect(ctx, c.x - 36, badgeY - 10, 72, 18, 9);
                    ctx.fill();
                    ctx.stroke();

                    ctx.fillStyle = '#bae6fd';
                    ctx.font = '700 10px "Segoe UI", sans-serif';
                    ctx.textAlign = 'center';
                    ctx.fillText('TIDE ' + sec + 's', c.x, badgeY + 3);
                } else {
                    const badgeText = c.safeLane ? 'USE SAFE LANE' : 'FLOODED';
                    ctx.fillStyle = c.safeLane ? 'rgba(14, 74, 86, 0.9)' : 'rgba(12, 48, 72, 0.92)';
                    ctx.strokeStyle = c.safeLane ? '#6ee7b7' : '#38bdf8';
                    ctx.lineWidth = 1.4;
                    traceRoundRect(ctx, c.x - 42, badgeY - 10, 84, 18, 9);
                    ctx.fill();
                    ctx.stroke();

                    ctx.fillStyle = c.safeLane ? '#a7f3d0' : '#e0f2fe';
                    ctx.font = '700 9.5px "Segoe UI", sans-serif';
                    ctx.textAlign = 'center';
                    ctx.fillText(badgeText, c.x, badgeY + 3);
                }
                ctx.restore();
            }
            ctx.restore();
        }
    };

    Tidepool.Tide = Tide;
})(window);
