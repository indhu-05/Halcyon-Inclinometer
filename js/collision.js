/**
 * collision.js
 * Geometric intersection tests and boundary resolution utilities.
 * Phase 02 will extend these primitives for eddy rings, hazards, and goal capture.
 */
(function (global) {
    'use strict';

    const Tidepool = (global.Tidepool = global.Tidepool || {});
    const { CONFIG } = Tidepool;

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
     * Keeps a circular entity inside the playable tidepool water column.
     * Dampens velocity along impacted edges.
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
                // Fallback push upward if center is directly inside rect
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
        circleRectIntersects,
        circleCircleIntersects,
        clampEntityToTidepool,
        resolvePlatformCollisions
    };
})(window);
