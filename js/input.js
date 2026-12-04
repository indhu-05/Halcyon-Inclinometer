/**
 * input.js
 * Keyboard, pointer, and touch-safe input controller for Tidepool Eddy Inclinometer.
 * Prevents unwanted browser scrolling, zoom gestures, and touch interference during gameplay.
 */
(function (global) {
    'use strict';

    const Tidepool = (global.Tidepool = global.Tidepool || {});
    const { CONFIG, State, StateActions } = Tidepool;

    const pressedKeys = new Set();
    let initialized = false;

    const PREVENT_DEFAULT_KEYS = new Set([
        'ArrowUp',
        'ArrowDown',
        'ArrowLeft',
        'ArrowRight',
        'Space',
        ' ',
        'PageUp',
        'PageDown',
        'Home',
        'End'
    ]);

    /**
     * Toggles between READY/PAUSED and PLAYING states.
     */
    function togglePlayPause() {
        if (State.gameStatus === CONFIG.STATUS.READY || State.gameStatus === CONFIG.STATUS.PAUSED) {
            StateActions.setGameStatus(CONFIG.STATUS.PLAYING);
        } else if (State.gameStatus === CONFIG.STATUS.PLAYING) {
            StateActions.setGameStatus(CONFIG.STATUS.PAUSED);
        }
    }

    /**
     * Resets the current session back to Level 1 READY state.
     */
    function handleReset() {
        StateActions.resetGameState();
        if (Tidepool.Levels && typeof Tidepool.Levels.loadLevel === 'function') {
            Tidepool.Levels.loadLevel(1);
        }
        StateActions.setGameStatus(CONFIG.STATUS.READY);
    }

    function onKeyDown(event) {
        if (PREVENT_DEFAULT_KEYS.has(event.code) || PREVENT_DEFAULT_KEYS.has(event.key)) {
            event.preventDefault();
        }

        if (!event.repeat) {
            if (event.code === 'Space' || event.code === 'Enter') {
                togglePlayPause();
            } else if (event.code === 'KeyP' || event.code === 'Escape') {
                if (State.gameStatus === CONFIG.STATUS.PLAYING) {
                    StateActions.setGameStatus(CONFIG.STATUS.PAUSED);
                } else if (State.gameStatus === CONFIG.STATUS.PAUSED) {
                    StateActions.setGameStatus(CONFIG.STATUS.PLAYING);
                }
            } else if (event.code === 'KeyR') {
                handleReset();
            }
        }

        pressedKeys.add(event.code);
    }

    function onKeyUp(event) {
        pressedKeys.delete(event.code);
    }

    function onBlur() {
        pressedKeys.clear();
    }

    function onCanvasPointerDown(event) {
        if (event.currentTarget && typeof event.currentTarget.focus === 'function') {
            event.currentTarget.focus({ preventScroll: true });
        }

        if (State.gameStatus === CONFIG.STATUS.READY || State.gameStatus === CONFIG.STATUS.PAUSED) {
            StateActions.setGameStatus(CONFIG.STATUS.PLAYING);
        }
    }

    function preventBrowserGesture(event) {
        event.preventDefault();
    }

    /**
     * Binds keyboard, pointer, and scroll/touch guard listeners once.
     * @param {HTMLCanvasElement} canvas
     */
    function init(canvas) {
        if (initialized) return;
        initialized = true;

        global.addEventListener('keydown', onKeyDown, { passive: false });
        global.addEventListener('keyup', onKeyUp);
        global.addEventListener('blur', onBlur);
        global.addEventListener('wheel', preventBrowserGesture, { passive: false });

        if (canvas) {
            canvas.addEventListener('pointerdown', onCanvasPointerDown);
            canvas.addEventListener('touchstart', preventBrowserGesture, { passive: false });
            canvas.addEventListener('touchmove', preventBrowserGesture, { passive: false });
            canvas.addEventListener('touchend', preventBrowserGesture, { passive: false });
            canvas.addEventListener('touchcancel', preventBrowserGesture, { passive: false });
            canvas.addEventListener('contextmenu', preventBrowserGesture);
        }
    }

    /**
     * Returns a normalized 2D movement vector from active directional keys.
     * @returns {{ x: number, y: number }}
     */
    function getMovementVector() {
        let x = 0;
        let y = 0;

        if (pressedKeys.has('ArrowLeft') || pressedKeys.has('KeyA')) x -= 1;
        if (pressedKeys.has('ArrowRight') || pressedKeys.has('KeyD')) x += 1;
        if (pressedKeys.has('ArrowUp') || pressedKeys.has('KeyW')) y -= 1;
        if (pressedKeys.has('ArrowDown') || pressedKeys.has('KeyS')) y += 1;

        if (x !== 0 && y !== 0) {
            const invSqrt2 = Math.SQRT1_2;
            x *= invSqrt2;
            y *= invSqrt2;
        }

        return { x, y };
    }

    /**
     * Checks if a specific KeyboardEvent.code is currently held down.
     * @param {string} code
     * @returns {boolean}
     */
    function isKeyDown(code) {
        return pressedKeys.has(code);
    }

    Tidepool.Input = {
        init,
        getMovementVector,
        isKeyDown
    };
})(window);
