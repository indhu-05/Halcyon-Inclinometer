/**
 * levels.js
 * Seven-level progression architecture and coastal terrain definitions
 * for Tidepool Eddy Inclinometer.
 */
(function (global) {
    'use strict';

    const Tidepool = (global.Tidepool = global.Tidepool || {});
    const { State, StateActions } = Tidepool;

    /**
     * Seven progressively challenging tidepool levels.
     * Each level defines coastal water tint, rocky shelves, tidepool basins,
     * a winding path from spawn to goalZone, and Phase 03 hazard placeholders.
     */
    const LEVEL_DEFINITIONS = [
        {
            id: 1,
            name: 'Sunlit Shallows',
            subtitle: 'Calm coastal basin for inclinometer calibration',
            difficulty: 1,
            tideDuration: 95,
            baseTemperature: 19.0,
            currentStrength: 18,
            eddyCount: 1,
            balanceTolerance: 38,
            waterTint: { top: '#68c2cb', mid: '#2f868b', deep: '#174c5c' },
            spawn: { x: 170, y: 340 },
            goalZone: { x: 1120, y: 310, radius: 36 },
            windingPath: [
                { x: 130, y: 350 },
                { x: 310, y: 385 },
                { x: 520, y: 315 },
                { x: 740, y: 370 },
                { x: 960, y: 300 },
                { x: 1140, y: 310 }
            ],
            tidepools: [
                { x: 310, y: 632, rx: 105, ry: 20 },
                { x: 860, y: 636, rx: 120, ry: 22 }
            ],
            platforms: [
                { x: 380, y: 500, width: 190, height: 28 },
                { x: 740, y: 420, width: 180, height: 28 }
            ],
            eddies: [
                { x: 600, y: 300, radius: 58, spin: 1 }
            ],
            thermalZones: []
        },
        {
            id: 2,
            name: 'Barnacle Shelf',
            subtitle: 'Stepped reef ledges with light cross-drift',
            difficulty: 2,
            tideDuration: 90,
            baseTemperature: 17.5,
            currentStrength: 32,
            eddyCount: 2,
            balanceTolerance: 34,
            waterTint: { top: '#5eb9c5', mid: '#297a82', deep: '#144454' },
            spawn: { x: 150, y: 420 },
            goalZone: { x: 1130, y: 240, radius: 34 },
            windingPath: [
                { x: 120, y: 425 },
                { x: 300, y: 450 },
                { x: 510, y: 340 },
                { x: 730, y: 405 },
                { x: 950, y: 270 },
                { x: 1145, y: 240 }
            ],
            tidepools: [
                { x: 250, y: 634, rx: 95, ry: 18 },
                { x: 670, y: 636, rx: 115, ry: 20 },
                { x: 1020, y: 632, rx: 90, ry: 18 }
            ],
            platforms: [
                { x: 310, y: 520, width: 170, height: 26 },
                { x: 610, y: 380, width: 160, height: 26 },
                { x: 890, y: 470, width: 170, height: 26 }
            ],
            eddies: [
                { x: 470, y: 270, radius: 60, spin: 1 },
                { x: 820, y: 290, radius: 54, spin: -1 }
            ],
            thermalZones: []
        },
        {
            id: 3,
            name: 'Kelp Eddy',
            subtitle: 'Interlocking coastal swirls amid swaying fronds',
            difficulty: 3,
            tideDuration: 85,
            baseTemperature: 16.0,
            currentStrength: 48,
            eddyCount: 3,
            balanceTolerance: 30,
            waterTint: { top: '#52aebc', mid: '#236d78', deep: '#113a4a' },
            spawn: { x: 140, y: 300 },
            goalZone: { x: 1135, y: 420, radius: 32 },
            windingPath: [
                { x: 115, y: 305 },
                { x: 290, y: 350 },
                { x: 520, y: 275 },
                { x: 740, y: 410 },
                { x: 955, y: 375 },
                { x: 1145, y: 420 }
            ],
            tidepools: [
                { x: 370, y: 634, rx: 110, ry: 20 },
                { x: 910, y: 636, rx: 105, ry: 19 }
            ],
            platforms: [
                { x: 340, y: 430, width: 150, height: 26 },
                { x: 640, y: 520, width: 170, height: 26 },
                { x: 880, y: 320, width: 150, height: 26 }
            ],
            eddies: [
                { x: 430, y: 250, radius: 62, spin: 1 },
                { x: 670, y: 330, radius: 64, spin: -1 },
                { x: 960, y: 470, radius: 56, spin: 1 }
            ],
            thermalZones: []
        },
        {
            id: 4,
            name: 'Thermal Fissure',
            subtitle: 'Warm seabed vents alter buoyancy and stability',
            difficulty: 4,
            tideDuration: 80,
            baseTemperature: 23.5,
            currentStrength: 62,
            eddyCount: 3,
            balanceTolerance: 26,
            waterTint: { top: '#4ba1b0', mid: '#1f616f', deep: '#0e3242' },
            spawn: { x: 140, y: 480 },
            goalZone: { x: 1140, y: 210, radius: 32 },
            windingPath: [
                { x: 115, y: 480 },
                { x: 320, y: 455 },
                { x: 540, y: 345 },
                { x: 780, y: 390 },
                { x: 980, y: 255 },
                { x: 1150, y: 210 }
            ],
            tidepools: [
                { x: 260, y: 634, rx: 95, ry: 18 },
                { x: 640, y: 636, rx: 120, ry: 22 }
            ],
            platforms: [
                { x: 290, y: 540, width: 140, height: 24 },
                { x: 540, y: 410, width: 150, height: 24 },
                { x: 830, y: 340, width: 145, height: 24 }
            ],
            eddies: [
                { x: 420, y: 280, radius: 60, spin: -1 },
                { x: 710, y: 490, radius: 66, spin: 1 },
                { x: 990, y: 260, radius: 58, spin: -1 }
            ],
            thermalZones: [
                { x: 580, y: 610, width: 120, height: 50, deltaTemp: 6.5 }
            ]
        },
        {
            id: 5,
            name: 'Riptide Gorge',
            subtitle: 'Compressed basalt channels accelerate tidal surge',
            difficulty: 5,
            tideDuration: 75,
            baseTemperature: 14.5,
            currentStrength: 78,
            eddyCount: 4,
            balanceTolerance: 22,
            waterTint: { top: '#4394a6', mid: '#1b5565', deep: '#0b2938' },
            spawn: { x: 135, y: 260 },
            goalZone: { x: 1145, y: 500, radius: 30 },
            windingPath: [
                { x: 110, y: 265 },
                { x: 305, y: 315 },
                { x: 530, y: 320 },
                { x: 755, y: 410 },
                { x: 970, y: 430 },
                { x: 1155, y: 500 }
            ],
            tidepools: [
                { x: 450, y: 636, rx: 110, ry: 20 },
                { x: 880, y: 634, rx: 100, ry: 18 }
            ],
            platforms: [
                { x: 280, y: 370, width: 135, height: 24 },
                { x: 510, y: 240, width: 140, height: 24 },
                { x: 730, y: 480, width: 145, height: 24 },
                { x: 940, y: 340, width: 130, height: 24 }
            ],
            eddies: [
                { x: 390, y: 500, radius: 64, spin: 1 },
                { x: 610, y: 360, radius: 62, spin: -1 },
                { x: 850, y: 230, radius: 58, spin: 1 },
                { x: 1020, y: 480, radius: 55, spin: -1 }
            ],
            thermalZones: [
                { x: 450, y: 615, width: 110, height: 45, deltaTemp: -4.0 }
            ]
        },
        {
            id: 6,
            name: 'Twilight Trench',
            subtitle: 'Deep cold pocket with rapid ebb tide countdown',
            difficulty: 6,
            tideDuration: 70,
            baseTemperature: 11.0,
            currentStrength: 94,
            eddyCount: 5,
            balanceTolerance: 19,
            waterTint: { top: '#3a8496', mid: '#17495a', deep: '#09212f' },
            spawn: { x: 130, y: 500 },
            goalZone: { x: 1150, y: 190, radius: 28 },
            windingPath: [
                { x: 110, y: 500 },
                { x: 295, y: 470 },
                { x: 500, y: 360 },
                { x: 710, y: 365 },
                { x: 940, y: 270 },
                { x: 1160, y: 190 }
            ],
            tidepools: [
                { x: 350, y: 635, rx: 100, ry: 18 },
                { x: 710, y: 636, rx: 120, ry: 20 }
            ],
            platforms: [
                { x: 270, y: 560, width: 120, height: 22 },
                { x: 460, y: 420, width: 125, height: 22 },
                { x: 680, y: 300, width: 120, height: 22 },
                { x: 910, y: 450, width: 125, height: 22 }
            ],
            eddies: [
                { x: 360, y: 310, radius: 64, spin: -1 },
                { x: 570, y: 520, radius: 64, spin: 1 },
                { x: 760, y: 430, radius: 60, spin: -1 },
                { x: 950, y: 260, radius: 62, spin: 1 },
                { x: 1050, y: 540, radius: 52, spin: -1 }
            ],
            thermalZones: [
                { x: 620, y: 615, width: 130, height: 45, deltaTemp: -5.5 }
            ]
        },
        {
            id: 7,
            name: 'Abyssal Maelstrom',
            subtitle: 'Mastery trial across converging tidepool vortices',
            difficulty: 7,
            tideDuration: 65,
            baseTemperature: 26.0,
            currentStrength: 112,
            eddyCount: 6,
            balanceTolerance: 16,
            waterTint: { top: '#317284', mid: '#133e4e', deep: '#071a26' },
            spawn: { x: 125, y: 360 },
            goalZone: { x: 1155, y: 360, radius: 26 },
            windingPath: [
                { x: 105, y: 360 },
                { x: 280, y: 410 },
                { x: 480, y: 325 },
                { x: 680, y: 415 },
                { x: 890, y: 320 },
                { x: 1165, y: 360 }
            ],
            tidepools: [
                { x: 420, y: 636, rx: 115, ry: 20 },
                { x: 860, y: 636, rx: 115, ry: 20 }
            ],
            platforms: [
                { x: 260, y: 480, width: 115, height: 22 },
                { x: 440, y: 270, width: 115, height: 22 },
                { x: 640, y: 520, width: 115, height: 22 },
                { x: 830, y: 260, width: 115, height: 22 },
                { x: 990, y: 460, width: 115, height: 22 }
            ],
            eddies: [
                { x: 330, y: 300, radius: 66, spin: 1 },
                { x: 520, y: 440, radius: 66, spin: -1 },
                { x: 690, y: 270, radius: 64, spin: 1 },
                { x: 830, y: 460, radius: 64, spin: -1 },
                { x: 990, y: 290, radius: 60, spin: 1 },
                { x: 1080, y: 530, radius: 54, spin: -1 }
            ],
            thermalZones: [
                { x: 380, y: 615, width: 120, height: 45, deltaTemp: 7.5 },
                { x: 780, y: 615, width: 120, height: 45, deltaTemp: -6.0 }
            ]
        }
    ];

    /**
     * Retrieves level metadata by 1-based level number.
     * Clamps out-of-range indices safely.
     * @param {number} levelNumber
     * @returns {Object}
     */
    function getLevel(levelNumber) {
        const clamped = Math.max(1, Math.min(LEVEL_DEFINITIONS.length, levelNumber | 0));
        return LEVEL_DEFINITIONS[clamped - 1];
    }

    /**
     * Returns the total number of supported levels.
     * @returns {number}
     */
    function getTotalLevels() {
        return LEVEL_DEFINITIONS.length;
    }

    /**
     * Returns the currently active level definition from centralized State.
     * @returns {Object}
     */
    function getCurrentLevelData() {
        return getLevel(State.level);
    }

    /**
     * Applies a level's baseline parameters to centralized State.
     * @param {number} levelNumber
     * @returns {Object} Loaded level data
     */
    function loadLevel(levelNumber) {
        const levelData = getLevel(levelNumber);
        State.level = levelData.id;
        State.tideTimer = levelData.tideDuration;
        State.temperature = levelData.baseTemperature;
        State.balance = 0;
        StateActions.syncPlayerPosition(levelData.spawn.x, levelData.spawn.y);

        if (Tidepool.Player && typeof Tidepool.Player.reset === 'function') {
            Tidepool.Player.reset(levelData.spawn);
        }

        return levelData;
    }

    /**
     * Backwards-compatible render delegate to Tidepool.Renderer.
     * @param {CanvasRenderingContext2D} ctx
     * @param {Object} levelData
     * @param {number} time
     */
    function renderScene(ctx, levelData, time) {
        if (Tidepool.Renderer && typeof Tidepool.Renderer.renderCoastalScene === 'function') {
            Tidepool.Renderer.renderCoastalScene(ctx, levelData, time);
        }
    }

    Tidepool.Levels = {
        LEVEL_DEFINITIONS,
        getLevel,
        getTotalLevels,
        getCurrentLevelData,
        loadLevel,
        renderScene
    };
})(window);
