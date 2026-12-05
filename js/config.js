/**
 * config.js
 * Global configuration constants, coastal color palette, responsive viewport settings,
 * physics defaults, and state transition tuning for Tidepool Eddy Inclinometer.
 */
(function (global) {
    'use strict';

    const Tidepool = (global.Tidepool = global.Tidepool || {});

    const CONFIG = Object.freeze({
        GAME_TITLE: 'Tidepool Eddy Inclinometer',
        VERSION: '0.17.0-phase17',

        STORAGE_KEY: 'tidepool_eddy_inclinometer_v1',

        // Logical coordinate space (mapped responsively to any viewport)
        CANVAS: Object.freeze({
            LOGICAL_WIDTH: 1280,
            LOGICAL_HEIGHT: 720,
            MIN_SCALE: 0.1,
            MAX_DPR: 3
        }),

        // Progression architecture
        TOTAL_LEVELS: 7,

        // Game status enum
        STATUS: Object.freeze({
            MENU: 'menu',
            READY: 'ready',
            PLAYING: 'playing',
            PAUSED: 'paused',
            LEVEL_COMPLETE: 'level_complete',
            GAME_OVER: 'game_over',
            VICTORY: 'victory'
        }),

        // Smooth visual transition speeds
        TRANSITIONS: Object.freeze({
            OVERLAY_FADE_SPEED: 5.5,
            CURTAIN_DECAY_SPEED: 2.8,
            INITIAL_CURTAIN_ALPHA: 0.45,
            STATE_CHANGE_CURTAIN_ALPHA: 0.18
        }),

        // Baseline physics & plumb-bob pendulum constants
        PHYSICS: Object.freeze({
            GRAVITY: 220,              // Downward pull in logical px/s^2
            BUOYANCY: 205,             // Upward water support in logical px/s^2
            WATER_DRAG: 0.94,          // Per-frame velocity damping factor (normalized at 60fps)
            THRUST_ACCEL: 540,         // Horizontal/vertical player thrust px/s^2
            MAX_SPEED: 320,            // Maximum velocity magnitude px/s
            TILT_RECOVERY: 3.8,        // Rig self-righting speed toward terrain slope
            MAX_TILT_DEG: 45,          // Maximum rig tilt angle (+/- degrees)

            // Plumb-bob pendulum tuning (realistic, smooth, non-erratic)
            PENDULUM_GRAVITY: 9.81,    // m/s^2 equivalent for angular restoring torque
            PENDULUM_LENGTH: 0.52,     // Effective pendulum arm length (meters-scale)
            PENDULUM_DAMPING: 3.1,     // Angular velocity damping (1/s)
            PENDULUM_ACCEL_GAIN: 0.0095,// Horizontal acceleration coupling to swing torque
            PENDULUM_SLOPE_GAIN: 0.28, // Gentle terrain bump excitation on plumb-bob
            PENDULUM_MAX_DEG: 48,      // Physical stop clamp (+/- degrees)

            // Balance stability thresholds
            STABILITY_SAFE_MIN: 60,    // >= 60% -> Green (safe)
            STABILITY_MODERATE_MIN: 25,// 25..59% -> Yellow (moderate), < 25% -> Red (critical)
            UNSAFE_WARNING_THRESHOLD: 36, // Trigger unsafe tilt warning below 36%

            // Cargo & rig mass coupling
            RIG_BASE_MASS_KG: 14.0,
            CARGO_BIAS_GAIN: 3.6,
            CARGO_MOMENT_GAIN: 0.42
        }),

        // Sprite collision & recovery tuning
        COLLISION: Object.freeze({
            RECOVERY_DURATION: 1.15,   // Seconds of recovery protection after major collision
            FLASH_DURATION: 0.45,      // Seconds for visual impact flash
            BOUNDARY_COOLDOWN: 0.55,   // Minimum seconds between repeated boundary warnings
            IMPACT_SHOCK_PENALTY: 24,  // Temporary load stability drop on major impact
            CARGO_IMPACT_PENALTY: 32,  // Stronger stability drop when cargo hits overhead obstacle
            SHOCK_RECOVERY_RATE: 18,   // Stability % recovered per second after impact
            REBOUND_DAMPING: 0.35      // Velocity rebound multiplier on impact
        }),

        // Seven coastal cargo load types with distinct weight & CoM profiles
        CARGO_TYPES: Object.freeze({
            tide_vial: Object.freeze({
                id: 'tide_vial',
                name: 'Tide Vial Pack',
                weightKg: 6.0,
                centerOffsetX: 0.0,
                centerOffsetY: 0.35,
                sensitivity: 0.85,
                bodyColor: '#c88d55',
                accentColor: '#6fe3d6',
                shape: 'crate'
            }),
            shell_crate: Object.freeze({
                id: 'shell_crate',
                name: 'Shell Specimen Box',
                weightKg: 9.5,
                centerOffsetX: 1.4,
                centerOffsetY: 0.48,
                sensitivity: 1.0,
                bodyColor: '#b97e4c',
                accentColor: '#f4ead7',
                shape: 'crate'
            }),
            kelp_sample: Object.freeze({
                id: 'kelp_sample',
                name: 'Kelp Press Tank',
                weightKg: 12.5,
                centerOffsetX: -1.8,
                centerOffsetY: 0.62,
                sensitivity: 1.12,
                bodyColor: '#3a867c',
                accentColor: '#8be0c8',
                shape: 'tank'
            }),
            thermal_core: Object.freeze({
                id: 'thermal_core',
                name: 'Thermal Vent Core',
                weightKg: 15.5,
                centerOffsetX: 2.2,
                centerOffsetY: 0.72,
                sensitivity: 1.24,
                bodyColor: '#9c5c44',
                accentColor: '#f2a65a',
                shape: 'core'
            }),
            basalt_core: Object.freeze({
                id: 'basalt_core',
                name: 'Basalt Core Drum',
                weightKg: 19.0,
                centerOffsetX: -2.4,
                centerOffsetY: 0.82,
                sensitivity: 1.34,
                bodyColor: '#56696b',
                accentColor: '#d4a34a',
                shape: 'core'
            }),
            sonar_buoy: Object.freeze({
                id: 'sonar_buoy',
                name: 'Deep Sonar Buoy',
                weightKg: 22.5,
                centerOffsetX: 2.8,
                centerOffsetY: 0.92,
                sensitivity: 1.45,
                bodyColor: '#c28f3d',
                accentColor: '#86e3ec',
                shape: 'beacon'
            }),
            abyssal_bell: Object.freeze({
                id: 'abyssal_bell',
                name: 'Abyssal Bell Rig',
                weightKg: 26.0,
                centerOffsetX: -3.0,
                centerOffsetY: 1.02,
                sensitivity: 1.56,
                bodyColor: '#3d5866',
                accentColor: '#e07a5f',
                shape: 'bell'
            })
        }),

        // Default player & rig sprite dimensions and tuning
        PLAYER: Object.freeze({
            RADIUS: 24,
            START_X: 180,
            START_Y: 360,
            MASS: 1.0,
            SPRITE_SCALE: 1.0,
            HITBOX_WIDTH: 78,
            HITBOX_HEIGHT: 62
        }),

        // Environmental & temperature expansion thresholds (Phase 12 contraction ready)
        ENVIRONMENT: Object.freeze({
            DEFAULT_TEMPERATURE: 18.5, // Celsius
            MIN_TEMPERATURE: 4.0,
            MAX_TEMPERATURE: 38.0,
            DEFAULT_TIDE_TIMER: 90,    // Seconds
            WATER_SURFACE_Y: 112,
            SEABED_Y: 642
        }),

        TEMPERATURE: Object.freeze({
            NORMAL_PHASE_DURATION: 10.0, // Seconds in baseline phase between warm and cool
            WARM_PHASE_DURATION: 13.0,   // Seconds in warm expansion phase
            COOL_PHASE_DURATION: 13.0,   // Seconds in cool contraction phase
            WARM_TARGET_DELTA: 11.5,     // +C above level baseTemperature during warm phase
            COOL_TARGET_DELTA: -9.5,     // -C below level baseTemperature during cool phase
            WARM_TRIGGER_OFFSET: 2.2,    // +C above baseline where expansion begins
            COOL_TRIGGER_OFFSET: 2.2,    // -C below baseline where contraction begins
            CHANGE_RATE_PER_SEC: 1.55,   // Smooth C/s temperature drift rate (prevents sudden jumps)
            EXPANSION_SMOOTH_RATE: 2.2,  // Smooth transition speed between warm, normal, and cool
            MAX_RIG_EXPANSION: 0.14,     // +14% rig dimension scaling at full warm expansion
            MAX_RIG_CONTRACTION: 0.12,   // -12% rig dimension scaling at full cool contraction
            MAX_PENDULUM_STRETCH: 0.18,  // +18% effective pendulum length at full expansion
            MAX_PENDULUM_SHRINK: 0.16,   // -16% effective pendulum length at full contraction
            MAX_DAMPING_REDUCTION: 0.12, // Slightly looser swing during warm phase
            MAX_DAMPING_INCREASE: 0.18,  // Slightly stiffer/tighter damping during cool phase
            MAX_STABILITY_OFFSET: 7.0,   // Gentle <=7% cargo stability shift during peak warm phase
            MAX_CONTRACTION_STABILITY_OFFSET: 5.5 // Gentle <=5.5% stability shift during peak cool phase
        }),

        // Tidepool water currents & eddy mechanics
        EDDIES: Object.freeze({
            MAX_PARTICLES: 42,         // Pre-allocated particle pool size for 60fps mobile performance
            PLAYER_PUSH_SCALE: 88,     // Controlled path-speed push/drag from eddy currents (px/s^2)
            LATERAL_DRIFT_SCALE: 18,   // Gentle lateral current drift along path normal (px/s)
            RIG_TILT_GAIN: 11.5,       // Max tilt influence from normal/strong eddy swirl (deg)
            DANGER_TILT_MULT: 1.45,    // Extra tilt/disturbance inside dangerous eddy zones
            STABILITY_DRAIN_RATE: 18,  // Temporary cargo disturbance rate inside eddies
            STABILITY_RECOVER_RATE: 24 // Smooth recovery rate once clear of eddies
        }),

        // Moon-tide countdown, rising floodwater & route-blocking mechanics (Phase 14)
        TIDE: Object.freeze({
            BASE_WATER_Y: 646,         // Initial low-tide water baseline at seabed edge (px)
            MAX_FLOOD_RISE_PX: 185,    // Maximum vertical flood rise across low-lying coastal zones (px)
            WARNING_LEAD_RATIO: 0.16,  // Advance warning window before a route closure activates
            URGENT_TIMER_SEC: 18,      // Countdown caution threshold (s)
            CRITICAL_TIMER_SEC: 8,     // Countdown critical warning threshold (s)
            TRAPPED_FAIL_DELAY: 1.1    // Grace beat (s) when trapped behind a newly flooded full closure
        }),

        // Scoring rules, bonuses, penalties & hazard alert radius (Phase 16)
        SCORING: Object.freeze({
            SAFE_BALANCE_PER_METER: 2.8,
            MODERATE_BALANCE_PER_METER: 1.2,
            SAFE_NAV_BONUS_PER_SEC: 4.0,
            CHECKPOINT_BASE_BONUS: 80,
            CHECKPOINT_SAFE_BONUS: 45,
            COLLISION_PENALTY: 35,
            CARGO_COLLISION_PENALTY: 55,
            UNSAFE_LOAD_PENALTY_PER_SEC: 16,
            UNSAFE_PENALTY_GRACE_SEC: 0.45,
            TIME_BONUS_PER_SEC: 14,
            STABILITY_COMPLETION_MULT: 4.0,
            NEARBY_HAZARD_RANGE_PX: 150
        }),

        // Neat coastal visual palette (soft blue, sea green, sandy beige, natural rock)
        PALETTE: Object.freeze({
            SKY_TOP: '#cce5ef',
            SKY_HORIZON: '#f2e6d0',
            OCEAN_DISTANT: '#6aaec0',
            WATER_SURFACE: '#6cc0c8',
            WATER_MID: '#2f7f83',
            WATER_DEEP: '#144454',
            TIDEPOOL_WATER: '#47a39e',
            FOAM: '#f4fbfc',
            SAND_LIGHT: '#ede0c7',
            SAND_MID: '#dbc8a4',
            SAND_DARK: '#bea67e',
            PATH_STONE: '#e8dcc3',
            PATH_EDGE: '#b7a07d',
            CLIFF_FAR: '#6c8187',
            CLIFF_BASE: '#4a5a5c',
            CLIFF_HIGHLIGHT: '#72827e',
            ROCK_BASE: '#3f5153',
            ROCK_HIGHLIGHT: '#627875',
            BRASS: '#d4a34a',
            BRASS_DARK: '#8c6222',
            CORAL_ACCENT: '#d97b62',
            KELP: '#358f80',
            SEA_PLANT_LIGHT: '#58b09c',
            SHELL_LIGHT: '#f4ead7',
            SHELL_ACCENT: '#df9a83',
            SHADOW_SOFT: 'rgba(8, 28, 38, 0.26)',
            TEXT_LIGHT: '#f5f9fa',
            TEXT_MUTED: '#bedbe3',
            HUD_BG: 'rgba(15, 45, 59, 0.78)',
            HUD_BORDER: 'rgba(154, 209, 222, 0.42)'
        })
    });

    Tidepool.CONFIG = CONFIG;
})(window);
