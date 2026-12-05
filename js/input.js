/**
 * input.js
 * Keyboard, pointer, and mobile touch control system for Tidepool Eddy Inclinometer.
 * Supports Arrow keys, WASD, Left/Right touch buttons, pause/resume shortcuts,
 * and movement lock when paused or completed.
 */
(function (global) {
    'use strict';

    const Tidepool = (global.Tidepool = global.Tidepool || {});
    const { CONFIG, State, StateActions } = Tidepool;

    const pressedKeys = new Set();
    const touchState = { left: false, right: false, laneDir: 0 };
    const _moveVec = { x: 0, y: 0 };
    let leftBtnEl = null;
    let rightBtnEl = null;
    let canvasEl = null;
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
     * Clears all active keyboard and touch directional inputs (used on pause/menu/blur).
     */
    function clearInputs() {
        pressedKeys.clear();
        touchState.left = false;
        touchState.right = false;
        touchState.laneDir = 0;
        if (leftBtnEl) leftBtnEl.classList.remove('is-pressed');
        if (rightBtnEl) rightBtnEl.classList.remove('is-pressed');
    }

    /**
     * Toggles between READY/PAUSED and PLAYING states.
     */
    function togglePlayPause() {
        if (State.gameStatus === CONFIG.STATUS.READY || State.gameStatus === CONFIG.STATUS.PAUSED) {
            StateActions.setGameStatus(CONFIG.STATUS.PLAYING);
            syncMenuUI();
        } else if (State.gameStatus === CONFIG.STATUS.PLAYING) {
            clearInputs();
            StateActions.setGameStatus(CONFIG.STATUS.PAUSED);
            syncMenuUI();
        } else if (State.gameStatus === CONFIG.STATUS.GAME_OVER) {
            restartCurrentLevel();
        } else if (State.gameStatus === CONFIG.STATUS.LEVEL_COMPLETE && Tidepool.Menu) {
            Tidepool.Menu.launchLevel((State.level || 1) + 1);
        } else if (State.gameStatus === CONFIG.STATUS.VICTORY) {
            restartCurrentLevel();
        }
    }

    /**
     * Resets the current active level back to READY state.
     */
    function handleReset() {
        clearInputs();
        const currentLevel = State.level || 1;
        StateActions.resetGameState(CONFIG.STATUS.READY);
        if (Tidepool.Levels && typeof Tidepool.Levels.loadLevel === 'function') {
            Tidepool.Levels.loadLevel(currentLevel);
        }
        StateActions.setGameStatus(CONFIG.STATUS.READY);
        syncMenuUI();
    }

    /**
     * Restarts the current level immediately into active PLAYING state (used after failure/retry).
     */
    function restartCurrentLevel() {
        clearInputs();
        const currentLevel = State.level || 1;
        if (Tidepool.Menu && typeof Tidepool.Menu.launchLevel === 'function') {
            Tidepool.Menu.launchLevel(currentLevel);
        } else {
            StateActions.resetGameState(CONFIG.STATUS.PLAYING);
            if (Tidepool.Levels && typeof Tidepool.Levels.loadLevel === 'function') {
                Tidepool.Levels.loadLevel(currentLevel);
            }
            StateActions.setGameStatus(CONFIG.STATUS.PLAYING);
            syncMenuUI();
        }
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
                    clearInputs();
                    StateActions.setGameStatus(CONFIG.STATUS.PAUSED);
                    syncMenuUI();
                } else if (State.gameStatus === CONFIG.STATUS.PAUSED) {
                    StateActions.setGameStatus(CONFIG.STATUS.PLAYING);
                    syncMenuUI();
                }
            } else if (event.code === 'KeyR') {
                handleReset();
            } else if (event.code === 'KeyN' && Tidepool.Audio && typeof Tidepool.Audio.toggleMute === 'function') {
                Tidepool.Audio.toggleMute();
                if (Tidepool.Menu && typeof Tidepool.Menu.syncSettingsUI === 'function') {
                    Tidepool.Menu.syncSettingsUI();
                }
            } else if (event.code === 'KeyM' && Tidepool.Menu) {
                clearInputs();
                Tidepool.Menu.openMainMenu();
            }
        }

        if (State.gameStatus === CONFIG.STATUS.PLAYING) {
            pressedKeys.add(event.code);
        }
    }

    function onKeyUp(event) {
        pressedKeys.delete(event.code);
    }

    function onBlur() {
        clearInputs();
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
            return;
        }

        if (State.gameStatus === CONFIG.STATUS.GAME_OVER) {
            restartCurrentLevel();
            return;
        }

        if (State.gameStatus === CONFIG.STATUS.LEVEL_COMPLETE && Tidepool.Menu) {
            Tidepool.Menu.launchLevel((State.level || 1) + 1);
            return;
        }

        if (State.gameStatus === CONFIG.STATUS.VICTORY) {
            restartCurrentLevel();
            return;
        }

        // Allow mobile/pointer users to steer lane up/down by pressing above/below the rig
        if (
            State.gameStatus === CONFIG.STATUS.PLAYING &&
            canvasEl &&
            Tidepool.Renderer &&
            Tidepool.GameLoop
        ) {
            const metrics = Tidepool.GameLoop.getViewportMetrics();
            const logical = Tidepool.Renderer.screenToLogical(event.clientX, event.clientY, canvasEl, metrics);
            const dy = logical.y - State.playerPosition.y;
            if (Math.abs(dy) > 26) {
                touchState.laneDir = dy < 0 ? -1 : 1;
            }
        }
    }

    function onCanvasPointerUp() {
        touchState.laneDir = 0;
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
     * Binds touch-safe pointer press/release handlers to a touch direction button.
     * @param {HTMLElement|null} btn
     * @param {'left'|'right'} dir
     */
    function bindTouchDirectionButton(btn, dir) {
        if (!btn) return;

        const activate = function (event) {
            event.preventDefault();
            if (Tidepool.Audio) {
                Tidepool.Audio.unlockFromGesture();
            }
            if (State.gameStatus !== CONFIG.STATUS.PLAYING) return;
            touchState[dir] = true;
            btn.classList.add('is-pressed');
        };

        const deactivate = function (event) {
            if (event && typeof event.preventDefault === 'function' && event.type !== 'pointerleave') {
                event.preventDefault();
            }
            touchState[dir] = false;
            btn.classList.remove('is-pressed');
        };

        btn.addEventListener('pointerdown', activate);
        btn.addEventListener('pointerup', deactivate);
        btn.addEventListener('pointercancel', deactivate);
        btn.addEventListener('pointerleave', deactivate);
        btn.addEventListener('touchstart', preventBrowserGesture, { passive: false });
        btn.addEventListener('touchmove', preventBrowserGesture, { passive: false });
        btn.addEventListener('touchend', deactivate, { passive: false });
        btn.addEventListener('contextmenu', preventBrowserGesture);
    }

    /**
     * Programmatically sets touch direction state (useful for testing or accessibility).
     * @param {'left'|'right'} dir
     * @param {boolean} active
     */
    function setTouchDirection(dir, active) {
        if (dir !== 'left' && dir !== 'right') return;
        touchState[dir] = Boolean(active) && State.gameStatus === CONFIG.STATUS.PLAYING;
        const btn = dir === 'left' ? leftBtnEl : rightBtnEl;
        if (btn) btn.classList.toggle('is-pressed', touchState[dir]);
    }

    /**
     * Binds keyboard, pointer, touch button, and scroll/touch guard listeners once.
     * @param {HTMLCanvasElement} canvas
     */
    function init(canvas) {
        if (initialized) return;
        initialized = true;

        leftBtnEl = global.document.getElementById('btn-touch-left');
        rightBtnEl = global.document.getElementById('btn-touch-right');
        canvasEl = canvas || null;

        global.addEventListener('keydown', onKeyDown, { passive: false });
        global.addEventListener('keyup', onKeyUp);
        global.addEventListener('blur', onBlur);
        global.addEventListener('wheel', onWheel, { passive: false });

        bindTouchDirectionButton(leftBtnEl, 'left');
        bindTouchDirectionButton(rightBtnEl, 'right');

        if (canvas) {
            canvas.addEventListener('pointerdown', onCanvasPointerDown);
            canvas.addEventListener('pointerup', onCanvasPointerUp);
            canvas.addEventListener('pointercancel', onCanvasPointerUp);
            canvas.addEventListener('touchstart', preventBrowserGesture, { passive: false });
            canvas.addEventListener('touchmove', preventBrowserGesture, { passive: false });
            canvas.addEventListener('touchend', preventBrowserGesture, { passive: false });
            canvas.addEventListener('touchcancel', preventBrowserGesture, { passive: false });
            canvas.addEventListener('contextmenu', preventBrowserGesture);
        }
    }

    /**
     * Returns a normalized 2D movement vector from keyboard and touch controls.
     * Always returns { x: 0, y: 0 } when paused, in menu, ready, or completed.
     * @returns {{ x: number, y: number }}
     */
    function getMovementVector() {
        if (State.gameStatus !== CONFIG.STATUS.PLAYING) {
            _moveVec.x = 0;
            _moveVec.y = 0;
            return _moveVec;
        }

        let x = 0;
        let y = 0;

        if (pressedKeys.has('ArrowLeft') || pressedKeys.has('KeyA') || touchState.left) x -= 1;
        if (pressedKeys.has('ArrowRight') || pressedKeys.has('KeyD') || touchState.right) x += 1;
        if (pressedKeys.has('ArrowUp') || pressedKeys.has('KeyW')) y -= 1;
        if (pressedKeys.has('ArrowDown') || pressedKeys.has('KeyS')) y += 1;
        if (y === 0 && touchState.laneDir !== 0) y = touchState.laneDir;

        if (x !== 0 && y !== 0) {
            const invSqrt2 = Math.SQRT1_2;
            x *= invSqrt2;
            y *= invSqrt2;
        }

        _moveVec.x = x;
        _moveVec.y = y;
        return _moveVec;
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
        setTouchDirection,
        clearInputs,
        handleReset,
        restartCurrentLevel,
        isKeyDown
    };
})(window);
