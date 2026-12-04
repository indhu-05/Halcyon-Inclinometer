/**
 * input.js
 * Keyboard, pointer, and touch-safe input controller for Tidepool Eddy Inclinometer.
 * Coordinates menu navigation shortcuts and gameplay controls while preventing
 * unwanted browser scrolling, zoom gestures, and touch interference.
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

    function syncMenuUI() {
        if (Tidepool.Menu && typeof Tidepool.Menu.syncOverlayWithStatus === 'function') {
            Tidepool.Menu.syncOverlayWithStatus();
        }
    }

    /**
     * Toggles between READY/PAUSED and PLAYING states.
     */
    function togglePlayPause() {
        if (State.gameStatus === CONFIG.STATUS.READY || State.gameStatus === CONFIG.STATUS.PAUSED) {
            StateActions.setGameStatus(CONFIG.STATUS.PLAYING);
            syncMenuUI();
        } else if (State.gameStatus === CONFIG.STATUS.PLAYING) {
            StateActions.setGameStatus(CONFIG.STATUS.PAUSED);
            syncMenuUI();
        }
    }

    /**
     * Resets the current active level back to READY state.
     */
    function handleReset() {
        const currentLevel = State.level || 1;
        StateActions.resetGameState(CONFIG.STATUS.READY);
        if (Tidepool.Levels && typeof Tidepool.Levels.loadLevel === 'function') {
            Tidepool.Levels.loadLevel(currentLevel);
        }
        StateActions.setGameStatus(CONFIG.STATUS.READY);
        syncMenuUI();
    }

    function onKeyDown(event) {
        if (Tidepool.Audio) {
            Tidepool.Audio.unlockFromGesture();
        }

        // Preserve native button/slider keyboard navigation while inside the Main Menu
        if (State.gameStatus === CONFIG.STATUS.MENU) {
            if (event.code === 'Escape' && Tidepool.Menu && Tidepool.Menu.getCurrentView() !== 'home') {
                event.preventDefault();
                if (Tidepool.Audio) Tidepool.Audio.playClick();
                Tidepool.Menu.showView('home');
            }
            return;
        }

        if (PREVENT_DEFAULT_KEYS.has(event.code) || PREVENT_DEFAULT_KEYS.has(event.key)) {
            event.preventDefault();
        }

        if (!event.repeat) {
            if (event.code === 'Space' || event.code === 'Enter') {
                togglePlayPause();
            } else if (event.code === 'KeyP' || event.code === 'Escape') {
                if (State.gameStatus === CONFIG.STATUS.PLAYING) {
                    StateActions.setGameStatus(CONFIG.STATUS.PAUSED);
                    syncMenuUI();
                } else if (State.gameStatus === CONFIG.STATUS.PAUSED) {
                    StateActions.setGameStatus(CONFIG.STATUS.PLAYING);
                    syncMenuUI();
                }
            } else if (event.code === 'KeyR') {
                handleReset();
            } else if (event.code === 'KeyM' && Tidepool.Menu) {
                Tidepool.Menu.openMainMenu();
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
        if (Tidepool.Audio) {
            Tidepool.Audio.unlockFromGesture();
        }

        if (event.currentTarget && typeof event.currentTarget.focus === 'function') {
            event.currentTarget.focus({ preventScroll: true });
        }

        if (State.gameStatus === CONFIG.STATUS.READY || State.gameStatus === CONFIG.STATUS.PAUSED) {
            StateActions.setGameStatus(CONFIG.STATUS.PLAYING);
            syncMenuUI();
        }
    }

    function onWheel(event) {
        if (
            State.gameStatus === CONFIG.STATUS.MENU &&
            event.target &&
            typeof event.target.closest === 'function' &&
            event.target.closest('.menu-scroll-area')
        ) {
            return;
        }
        event.preventDefault();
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
        global.addEventListener('wheel', onWheel, { passive: false });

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
        if (State.gameStatus !== CONFIG.STATUS.PLAYING) {
            return { x: 0, y: 0 };
        }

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
