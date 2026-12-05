/**
 * state.js
 * Centralized game state store for Tidepool Eddy Inclinometer.
 * Holds score, level, player position, balance, temperature, tide timer,
 * game status, transition progress, audio settings, and level unlock progression.
 */
(function (global) {
    'use strict';

    const Tidepool = (global.Tidepool = global.Tidepool || {});
    const { CONFIG } = Tidepool;

    /**
     * Safely reads persisted settings and progression from localStorage.
     * @returns {{ settings: Object, progression: Object }}
     */
    function loadPersistedData() {
        const defaults = {
            settings: {
                muted: false,
                soundEnabled: true,
                soundVolume: 0.75,
                musicEnabled: true,
                musicVolume: 0.45
            },
            progression: {
                unlockedLevel: 1,
                completedLevels: [],
                bestScores: {},
                bestRatings: {}
            }
        };

        try {
            if (!global.localStorage) return defaults;
            const raw = global.localStorage.getItem(CONFIG.STORAGE_KEY);
            if (!raw) return defaults;

            const parsed = JSON.parse(raw);
            if (parsed && typeof parsed === 'object') {
                if (parsed.settings && typeof parsed.settings === 'object') {
                    if (typeof parsed.settings.muted === 'boolean') {
                        defaults.settings.muted = parsed.settings.muted;
                    }
                    if (typeof parsed.settings.soundEnabled === 'boolean') {
                        defaults.settings.soundEnabled = parsed.settings.soundEnabled;
                    }
                    if (typeof parsed.settings.soundVolume === 'number') {
                        defaults.settings.soundVolume = Math.max(0, Math.min(1, parsed.settings.soundVolume));
                    }
                    if (typeof parsed.settings.musicEnabled === 'boolean') {
                        defaults.settings.musicEnabled = parsed.settings.musicEnabled;
                    }
                    if (typeof parsed.settings.musicVolume === 'number') {
                        defaults.settings.musicVolume = Math.max(0, Math.min(1, parsed.settings.musicVolume));
                    }
                }

                if (parsed.progression && typeof parsed.progression === 'object') {
                    if (typeof parsed.progression.unlockedLevel === 'number') {
                        defaults.progression.unlockedLevel = Math.max(
                            1,
                            Math.min(CONFIG.TOTAL_LEVELS, Math.floor(parsed.progression.unlockedLevel))
                        );
                    }
                    if (Array.isArray(parsed.progression.completedLevels)) {
                        defaults.progression.completedLevels = parsed.progression.completedLevels
                            .filter(function (id) {
                                return Number.isInteger(id) && id >= 1 && id <= CONFIG.TOTAL_LEVELS;
                            });
                    }
                    if (parsed.progression.bestScores && typeof parsed.progression.bestScores === 'object') {
                        const cleanScores = {};
                        for (let lvl = 1; lvl <= CONFIG.TOTAL_LEVELS; lvl++) {
                            const val = parsed.progression.bestScores[String(lvl)];
                            if (typeof val === 'number' && isFinite(val) && val >= 0) {
                                cleanScores[String(lvl)] = Math.round(val);
                            }
                        }
                        defaults.progression.bestScores = cleanScores;
                    }
                    if (parsed.progression.bestRatings && typeof parsed.progression.bestRatings === 'object') {
                        const validRatings = ['S', 'A', 'B', 'C'];
                        const cleanRatings = {};
                        for (let lvl = 1; lvl <= CONFIG.TOTAL_LEVELS; lvl++) {
                            const r = parsed.progression.bestRatings[String(lvl)];
                            if (validRatings.indexOf(r) !== -1) {
                                cleanRatings[String(lvl)] = r;
                            }
                        }
                        defaults.progression.bestRatings = cleanRatings;
                    }
                }
            }
        } catch (_err) {
            // Storage unavailable (e.g., restricted file:// or private browsing); use defaults.
        }

        return defaults;
    }

    /**
     * Safely persists settings and progression to localStorage.
     */
    function savePersistedData() {
        try {
            if (!global.localStorage) return;
            const payload = {
                settings: GameState.settings,
                progression: GameState.progression
            };
            global.localStorage.setItem(CONFIG.STORAGE_KEY, JSON.stringify(payload));
        } catch (_err) {
            // Ignore storage write failures cleanly.
        }
    }

    const persisted = loadPersistedData();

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
            pathDistance: 0,
            pathTotalDistance: 0,
            pathDistanceMeters: 0,
            pathTotalMeters: 0,
            pathProgress: 0,
            pathLateralOffset: 0,
            pathSlopeDeg: 0,
            pathCurvature: 0,
            pathRoughness: 0,
            pathSegmentType: 'straight',
            checkpointsReached: 0,
            totalCheckpoints: 0,
            reachedCheckpointIds: [],
            balance: 0, // Rig tilt angle in degrees (-MAX_TILT_DEG to +MAX_TILT_DEG)
            plumbBobAngle: 0, // Hanging plumb-bob world angle in degrees (0 = straight down)
            plumbBobAngularVelocity: 0, // deg/s
            plumbBobAngularAcceleration: 0, // deg/s^2
            balanceStability: 100, // 0..100 stability percentage
            loadStability: 100, // 0..100 cargo load stability percentage
            balanceZone: 'safe', // 'safe' | 'moderate' | 'critical'
            instabilityWarning: 0, // 0..1 visual warning intensity
            unsafeTiltWarning: false, // True when cargo approaches unsafe tilt condition
            loadShockPenalty: 0, // Temporary stability penalty from collisions (decays gradually)
            collision: {
                totalCount: 0,
                lastType: 'none', // 'none' | 'rock' | 'obstacle' | 'cargo_obstacle' | 'path_boundary' | 'blocked_section'
                lastMessage: '',
                lastSourceId: null,
                lastHitX: 0,
                lastHitY: 0,
                recoveryTimer: 0,
                flashTimer: 0,
                shakeTimer: 0,
                boundaryCooldown: 0,
                activeContactIds: []
            },
            cargo: {
                type: 'tide_vial',
                name: 'Tide Vial Pack',
                weightKg: 6.0,
                centerOffsetX: 0.0,
                centerOffsetY: 0.35,
                sensitivity: 0.85,
                comX: 0,
                comY: 0.25
            },
            temperature: CONFIG.ENVIRONMENT.DEFAULT_TEMPERATURE,
            thermalPhase: 'normal', // 'normal' | 'warm' | 'cool'
            thermalNextExtreme: 'warm', // Alternates 'warm' and 'cool' across continuous cycle
            thermalPhaseTimer: 0,
            expansionLevel: 0, // 0..1 warm expansion intensity
            contractionLevel: 0, // 0..1 cool contraction intensity
            thermalFactor: 0, // -1..+1 signed factor (+ = expansion, - = contraction)
            thermometerFill: 0.42, // Smoothly animated [0..1] thermometer column ratio
            rigScaleMultiplier: 1,
            pendulumLengthMultiplier: 1,
            thermalDampingFactor: 1,
            thermalStabilityOffset: 0,
            eddies: {
                activeList: [],
                inEddy: false,
                inDangerZone: false,
                activeCount: 0,
                flowX: 0,
                flowY: 0,
                currentIntensity: 0, // 0..1 normalized current strength at player
                flowAngleDeg: 0,
                spinTorque: 0,
                stabilityPenalty: 0,
                dangerMessage: ''
            },
            tideTimer: CONFIG.ENVIRONMENT.DEFAULT_TIDE_TIMER,
            tide: {
                duration: CONFIG.ENVIRONMENT.DEFAULT_TIDE_TIMER,
                remaining: CONFIG.ENVIRONMENT.DEFAULT_TIDE_TIMER,
                progress: 0,
                levelPct: 0,
                waterSurfaceY: CONFIG.TIDE ? CONFIG.TIDE.BASE_WATER_Y : 646,
                moonPhaseName: 'Waxing Crescent',
                moonIllumination: 0.28,
                tidalPullLabel: 'Gentle Neap',
                closures: [],
                warningActive: false,
                urgentWarning: false,
                hasBlockedAhead: false,
                trappedTimer: 0,
                nextClosureSec: null,
                warningMessage: '',
                failureReason: '',
                objectiveReached: false
            },
            scoring: {
                balancePoints: 0,
                navigationPoints: 0,
                checkpointBonus: 0,
                timeBonus: 0,
                stabilityBonus: 0,
                penalties: 0,
                stabilitySampleSum: 0,
                stabilitySampleCount: 0,
                avgStability: 100,
                unsafeHoldTimer: 0,
                lastDelta: 0,
                lastEventText: '',
                lastEventKind: 'neutral',
                eventTimer: 0,
                rating: 'B',
                ratingTitle: 'Coastal Crew',
                isNewBest: false
            },
            hazards: {
                nearbyCount: 0,
                nearestLabel: '',
                nearestKind: 'none',
                nearestDistanceM: null,
                warningText: ''
            },
            gameStatus: CONFIG.STATUS.MENU,

            // Persistent audio & level progression state
            settings: {
                muted: persisted.settings.muted,
                soundEnabled: persisted.settings.soundEnabled,
                soundVolume: persisted.settings.soundVolume,
                musicEnabled: persisted.settings.musicEnabled,
                musicVolume: persisted.settings.musicVolume
            },
            progression: {
                unlockedLevel: persisted.progression.unlockedLevel,
                completedLevels: persisted.progression.completedLevels.slice(),
                bestScores: Object.assign({}, persisted.progression.bestScores),
                bestRatings: Object.assign({}, persisted.progression.bestRatings)
            },

            // Smooth visual transition state (updated each frame by GameLoop)
            transition: {
                previousStatus: CONFIG.STATUS.MENU,
                menuAlpha: 1,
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
     * Resets transient gameplay variables back to starting defaults while
     * preserving persistent audio settings and level unlock progression.
     * @param {string} [targetStatus=CONFIG.STATUS.READY]
     */
    function resetGameState(targetStatus) {
        const fresh = createInitialState();
        GameState.score = fresh.score;
        GameState.level = fresh.level;
        GameState.playerPosition.x = fresh.playerPosition.x;
        GameState.playerPosition.y = fresh.playerPosition.y;
        GameState.pathDistance = 0;
        GameState.pathTotalDistance = 0;
        GameState.pathDistanceMeters = 0;
        GameState.pathTotalMeters = 0;
        GameState.pathProgress = 0;
        GameState.pathLateralOffset = 0;
        GameState.pathSlopeDeg = 0;
        GameState.pathCurvature = 0;
        GameState.pathRoughness = 0;
        GameState.pathSegmentType = 'straight';
        GameState.checkpointsReached = 0;
        GameState.totalCheckpoints = 0;
        GameState.reachedCheckpointIds = [];
        GameState.balance = fresh.balance;
        GameState.plumbBobAngle = fresh.plumbBobAngle;
        GameState.plumbBobAngularVelocity = fresh.plumbBobAngularVelocity;
        GameState.plumbBobAngularAcceleration = fresh.plumbBobAngularAcceleration;
        GameState.balanceStability = fresh.balanceStability;
        GameState.loadStability = fresh.loadStability;
        GameState.balanceZone = fresh.balanceZone;
        GameState.instabilityWarning = fresh.instabilityWarning;
        GameState.unsafeTiltWarning = fresh.unsafeTiltWarning;
        GameState.loadShockPenalty = 0;
        GameState.collision = {
            totalCount: 0,
            lastType: 'none',
            lastMessage: '',
            lastSourceId: null,
            lastHitX: 0,
            lastHitY: 0,
            recoveryTimer: 0,
            flashTimer: 0,
            shakeTimer: 0,
            boundaryCooldown: 0,
            activeContactIds: []
        };
        GameState.cargo = Object.assign({}, fresh.cargo);
        GameState.temperature = fresh.temperature;
        GameState.thermalPhase = fresh.thermalPhase;
        GameState.thermalNextExtreme = fresh.thermalNextExtreme;
        GameState.thermalPhaseTimer = fresh.thermalPhaseTimer;
        GameState.expansionLevel = fresh.expansionLevel;
        GameState.contractionLevel = fresh.contractionLevel;
        GameState.thermalFactor = fresh.thermalFactor;
        GameState.thermometerFill = fresh.thermometerFill;
        GameState.rigScaleMultiplier = fresh.rigScaleMultiplier;
        GameState.pendulumLengthMultiplier = fresh.pendulumLengthMultiplier;
        GameState.thermalDampingFactor = fresh.thermalDampingFactor;
        GameState.thermalStabilityOffset = fresh.thermalStabilityOffset;
        GameState.eddies = {
            activeList: [],
            inEddy: false,
            inDangerZone: false,
            activeCount: 0,
            flowX: 0,
            flowY: 0,
            currentIntensity: 0,
            flowAngleDeg: 0,
            spinTorque: 0,
            stabilityPenalty: 0,
            dangerMessage: ''
        };
        GameState.tideTimer = fresh.tideTimer;
        GameState.tide = Object.assign({}, fresh.tide, { closures: [] });
        GameState.scoring = Object.assign({}, fresh.scoring);
        GameState.hazards = Object.assign({}, fresh.hazards);
        GameState.gameStatus = targetStatus || CONFIG.STATUS.READY;
        GameState.transition.previousStatus = GameState.gameStatus;
        if (GameState.gameStatus === CONFIG.STATUS.MENU) {
            GameState.transition.menuAlpha = 1;
        }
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

        const targetMenu = GameState.gameStatus === CONFIG.STATUS.MENU ? 1 : 0;
        const targetReady = GameState.gameStatus === CONFIG.STATUS.READY ? 1 : 0;
        const targetPause = GameState.gameStatus === CONFIG.STATUS.PAUSED ? 1 : 0;
        const isTerminal =
            GameState.gameStatus === CONFIG.STATUS.LEVEL_COMPLETE ||
            GameState.gameStatus === CONFIG.STATUS.GAME_OVER ||
            GameState.gameStatus === CONFIG.STATUS.VICTORY;
        const targetBanner = isTerminal ? 1 : 0;

        t.menuAlpha += (targetMenu - t.menuAlpha) * step;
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

    /**
     * Checks whether a given level number (1..7) is currently unlocked.
     * @param {number} levelNumber
     * @returns {boolean}
     */
    function isLevelUnlocked(levelNumber) {
        return levelNumber >= 1 && levelNumber <= GameState.progression.unlockedLevel;
    }

    /**
     * Checks whether a given level number (1..7) has been completed.
     * @param {number} levelNumber
     * @returns {boolean}
     */
    function isLevelCompleted(levelNumber) {
        return GameState.progression.completedLevels.indexOf(levelNumber) !== -1;
    }

    /**
     * Marks a level completed, records its best score and rating, and unlocks the next level.
     * @param {number} levelNumber
     * @param {number} [levelScore=0]
     * @param {string} [levelRating]
     */
    function completeLevel(levelNumber, levelScore, levelRating) {
        if (levelNumber < 1 || levelNumber > CONFIG.TOTAL_LEVELS) return;

        if (!isLevelCompleted(levelNumber)) {
            GameState.progression.completedLevels.push(levelNumber);
        }

        if (typeof levelScore === 'number' && isFinite(levelScore)) {
            const key = String(levelNumber);
            const prevBest = GameState.progression.bestScores[key] || 0;
            GameState.progression.bestScores[key] = Math.max(prevBest, Math.round(levelScore));
        }

        const ratingOrder = { S: 4, A: 3, B: 2, C: 1 };
        if (levelRating && ratingOrder[levelRating]) {
            const key = String(levelNumber);
            const prevRating = GameState.progression.bestRatings[key];
            if (!prevRating || ratingOrder[levelRating] > ratingOrder[prevRating]) {
                GameState.progression.bestRatings[key] = levelRating;
            }
        }

        if (levelNumber >= GameState.progression.unlockedLevel && levelNumber < CONFIG.TOTAL_LEVELS) {
            GameState.progression.unlockedLevel = levelNumber + 1;
        }

        savePersistedData();
    }

    /**
     * Updates sound or music settings and persists them.
     * @param {Object} partialSettings
     */
    function updateSettings(partialSettings) {
        if (!partialSettings || typeof partialSettings !== 'object') return;

        if (typeof partialSettings.muted === 'boolean') {
            GameState.settings.muted = partialSettings.muted;
        }
        if (typeof partialSettings.soundEnabled === 'boolean') {
            GameState.settings.soundEnabled = partialSettings.soundEnabled;
        }
        if (typeof partialSettings.soundVolume === 'number') {
            GameState.settings.soundVolume = Math.max(0, Math.min(1, partialSettings.soundVolume));
        }
        if (typeof partialSettings.musicEnabled === 'boolean') {
            GameState.settings.musicEnabled = partialSettings.musicEnabled;
        }
        if (typeof partialSettings.musicVolume === 'number') {
            GameState.settings.musicVolume = Math.max(0, Math.min(1, partialSettings.musicVolume));
        }

        savePersistedData();
    }

    /**
     * Updates centralized cargo weight, type, and center-of-mass parameters.
     * Supports preset cargo types or custom adjustable load values.
     * @param {Object|string} cargoSpec - Cargo type ID or partial cargo settings
     */
    function setCargoLoad(cargoSpec) {
        const preset =
            typeof cargoSpec === 'string'
                ? CONFIG.CARGO_TYPES[cargoSpec]
                : cargoSpec && cargoSpec.type && CONFIG.CARGO_TYPES[cargoSpec.type]
                    ? CONFIG.CARGO_TYPES[cargoSpec.type]
                    : null;

        if (preset) {
            GameState.cargo.type = preset.id;
            GameState.cargo.name = preset.name;
            GameState.cargo.weightKg = preset.weightKg;
            GameState.cargo.centerOffsetX = preset.centerOffsetX;
            GameState.cargo.centerOffsetY = preset.centerOffsetY;
            GameState.cargo.sensitivity = preset.sensitivity;
        }

        if (cargoSpec && typeof cargoSpec === 'object') {
            if (typeof cargoSpec.name === 'string') GameState.cargo.name = cargoSpec.name;
            if (typeof cargoSpec.weightKg === 'number') {
                GameState.cargo.weightKg = Math.max(1, Math.min(50, cargoSpec.weightKg));
            }
            if (typeof cargoSpec.centerOffsetX === 'number') {
                GameState.cargo.centerOffsetX = Math.max(-6, Math.min(6, cargoSpec.centerOffsetX));
            }
            if (typeof cargoSpec.centerOffsetY === 'number') {
                GameState.cargo.centerOffsetY = Math.max(0.1, Math.min(1.5, cargoSpec.centerOffsetY));
            }
            if (typeof cargoSpec.sensitivity === 'number') {
                GameState.cargo.sensitivity = Math.max(0.5, Math.min(2.5, cargoSpec.sensitivity));
            }
        }
    }

    Tidepool.State = GameState;
    Tidepool.StateActions = {
        resetGameState,
        setGameStatus,
        updateTransitions,
        syncPlayerPosition,
        setCargoLoad,
        isLevelUnlocked,
        isLevelCompleted,
        completeLevel,
        updateSettings
    };
})(window);
