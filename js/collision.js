/**
 * collision.js
 * Reusable, rendering-independent sprite collision detection and resolution system:
 *   - AABB bounding-box & circle intersection primitives
 *   - Sprite hitbox helpers (Player, Rig, Cargo)
 *   - Path boundary & blocked-section prevention
 *   - Broad-phase culled rock & obstacle collision response with contact tracking
 */
(function (global) {
    'use strict';

    const Tidepool = (global.Tidepool = global.Tidepool || {});
    const { CONFIG } = Tidepool;

    // Reusable buffers to eliminate per-frame collision GC allocations
    const _mergedBoundsOut = { x: 0, y: 0, width: 0, height: 0 };
    const _broadBoxes = [null, null, null];
    const _contactsA = [];
    const _contactsB = [];
    let _useContactsA = true;
    const _obsResultOut = {
        hit: false,
        isNewImpact: false,
        type: 'none',
        message: '',
        sourceId: null,
        pushX: 0,
        pushY: 0,
        hitX: 0,
        hitY: 0,
        activeContactIds: _contactsA
    };

    /**
     * Tests axis-aligned bounding-box intersection between two rectangles.
     * @param {{ x: number, y: number, width: number, height: number }} a
     * @param {{ x: number, y: number, width: number, height: number }} b
     * @returns {boolean}
     */
    function rectRectIntersects(a, b) {
        if (!a || !b) return false;
        return (
            a.x < b.x + b.width &&
            a.x + a.width > b.x &&
            a.y < b.y + b.height &&
            a.y + a.height > b.y
        );
    }

    /**
     * Computes minimum translation vector (MTV) and contact midpoint for two overlapping AABBs.
     * @param {{ x: number, y: number, width: number, height: number }} mover
     * @param {{ x: number, y: number, width: number, height: number }} obstacle
     * @returns {{ overlapX: number, overlapY: number, pushX: number, pushY: number, depth: number, hitX: number, hitY: number }|null}
     */
    function getRectOverlap(mover, obstacle) {
        if (!rectRectIntersects(mover, obstacle)) return null;

        const moverCx = mover.x + mover.width / 2;
        const moverCy = mover.y + mover.height / 2;
        const obsCx = obstacle.x + obstacle.width / 2;
        const obsCy = obstacle.y + obstacle.height / 2;

        const dx = moverCx - obsCx;
        const dy = moverCy - obsCy;
        const halfW = (mover.width + obstacle.width) / 2;
        const halfH = (mover.height + obstacle.height) / 2;

        const overlapX = halfW - Math.abs(dx);
        const overlapY = halfH - Math.abs(dy);

        if (overlapX <= 0 || overlapY <= 0) return null;

        let pushX = 0;
        let pushY = 0;
        let depth = 0;

        if (overlapX < overlapY) {
            pushX = dx >= 0 ? overlapX : -overlapX;
            depth = overlapX;
        } else {
            pushY = dy >= 0 ? overlapY : -overlapY;
            depth = overlapY;
        }

        const hitX = Math.max(mover.x, obstacle.x) + Math.min(mover.x + mover.width, obstacle.x + obstacle.width);
        const hitY = Math.max(mover.y, obstacle.y) + Math.min(mover.y + mover.height, obstacle.y + obstacle.height);

        return {
            overlapX: overlapX,
            overlapY: overlapY,
            pushX: pushX,
            pushY: pushY,
            depth: depth,
            hitX: hitX * 0.5,
            hitY: hitY * 0.5
        };
    }

    /**
     * Tests intersection between a circle and an axis-aligned rectangle.
     * @param {{ x: number, y: number, radius: number }} circle
     * @param {{ x: number, y: number, width: number, height: number }} rect
     * @returns {boolean}
     */
    function circleRectIntersects(circle, rect) {
        const closestX = Math.max(rect.x, Math.min(circle.x, rect.x + rect.width));
        const closestY = Math.max(rect.y, Math.min(circle.y, rect.y + rect.height));
        const dx = circle.x - closestX;
        const dy = circle.y - closestY;
        return dx * dx + dy * dy <= circle.radius * circle.radius;
    }

    /**
     * Tests intersection between two circles.
     * @param {{ x: number, y: number, radius: number }} a
     * @param {{ x: number, y: number, radius: number }} b
     * @returns {boolean}
     */
    function circleCircleIntersects(a, b) {
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const sumR = a.radius + b.radius;
        return dx * dx + dy * dy <= sumR * sumR;
    }

    /**
     * Safely retrieves a sprite's world-space AABB hitbox.
     * @param {Object} sprite
     * @returns {{ x: number, y: number, width: number, height: number, radius: number }|null}
     */
    function getSpriteBox(sprite) {
        if (!sprite || typeof sprite.getHitbox !== 'function') return null;
        return sprite.getHitbox();
    }

    /**
     * Tests whether a sprite's hitbox intersects a world-space rectangle.
     * @param {Object} sprite
     * @param {{ x: number, y: number, width: number, height: number }} rect
     * @returns {boolean}
     */
    function spriteIntersectsRect(sprite, rect) {
        const box = getSpriteBox(sprite);
        return rectRectIntersects(box, rect);
    }

    /**
     * Tests whether two sprites' world-space hitboxes overlap.
     * @param {Object} spriteA
     * @param {Object} spriteB
     * @returns {boolean}
     */
    function spriteIntersectsSprite(spriteA, spriteB) {
        return rectRectIntersects(getSpriteBox(spriteA), getSpriteBox(spriteB));
    }

    /**
     * Builds an enclosing AABB around a list of bounding boxes for broad-phase culling.
     * @param {Array<{ x: number, y: number, width: number, height: number }>} boxes
     * @param {number} [padding=6]
     * @returns {{ x: number, y: number, width: number, height: number }}
     */
    function getMergedBounds(boxes, padding) {
        const pad = typeof padding === 'number' ? padding : 6;
        let minX = Infinity;
        let minY = Infinity;
        let maxX = -Infinity;
        let maxY = -Infinity;

        for (let i = 0; i < boxes.length; i++) {
            const b = boxes[i];
            if (!b) continue;
            if (b.x < minX) minX = b.x;
            if (b.y < minY) minY = b.y;
            if (b.x + b.width > maxX) maxX = b.x + b.width;
            if (b.y + b.height > maxY) maxY = b.y + b.height;
        }

        if (!isFinite(minX)) {
            _mergedBoundsOut.x = 0;
            _mergedBoundsOut.y = 0;
            _mergedBoundsOut.width = 0;
            _mergedBoundsOut.height = 0;
            return _mergedBoundsOut;
        }

        _mergedBoundsOut.x = minX - pad;
        _mergedBoundsOut.y = minY - pad;
        _mergedBoundsOut.width = (maxX - minX) + pad * 2;
        _mergedBoundsOut.height = (maxY - minY) + pad * 2;
        return _mergedBoundsOut;
    }

    /**
     * Checks and clamps lateral rig offset against visible coastal path boundaries.
     * @param {number} lateralOffset
     * @param {number} maxOffset
     * @returns {{ hit: boolean, side: number, clampedOffset: number }}
     */
    function checkPathBoundary(lateralOffset, maxOffset) {
        if (lateralOffset > maxOffset) {
            return { hit: true, side: 1, clampedOffset: maxOffset };
        }
        if (lateralOffset < -maxOffset) {
            return { hit: true, side: -1, clampedOffset: -maxOffset };
        }
        return { hit: false, side: 0, clampedOffset: lateralOffset };
    }

    /**
     * Prevents crossing blocked path sections (full barricades or lane-specific rockslides).
     * Computes smooth distance clamping and gentle lateral lane guidance.
     * @param {number} prevDistance
     * @param {number} nextDistance
     * @param {number} lateralOffset
     * @param {Array<Object>} blockedSections
     * @returns {{ blocked: boolean, clampedDistance: number, nudgeLateral: number, section: Object|null }}
     */
    function checkBlockedPathSections(prevDistance, nextDistance, lateralOffset, blockedSections) {
        if (!Array.isArray(blockedSections) || blockedSections.length === 0) {
            return { blocked: false, clampedDistance: nextDistance, nudgeLateral: 0, section: null };
        }

        for (let i = 0; i < blockedSections.length; i++) {
            const sec = blockedSections[i];
            const halfSpan = sec.halfSpan || 14;
            const dMin = sec.dist - halfSpan;
            const dMax = sec.dist + halfSpan;

            const insideZone = nextDistance >= dMin && nextDistance <= dMax;
            if (!insideZone) continue;

            const laneBlocked =
                sec.blockedLane === 'full' ||
                (sec.blockedLane === 'top' && lateralOffset < 2.2) ||
                (sec.blockedLane === 'bottom' && lateralOffset > -2.2);

            if (!laneBlocked) continue;

            // Clamp smoothly at the entry edge of the blocked section
            const clampedDist = prevDistance <= sec.dist ? Math.min(nextDistance, dMin - 0.5) : Math.max(nextDistance, dMax + 0.5);
            const nudgeLateral = sec.blockedLane === 'top' ? 1 : sec.blockedLane === 'bottom' ? -1 : 0;

            return {
                blocked: true,
                clampedDistance: clampedDist,
                nudgeLateral: nudgeLateral,
                section: sec
            };
        }

        return { blocked: false, clampedDistance: nextDistance, nudgeLateral: 0, section: null };
    }

    /**
     * Runs broad-phase + narrow-phase bounding-box collision checks for Player, Rig,
     * and Cargo sprites against coastal rocks and environmental obstacles.
     * Prevents repeated triggers from a single continuous contact.
     * @param {Object} params
     * @returns {{ hit: boolean, isNewImpact: boolean, type: string, message: string, sourceId: string|null, pushX: number, pushY: number, hitX: number, hitY: number, activeContactIds: Array<string> }}
     */
    function detectObstacleCollisions(params) {
        const playerBox = getSpriteBox(params.playerSprite);
        const rigBox = getSpriteBox(params.rigSprite);
        const cargoBox = getSpriteBox(params.cargoSprite);
        const obstacles = params.obstacles;
        const prevContacts = Array.isArray(params.activeContactIds) ? params.activeContactIds : _contactsB;

        const nextContacts = _useContactsA ? _contactsA : _contactsB;
        _useContactsA = !_useContactsA;
        nextContacts.length = 0;

        const result = _obsResultOut;
        result.hit = false;
        result.isNewImpact = false;
        result.type = 'none';
        result.message = '';
        result.sourceId = null;
        result.pushX = 0;
        result.pushY = 0;
        result.hitX = 0;
        result.hitY = 0;
        result.activeContactIds = nextContacts;

        if (!Array.isArray(obstacles) || obstacles.length === 0) {
            return result;
        }

        _broadBoxes[0] = playerBox;
        _broadBoxes[1] = rigBox;
        _broadBoxes[2] = cargoBox;
        const broadBox = getMergedBounds(_broadBoxes, 8);

        for (let i = 0; i < obstacles.length; i++) {
            const obs = obstacles[i];
            if (!obs) continue;

            // Broad-phase AABB cull
            if (!rectRectIntersects(broadBox, obs)) continue;

            // 1. Cargo vs environmental obstacle (checked for all obstacles, including overhead overhangs)
            const cargoOverlap = cargoBox ? getRectOverlap(cargoBox, obs) : null;

            // 2. Rig & Player vs ground/full obstacles (skip overhead cargo-only obstacles)
            const rigOverlap = !obs.cargoOnly && rigBox ? getRectOverlap(rigBox, obs) : null;
            const playerOverlap = !obs.cargoOnly && playerBox ? getRectOverlap(playerBox, obs) : null;

            const chosenOverlap = cargoOverlap || rigOverlap || playerOverlap;
            if (!chosenOverlap) continue;

            const obsId = obs.id || ('obs_' + i);
            result.activeContactIds.push(obsId);

            if (!result.hit) {
                result.hit = true;
                result.sourceId = obsId;
                result.pushX = chosenOverlap.pushX;
                result.pushY = chosenOverlap.pushY;
                result.hitX = chosenOverlap.hitX;
                result.hitY = chosenOverlap.hitY;

                if (cargoOverlap) {
                    result.type = 'cargo_obstacle';
                    result.message = obs.label ? 'CARGO HIT ' + obs.label.toUpperCase() : 'CARGO OBSTACLE COLLISION';
                } else {
                    result.type = obs.kind === 'rock' ? 'rock' : 'obstacle';
                    result.message = obs.label ? obs.label.toUpperCase() + ' CONTACT' : 'COASTAL OBSTACLE CONTACT';
                }

                // Trigger event only on initial contact and outside recovery period
                if (prevContacts.indexOf(obsId) === -1 && !params.recoveryActive) {
                    result.isNewImpact = true;
                }
            }
        }

        return result;
    }

    /**
     * Keeps a circular entity inside the playable tidepool water column.
     * @param {{ x: number, y: number, vx: number, vy: number, radius: number }} entity
     */
    function clampEntityToTidepool(entity) {
        const scale = typeof entity.spriteScale === 'number' ? entity.spriteScale : 1;
        const cliffMargin = 46;
        const horizExtent = Math.max(entity.radius, 36 * scale);
        const topExtent = Math.max(entity.radius, 32 * scale);
        const bottomExtent = Math.max(entity.radius, 22 * scale);

        const minX = horizExtent + cliffMargin;
        const maxX = CONFIG.CANVAS.LOGICAL_WIDTH - horizExtent - cliffMargin;
        const minY = CONFIG.ENVIRONMENT.WATER_SURFACE_Y + topExtent;
        const maxY = CONFIG.ENVIRONMENT.SEABED_Y - bottomExtent;

        if (entity.x < minX) {
            entity.x = minX;
            if (entity.vx < 0) entity.vx = 0;
        } else if (entity.x > maxX) {
            entity.x = maxX;
            if (entity.vx > 0) entity.vx = 0;
        }

        if (entity.y < minY) {
            entity.y = minY;
            if (entity.vy < 0) entity.vy = 0;
        } else if (entity.y > maxY) {
            entity.y = maxY;
            if (entity.vy > 0) entity.vy = 0;
        }
    }

    /**
     * Resolves simple push-out collisions between a circular entity and rock platforms.
     * @param {{ x: number, y: number, vx: number, vy: number, radius: number }} entity
     * @param {Array<{ x: number, y: number, width: number, height: number }>} platforms
     */
    function resolvePlatformCollisions(entity, platforms) {
        if (!Array.isArray(platforms)) return;

        for (let i = 0; i < platforms.length; i++) {
            const rect = platforms[i];
            if (!circleRectIntersects(entity, rect)) continue;

            const closestX = Math.max(rect.x, Math.min(entity.x, rect.x + rect.width));
            const closestY = Math.max(rect.y, Math.min(entity.y, rect.y + rect.height));
            let dx = entity.x - closestX;
            let dy = entity.y - closestY;
            const distSq = dx * dx + dy * dy;

            if (distSq === 0) {
                entity.y = rect.y - entity.radius;
                if (entity.vy > 0) entity.vy = 0;
                continue;
            }

            const dist = Math.sqrt(distSq);
            const overlap = entity.radius - dist;
            dx /= dist;
            dy /= dist;

            entity.x += dx * overlap;
            entity.y += dy * overlap;

            const dot = entity.vx * dx + entity.vy * dy;
            if (dot < 0) {
                entity.vx -= dot * dx;
                entity.vy -= dot * dy;
            }
        }
    }

    Tidepool.Collision = {
        rectRectIntersects,
        getRectOverlap,
        circleRectIntersects,
        circleCircleIntersects,
        getSpriteBox,
        spriteIntersectsRect,
        spriteIntersectsSprite,
        getMergedBounds,
        checkPathBoundary,
        checkBlockedPathSections,
        detectObstacleCollisions,
        clampEntityToTidepool,
        resolvePlatformCollisions
    };
})(window);
