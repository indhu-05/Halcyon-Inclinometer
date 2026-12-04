/**
 * init.js
 * Application entry point: configures full-area responsive Canvas sizing
 * for desktop, tablet, and mobile screens with sharp DPR scaling,
 * initializes subsystems & main menu, loads Level 1, and starts the GameLoop.
 */
(function (global) {
    'use strict';

    const Tidepool = (global.Tidepool = global.Tidepool || {});

    /**
     * Sizes the Canvas to fill the available game container while computing
     * a centered uniform scale for the consistent 1280x720 coordinate system.
     * @param {HTMLCanvasElement} canvas
     */
    function resizeCanvas(canvas) {
        const { CONFIG, GameLoop } = Tidepool;
        const { LOGICAL_WIDTH, LOGICAL_HEIGHT, MIN_SCALE, MAX_DPR } = CONFIG.CANVAS;

        const parent = canvas.parentElement;
        const availWidth = Math.max(1, Math.floor(parent ? parent.clientWidth : global.innerWidth));
        const availHeight = Math.max(1, Math.floor(parent ? parent.clientHeight : global.innerHeight));

        const scaleX = availWidth / LOGICAL_WIDTH;
        const scaleY = availHeight / LOGICAL_HEIGHT;
        const scale = Math.max(MIN_SCALE, Math.min(scaleX, scaleY));

        const offsetX = (availWidth - LOGICAL_WIDTH * scale) / 2;
        const offsetY = (availHeight - LOGICAL_HEIGHT * scale) / 2;
        const dpr = Math.min(global.devicePixelRatio || 1, MAX_DPR);

        canvas.style.width = availWidth + 'px';
        canvas.style.height = availHeight + 'px';
        canvas.width = Math.max(1, Math.round(availWidth * dpr));
        canvas.height = Math.max(1, Math.round(availHeight * dpr));

        GameLoop.setViewportMetrics({
            cssWidth: availWidth,
            cssHeight: availHeight,
            scale: scale,
            offsetX: offsetX,
            offsetY: offsetY,
            dpr: dpr
        });
    }

    /**
     * Bootstraps Tidepool Eddy Inclinometer once the DOM is ready.
     */
    function bootstrap() {
        const { CONFIG, StateActions, Levels, Input, Menu, GameLoop } = Tidepool;
        const canvas = global.document.getElementById('game-canvas');

        if (!canvas) {
            throw new Error('Could not locate #game-canvas element.');
        }

        const ctx = canvas.getContext('2d', { alpha: false });
        if (!ctx) {
            throw new Error('2D Canvas rendering context is unavailable.');
        }

        StateActions.resetGameState(CONFIG.STATUS.MENU);
        Levels.loadLevel(1);
        StateActions.setGameStatus(CONFIG.STATUS.MENU);

        Input.init(canvas);
        if (Menu && typeof Menu.init === 'function') {
            Menu.init();
        }
        resizeCanvas(canvas);

        const handleResize = function () {
            resizeCanvas(canvas);
        };

        global.addEventListener('resize', handleResize);
        global.addEventListener('orientationchange', handleResize);

        if (global.visualViewport) {
            global.visualViewport.addEventListener('resize', handleResize);
        }

        if (typeof global.ResizeObserver === 'function' && canvas.parentElement) {
            const observer = new global.ResizeObserver(handleResize);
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
