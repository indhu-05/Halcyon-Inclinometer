/**
 * renderer.js
 * Dedicated HTML5 Canvas rendering pipeline for Tidepool Eddy Inclinometer.
 * Handles high-DPI viewport transforms, full-bleed coastal framing,
 * layered Environment / Player / Foreground / HUD composition, and transitions.
 */
(function (global) {
    'use strict';

    const Tidepool = (global.Tidepool = global.Tidepool || {});
    const { CONFIG, State, Environment, Player, HUD } = Tidepool;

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
        const env = (levelData && levelData.environment) || {};

        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        const waterlineScreenY = offsetY + ENVIRONMENT.WATER_SURFACE_Y * scale;
        const horizonRatio = Math.max(0.05, Math.min(0.85, waterlineScreenY / Math.max(1, cssHeight)));

        const bgGrad = ctx.createLinearGradient(0, 0, 0, cssHeight);
        bgGrad.addColorStop(0, env.skyTop || PALETTE.SKY_TOP);
        bgGrad.addColorStop(Math.max(0, horizonRatio - 0.02), env.skyHorizon || PALETTE.SKY_HORIZON);
        bgGrad.addColorStop(horizonRatio, levelData.waterTint.top);
        bgGrad.addColorStop(Math.min(1, horizonRatio + 0.35), levelData.waterTint.mid);
        bgGrad.addColorStop(1, levelData.waterTint.deep);

        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, cssWidth, cssHeight);
    }

    /**
     * Backwards-compatible scene renderer delegating to Tidepool.Environment.
     * @param {CanvasRenderingContext2D} ctx
     * @param {Object} levelData
     * @param {number} time
     */
    function renderCoastalScene(ctx, levelData, time) {
        if (!Environment) return;
        Environment.renderBackgroundAndMidground(ctx, levelData, time, 1);
        Environment.renderForegroundLayer(ctx, levelData, time);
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
     * Master per-frame render entry point separating depth layers:
     * Background/Midground -> Player -> Foreground -> HUD -> Transitions.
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

        // Layer 1 & 2: Cached cove backdrop + dynamic waves, reflections, sea plants, path & props
        if (Environment) {
            Environment.renderBackgroundAndMidground(ctx, levelData, State.elapsedTime, metrics.dpr);
        }

        // Layer 3: Active player vessel & lightweight collision/achievement particles
        Player.render(ctx);
        if (Tidepool.Particles && typeof Tidepool.Particles.render === 'function') {
            Tidepool.Particles.render(ctx);
        }

        // Layer 4: Subtle foreground depth silhouettes & soft cove vignette
        if (Environment) {
            Environment.renderForegroundLayer(ctx, levelData, State.elapsedTime);
        }

        // Layer 5: Gameplay HUD & state transition curtain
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
