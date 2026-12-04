/**
 * gameLoop.js
 * Fixed-cap requestAnimationFrame loop coordinating update and render cycles.
 */
(function (global) {
    'use strict';

    const Tidepool = (global.Tidepool = global.Tidepool || {});
    const { CONFIG, State, Levels, Player, Input, HUD } = Tidepool;

    let canvasRef = null;
    let ctxRef = null;
    let rafId = null;
    let lastTimestamp = 0;
    let running = false;
    let viewportMetrics = { scale: 1, dpr: 1 };

    /**
     * Updates active simulation state for the current frame.
     * @param {number} dt - Clamped delta time in seconds
     */
    function update(dt) {
        State.deltaTime = dt;
        State.elapsedTime += dt;

        const levelData = Levels.getCurrentLevelData();
        const inputAxis = Input.getMovementVector();

        // Phase 02 hook: tideTimer countdown, eddy forces, thermal zones, and win/loss rules.
        Player.update(dt, inputAxis, levelData);
    }

    /**
     * Renders the coastal scene, player craft, and HUD in logical coordinates.
     */
    function render() {
        if (!ctxRef || !canvasRef) return;

        const { LOGICAL_WIDTH, LOGICAL_HEIGHT } = CONFIG.CANVAS;
        const totalScale = viewportMetrics.scale * viewportMetrics.dpr;

        ctxRef.setTransform(totalScale, 0, 0, totalScale, 0, 0);
        ctxRef.clearRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

        const levelData = Levels.getCurrentLevelData();
        Levels.renderScene(ctxRef, levelData, State.elapsedTime);
        Player.render(ctxRef);
        HUD.render(ctxRef, levelData);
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
     * Updates the cached viewport scaling metrics used before each render pass.
     * @param {number} scale
     * @param {number} dpr
     */
    function setViewportMetrics(scale, dpr) {
        viewportMetrics.scale = scale;
        viewportMetrics.dpr = dpr;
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
        setViewportMetrics
    };
})(window);
