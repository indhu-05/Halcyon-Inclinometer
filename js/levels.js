/**
 * levels.js
 * Seven-level progression architecture and per-level coastal cove environment
 * themes, winding transport paths, rocky tidepools, and reusable prop layouts.
 */
(function (global) {
    'use strict';

    const Tidepool = (global.Tidepool = global.Tidepool || {});
    const { State, StateActions } = Tidepool;

    /**
     * Seven progressively challenging tidepool levels.
     * Each level configures reusable coastal cove props (rocks, sea plants, shells)
     * and palette tints while keeping the central playfield clean and legible.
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
            cargoType: 'tide_vial',
            waterTint: { top: '#6bc7cf', mid: '#328b8f', deep: '#174e5e' },
            environment: {
                skyTop: '#cbe6f0',
                skyHorizon: '#f3e7d1',
                sunX: 990,
                sunY: 50,
                cliffBase: '#506163',
                cliffHighlight: '#7a8a85',
                kelpTint: '#3b9a89',
                rocks: [
                    { x: 145, y: 648, rx: 32, ry: 15, variant: 0 },
                    { x: 535, y: 650, rx: 38, ry: 17, variant: 1 },
                    { x: 1095, y: 646, rx: 34, ry: 16, variant: 2 }
                ],
                plants: [
                    { x: 120, y: 642, height: 68, blades: 3, phase: 0.2 },
                    { x: 465, y: 502, height: 42, blades: 2, phase: 1.1 },
                    { x: 655, y: 646, height: 76, blades: 4, phase: 2.0 },
                    { x: 1135, y: 642, height: 64, blades: 3, phase: 2.9 }
                ],
                shells: [
                    { x: 215, y: 668, scale: 1.0, kind: 'spiral', angle: -0.2 },
                    { x: 615, y: 676, scale: 0.9, kind: 'scallop', angle: 0.15 },
                    { x: 995, y: 670, scale: 0.95, kind: 'starfish', angle: 0.3 }
                ]
            },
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
                { x: 310, y: 642, rx: 105, ry: 20 },
                { x: 860, y: 646, rx: 120, ry: 22 }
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
            cargoType: 'shell_crate',
            waterTint: { top: '#5ebec9', mid: '#297e86', deep: '#144555' },
            environment: {
                skyTop: '#c4e0ec',
                skyHorizon: '#efe2cb',
                sunX: 930,
                sunY: 54,
                cliffBase: '#4b5b5e',
                cliffHighlight: '#72827e',
                kelpTint: '#348f82',
                rocks: [
                    { x: 135, y: 648, rx: 35, ry: 16, variant: 1 },
                    { x: 465, y: 650, rx: 42, ry: 18, variant: 0 },
                    { x: 845, y: 652, rx: 30, ry: 14, variant: 2 },
                    { x: 1140, y: 645, rx: 32, ry: 15, variant: 0 }
                ],
                plants: [
                    { x: 165, y: 644, height: 72, blades: 3, phase: 0.4 },
                    { x: 395, y: 522, height: 40, blades: 2, phase: 1.5 },
                    { x: 530, y: 648, height: 82, blades: 4, phase: 2.3 },
                    { x: 965, y: 472, height: 44, blades: 2, phase: 0.8 },
                    { x: 1120, y: 642, height: 68, blades: 3, phase: 3.1 }
                ],
                shells: [
                    { x: 375, y: 672, scale: 1.0, kind: 'scallop', angle: -0.1 },
                    { x: 560, y: 676, scale: 0.9, kind: 'starfish', angle: 0.25 },
                    { x: 890, y: 674, scale: 1.0, kind: 'spiral', angle: 0.1 }
                ]
            },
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
                { x: 250, y: 644, rx: 95, ry: 18 },
                { x: 670, y: 646, rx: 115, ry: 20 },
                { x: 1020, y: 642, rx: 90, ry: 18 }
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
            cargoType: 'kelp_sample',
            waterTint: { top: '#53b2bf', mid: '#23727b', deep: '#113c4c' },
            environment: {
                skyTop: '#bedbe8',
                skyHorizon: '#ebdec6',
                sunX: 860,
                sunY: 54,
                cliffBase: '#455759',
                cliffHighlight: '#6b7c79',
                kelpTint: '#2f8a7a',
                rocks: [
                    { x: 195, y: 648, rx: 38, ry: 17, variant: 2 },
                    { x: 580, y: 650, rx: 44, ry: 18, variant: 1 },
                    { x: 1110, y: 648, rx: 36, ry: 16, variant: 0 }
                ],
                plants: [
                    { x: 130, y: 644, height: 92, blades: 4, phase: 0.1 },
                    { x: 255, y: 644, height: 78, blades: 3, phase: 1.4 },
                    { x: 520, y: 648, height: 98, blades: 4, phase: 2.2 },
                    { x: 720, y: 522, height: 48, blades: 3, phase: 0.7 },
                    { x: 765, y: 648, height: 88, blades: 3, phase: 1.9 },
                    { x: 1085, y: 644, height: 86, blades: 4, phase: 2.8 }
                ],
                shells: [
                    { x: 505, y: 676, scale: 0.95, kind: 'spiral', angle: -0.25 },
                    { x: 715, y: 674, scale: 1.0, kind: 'scallop', angle: 0.2 },
                    { x: 1040, y: 672, scale: 0.9, kind: 'starfish', angle: -0.15 }
                ]
            },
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
                { x: 370, y: 644, rx: 110, ry: 20 },
                { x: 910, y: 646, rx: 105, ry: 19 }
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
            cargoType: 'thermal_core',
            waterTint: { top: '#4da5b2', mid: '#206572', deep: '#0f3545' },
            environment: {
                skyTop: '#c6dce6',
                skyHorizon: '#f1dfc2',
                sunX: 1020,
                sunY: 52,
                cliffBase: '#495558',
                cliffHighlight: '#737b78',
                kelpTint: '#368779',
                rocks: [
                    { x: 140, y: 648, rx: 34, ry: 16, variant: 0 },
                    { x: 430, y: 650, rx: 40, ry: 17, variant: 2 },
                    { x: 865, y: 648, rx: 38, ry: 17, variant: 1 },
                    { x: 1130, y: 646, rx: 32, ry: 15, variant: 0 }
                ],
                plants: [
                    { x: 120, y: 642, height: 74, blades: 3, phase: 0.6 },
                    { x: 365, y: 542, height: 38, blades: 2, phase: 1.3 },
                    { x: 905, y: 342, height: 42, blades: 2, phase: 2.1 },
                    { x: 990, y: 646, height: 78, blades: 3, phase: 2.7 }
                ],
                shells: [
                    { x: 385, y: 672, scale: 0.95, kind: 'starfish', angle: 0.18 },
                    { x: 805, y: 674, scale: 1.0, kind: 'spiral', angle: -0.2 },
                    { x: 1060, y: 670, scale: 0.9, kind: 'scallop', angle: 0.12 }
                ]
            },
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
                { x: 260, y: 644, rx: 95, ry: 18 },
                { x: 640, y: 646, rx: 120, ry: 22 }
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
            cargoType: 'basalt_core',
            waterTint: { top: '#4396a8', mid: '#1b5868', deep: '#0b2b3a' },
            environment: {
                skyTop: '#b7d4e2',
                skyHorizon: '#e5d8c2',
                sunX: 900,
                sunY: 56,
                cliffBase: '#404f52',
                cliffHighlight: '#667574',
                kelpTint: '#2b7d72',
                rocks: [
                    { x: 165, y: 648, rx: 40, ry: 18, variant: 1 },
                    { x: 665, y: 650, rx: 42, ry: 18, variant: 0 },
                    { x: 1090, y: 646, rx: 36, ry: 16, variant: 2 }
                ],
                plants: [
                    { x: 115, y: 644, height: 80, blades: 3, phase: 0.3 },
                    { x: 315, y: 646, height: 66, blades: 3, phase: 1.7 },
                    { x: 795, y: 482, height: 40, blades: 2, phase: 0.9 },
                    { x: 1030, y: 646, height: 74, blades: 3, phase: 2.5 }
                ],
                shells: [
                    { x: 255, y: 672, scale: 0.95, kind: 'scallop', angle: -0.18 },
                    { x: 610, y: 676, scale: 0.95, kind: 'spiral', angle: 0.22 },
                    { x: 990, y: 672, scale: 0.9, kind: 'starfish', angle: -0.1 }
                ]
            },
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
                { x: 450, y: 646, rx: 110, ry: 20 },
                { x: 880, y: 644, rx: 100, ry: 18 }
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
            cargoType: 'sonar_buoy',
            waterTint: { top: '#3c8798', mid: '#184b5c', deep: '#092230' },
            environment: {
                skyTop: '#a9c7d9',
                skyHorizon: '#dfd2be',
                sunX: 980,
                sunY: 56,
                cliffBase: '#3a494d',
                cliffHighlight: '#5d6e6f',
                kelpTint: '#26726a',
                rocks: [
                    { x: 180, y: 648, rx: 38, ry: 17, variant: 2 },
                    { x: 525, y: 650, rx: 36, ry: 16, variant: 1 },
                    { x: 960, y: 648, rx: 44, ry: 18, variant: 0 },
                    { x: 1150, y: 646, rx: 30, ry: 14, variant: 2 }
                ],
                plants: [
                    { x: 130, y: 644, height: 84, blades: 3, phase: 0.5 },
                    { x: 515, y: 422, height: 38, blades: 2, phase: 1.6 },
                    { x: 870, y: 646, height: 78, blades: 3, phase: 2.2 },
                    { x: 1095, y: 644, height: 70, blades: 3, phase: 3.0 }
                ],
                shells: [
                    { x: 245, y: 672, scale: 0.9, kind: 'spiral', angle: 0.14 },
                    { x: 565, y: 674, scale: 0.95, kind: 'starfish', angle: -0.2 },
                    { x: 1030, y: 674, scale: 1.0, kind: 'scallop', angle: 0.18 }
                ]
            },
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
                { x: 350, y: 645, rx: 100, ry: 18 },
                { x: 710, y: 646, rx: 120, ry: 20 }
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
            cargoType: 'abyssal_bell',
            waterTint: { top: '#337587', mid: '#144151', deep: '#071c28' },
            environment: {
                skyTop: '#a5bfd0',
                skyHorizon: '#e4d1b6',
                sunX: 940,
                sunY: 56,
                cliffBase: '#354348',
                cliffHighlight: '#586769',
                kelpTint: '#256c66',
                rocks: [
                    { x: 155, y: 648, rx: 40, ry: 17, variant: 0 },
                    { x: 640, y: 650, rx: 46, ry: 19, variant: 2 },
                    { x: 1105, y: 646, rx: 38, ry: 17, variant: 1 }
                ],
                plants: [
                    { x: 120, y: 644, height: 86, blades: 4, phase: 0.2 },
                    { x: 265, y: 646, height: 72, blades: 3, phase: 1.1 },
                    { x: 690, y: 522, height: 38, blades: 2, phase: 1.9 },
                    { x: 1045, y: 462, height: 36, blades: 2, phase: 2.6 },
                    { x: 1145, y: 644, height: 82, blades: 3, phase: 3.2 }
                ],
                shells: [
                    { x: 225, y: 674, scale: 0.95, kind: 'starfish', angle: -0.15 },
                    { x: 605, y: 676, scale: 1.0, kind: 'scallop', angle: 0.1 },
                    { x: 1020, y: 672, scale: 0.95, kind: 'spiral', angle: -0.25 }
                ]
            },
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
                { x: 420, y: 646, rx: 115, ry: 20 },
                { x: 860, y: 646, rx: 115, ry: 20 }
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
        State.plumbBobAngle = 0;
        State.plumbBobAngularVelocity = 0;
        State.plumbBobAngularAcceleration = 0;
        State.balanceStability = 100;
        State.loadStability = 100;
        State.balanceZone = 'safe';
        State.instabilityWarning = 0;
        State.unsafeTiltWarning = false;
        StateActions.setCargoLoad(levelData.cargoType || 'tide_vial');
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
