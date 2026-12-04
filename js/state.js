/**
 * state.js
 * Centralized game state store for Tidepool Eddy Inclinometer.
 * Holds score, level, player position, balance, temperature, tide timer, and game status.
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
        GameState.elapsedTime = 0;
        GameState.deltaTime = 0;
    }

    /**
     * Updates the current game status safely.
     * @param {string} nextStatus - One of CONFIG.STATUS values
     */
    function setGameStatus(nextStatus) {
        const validStatuses = Object.values(CONFIG.STATUS);
        if (validStatuses.includes(nextStatus)) {
            GameState.gameStatus = nextStatus;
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
        syncPlayerPosition
    };
})(window);
