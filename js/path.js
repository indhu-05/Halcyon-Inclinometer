/**
 * path.js
 * Reusable coastal switchback path builder, smooth curve connector,
 * arc-length sampler, visible boundary generator, and checkpoint placer.
 */
(function (global) {
    'use strict';

    const Tidepool = (global.Tidepool = global.Tidepool || {});

    const DEFAULT_CORRIDOR_HALF_WIDTH = 20;
    const METERS_PER_PX = 0.25;

    function clamp(v, min, max) {
        return Math.max(min, Math.min(max, v));
    }

    function lerp(a, b, t) {
        return a + (b - a) * t;
    }

    /**
     * Reusable path segment factory helpers.
     */
    const Segments = {
        straight: function (dx, roughness) {
            return { type: 'straight', dx: dx, dy: 0, roughness: roughness || 0.08 };
        },
        uphill: function (dx, climbHeight, roughness) {
            return { type: 'uphill', dx: dx, dy: -Math.abs(climbHeight), roughness: roughness || 0.16 };
        },
        downhill: function (dx, dropHeight, roughness) {
            return { type: 'downhill', dx: dx, dy: Math.abs(dropHeight), roughness: roughness || 0.16 };
        },
        uneven: function (dx, dy, roughness) {
            return { type: 'uneven', dx: dx, dy: dy || 0, roughness: typeof roughness === 'number' ? roughness : 0.82 };
        },
        switchback: function (turnDx, dy, roughness) {
            return { type: 'switchback', turnDx: turnDx, dy: dy, roughness: roughness || 0.24 };
        }
    };

    /**
     * Converts declarative segment descriptors into raw vertices with per-span metadata.
     * @param {{ x: number, y: number }} start
     * @param {Array<Object>} segmentList
     * @returns {{ vertices: Array<{ x: number, y: number }>, spans: Array<Object> }}
     */
    function expandSegments(start, segmentList) {
        const vertices = [{ x: start.x, y: start.y }];
        const spans = [];
        let cx = start.x;
        let cy = start.y;

        for (let i = 0; i < segmentList.length; i++) {
            const seg = segmentList[i];
            if (seg.type === 'switchback') {
                // Smooth 2-leg hairpin turn: swings out by turnDx, steps vertically by dy
                const apexX = cx + seg.turnDx;
                const apexY = cy + seg.dy * 0.5;
                vertices.push({ x: apexX, y: apexY });
                spans.push({ type: 'switchback', roughness: seg.roughness || 0.24 });

                const exitX = cx;
                const exitY = cy + seg.dy;
                vertices.push({ x: exitX, y: exitY });
                spans.push({ type: 'switchback', roughness: seg.roughness || 0.24 });

                cx = exitX;
                cy = exitY;
            } else {
                const nx = cx + (seg.dx || 0);
                const ny = cy + (seg.dy || 0);
                vertices.push({ x: nx, y: ny });
                spans.push({
                    type: seg.type || 'straight',
                    roughness: typeof seg.roughness === 'number' ? seg.roughness : 0.1
                });
                cx = nx;
                cy = ny;
            }
        }

        return { vertices: vertices, spans: spans };
    }

    /**
     * Smoothly connects raw vertices using quadratic Bezier corner fillets and
     * samples uniform arc-length points with tangent, slope, curvature, and roughness.
     * @param {{ start: { x: number, y: number }, segments: Array<Object>, checkpointFractions?: Array<number> }} routeSpec
     * @returns {Object} Built path route object
     */
    function buildRoute(routeSpec) {
        const expanded = expandSegments(routeSpec.start, routeSpec.segments || []);
        const verts = expanded.vertices;
        const spans = expanded.spans;

        if (verts.length < 2) {
            return {
                samples: [{ x: routeSpec.start.x, y: routeSpec.start.y, dist: 0, tangentX: 1, tangentY: 0, slopeDeg: 0, curvature: 0, roughness: 0, segmentType: 'straight' }],
                leftBoundary: [],
                rightBoundary: [],
                unevenSpans: [],
                checkpoints: [],
                totalLength: 0,
                totalMeters: 0,
                start: routeSpec.start,
                end: routeSpec.start
            };
        }

        const rawPoints = [];
        const pushPoint = function (x, y, type, roughness) {
            if (rawPoints.length > 0) {
                const prev = rawPoints[rawPoints.length - 1];
                if (Math.hypot(x - prev.x, y - prev.y) < 0.5) return;
            }
            rawPoints.push({ x: x, y: y, segmentType: type, roughness: roughness });
        };

        // Precompute rounded corner entry/exit points
        const entryPts = [];
        const exitPts = [];

        for (let i = 1; i < verts.length - 1; i++) {
            const pPrev = verts[i - 1];
            const pCurr = verts[i];
            const pNext = verts[i + 1];

            const v1x = pCurr.x - pPrev.x;
            const v1y = pCurr.y - pPrev.y;
            const len1 = Math.hypot(v1x, v1y);

            const v2x = pNext.x - pCurr.x;
            const v2y = pNext.y - pCurr.y;
            const len2 = Math.hypot(v2x, v2y);

            const radius = Math.min(46, len1 * 0.42, len2 * 0.42);
            const r1 = len1 > 0.001 ? radius / len1 : 0;
            const r2 = len2 > 0.001 ? radius / len2 : 0;

            entryPts[i] = { x: pCurr.x - v1x * r1, y: pCurr.y - v1y * r1 };
            exitPts[i] = { x: pCurr.x + v2x * r2, y: pCurr.y + v2y * r2 };
        }

        pushPoint(verts[0].x, verts[0].y, spans[0].type, spans[0].roughness);

        for (let i = 0; i < verts.length - 1; i++) {
            const span = spans[i];
            const segStart = i === 0 ? verts[0] : exitPts[i];
            const segEnd = i === verts.length - 2 ? verts[verts.length - 1] : entryPts[i + 1];

            const straightLen = Math.hypot(segEnd.x - segStart.x, segEnd.y - segStart.y);
            const straightSteps = Math.max(2, Math.ceil(straightLen / 8));
            for (let s = 1; s <= straightSteps; s++) {
                const t = s / straightSteps;
                pushPoint(
                    lerp(segStart.x, segEnd.x, t),
                    lerp(segStart.y, segEnd.y, t),
                    span.type,
                    span.roughness
                );
            }

            // Smooth quadratic Bezier corner fillet into next span
            if (i < verts.length - 2) {
                const pCorner = verts[i + 1];
                const pOut = exitPts[i + 1];
                const nextSpan = spans[i + 1];
                const turnRough = Math.max(span.roughness, nextSpan.roughness);
                const curveSteps = 14;
                for (let s = 1; s <= curveSteps; s++) {
                    const t = s / curveSteps;
                    const mt = 1 - t;
                    const qx = mt * mt * segEnd.x + 2 * mt * t * pCorner.x + t * t * pOut.x;
                    const qy = mt * mt * segEnd.y + 2 * mt * t * pCorner.y + t * t * pOut.y;
                    pushPoint(qx, qy, 'switchback', turnRough);
                }
            }
        }

        // Compute arc-length distances, tangents, slopes, and curvatures
        const samples = [];
        let totalDist = 0;

        for (let i = 0; i < rawPoints.length; i++) {
            const curr = rawPoints[i];
            if (i > 0) {
                const prev = rawPoints[i - 1];
                totalDist += Math.hypot(curr.x - prev.x, curr.y - prev.y);
            }

            const pBack = rawPoints[Math.max(0, i - 1)];
            const pFwd = rawPoints[Math.min(rawPoints.length - 1, i + 1)];
            const txRaw = pFwd.x - pBack.x;
            const tyRaw = pFwd.y - pBack.y;
            const tLen = Math.hypot(txRaw, tyRaw) || 1;
            const tx = txRaw / tLen;
            const ty = tyRaw / tLen;

            // Physical slope angle along travel direction (negative ty = climbing uphill)
            const slopeDeg = Math.asin(clamp(-ty, -0.95, 0.95)) * (180 / Math.PI);

            samples.push({
                x: curr.x,
                y: curr.y,
                dist: totalDist,
                tangentX: tx,
                tangentY: ty,
                normalX: -ty,
                normalY: tx,
                slopeDeg: slopeDeg,
                curvature: 0,
                roughness: curr.roughness,
                segmentType: curr.segmentType
            });
        }

        // Compute signed curvature across neighbors for sharp-turn physics
        for (let i = 1; i < samples.length - 1; i++) {
            const a = samples[i - 1];
            const b = samples[i + 1];
            const cross = a.tangentX * b.tangentY - a.tangentY * b.tangentX;
            const ds = Math.max(1, b.dist - a.dist);
            samples[i].curvature = clamp(cross / ds, -0.08, 0.08);
        }

        // Build left & right visible path boundary rails
        const leftBoundary = [];
        const rightBoundary = [];
        for (let i = 0; i < samples.length; i += 2) {
            const s = samples[i];
            leftBoundary.push({
                x: s.x + s.normalX * DEFAULT_CORRIDOR_HALF_WIDTH,
                y: s.y + s.normalY * DEFAULT_CORRIDOR_HALF_WIDTH
            });
            rightBoundary.push({
                x: s.x - s.normalX * DEFAULT_CORRIDOR_HALF_WIDTH,
                y: s.y - s.normalY * DEFAULT_CORRIDOR_HALF_WIDTH
            });
        }
        const lastSample = samples[samples.length - 1];
        leftBoundary.push({
            x: lastSample.x + lastSample.normalX * DEFAULT_CORRIDOR_HALF_WIDTH,
            y: lastSample.y + lastSample.normalY * DEFAULT_CORRIDOR_HALF_WIDTH
        });
        rightBoundary.push({
            x: lastSample.x - lastSample.normalX * DEFAULT_CORRIDOR_HALF_WIDTH,
            y: lastSample.y - lastSample.normalY * DEFAULT_CORRIDOR_HALF_WIDTH
        });

        // Group contiguous uneven samples for crisp cobblestone rendering
        const unevenSpans = [];
        let activeSpan = null;
        for (let i = 0; i < samples.length; i++) {
            if (samples[i].segmentType === 'uneven' || samples[i].roughness >= 0.55) {
                if (!activeSpan) {
                    activeSpan = { startIdx: i, endIdx: i };
                } else {
                    activeSpan.endIdx = i;
                }
            } else if (activeSpan) {
                unevenSpans.push(activeSpan);
                activeSpan = null;
            }
        }
        if (activeSpan) unevenSpans.push(activeSpan);

        // Place coastal checkpoints along the path
        const fractions = Array.isArray(routeSpec.checkpointFractions)
            ? routeSpec.checkpointFractions
            : [0.3, 0.62, 0.86];
        const checkpoints = [];
        for (let i = 0; i < fractions.length; i++) {
            const targetDist = totalDist * clamp(fractions[i], 0.08, 0.94);
            const pt = sampleAtDistance({ samples: samples, totalLength: totalDist }, targetDist);
            checkpoints.push({
                id: i + 1,
                x: pt.x,
                y: pt.y,
                dist: targetDist,
                meters: Math.round(targetDist * METERS_PER_PX),
                normalX: pt.normalX,
                normalY: pt.normalY
            });
        }

        return {
            samples: samples,
            leftBoundary: leftBoundary,
            rightBoundary: rightBoundary,
            unevenSpans: unevenSpans,
            checkpoints: checkpoints,
            corridorHalfWidth: DEFAULT_CORRIDOR_HALF_WIDTH,
            totalLength: totalDist,
            totalMeters: Math.round(totalDist * METERS_PER_PX),
            start: { x: samples[0].x, y: samples[0].y },
            end: { x: lastSample.x, y: lastSample.y }
        };
    }

    /**
     * Binary-searches and interpolates route attributes at an arc-length distance.
     * @param {Object} route
     * @param {number} distance
     * @returns {Object}
     */
    function sampleAtDistance(route, distance) {
        const samples = route && route.samples;
        if (!Array.isArray(samples) || samples.length === 0) {
            return { x: 180, y: 360, dist: 0, tangentX: 1, tangentY: 0, normalX: 0, normalY: 1, slopeDeg: 0, curvature: 0, roughness: 0, segmentType: 'straight' };
        }

        const clampedDist = clamp(distance, 0, route.totalLength || samples[samples.length - 1].dist);
        let lo = 0;
        let hi = samples.length - 1;

        while (lo < hi - 1) {
            const mid = (lo + hi) >> 1;
            if (samples[mid].dist <= clampedDist) lo = mid;
            else hi = mid;
        }

        const a = samples[lo];
        const b = samples[hi];
        const span = b.dist - a.dist;
        const t = span > 0.0001 ? clamp((clampedDist - a.dist) / span, 0, 1) : 0;

        const tx = lerp(a.tangentX, b.tangentX, t);
        const ty = lerp(a.tangentY, b.tangentY, t);
        const tLen = Math.hypot(tx, ty) || 1;
        const ntx = tx / tLen;
        const nty = ty / tLen;

        return {
            x: lerp(a.x, b.x, t),
            y: lerp(a.y, b.y, t),
            dist: clampedDist,
            meters: Math.round(clampedDist * METERS_PER_PX),
            tangentX: ntx,
            tangentY: nty,
            normalX: -nty,
            normalY: ntx,
            slopeDeg: lerp(a.slopeDeg, b.slopeDeg, t),
            curvature: lerp(a.curvature, b.curvature, t),
            roughness: lerp(a.roughness, b.roughness, t),
            segmentType: t < 0.5 ? a.segmentType : b.segmentType
        };
    }

    Tidepool.Path = {
        Segments,
        buildRoute,
        sampleAtDistance,
        METERS_PER_PX
    };
})(window);
