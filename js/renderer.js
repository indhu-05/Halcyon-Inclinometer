/**
 * renderer.js
 * Dedicated HTML5 Canvas rendering pipeline for Tidepool Eddy Inclinometer.
 * Handles high-DPI viewport transforms, full-bleed coastal framing,
 * coastal terrain (ocean water, cliffs, rocky tidepools, winding path),
 * entity/HUD layering, and smooth state transitions.
 */
(function (global) {
    'use strict';

    const Tidepool = (global.Tidepool = global.Tidepool || {});
    const { CONFIG, State, Player, HUD } = Tidepool;

    /**
     * Converts browser client coordinates into consistent 1280x720 logical coordinates.
     * @param {number} clientX
     * @param {number} clientY
     * @param {HTMLCanvasElement} canvas
     * @param {{ scale: number, offsetX: number, offsetY: number }} metrics
     * @returns {{ x: number, y: number }}
     */
    function screenToLogical(clientX, clientY, canvas, metrics) {
        const rect = canvas.getBoundingClientRect();
        const localX = clientX - rect.left;
        const localY = clientY - rect.top;
        return {
            x: (localX - metrics.offsetX) / metrics.scale,
            y: (localY - metrics.offsetY) / metrics.scale
        };
    }

    /**
     * Renders the seamless full-bleed coastal backdrop across the entire Canvas
     * so ultrawide, tablet, and portrait mobile screens have no empty borders.
     * @param {CanvasRenderingContext2D} ctx
     * @param {Object} levelData
     * @param {{ cssWidth: number, cssHeight: number, scale: number, offsetY: number, dpr: number }} metrics
     */
    function renderViewportBleed(ctx, levelData, metrics) {
        const { cssWidth, cssHeight, scale, offsetY, dpr } = metrics;
        const { PALETTE, ENVIRONMENT } = CONFIG;

        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        const waterlineScreenY = offsetY + ENVIRONMENT.WATER_SURFACE_Y * scale;
        const horizonRatio = Math.max(0.05, Math.min(0.85, waterlineScreenY / Math.max(1, cssHeight)));

        const bgGrad = ctx.createLinearGradient(0, 0, 0, cssHeight);
        bgGrad.addColorStop(0, PALETTE.SKY_TOP);
        bgGrad.addColorStop(Math.max(0, horizonRatio - 0.02), PALETTE.SKY_HORIZON);
        bgGrad.addColorStop(horizonRatio, levelData.waterTint.top);
        bgGrad.addColorStop(Math.min(1, horizonRatio + 0.35), levelData.waterTint.mid);
        bgGrad.addColorStop(1, levelData.waterTint.deep);

        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, cssWidth, cssHeight);
    }

    /**
     * Draws distant coastal headlands and flanking cove cliffs using natural rock tones.
     * Kept clean along the perimeter so central gameplay remains uncluttered.
     * @param {CanvasRenderingContext2D} ctx
     * @param {number} W
     * @param {number} waterY
     * @param {number} seabedY
     */
    function renderCoastalCliffs(ctx, W, waterY, seabedY) {
        const { PALETTE } = CONFIG;

        // Distant headland silhouette along horizon
        ctx.save();
        ctx.fillStyle = PALETTE.CLIFF_FAR;
        ctx.globalAlpha = 0.45;
        ctx.beginPath();
        ctx.moveTo(0, waterY);
        ctx.lineTo(0, waterY - 34);
        ctx.lineTo(130, waterY - 46);
        ctx.lineTo(255, waterY - 22);
        ctx.lineTo(390, waterY - 12);
        ctx.lineTo(520, waterY);
        ctx.closePath();
        ctx.fill();

        ctx.beginPath();
        ctx.moveTo(W, waterY);
        ctx.lineTo(W, waterY - 38);
        ctx.lineTo(W - 140, waterY - 48);
        ctx.lineTo(W - 280, waterY - 20);
        ctx.lineTo(W - 410, waterY - 8);
        ctx.lineTo(W - 500, waterY);
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        // Left flanking coastal cliff rock wall
        ctx.save();
        ctx.fillStyle = PALETTE.CLIFF_BASE;
        ctx.beginPath();
        ctx.moveTo(0, waterY - 42);
        ctx.lineTo(48, waterY - 30);
        ctx.lineTo(58, waterY + 28);
        ctx.lineTo(38, waterY + 140);
        ctx.lineTo(48, waterY + 290);
        ctx.lineTo(34, seabedY - 40);
        ctx.lineTo(56, seabedY + 10);
        ctx.lineTo(0, seabedY + 20);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = PALETTE.CLIFF_HIGHLIGHT;
        ctx.beginPath();
        ctx.moveTo(0, waterY - 42);
        ctx.lineTo(48, waterY - 30);
        ctx.lineTo(38, waterY - 18);
        ctx.lineTo(0, waterY - 24);
        ctx.closePath();
        ctx.fill();

        // Right flanking coastal cliff rock wall
        ctx.fillStyle = PALETTE.CLIFF_BASE;
        ctx.beginPath();
        ctx.moveTo(W, waterY - 46);
        ctx.lineTo(W - 52, waterY - 32);
        ctx.lineTo(W - 60, waterY + 34);
        ctx.lineTo(W - 40, waterY + 165);
        ctx.lineTo(W - 50, waterY + 310);
        ctx.lineTo(W - 32, seabedY - 35);
        ctx.lineTo(W - 58, seabedY + 12);
        ctx.lineTo(W, seabedY + 20);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = PALETTE.CLIFF_HIGHLIGHT;
        ctx.beginPath();
        ctx.moveTo(W, waterY - 46);
        ctx.lineTo(W - 52, waterY - 32);
        ctx.lineTo(W - 40, waterY - 18);
        ctx.lineTo(W, waterY - 26);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
    }

    /**
     * Draws a smooth winding coastal path from spawn toward the destination beacon.
     * Styled softly in sandy beige and seafoam chart markers so gameplay remains clear.
     * @param {CanvasRenderingContext2D} ctx
     * @param {Array<{ x: number, y: number }>} points
     */
    function renderWindingPath(ctx, points) {
        if (!Array.isArray(points) || points.length < 2) return;

        const { PALETTE } = CONFIG;

        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        const traceSmoothCurve = function () {
            ctx.beginPath();
            ctx.moveTo(points[0].x, points[0].y);
            for (let i = 1; i < points.length - 1; i++) {
                const midX = (points[i].x + points[i + 1].x) / 2;
                const midY = (points[i].y + points[i + 1].y) / 2;
                ctx.quadraticCurveTo(points[i].x, points[i].y, midX, midY);
            }
            const last = points[points.length - 1];
            ctx.lineTo(last.x, last.y);
        };

        // Soft sandy path base ribbon
        ctx.globalAlpha = 0.16;
        ctx.strokeStyle = PALETTE.PATH_EDGE;
        ctx.lineWidth = 34;
        traceSmoothCurve();
        ctx.stroke();

        // Inner sandy-beige trail surface
        ctx.globalAlpha = 0.22;
        ctx.strokeStyle = PALETTE.PATH_STONE;
        ctx.lineWidth = 22;
        traceSmoothCurve();
        ctx.stroke();

        // Subtle chart dashes along center of path
        ctx.globalAlpha = 0.36;
        ctx.strokeStyle = PALETTE.FOAM;
        ctx.lineWidth = 2;
        ctx.setLineDash([10, 14]);
        traceSmoothCurve();
        ctx.stroke();

        ctx.restore();
    }

    /**
     * Renders the sandy seabed and recessed rocky tidepool basins along the shore floor.
     * @param {CanvasRenderingContext2D} ctx
     * @param {Object} levelData
     * @param {number} W
     * @param {number} H
     * @param {number} seabedY
     * @param {number} time
     */
    function renderSeabedAndTidepools(ctx, levelData, W, H, seabedY, time) {
        const { PALETTE } = CONFIG;

        // Sandy beige seabed contour
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(0, seabedY);
        for (let x = 0; x <= W; x += 36) {
            const dune = Math.sin(x * 0.01 + levelData.id) * 7 + Math.cos(x * 0.022) * 3.5;
            ctx.lineTo(x, seabedY + dune);
        }
        ctx.lineTo(W, H);
        ctx.lineTo(0, H);
        ctx.closePath();

        const sandGrad = ctx.createLinearGradient(0, seabedY - 8, 0, H);
        sandGrad.addColorStop(0, PALETTE.SAND_LIGHT);
        sandGrad.addColorStop(0.45, PALETTE.SAND_MID);
        sandGrad.addColorStop(1, PALETTE.SAND_DARK);
        ctx.fillStyle = sandGrad;
        ctx.fill();

        // Soft shoreline sand highlight
        ctx.strokeStyle = 'rgba(255, 250, 238, 0.4)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let x = 0; x <= W; x += 36) {
            const dune = Math.sin(x * 0.01 + levelData.id) * 7 + Math.cos(x * 0.022) * 3.5;
            if (x === 0) ctx.moveTo(x, seabedY + dune);
            else ctx.lineTo(x, seabedY + dune);
        }
        ctx.stroke();
        ctx.restore();

        // Rocky tidepool basins nested along the seabed
        const pools = levelData.tidepools || [];
        ctx.save();
        for (let i = 0; i < pools.length; i++) {
            const pool = pools[i];

            // Outer natural stone rim
            ctx.fillStyle = PALETTE.ROCK_BASE;
            ctx.beginPath();
            ctx.ellipse(pool.x, pool.y + 4, pool.rx + 12, pool.ry + 6, 0, 0, Math.PI * 2);
            ctx.fill();

            // Inner rock bevel
            ctx.fillStyle = PALETTE.ROCK_HIGHLIGHT;
            ctx.beginPath();
            ctx.ellipse(pool.x, pool.y + 2, pool.rx + 5, pool.ry + 2, 0, 0, Math.PI * 2);
            ctx.fill();

            // Pooled sea-green tidepool water
            ctx.fillStyle = PALETTE.TIDEPOOL_WATER;
            ctx.beginPath();
            ctx.ellipse(pool.x, pool.y + 3, pool.rx - 4, pool.ry - 3, 0, 0, Math.PI * 2);
            ctx.fill();

            // Calm surface shimmer inside tidepool
            const shimmer = Math.sin(time * 1.4 + i * 1.7) * 4;
            ctx.strokeStyle = 'rgba(244, 251, 252, 0.45)';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.moveTo(pool.x - pool.rx * 0.45 + shimmer, pool.y + 1);
            ctx.lineTo(pool.x + pool.rx * 0.35 + shimmer, pool.y + 1);
            ctx.stroke();
        }
        ctx.restore();
    }

    /**
     * Renders the complete coastal environment in logical 1280x720 coordinates.
     * @param {CanvasRenderingContext2D} ctx
     * @param {Object} levelData
     * @param {number} time
     */
    function renderCoastalScene(ctx, levelData, time) {
        const { LOGICAL_WIDTH: W, LOGICAL_HEIGHT: H } = CONFIG.CANVAS;
        const { WATER_SURFACE_Y, SEABED_Y } = CONFIG.ENVIRONMENT;
        const { PALETTE } = CONFIG;

        // 1. Coastal morning sky & distant open ocean strip
        const skyGrad = ctx.createLinearGradient(0, 0, 0, WATER_SURFACE_Y + 12);
        skyGrad.addColorStop(0, PALETTE.SKY_TOP);
        skyGrad.addColorStop(1, PALETTE.SKY_HORIZON);
        ctx.fillStyle = skyGrad;
        ctx.fillRect(0, 0, W, WATER_SURFACE_Y + 12);

        // Soft coastal sun glow
        ctx.save();
        const sunGrad = ctx.createRadialGradient(W * 0.78, 52, 8, W * 0.78, 52, 165);
        sunGrad.addColorStop(0, 'rgba(255, 246, 222, 0.92)');
        sunGrad.addColorStop(1, 'rgba(255, 246, 222, 0)');
        ctx.fillStyle = sunGrad;
        ctx.fillRect(W * 0.48, 0, W * 0.52, WATER_SURFACE_Y + 24);
        ctx.restore();

        // Distant ocean horizon band
        ctx.fillStyle = PALETTE.OCEAN_DISTANT;
        ctx.fillRect(0, WATER_SURFACE_Y - 12, W, 16);

        // 2. Tidepool ocean water column
        const waterGrad = ctx.createLinearGradient(0, WATER_SURFACE_Y, 0, H);
        waterGrad.addColorStop(0, levelData.waterTint.top);
        waterGrad.addColorStop(0.45, levelData.waterTint.mid);
        waterGrad.addColorStop(1, levelData.waterTint.deep);
        ctx.fillStyle = waterGrad;
        ctx.fillRect(0, WATER_SURFACE_Y, W, H - WATER_SURFACE_Y);

        // 3. Subtle underwater caustic light rays
        ctx.save();
        ctx.globalAlpha = 0.075;
        ctx.fillStyle = '#ffffff';
        for (let i = 0; i < 4; i++) {
            const sway = Math.sin(time * 0.45 + i * 1.5) * 22;
            const baseX = 210 + i * 260 + sway;
            ctx.beginPath();
            ctx.moveTo(baseX, WATER_SURFACE_Y);
            ctx.lineTo(baseX + 70, WATER_SURFACE_Y);
            ctx.lineTo(baseX + 150, SEABED_Y);
            ctx.lineTo(baseX - 18, SEABED_Y);
            ctx.closePath();
            ctx.fill();
        }
        ctx.restore();

        // 4. Coastal cliffs & distant headlands
        renderCoastalCliffs(ctx, W, WATER_SURFACE_Y, SEABED_Y);

        // 5. Animated surface swell & seafoam ribbon
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(0, WATER_SURFACE_Y);
        for (let x = 0; x <= W; x += 24) {
            const waveY = WATER_SURFACE_Y + Math.sin(x * 0.015 + time * 1.5) * 4;
            ctx.lineTo(x, waveY);
        }
        ctx.lineTo(W, WATER_SURFACE_Y - 12);
        ctx.lineTo(0, WATER_SURFACE_Y - 12);
        ctx.closePath();
        ctx.fillStyle = 'rgba(244, 251, 252, 0.24)';
        ctx.fill();

        ctx.beginPath();
        for (let x = 0; x <= W; x += 24) {
            const waveY = WATER_SURFACE_Y + Math.sin(x * 0.015 + time * 1.5) * 4;
            if (x === 0) ctx.moveTo(x, waveY);
            else ctx.lineTo(x, waveY);
        }
        ctx.strokeStyle = PALETTE.FOAM;
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.restore();

        // 6. Winding coastal trail across the cove
        renderWindingPath(ctx, levelData.windingPath);

        // 7. Sandy seabed & rocky tidepool basins
        renderSeabedAndTidepools(ctx, levelData, W, H, SEABED_Y, time);

        // 8. Calm eddy guide rings (Phase 03 gameplay preview)
        ctx.save();
        for (let i = 0; i < levelData.eddies.length; i++) {
            const eddy = levelData.eddies[i];
            const pulse = 1 + Math.sin(time * 1.8 + i) * 0.035;
            ctx.strokeStyle = 'rgba(154, 209, 222, 0.24)';
            ctx.lineWidth = 1.5;
            ctx.setLineDash([8, 8]);
            ctx.beginPath();
            ctx.arc(eddy.x, eddy.y, eddy.radius * pulse, time * eddy.spin, time * eddy.spin + Math.PI * 1.85);
            ctx.stroke();
        }
        ctx.restore();

        // 9. Natural basalt shelf platforms
        ctx.save();
        for (let i = 0; i < levelData.platforms.length; i++) {
            const p = levelData.platforms[i];
            const bevel = 6;
            ctx.fillStyle = PALETTE.ROCK_BASE;
            ctx.beginPath();
            ctx.moveTo(p.x + bevel, p.y);
            ctx.lineTo(p.x + p.width - bevel, p.y);
            ctx.lineTo(p.x + p.width, p.y + bevel);
            ctx.lineTo(p.x + p.width, p.y + p.height - bevel);
            ctx.lineTo(p.x + p.width - bevel, p.y + p.height);
            ctx.lineTo(p.x + bevel, p.y + p.height);
            ctx.lineTo(p.x, p.y + p.height - bevel);
            ctx.lineTo(p.x, p.y + bevel);
            ctx.closePath();
            ctx.fill();

            ctx.fillStyle = PALETTE.ROCK_HIGHLIGHT;
            ctx.fillRect(p.x + bevel, p.y + 2, p.width - bevel * 2, 5);
        }
        ctx.restore();

        // 10. Destination beacon buoy
        if (levelData.goalZone) {
            const g = levelData.goalZone;
            const bob = Math.sin(time * 2.1) * 3;
            ctx.save();
            ctx.strokeStyle = 'rgba(212, 163, 74, 0.55)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(g.x, g.y + bob, g.radius, 0, Math.PI * 2);
            ctx.stroke();

            ctx.fillStyle = 'rgba(212, 163, 74, 0.16)';
            ctx.fill();
            ctx.restore();
        }
    }

    /**
     * Draws a soft coastal mist curtain during state transitions.
     * @param {CanvasRenderingContext2D} ctx
     */
    function renderStateTransitionCurtain(ctx) {
        const alpha = State.transition ? State.transition.curtainAlpha : 0;
        if (alpha <= 0.002) return;

        const { LOGICAL_WIDTH: W, LOGICAL_HEIGHT: H } = CONFIG.CANVAS;
        ctx.save();
        ctx.fillStyle = 'rgba(204, 229, 239, ' + alpha.toFixed(3) + ')';
        ctx.fillRect(0, 0, W, H);
        ctx.restore();
    }

    /**
     * Master per-frame render entry point separating rendering from update logic.
     * @param {CanvasRenderingContext2D} ctx
     * @param {Object} levelData
     * @param {{ cssWidth: number, cssHeight: number, scale: number, offsetX: number, offsetY: number, dpr: number }} metrics
     */
    function renderFrame(ctx, levelData, metrics) {
        const { LOGICAL_WIDTH, LOGICAL_HEIGHT } = CONFIG.CANVAS;

        // Pass 1: Full-bleed viewport background across available canvas area
        renderViewportBleed(ctx, levelData, metrics);

        // Pass 2: Consistent 1280x720 logical game space centered & scaled sharply with DPR
        ctx.setTransform(
            metrics.scale * metrics.dpr,
            0,
            0,
            metrics.scale * metrics.dpr,
            metrics.offsetX * metrics.dpr,
            metrics.offsetY * metrics.dpr
        );

        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
        ctx.clip();

        renderCoastalScene(ctx, levelData, State.elapsedTime);
        Player.render(ctx);
        HUD.render(ctx, levelData);
        renderStateTransitionCurtain(ctx);

        ctx.restore();

        // Subtle hairline border around logical stage only when bleed margins are visible
        if (metrics.offsetX > 2 || metrics.offsetY > 2) {
            ctx.save();
            ctx.strokeStyle = 'rgba(154, 209, 222, 0.25)';
            ctx.lineWidth = 1.5;
            ctx.strokeRect(0.75, 0.75, LOGICAL_WIDTH - 1.5, LOGICAL_HEIGHT - 1.5);
            ctx.restore();
        }
    }

    Tidepool.Renderer = {
        renderFrame,
        renderCoastalScene,
        screenToLogical
    };
})(window);
