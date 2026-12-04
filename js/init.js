/**
 * init.js
 * Application entry point: configures responsive Canvas sizing, initializes
 * subsystems, loads Level 1, and starts the main GameLoop.
 */
(function (global) {
    'use strict';

    const Tidepool = (global.Tidepool = global.Tidepool || {});

    /**
     * Computes responsive CSS dimensions & backing store resolution
     * preserving the 16:9 logical coordinate aspect ratio.
     * @param {HTMLCanvasElement} canvas
     */
    function resizeCanvas(canvas) {
        const { CONFIG, GameLoop } = Tidepool;
        const { LOGICAL_WIDTH, LOGICAL_HEIGHT, MIN_SCALE, MAX_DPR } = CONFIG.CANVAS;

        const parent = canvas.parentElement;
        const availWidth = parent ? parent.clientWidth : global.innerWidth;
        const availHeight = parent ? parent.clientHeight : global.innerHeight;

        const scaleX = availWidth / LOGICAL_WIDTH;
        const scaleY = availHeight / LOGICAL_HEIGHT;
        const scale = Math.max(MIN_SCALE, Math.min(scaleX, scaleY));

        const cssWidth = Math.floor(LOGICAL_WIDTH * scale);
        const cssHeight = Math.floor(LOGICAL_HEIGHT * scale);
        const dpr = Math.min(global.devicePixelRatio || 1, MAX_DPR);

        canvas.style.width = cssWidth + 'px';
        canvas.style.height = cssHeight + 'px';
        canvas.width = Math.max(1, Math.floor(cssWidth * dpr));
        canvas.height = Math.max(1, Math.floor(cssHeight * dpr));

        GameLoop.setViewportMetrics(scale, dpr);
    }

    /**
     * Bootstraps Tidepool Eddy Inclinometer once the DOM is ready.
     */
    function bootstrap() {
        const { CONFIG, StateActions, Levels, Input, GameLoop } = Tidepool;
        const canvas = global.document.getElementById('game-canvas');

        if (!canvas) {
            throw new Error('Could not locate #game-canvas element.');
        }

        const ctx = canvas.getContext('2d');
        if (!ctx) {
            throw new Error('2D Canvas rendering context is unavailable.');
        }

        StateActions.resetGameState();
        Levels.loadLevel(1);
        StateActions.setGameStatus(CONFIG.STATUS.READY);

        Input.init(canvas);
        resizeCanvas(canvas);

        global.addEventListener('resize', function () {
            resizeCanvas(canvas);
        });

        if (typeof global.ResizeObserver === 'function' && canvas.parentElement) {
            const observer = new global.ResizeObserver(function () {
                resizeCanvas(canvas);
            });
            observer.observe(canvas.parentElement);
        }

        GameLoop.start(canvas, ctx);
    }

    if (global.document.readyState === 'loading') {
        global.document.addEventListener('DOMContentLoaded', bootstrap);
    } else {
        bootstrap();
    }
})(window);
