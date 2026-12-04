/**
 * config.js
 * Global configuration constants, visual palette, physics defaults,
 * and Phase 01/02 structural tuning for Tidepool Eddy Inclinometer.
 */
(function (global) {
    'use strict';

    const Tidepool = (global.Tidepool = global.Tidepool || {});

    const CONFIG = Object.freeze({
        GAME_TITLE: 'Tidepool Eddy Inclinometer',
        VERSION: '0.1.0-phase1',

        // Logical coordinate space (scaled responsively to viewport)
        CANVAS: Object.freeze({
            LOGICAL_WIDTH: 1280,
            LOGICAL_HEIGHT: 720,
            MIN_SCALE: 0.1,
            MAX_DPR: 2
        }),

        // Progression architecture
        TOTAL_LEVELS: 7,

        // Game status enum
        STATUS: Object.freeze({
            READY: 'ready',
            PLAYING: 'playing',
            PAUSED: 'paused',
            LEVEL_COMPLETE: 'level_complete',
            GAME_OVER: 'game_over',
            VICTORY: 'victory'
        }),

        // Baseline physics constants (hooks for Phase 02 gameplay)
        PHYSICS: Object.freeze({
            GRAVITY: 220,            // Downward pull in logical px/s^2
            BUOYANCY: 205,           // Upward water support in logical px/s^2
            WATER_DRAG: 0.94,        // Per-frame velocity damping factor (normalized at 60fps)
            THRUST_ACCEL: 540,       // Horizontal/vertical player thrust px/s^2
            MAX_SPEED: 320,          // Maximum velocity magnitude px/s
            TILT_RECOVERY: 3.2,      // Inclinometer self-righting speed
            MAX_TILT_DEG: 45         // Maximum inclinometer tilt angle (+/- degrees)
        }),

        // Default player dimensions and tuning
        PLAYER: Object.freeze({
            RADIUS: 22,
            START_X: 180,
            START_Y: 360,
            MASS: 1.0
        }),

        // Environmental & inclinometer thresholds
        ENVIRONMENT: Object.freeze({
            DEFAULT_TEMPERATURE: 18.5, // Celsius
            MIN_TEMPERATURE: 4.0,
            MAX_TEMPERATURE: 38.0,
            DEFAULT_TIDE_TIMER: 90,    // Seconds
            WATER_SURFACE_Y: 96,
            SEABED_Y: 660
        }),

        // Coastal visual theme palette
        PALETTE: Object.freeze({
            SKY_TOP: '#d9eef5',
            SKY_HORIZON: '#f3e5cc',
            WATER_SURFACE: '#4fb3bf',
            WATER_MID: '#16697a',
            WATER_DEEP: '#0b2d42',
            FOAM: '#f4fbfd',
            SAND_LIGHT: '#e2cba4',
            SAND_DARK: '#b89b6e',
            ROCK_BASE: '#354f52',
            ROCK_HIGHLIGHT: '#52796f',
            BRASS: '#d4a34a',
            BRASS_DARK: '#8c6222',
            CORAL_ACCENT: '#e07a5f',
            KELP: '#2a9d8f',
            TEXT_LIGHT: '#f4f8fa',
            TEXT_MUTED: '#b6d5df',
            HUD_BG: 'rgba(9, 32, 48, 0.72)',
            HUD_BORDER: 'rgba(134, 211, 224, 0.35)'
        })
    });

    Tidepool.CONFIG = CONFIG;
})(window);
