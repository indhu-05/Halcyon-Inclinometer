/**
 * scoring.js
 * Complete scoring, bonus/penalty ledger, completion rating evaluator,
 * and nearby coastal hazard scanner for Tidepool Eddy Inclinometer (Phase 16).
 */
(function (global) {
    'use strict';

    const Tidepool = (global.Tidepool = global.Tidepool || {});
    const { CONFIG, State } = Tidepool;

    function clamp(val, min, max) {
        return Math.max(min, Math.min(max, val));
    }

    function syncTotalScore() {
        const sc = State.scoring;
        if (!sc) return;
        const raw =
            sc.balancePoints +
            sc.navigationPoints +
            sc.checkpointBonus +
            sc.timeBonus +
            sc.stabilityBonus -
            sc.penalties;
        State.score = Math.max(0, Math.round(raw));
    }

    function pushScoreEvent(delta, text, kind) {
        const sc = State.scoring;
        if (!sc) return;
        sc.lastDelta = delta;
        sc.lastEventText = text;
        sc.lastEventKind = kind || (delta >= 0 ? 'bonus' : 'penalty');
        sc.eventTimer = 2.4;
    }

    function updateNearbyHazards(levelData) {
        const hz = State.hazards;
        if (!hz) return;

        const rangePx = (CONFIG.SCORING && CONFIG.SCORING.NEARBY_HAZARD_RANGE_PX) || 150;
        const px = State.playerPosition ? State.playerPosition.x : 0;
        const py = State.playerPosition ? State.playerPosition.y : 0;
        const playerDist = State.pathDistance || 0;

        let nearbyCount = 0;
        let bestDistPx = Infinity;
        let bestLabel = '';
        let bestKind = 'none';

        // 1. Check nearby active eddies (prioritize danger cores or strong swirling zones)
        const eddies = (State.eddies && Array.isArray(State.eddies.activeList)) ? State.eddies.activeList : [];
        for (let i = 0; i < eddies.length; i++) {
            const e = eddies[i];
            const dist = Math.hypot(e.x - px, e.y - py) - e.radius * 0.45;
            if (dist < rangePx && (e.danger || e.strength >= 0.55)) {
                nearbyCount++;
                const clampedDist = Math.max(0, dist);
                if (clampedDist < bestDistPx) {
                    bestDistPx = clampedDist;
                    bestLabel = e.danger ? 'Danger Vortex' : 'Strong Eddy';
                    bestKind = 'eddy_danger';
                }
            }
        }

        // 2. Check upcoming obstacles (rocks & overhead cargo arches)
        const obstacles = (levelData && Array.isArray(levelData.obstacles)) ? levelData.obstacles : [];
        for (let i = 0; i < obstacles.length; i++) {
            const o = obstacles[i];
            const dist = Math.hypot(o.cx - px, o.cy - py);
            if (dist < rangePx) {
                nearbyCount++;
                if (dist < bestDistPx) {
                    bestDistPx = dist;
                    bestLabel = o.label || (o.cargoOnly ? 'Low Arch' : 'Coastal Rock');
                    bestKind = o.cargoOnly ? 'cargo_arch' : 'rock';
                }
            }
        }

        // 3. Check upcoming blocked sections & warning/closed tide closures ahead
        const blocked = (levelData && Array.isArray(levelData.blockedSections)) ? levelData.blockedSections : [];
        for (let i = 0; i < blocked.length; i++) {
            const b = blocked[i];
            const deltaDist = b.dist - playerDist;
            if (deltaDist > -20 && deltaDist < rangePx) {
                nearbyCount++;
                const absD = Math.max(0, deltaDist);
                if (absD < bestDistPx) {
                    bestDistPx = absD;
                    bestLabel = b.label || 'Blocked Lane';
                    bestKind = 'blocked';
                }
            }
        }

        const closures = (State.tide && Array.isArray(State.tide.closures)) ? State.tide.closures : [];
        for (let i = 0; i < closures.length; i++) {
            const c = closures[i];
            if (c.state === 'open') continue;
            const deltaDist = c.dist - playerDist;
            if (deltaDist > -24 && deltaDist < rangePx * 1.35) {
                nearbyCount++;
                const absD = Math.max(0, deltaDist);
                if (absD < bestDistPx) {
                    bestDistPx = absD;
                    bestLabel = c.label + (c.state === 'closed' ? ' Flooded' : ' Tide');
                    bestKind = 'tide_warning';
                }
            }
        }

        hz.nearbyCount = nearbyCount;
        if (nearbyCount > 0 && isFinite(bestDistPx)) {
            const distMeters = Math.max(1, Math.round(bestDistPx * 0.25));
            hz.nearestLabel = bestLabel;
            hz.nearestKind = bestKind;
            hz.nearestDistanceM = distMeters;
            hz.warningText = bestLabel.toUpperCase() + ' \u00B7 ' + distMeters + 'm';
        } else {
            hz.nearestLabel = '';
            hz.nearestKind = 'none';
            hz.nearestDistanceM = null;
            hz.warningText = '';
        }
    }

    const Scoring = {
        resetForLevel() {
            const sc = State.scoring;
            if (sc) {
                sc.balancePoints = 0;
                sc.navigationPoints = 0;
                sc.checkpointBonus = 0;
                sc.timeBonus = 0;
                sc.stabilityBonus = 0;
                sc.penalties = 0;
                sc.stabilitySampleSum = 0;
                sc.stabilitySampleCount = 0;
                sc.avgStability = 100;
                sc.unsafeHoldTimer = 0;
                sc.lastDelta = 0;
                sc.lastEventText = '';
                sc.lastEventKind = 'neutral';
                sc.eventTimer = 0;
                sc.rating = 'B';
                sc.ratingTitle = 'Coastal Crew';
                sc.isNewBest = false;
            }
            if (State.hazards) {
                State.hazards.nearbyCount = 0;
                State.hazards.nearestLabel = '';
                State.hazards.nearestKind = 'none';
                State.hazards.nearestDistanceM = null;
                State.hazards.warningText = '';
            }
            State.score = 0;
        },

        update(dt, levelData, stepInfo) {
            const sc = State.scoring;
            if (!sc) return;

            if (sc.eventTimer > 0) {
                sc.eventTimer = Math.max(0, sc.eventTimer - dt);
            }

            if (State.gameStatus !== CONFIG.STATUS.PLAYING) {
                return;
            }

            const S = CONFIG.SCORING || {};
            const clampedDt = Math.min(dt, 0.05);

            // Track running average of min(balanceStability, loadStability)
            const currentMinStab = Math.min(State.balanceStability || 0, State.loadStability || 0);
            sc.stabilitySampleSum += currentMinStab;
            sc.stabilitySampleCount += 1;
            sc.avgStability = sc.stabilitySampleSum / Math.max(1, sc.stabilitySampleCount);

            // Award balance & safe navigation points tied strictly to actual forward distance & stability
            const prevM = stepInfo ? stepInfo.prevDistanceMeters : (State.pathDistanceMeters || 0);
            const curM = stepInfo ? stepInfo.currentDistanceMeters : (State.pathDistanceMeters || 0);
            const forwardMeters = Math.max(0, curM - prevM);
            const speed = stepInfo ? Math.abs(stepInfo.speed || 0) : 0;

            if (State.balanceZone === 'safe') {
                sc.balancePoints += forwardMeters * (S.SAFE_BALANCE_PER_METER || 2.8);
                if (speed > 24 && !State.unsafeTiltWarning && (!State.collision || State.collision.recoveryTimer <= 0)) {
                    sc.navigationPoints += (S.SAFE_NAV_BONUS_PER_SEC || 4.0) * clampedDt;
                }
            } else if (State.balanceZone === 'moderate') {
                sc.balancePoints += forwardMeters * (S.MODERATE_BALANCE_PER_METER || 1.2);
            }

            // Apply sustained unsafe-load penalty cleanly after brief grace window
            if (State.unsafeTiltWarning || State.balanceZone === 'critical') {
                sc.unsafeHoldTimer += clampedDt;
                if (sc.unsafeHoldTimer >= (S.UNSAFE_PENALTY_GRACE_SEC || 0.45)) {
                    const drain = (S.UNSAFE_LOAD_PENALTY_PER_SEC || 16) * clampedDt;
                    sc.penalties += drain;
                    if (sc.eventTimer <= 0.1) {
                        pushScoreEvent(-Math.round(drain * 4), 'UNSAFE LOAD', 'penalty');
                    }
                }
            } else {
                sc.unsafeHoldTimer = 0;
            }

            updateNearbyHazards(levelData);
            syncTotalScore();
        },

        awardCheckpoint(isSafe) {
            const sc = State.scoring;
            if (!sc) return 0;
            const S = CONFIG.SCORING || {};
            const base = S.CHECKPOINT_BASE_BONUS || 80;
            const safeBonus = isSafe ? (S.CHECKPOINT_SAFE_BONUS || 45) : 0;
            const total = base + safeBonus;
            sc.checkpointBonus += total;
            pushScoreEvent(total, isSafe ? 'SAFE CHECKPOINT +' + total : 'CHECKPOINT +' + total, 'bonus');
            syncTotalScore();
            return total;
        },

        applyCollisionPenalty(collisionType) {
            const sc = State.scoring;
            if (!sc) return 0;
            const S = CONFIG.SCORING || {};
            const amount = collisionType === 'cargo_obstacle'
                ? (S.CARGO_COLLISION_PENALTY || 55)
                : (S.COLLISION_PENALTY || 35);
            sc.penalties += amount;
            const label = collisionType === 'cargo_obstacle'
                ? 'CARGO HIT -' + amount
                : 'IMPACT -' + amount;
            pushScoreEvent(-amount, label, 'penalty');
            syncTotalScore();
            return amount;
        },

        finalizeLevelScore(levelData) {
            const sc = State.scoring;
            if (!sc) {
                return { score: State.score || 0, rating: 'B', ratingTitle: 'Coastal Crew', isNewBest: false };
            }

            const S = CONFIG.SCORING || {};
            const timeLeft = Math.max(0, State.tideTimer || 0);
            const avgStab = clamp(sc.avgStability || 0, 0, 100);

            sc.timeBonus = Math.round(timeLeft * (S.TIME_BONUS_PER_SEC || 14));
            sc.stabilityBonus = Math.round(avgStab * (S.STABILITY_COMPLETION_MULT || 4.0));
            syncTotalScore();

            // Consistent normalized rating across all 7 levels
            const duration = Math.max(1, (levelData && levelData.tideDuration) || 90);
            const timeRatio = clamp(timeLeft / duration, 0, 1);
            const stabRatio = avgStab / 100;
            const penaltyDrag = clamp(sc.penalties / 180, 0, 1);
            const colCount = State.collision ? (State.collision.totalCount || 0) : 0;

            const composite = stabRatio * 0.56 + timeRatio * 0.34 + (1 - penaltyDrag) * 0.10;
            let rating = 'C';
            let ratingTitle = 'Rough Passage';
            if (composite >= 0.72 && colCount === 0) {
                rating = 'S';
                ratingTitle = 'Master Mariner';
            } else if (composite >= 0.58) {
                rating = 'A';
                ratingTitle = 'Steady Navigator';
            } else if (composite >= 0.42) {
                rating = 'B';
                ratingTitle = 'Coastal Crew';
            }

            sc.rating = rating;
            sc.ratingTitle = ratingTitle;

            const lvlKey = levelData ? String(levelData.id) : String(State.level || 1);
            const prevBest = (State.progression && State.progression.bestScores && State.progression.bestScores[lvlKey]) || 0;
            sc.isNewBest = State.score > prevBest;

            return {
                score: State.score,
                rating: rating,
                ratingTitle: ratingTitle,
                isNewBest: sc.isNewBest
            };
        }
    };

    Tidepool.Scoring = Scoring;
})(window);
