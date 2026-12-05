/**
 * gameLoop.js
 * Smooth requestAnimationFrame loop cleanly separating update and render passes.
 */
(function (global) {
    'use strict';

    const Tidepool = (global.Tidepool = global.Tidepool || {});
    const { CONFIG, State, StateActions, Levels, Temperature, Eddies, Tide, Player, Input, Renderer } = Tidepool;

    let canvasRef = null;
    let ctxRef = null;
    let rafId = null;
    let lastTimestamp = 0;
    let running = false;

    const viewportMetrics = {
        cssWidth: CONFIG.CANVAS.LOGICAL_WIDTH,
        cssHeight: CONFIG.CANVAS.LOGICAL_HEIGHT,
        scale: 1,
        offsetX: 0,
        offsetY: 0,
        dpr: 1
    };

    /**
     * Updates active simulation state, transitions, and player physics for the frame.
     * Kept strictly separate from Canvas drawing operations.
     * @param {number} dt - Clamped delta time in seconds
     */
    function update(dt) {
        State.deltaTime = dt;
        State.elapsedTime += dt;

        StateActions.updateTransitions(dt);

        const levelData = Levels.getCurrentLevelData();
        const inputAxis = Input.getMovementVector();

        if (Temperature && typeof Temperature.update === 'function') {
            Temperature.update(dt, levelData);
        }

        if (Eddies && typeof Eddies.update === 'function') {
            Eddies.update(dt, levelData, State.playerPosition);
        }

        Player.update(dt, inputAxis, levelData);

        if (Tide && typeof Tide.update === 'function') {
            Tide.update(dt, levelData);
        }

        if (Tidepool.Audio && typeof Tidepool.Audio.updateGameplayAudio === 'function') {
            Tidepool.Audio.updateGameplayAudio(dt, Player.pathSpeed);
        }

        if (Tidepool.Particles && typeof Tidepool.Particles.update === 'function') {
            Tidepool.Particles.update(
                dt,
                State.gameStatus === CONFIG.STATUS.PLAYING
                    ? { x: Player.x, y: Player.y, speed: Player.pathSpeed, facing: Player.facing }
                    : null
            );
        }
    }

    /**
     * Delegates rendering of coastal backdrop, entities, HUD, and transitions
     * to the dedicated Renderer module.
     */
    function render() {
        if (!ctxRef || !canvasRef) return;

        const levelData = Levels.getCurrentLevelData();
        Renderer.renderFrame(ctxRef, levelData, viewportMetrics);
    }

    /**
     * Main animation frame callback.
     * @param {number} timestamp
     */
    function tick(timestamp) {
        if (!running) return;

        if (lastTimestamp === 0) {
            lastTimestamp = timestamp;
        }

        const rawDt = (timestamp - lastTimestamp) / 1000;
        lastTimestamp = timestamp;

        // Clamp dt to 50ms max so tab switching never causes large physics jumps
        const dt = Math.min(Math.max(rawDt, 0), 0.05);

        update(dt);
        render();

        rafId = global.requestAnimationFrame(tick);
    }

    /**
     * Updates cached viewport layout and DPR scaling metrics.
     * Accepts either a metrics object or legacy (scale, dpr) arguments.
     * @param {Object|number} metricsOrScale
     * @param {number} [dpr]
     */
    function setViewportMetrics(metricsOrScale, dpr) {
        if (metricsOrScale && typeof metricsOrScale === 'object') {
            viewportMetrics.cssWidth = metricsOrScale.cssWidth;
            viewportMetrics.cssHeight = metricsOrScale.cssHeight;
            viewportMetrics.scale = metricsOrScale.scale;
            viewportMetrics.offsetX = metricsOrScale.offsetX;
            viewportMetrics.offsetY = metricsOrScale.offsetY;
            viewportMetrics.dpr = metricsOrScale.dpr;
            return;
        }

        viewportMetrics.scale = metricsOrScale;
        viewportMetrics.dpr = typeof dpr === 'number' ? dpr : 1;
    }

    /**
     * Returns a shallow copy of current viewport metrics.
     * @returns {Object}
     */
    function getViewportMetrics() {
        return Object.assign({}, viewportMetrics);
    }

    /**
     * Starts the game loop on the supplied canvas and 2D context.
     * @param {HTMLCanvasElement} canvas
     * @param {CanvasRenderingContext2D} ctx
     */
    function start(canvas, ctx) {
        canvasRef = canvas;
        ctxRef = ctx;

        if (running) return;
        running = true;
        lastTimestamp = 0;
        rafId = global.requestAnimationFrame(tick);
    }

    /**
     * Stops the active requestAnimationFrame loop.
     */
    function stop() {
        running = false;
        if (rafId !== null) {
            global.cancelAnimationFrame(rafId);
            rafId = null;
        }
    }

    function isRunning() {
        return running;
    }

    Tidepool.GameLoop = {
        start,
        stop,
        isRunning,
        setViewportMetrics,
        getViewportMetrics
    };
})(window);
