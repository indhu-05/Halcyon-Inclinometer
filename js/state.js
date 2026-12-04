/**
 * state.js
 * Centralized game state store for Tidepool Eddy Inclinometer.
 * Holds score, level, player position, balance, temperature, tide timer,
 * game status, and smooth UI/state transition progress.
 */
(function (global) {
    'use strict';

    const Tidepool = (global.Tidepool = global.Tidepool || {});
    const { CONFIG } = Tidepool;

    /**
     * Creates a fresh initial state object from CONFIG defaults.
     * @returns {Object} Initial state snapshot
     */
    function createInitialState() {
        return {
            score: 0,
            level: 1,
            playerPosition: {
                x: CONFIG.PLAYER.START_X,
                y: CONFIG.PLAYER.START_Y
            },
            balance: 0, // Inclinometer tilt in degrees (-MAX_TILT_DEG to +MAX_TILT_DEG)
            temperature: CONFIG.ENVIRONMENT.DEFAULT_TEMPERATURE,
            tideTimer: CONFIG.ENVIRONMENT.DEFAULT_TIDE_TIMER,
            gameStatus: CONFIG.STATUS.READY,

            // Smooth visual transition state (updated each frame by GameLoop)
            transition: {
                previousStatus: CONFIG.STATUS.READY,
                readyAlpha: 0,
                pauseAlpha: 0,
                statusBannerAlpha: 0,
                curtainAlpha: CONFIG.TRANSITIONS.INITIAL_CURTAIN_ALPHA
            },

            // Runtime diagnostics & timing metadata
            elapsedTime: 0,
            deltaTime: 0
        };
    }

    const GameState = createInitialState();

    /**
     * Resets all centralized state variables back to their starting defaults.
     */
    function resetGameState() {
        const fresh = createInitialState();
        GameState.score = fresh.score;
        GameState.level = fresh.level;
        GameState.playerPosition.x = fresh.playerPosition.x;
        GameState.playerPosition.y = fresh.playerPosition.y;
        GameState.balance = fresh.balance;
        GameState.temperature = fresh.temperature;
        GameState.tideTimer = fresh.tideTimer;
        GameState.gameStatus = fresh.gameStatus;
        GameState.transition.previousStatus = fresh.transition.previousStatus;
        GameState.transition.readyAlpha = 0;
        GameState.transition.pauseAlpha = 0;
        GameState.transition.statusBannerAlpha = 0;
        GameState.transition.curtainAlpha = CONFIG.TRANSITIONS.STATE_CHANGE_CURTAIN_ALPHA;
        GameState.elapsedTime = 0;
        GameState.deltaTime = 0;
    }

    /**
     * Updates the current game status safely and triggers a gentle transition shimmer.
     * @param {string} nextStatus - One of CONFIG.STATUS values
     */
    function setGameStatus(nextStatus) {
        const validStatuses = Object.values(CONFIG.STATUS);
        if (!validStatuses.includes(nextStatus) || GameState.gameStatus === nextStatus) {
            return;
        }
        GameState.transition.previousStatus = GameState.gameStatus;
        GameState.gameStatus = nextStatus;
        GameState.transition.curtainAlpha = Math.max(
            GameState.transition.curtainAlpha,
            CONFIG.TRANSITIONS.STATE_CHANGE_CURTAIN_ALPHA
        );
    }

    /**
     * Smoothly interpolates visual transition values based on active gameStatus.
     * @param {number} dt - Delta time in seconds
     */
    function updateTransitions(dt) {
        const speed = CONFIG.TRANSITIONS.OVERLAY_FADE_SPEED;
        const step = Math.min(1, dt * speed);
        const t = GameState.transition;

        const targetReady = GameState.gameStatus === CONFIG.STATUS.READY ? 1 : 0;
        const targetPause = GameState.gameStatus === CONFIG.STATUS.PAUSED ? 1 : 0;
        const isTerminal =
            GameState.gameStatus === CONFIG.STATUS.LEVEL_COMPLETE ||
            GameState.gameStatus === CONFIG.STATUS.GAME_OVER ||
            GameState.gameStatus === CONFIG.STATUS.VICTORY;
        const targetBanner = isTerminal ? 1 : 0;

        t.readyAlpha += (targetReady - t.readyAlpha) * step;
        t.pauseAlpha += (targetPause - t.pauseAlpha) * step;
        t.statusBannerAlpha += (targetBanner - t.statusBannerAlpha) * step;

        if (t.curtainAlpha > 0) {
            t.curtainAlpha = Math.max(0, t.curtainAlpha - CONFIG.TRANSITIONS.CURTAIN_DECAY_SPEED * dt);
        }
    }

    /**
     * Updates centralized player position from the Player entity.
     * @param {number} x
     * @param {number} y
     */
    function syncPlayerPosition(x, y) {
        GameState.playerPosition.x = x;
        GameState.playerPosition.y = y;
    }

    Tidepool.State = GameState;
    Tidepool.StateActions = {
        resetGameState,
        setGameStatus,
        updateTransitions,
        syncPlayerPosition
    };
})(window);
