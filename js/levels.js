/**
 * levels.js
 * Seven-level progression architecture featuring reusable switchback path layouts,
 * coastal cove environment themes, checkpoints, and cargo configurations.
 */
(function (global) {
    'use strict';

    const Tidepool = (global.Tidepool = global.Tidepool || {});
    const { State, StateActions, Path } = Tidepool;
    const S = Path.Segments;

    /**
     * Seven progressively challenging tidepool levels with distinct switchback routes,
     * slopes, sharp turns, uneven terrain sections, checkpoints, and coastal props.
     */
    const LEVEL_DEFINITIONS = [
        {
            id: 1,
            name: 'Sheltered Cove',
            subtitle: 'Gentle coastal S-curve with mild slopes and first uneven ridge',
            objective: 'Deliver the Tide Vial Pack across the sheltered S-curve before the creek floods.',
            difficulty: 1,
            difficultyLabel: 'Calm',
            tideDuration: 95,
            baseTemperature: 19.0,
            currentStrength: 18,
            eddyCount: 2,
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
                    { x: 420, y: 525, height: 42, blades: 2, phase: 1.1 },
                    { x: 655, y: 646, height: 76, blades: 4, phase: 2.0 },
                    { x: 1135, y: 642, height: 64, blades: 3, phase: 2.9 }
                ],
                shells: [
                    { x: 215, y: 668, scale: 1.0, kind: 'spiral', angle: -0.2 },
                    { x: 615, y: 676, scale: 0.9, kind: 'scallop', angle: 0.15 },
                    { x: 995, y: 670, scale: 0.95, kind: 'starfish', angle: 0.3 }
                ]
            },
            routeSpec: {
                start: { x: 135, y: 495 },
                segments: [
                    S.straight(205),
                    S.uphill(255, 130),
                    S.uneven(225, 0, 0.72),
                    S.downhill(175, 95),
                    S.uphill(145, 110)
                ],
                checkpointFractions: [0.34, 0.72],
                obstacleSpecs: [
                    { frac: 0.22, lane: 1, kind: 'rock', label: 'Shore Boulder', width: 22, height: 16 },
                    { frac: 0.48, lane: -1, kind: 'arch', label: 'Low Driftwood', width: 24, height: 14, cargoOnly: true },
                    { frac: 0.64, lane: 1, kind: 'rock', label: 'Reef Spur', width: 22, height: 16 }
                ],
                blockedSpecs: [
                    { frac: 0.80, blockedLane: 'top', label: 'Barnacle Slide' }
                ]
            },
            tidepools: [
                { x: 310, y: 642, rx: 105, ry: 20 },
                { x: 860, y: 646, rx: 120, ry: 22 }
            ],
            platforms: [
                { x: 255, y: 525, width: 170, height: 22 },
                { x: 700, y: 485, width: 175, height: 22 }
            ],
            eddies: [
                { frac: 0.34, laneOffset: -18, radius: 52, spin: 1, strength: 0.34, pattern: 'stationary', danger: false },
                { frac: 0.72, laneOffset: 18, radius: 50, spin: -1, strength: 0.38, pattern: 'pulsing', driftSpeed: 0.65, danger: false }
            ],
            tideConfig: {
                moonPhaseName: 'Waxing Crescent',
                moonIllumination: 0.28,
                tidalPullLabel: 'Gentle Neap',
                maxFloodRisePx: 145,
                closures: [
                    { frac: 0.28, halfSpan: 34, blockedLane: 'bottom', safeLane: 'top', triggerProgress: 0.42, warningLead: 0.16, label: 'Low Tide Flat' },
                    { frac: 0.72, halfSpan: 32, blockedLane: 'full', safeLane: null, triggerProgress: 0.88, warningLead: 0.16, label: 'Tidal Creek' }
                ]
            },
            thermalConfig: {
                normalDuration: 12.0,
                warmDuration: 10.0,
                coolDuration: 10.0,
                warmTargetDelta: 6.5,
                coolTargetDelta: -4.5,
                changeRate: 1.2,
                initialNextExtreme: 'warm'
            },
            thermalZones: []
        },
        {
            id: 2,
            name: 'Rocky Tidepools',
            subtitle: 'Single-hairpin coastal switchback up to the upper shelf',
            objective: 'Haul the Shell Specimen Box up the rocky shelf switchback before high tide seals the ford.',
            difficulty: 2,
            difficultyLabel: 'Gentle',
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
                    { x: 380, y: 565, height: 40, blades: 2, phase: 1.5 },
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
            routeSpec: {
                start: { x: 140, y: 535 },
                segments: [
                    S.straight(340),
                    S.uphill(380, 90),
                    S.switchback(150, -140),
                    S.uneven(-320, -25, 0.76),
                    S.uphill(-360, 75)
                ],
                checkpointFractions: [0.26, 0.56, 0.82],
                obstacleSpecs: [
                    { frac: 0.18, lane: -1, kind: 'rock', label: 'Barnacle Rock', width: 22, height: 16 },
                    { frac: 0.39, lane: 1, kind: 'arch', label: 'Timber Beam', width: 24, height: 14, cargoOnly: true },
                    { frac: 0.71, lane: -1, kind: 'rock', label: 'Shelf Stone', width: 24, height: 16 }
                ],
                blockedSpecs: [
                    { frac: 0.63, blockedLane: 'bottom', label: 'Rockslide' }
                ]
            },
            tidepools: [
                { x: 250, y: 644, rx: 95, ry: 18 },
                { x: 670, y: 646, rx: 115, ry: 20 },
                { x: 1020, y: 642, rx: 90, ry: 18 }
            ],
            platforms: [
                { x: 310, y: 565, width: 170, height: 22 },
                { x: 610, y: 380, width: 160, height: 22 },
                { x: 890, y: 470, width: 170, height: 22 }
            ],
            eddies: [
                { frac: 0.28, laneOffset: 16, radius: 52, spin: 1, strength: 0.45, pattern: 'stationary', danger: false },
                { frac: 0.66, laneOffset: -18, radius: 50, spin: -1, strength: 0.52, pattern: 'oscillating', driftAxis: 'y', driftAmp: 18, driftSpeed: 0.8, danger: false }
            ],
            tideConfig: {
                moonPhaseName: 'First Quarter',
                moonIllumination: 0.50,
                tidalPullLabel: 'Rising Neap',
                maxFloodRisePx: 160,
                closures: [
                    { frac: 0.22, halfSpan: 34, blockedLane: 'bottom', safeLane: 'top', triggerProgress: 0.38, warningLead: 0.16, label: 'Shallows Wash' },
                    { frac: 0.56, halfSpan: 32, blockedLane: 'full', safeLane: null, triggerProgress: 0.84, warningLead: 0.16, label: 'Shelf Ford' }
                ]
            },
            thermalConfig: {
                normalDuration: 11.0,
                warmDuration: 11.0,
                coolDuration: 12.0,
                warmTargetDelta: 8.0,
                coolTargetDelta: -6.5,
                changeRate: 1.35,
                initialNextExtreme: 'cool'
            },
            thermalZones: []
        },
        {
            id: 3,
            name: 'Thermal Trails',
            subtitle: 'Double-hairpin Z-switchback through steaming kelp trails',
            objective: 'Guide the Kelp Press Tank through warm thermal vents and swirling trails to the beacon.',
            difficulty: 3,
            difficultyLabel: 'Moderate',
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
                    { x: 720, y: 515, height: 48, blades: 3, phase: 0.7 },
                    { x: 765, y: 648, height: 88, blades: 3, phase: 1.9 },
                    { x: 1085, y: 644, height: 86, blades: 4, phase: 2.8 }
                ],
                shells: [
                    { x: 505, y: 676, scale: 0.95, kind: 'spiral', angle: -0.25 },
                    { x: 715, y: 674, scale: 1.0, kind: 'scallop', angle: 0.2 },
                    { x: 1040, y: 672, scale: 0.9, kind: 'starfish', angle: -0.15 }
                ]
            },
            routeSpec: {
                start: { x: 150, y: 550 },
                segments: [
                    S.uphill(410, 65),
                    S.uneven(315, -20, 0.8),
                    S.switchback(150, -125),
                    S.uphill(-455, 45),
                    S.switchback(-165, -105),
                    S.downhill(355, 55),
                    S.straight(345)
                ],
                checkpointFractions: [0.25, 0.54, 0.82],
                obstacleSpecs: [
                    { frac: 0.16, lane: 1, kind: 'rock', label: 'Kelp Boulder', width: 22, height: 16 },
                    { frac: 0.34, lane: -1, kind: 'arch', label: 'Kelp Overhang', width: 24, height: 14, cargoOnly: true },
                    { frac: 0.62, lane: 1, kind: 'rock', label: 'Basalt Knob', width: 24, height: 16 },
                    { frac: 0.88, lane: -1, kind: 'arch', label: 'Buoy Spar', width: 22, height: 14, cargoOnly: true }
                ],
                blockedSpecs: [
                    { frac: 0.45, blockedLane: 'top', label: 'Reef Barrier' }
                ]
            },
            tidepools: [
                { x: 370, y: 644, rx: 110, ry: 20 },
                { x: 910, y: 646, rx: 105, ry: 19 }
            ],
            platforms: [
                { x: 640, y: 515, width: 165, height: 22 },
                { x: 860, y: 270, width: 150, height: 22 }
            ],
            eddies: [
                { frac: 0.22, laneOffset: 18, radius: 52, spin: 1, strength: 0.54, pattern: 'stationary', danger: false },
                { frac: 0.50, laneOffset: -18, radius: 54, spin: -1, strength: 0.62, pattern: 'oscillating', driftAxis: 'y', driftAmp: 22, driftSpeed: 0.9, danger: false },
                { frac: 0.74, laneOffset: -24, radius: 46, spin: 1, strength: 0.70, pattern: 'pulsing', driftSpeed: 1.0, danger: true }
            ],
            tideConfig: {
                moonPhaseName: 'Waxing Gibbous',
                moonIllumination: 0.72,
                tidalPullLabel: 'Moderate Tide',
                maxFloodRisePx: 175,
                closures: [
                    { frac: 0.25, halfSpan: 34, blockedLane: 'bottom', safeLane: 'top', triggerProgress: 0.36, warningLead: 0.16, label: 'Kelp Basin' },
                    { frac: 0.54, halfSpan: 34, blockedLane: 'top', safeLane: 'bottom', triggerProgress: 0.62, warningLead: 0.16, label: 'Swell Channel' },
                    { frac: 0.82, halfSpan: 30, blockedLane: 'full', safeLane: null, triggerProgress: 0.86, warningLead: 0.16, label: 'Lower Causeway' }
                ]
            },
            thermalConfig: {
                normalDuration: 9.5,
                warmDuration: 13.5,
                coolDuration: 10.5,
                warmTargetDelta: 11.5,
                coolTargetDelta: -7.5,
                changeRate: 1.5,
                initialNextExtreme: 'warm'
            },
            thermalZones: [
                { x: 480, y: 495, width: 110, height: 48, deltaTemp: 5.5 }
            ]
        },
        {
            id: 4,
            name: 'Twisting Switchbacks',
            subtitle: 'Steep double-switchback across warm seabed terraces',
            objective: 'Balance the Thermal Vent Core around sharp switchbacks and overhead steam arches.',
            difficulty: 4,
            difficultyLabel: 'Challenging',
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
                    { x: 365, y: 545, height: 38, blades: 2, phase: 1.3 },
                    { x: 905, y: 340, height: 42, blades: 2, phase: 2.1 },
                    { x: 990, y: 646, height: 78, blades: 3, phase: 2.7 }
                ],
                shells: [
                    { x: 385, y: 672, scale: 0.95, kind: 'starfish', angle: 0.18 },
                    { x: 805, y: 674, scale: 1.0, kind: 'spiral', angle: -0.2 },
                    { x: 1060, y: 670, scale: 0.9, kind: 'scallop', angle: 0.12 }
                ]
            },
            routeSpec: {
                start: { x: 145, y: 560 },
                segments: [
                    S.uphill(395, 90),
                    S.downhill(315, 65),
                    S.switchback(160, -145),
                    S.uneven(-440, -60, 0.85),
                    S.switchback(-160, -135),
                    S.uneven(325, 25, 0.78),
                    S.uphill(390, 40)
                ],
                checkpointFractions: [0.24, 0.53, 0.81],
                obstacleSpecs: [
                    { frac: 0.17, lane: -1, kind: 'rock', label: 'Vent Rock', width: 24, height: 16 },
                    { frac: 0.35, lane: 1, kind: 'arch', label: 'Steam Arch', width: 24, height: 14, cargoOnly: true },
                    { frac: 0.63, lane: -1, kind: 'rock', label: 'Fissure Slab', width: 24, height: 16 },
                    { frac: 0.87, lane: 1, kind: 'rock', label: 'Basalt Ridge', width: 22, height: 16 }
                ],
                blockedSpecs: [
                    { frac: 0.47, blockedLane: 'bottom', label: 'Fissure Block' },
                    { frac: 0.74, blockedLane: 'top', label: 'Vent Gate' }
                ]
            },
            tidepools: [
                { x: 260, y: 644, rx: 95, ry: 18 },
                { x: 640, y: 646, rx: 120, ry: 22 }
            ],
            platforms: [
                { x: 290, y: 545, width: 140, height: 22 },
                { x: 830, y: 340, width: 145, height: 22 }
            ],
            eddies: [
                { frac: 0.20, laneOffset: -18, radius: 50, spin: -1, strength: 0.60, pattern: 'oscillating', driftAxis: 'x', driftAmp: 22, driftSpeed: 0.95, danger: false },
                { frac: 0.46, laneOffset: 24, radius: 48, spin: 1, strength: 0.76, pattern: 'orbiting', driftAmp: 18, driftSpeed: 0.85, danger: true },
                { frac: 0.78, laneOffset: -16, radius: 52, spin: -1, strength: 0.66, pattern: 'pulsing', driftSpeed: 1.1, danger: false }
            ],
            tideConfig: {
                moonPhaseName: 'Full Harvest Moon',
                moonIllumination: 0.96,
                tidalPullLabel: 'Strong Spring',
                maxFloodRisePx: 190,
                closures: [
                    { frac: 0.24, halfSpan: 34, blockedLane: 'bottom', safeLane: 'top', triggerProgress: 0.34, warningLead: 0.16, label: 'Terrace Apron' },
                    { frac: 0.53, halfSpan: 32, blockedLane: 'bottom', safeLane: 'top', triggerProgress: 0.60, warningLead: 0.16, label: 'Steam Trench' },
                    { frac: 0.81, halfSpan: 30, blockedLane: 'full', safeLane: null, triggerProgress: 0.85, warningLead: 0.16, label: 'Tidal Sluice' }
                ]
            },
            thermalConfig: {
                normalDuration: 8.5,
                warmDuration: 14.0,
                coolDuration: 12.5,
                warmTargetDelta: 12.5,
                coolTargetDelta: -8.5,
                changeRate: 1.65,
                initialNextExtreme: 'warm'
            },
            thermalZones: [
                { x: 580, y: 610, width: 120, height: 50, deltaTemp: 6.5 }
            ]
        },
        {
            id: 5,
            name: 'Eddy Crossing',
            subtitle: 'Descending and climbing canyon switchbacks through vortex currents',
            objective: 'Steer the Basalt Core Drum safely past swirling gorge eddies before the cove floods.',
            difficulty: 5,
            difficultyLabel: 'Steep',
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
            routeSpec: {
                start: { x: 155, y: 200 },
                segments: [
                    S.downhill(380, 60),
                    S.uneven(340, 20, 0.88),
                    S.switchback(155, 130),
                    S.downhill(-460, 45),
                    S.switchback(-165, 115),
                    S.uphill(710, 45)
                ],
                checkpointFractions: [0.26, 0.55, 0.83],
                obstacleSpecs: [
                    { frac: 0.18, lane: 1, kind: 'rock', label: 'Gorge Stone', width: 24, height: 16 },
                    { frac: 0.36, lane: -1, kind: 'arch', label: 'Riptide Arch', width: 24, height: 14, cargoOnly: true },
                    { frac: 0.62, lane: 1, kind: 'rock', label: 'Surge Rock', width: 24, height: 16 },
                    { frac: 0.76, lane: -1, kind: 'arch', label: 'Timber Piling', width: 24, height: 14, cargoOnly: true },
                    { frac: 0.90, lane: 1, kind: 'rock', label: 'Cove Outcrop', width: 22, height: 16 }
                ],
                blockedSpecs: [
                    { frac: 0.48, blockedLane: 'top', label: 'Basalt Slide' },
                    { frac: 0.70, blockedLane: 'bottom', label: 'Driftwood Jam' }
                ]
            },
            tidepools: [
                { x: 450, y: 646, rx: 110, ry: 20 },
                { x: 880, y: 644, rx: 100, ry: 18 }
            ],
            platforms: [
                { x: 280, y: 370, width: 135, height: 22 },
                { x: 730, y: 482, width: 145, height: 22 }
            ],
            eddies: [
                { frac: 0.16, laneOffset: 18, radius: 52, spin: 1, strength: 0.68, pattern: 'pulsing', driftSpeed: 1.0, danger: false },
                { frac: 0.34, laneOffset: -24, radius: 48, spin: -1, strength: 0.84, pattern: 'oscillating', driftAxis: 'y', driftAmp: 20, driftSpeed: 1.05, danger: true },
                { frac: 0.60, laneOffset: 22, radius: 50, spin: 1, strength: 0.74, pattern: 'orbiting', driftAmp: 20, driftSpeed: 0.9, danger: false },
                { frac: 0.84, laneOffset: 24, radius: 48, spin: -1, strength: 0.88, pattern: 'stationary', danger: true }
            ],
            tideConfig: {
                moonPhaseName: 'Waning Gibbous',
                moonIllumination: 0.80,
                tidalPullLabel: 'Surge Tide',
                maxFloodRisePx: 195,
                closures: [
                    { frac: 0.26, halfSpan: 34, blockedLane: 'bottom', safeLane: 'top', triggerProgress: 0.35, warningLead: 0.16, label: 'Gorge Floor' },
                    { frac: 0.55, halfSpan: 34, blockedLane: 'top', safeLane: 'bottom', triggerProgress: 0.62, warningLead: 0.16, label: 'Eddy Shelf' },
                    { frac: 0.83, halfSpan: 30, blockedLane: 'full', safeLane: null, triggerProgress: 0.84, warningLead: 0.16, label: 'Cove Threshold' }
                ]
            },
            thermalConfig: {
                normalDuration: 8.5,
                warmDuration: 12.0,
                coolDuration: 14.0,
                warmTargetDelta: 10.5,
                coolTargetDelta: -10.5,
                changeRate: 1.75,
                initialNextExtreme: 'cool'
            },
            thermalZones: [
                { x: 450, y: 615, width: 110, height: 45, deltaTemp: -4.0 }
            ]
        },
        {
            id: 6,
            name: 'Rising Moon Tide',
            subtitle: 'Three-tier coastal zig-zag with steep climbs and fast moon-tide surges',
            objective: 'Outpace the surging twilight tide across three switchbacks with the Deep Sonar Buoy.',
            difficulty: 6,
            difficultyLabel: 'Severe',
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
                    { x: 515, y: 435, height: 38, blades: 2, phase: 1.6 },
                    { x: 870, y: 646, height: 78, blades: 3, phase: 2.2 },
                    { x: 1095, y: 644, height: 70, blades: 3, phase: 3.0 }
                ],
                shells: [
                    { x: 245, y: 672, scale: 0.9, kind: 'spiral', angle: 0.14 },
                    { x: 565, y: 674, scale: 0.95, kind: 'starfish', angle: -0.2 },
                    { x: 1030, y: 674, scale: 1.0, kind: 'scallop', angle: 0.18 }
                ]
            },
            routeSpec: {
                start: { x: 160, y: 555 },
                segments: [
                    S.uphill(360, 35),
                    S.uneven(370, -15, 0.9),
                    S.switchback(150, -125),
                    S.uphill(-470, 25),
                    S.switchback(-165, -125),
                    S.uneven(460, -25, 0.92),
                    S.uphill(255, 25)
                ],
                checkpointFractions: [0.2, 0.44, 0.68, 0.88],
                obstacleSpecs: [
                    { frac: 0.14, lane: -1, kind: 'rock', label: 'Trench Spire', width: 24, height: 16 },
                    { frac: 0.30, lane: 1, kind: 'arch', label: 'Deep Overhang', width: 24, height: 14, cargoOnly: true },
                    { frac: 0.51, lane: -1, kind: 'rock', label: 'Slate Block', width: 24, height: 16 },
                    { frac: 0.74, lane: 1, kind: 'arch', label: 'Reef Spar', width: 24, height: 14, cargoOnly: true },
                    { frac: 0.91, lane: -1, kind: 'rock', label: 'Crest Boulder', width: 22, height: 16 }
                ],
                blockedSpecs: [
                    { frac: 0.38, blockedLane: 'bottom', label: 'Trench Gate' },
                    { frac: 0.61, blockedLane: 'top', label: 'Slate Barrier' }
                ]
            },
            tidepools: [
                { x: 350, y: 645, rx: 100, ry: 18 },
                { x: 710, y: 646, rx: 120, ry: 20 }
            ],
            platforms: [
                { x: 460, y: 435, width: 125, height: 20 },
                { x: 910, y: 465, width: 125, height: 20 }
            ],
            eddies: [
                { frac: 0.14, laneOffset: -18, radius: 50, spin: -1, strength: 0.75, pattern: 'stationary', danger: false },
                { frac: 0.32, laneOffset: 24, radius: 48, spin: 1, strength: 0.92, pattern: 'orbiting', driftAmp: 18, driftSpeed: 1.05, danger: true },
                { frac: 0.50, laneOffset: -20, radius: 52, spin: -1, strength: 0.82, pattern: 'pulsing', driftSpeed: 1.2, danger: false },
                { frac: 0.68, laneOffset: -24, radius: 48, spin: 1, strength: 0.96, pattern: 'oscillating', driftAxis: 'y', driftAmp: 22, driftSpeed: 1.15, danger: true },
                { frac: 0.86, laneOffset: 16, radius: 50, spin: -1, strength: 0.84, pattern: 'orbiting', driftAmp: 16, driftSpeed: 1.0, danger: false }
            ],
            tideConfig: {
                moonPhaseName: 'Last Quarter',
                moonIllumination: 0.52,
                tidalPullLabel: 'Deep Surge',
                maxFloodRisePx: 210,
                closures: [
                    { frac: 0.20, halfSpan: 34, blockedLane: 'bottom', safeLane: 'top', triggerProgress: 0.30, warningLead: 0.16, label: 'Sunken Flats' },
                    { frac: 0.44, halfSpan: 34, blockedLane: 'top', safeLane: 'bottom', triggerProgress: 0.55, warningLead: 0.16, label: 'Trench Weir' },
                    { frac: 0.68, halfSpan: 30, blockedLane: 'full', safeLane: null, triggerProgress: 0.80, warningLead: 0.16, label: 'Twilight Ford' }
                ]
            },
            thermalConfig: {
                normalDuration: 7.5,
                warmDuration: 13.0,
                coolDuration: 14.5,
                warmTargetDelta: 11.5,
                coolTargetDelta: -11.5,
                changeRate: 1.85,
                initialNextExtreme: 'cool'
            },
            thermalZones: [
                { x: 620, y: 615, width: 130, height: 45, deltaTemp: -5.5 }
            ]
        },
        {
            id: 7,
            name: 'The Final Coastal Passage',
            subtitle: 'Four-tier master switchback across rough reef causeways and king tides',
            objective: 'Command the Abyssal Bell Rig through maelstrom eddies and king tides to complete the survey.',
            difficulty: 7,
            difficultyLabel: 'Master',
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
                    { x: 690, y: 505, height: 38, blades: 2, phase: 1.9 },
                    { x: 1045, y: 465, height: 36, blades: 2, phase: 2.6 },
                    { x: 1145, y: 644, height: 82, blades: 3, phase: 3.2 }
                ],
                shells: [
                    { x: 225, y: 674, scale: 0.95, kind: 'starfish', angle: -0.15 },
                    { x: 605, y: 676, scale: 1.0, kind: 'scallop', angle: 0.1 },
                    { x: 1020, y: 672, scale: 0.95, kind: 'spiral', angle: -0.25 }
                ]
            },
            routeSpec: {
                start: { x: 160, y: 560 },
                segments: [
                    S.uneven(380, -15, 0.92),
                    S.uphill(360, 25),
                    S.switchback(155, -115),
                    S.uneven(-480, -20, 0.95),
                    S.switchback(-165, -115),
                    S.uphill(480, 20),
                    S.switchback(155, -75),
                    S.uneven(-440, 10, 0.98),
                    S.straight(-275)
                ],
                checkpointFractions: [0.2, 0.44, 0.68, 0.88],
                obstacleSpecs: [
                    { frac: 0.14, lane: 1, kind: 'rock', label: 'Maelstrom Rock', width: 24, height: 16 },
                    { frac: 0.28, lane: -1, kind: 'arch', label: 'Abyssal Beam', width: 24, height: 14, cargoOnly: true },
                    { frac: 0.50, lane: 1, kind: 'rock', label: 'Basalt Fang', width: 24, height: 16 },
                    { frac: 0.63, lane: -1, kind: 'arch', label: 'Vortex Arch', width: 24, height: 14, cargoOnly: true },
                    { frac: 0.78, lane: 1, kind: 'rock', label: 'Tide Boulder', width: 24, height: 16 },
                    { frac: 0.92, lane: -1, kind: 'arch', label: 'Beacon Piling', width: 22, height: 14, cargoOnly: true }
                ],
                blockedSpecs: [
                    { frac: 0.36, blockedLane: 'top', label: 'Reef Blockade' },
                    { frac: 0.56, blockedLane: 'bottom', label: 'Stone Slide' },
                    { frac: 0.83, blockedLane: 'top', label: 'Abyssal Gate' }
                ]
            },
            tidepools: [
                { x: 420, y: 646, rx: 115, ry: 20 },
                { x: 860, y: 646, rx: 115, ry: 20 }
            ],
            platforms: [
                { x: 640, y: 505, width: 115, height: 20 },
                { x: 990, y: 465, width: 115, height: 20 }
            ],
            eddies: [
                { frac: 0.12, laneOffset: 18, radius: 48, spin: 1, strength: 0.84, pattern: 'pulsing', driftSpeed: 1.25, danger: false },
                { frac: 0.26, laneOffset: -24, radius: 48, spin: -1, strength: 1.02, pattern: 'orbiting', driftAmp: 18, driftSpeed: 1.15, danger: true },
                { frac: 0.44, laneOffset: 22, radius: 50, spin: 1, strength: 0.90, pattern: 'oscillating', driftAxis: 'diag', driftAmp: 22, driftSpeed: 1.1, danger: false },
                { frac: 0.58, laneOffset: 24, radius: 48, spin: -1, strength: 1.08, pattern: 'pulsing', driftSpeed: 1.35, danger: true },
                { frac: 0.74, laneOffset: -20, radius: 50, spin: 1, strength: 0.94, pattern: 'orbiting', driftAmp: 20, driftSpeed: 1.2, danger: false },
                { frac: 0.90, laneOffset: -24, radius: 46, spin: -1, strength: 1.12, pattern: 'oscillating', driftAxis: 'y', driftAmp: 20, driftSpeed: 1.25, danger: true }
            ],
            tideConfig: {
                moonPhaseName: 'King New Moon',
                moonIllumination: 0.12,
                tidalPullLabel: 'King Perigee',
                maxFloodRisePx: 225,
                closures: [
                    { frac: 0.20, halfSpan: 34, blockedLane: 'bottom', safeLane: 'top', triggerProgress: 0.28, warningLead: 0.16, label: 'Reef Basin' },
                    { frac: 0.44, halfSpan: 34, blockedLane: 'top', safeLane: 'bottom', triggerProgress: 0.52, warningLead: 0.16, label: 'Maelstrom Weir' },
                    { frac: 0.68, halfSpan: 30, blockedLane: 'full', safeLane: null, triggerProgress: 0.78, warningLead: 0.16, label: 'Abyssal Walk' },
                    { frac: 0.88, halfSpan: 28, blockedLane: 'full', safeLane: null, triggerProgress: 0.90, warningLead: 0.14, label: 'Beacon Spit' }
                ]
            },
            thermalConfig: {
                normalDuration: 7.0,
                warmDuration: 14.5,
                coolDuration: 14.5,
                warmTargetDelta: 13.5,
                coolTargetDelta: -11.5,
                changeRate: 2.0,
                initialNextExtreme: 'warm'
            },
            thermalZones: [
                { x: 380, y: 615, width: 120, height: 45, deltaTemp: 7.5 },
                { x: 780, y: 615, width: 120, height: 45, deltaTemp: -6.0 }
            ]
        }
    ];

    /**
     * Converts route-relative obstacle and blocked-section specs into world-space AABBs.
     * @param {Object} route
     * @param {Object} routeSpec
     * @param {number} levelId
     * @returns {{ obstacles: Array<Object>, blockedSections: Array<Object> }}
     */
    function buildRouteCollisions(route, routeSpec, levelId) {
        const obstacles = [];
        const blockedSections = [];

        const obsSpecs = Array.isArray(routeSpec.obstacleSpecs) ? routeSpec.obstacleSpecs : [];
        for (let i = 0; i < obsSpecs.length; i++) {
            const spec = obsSpecs[i];
            const dist = route.totalLength * spec.frac;
            const sample = Path.sampleAtDistance(route, dist);
            const laneOffset = spec.lane * (spec.cargoOnly ? 16 : 25);
            const cx = sample.x + sample.normalX * laneOffset;
            const cy = sample.y + sample.normalY * laneOffset + (spec.cargoOnly ? 2 : 0);
            const w = spec.width || 22;
            const h = spec.height || 16;

            obstacles.push({
                id: 'lvl' + levelId + '_obs_' + i,
                kind: spec.kind || 'rock',
                label: spec.label || 'Rock',
                cargoOnly: Boolean(spec.cargoOnly),
                x: cx - w / 2,
                y: cy - h / 2,
                width: w,
                height: h,
                cx: cx,
                cy: cy
            });
        }

        const blockSpecs = Array.isArray(routeSpec.blockedSpecs) ? routeSpec.blockedSpecs : [];
        for (let i = 0; i < blockSpecs.length; i++) {
            const b = blockSpecs[i];
            const dist = route.totalLength * b.frac;
            const sample = Path.sampleAtDistance(route, dist);
            const sideSign = b.blockedLane === 'top' ? -1 : 1;
            const cx = sample.x + sample.normalX * (sideSign * 11);
            const cy = sample.y + sample.normalY * (sideSign * 11);

            blockedSections.push({
                id: 'lvl' + levelId + '_block_' + i,
                dist: dist,
                halfSpan: 14,
                blockedLane: b.blockedLane || 'top',
                label: b.label || 'Blocked',
                x: cx - 12,
                y: cy - 10,
                width: 24,
                height: 20,
                cx: cx,
                cy: cy,
                normalX: sample.normalX,
                normalY: sample.normalY,
                tangentX: sample.tangentX,
                tangentY: sample.tangentY
            });
        }

        return { obstacles: obstacles, blockedSections: blockedSections };
    }

    // Pre-build smooth switchback routes and expose spawn/goalZone/windingPath/obstacles
    for (let i = 0; i < LEVEL_DEFINITIONS.length; i++) {
        const def = LEVEL_DEFINITIONS[i];
        def.route = Path.buildRoute(def.routeSpec);
        const colData = buildRouteCollisions(def.route, def.routeSpec, def.id);
        def.obstacles = colData.obstacles;
        def.blockedSections = colData.blockedSections;
        def.spawn = { x: def.route.start.x, y: def.route.start.y };
        def.goalZone = {
            x: def.route.end.x,
            y: def.route.end.y,
            radius: Math.max(26, 36 - i * 1.5)
        };
        def.windingPath = def.route.samples;
    }

    function getLevel(levelNumber) {
        const clamped = Math.max(1, Math.min(LEVEL_DEFINITIONS.length, levelNumber | 0));
        return LEVEL_DEFINITIONS[clamped - 1];
    }

    function getTotalLevels() {
        return LEVEL_DEFINITIONS.length;
    }

    function getCurrentLevelData() {
        return getLevel(State.level);
    }

    function loadLevel(levelNumber) {
        const levelData = getLevel(levelNumber);
        const tc = levelData.thermalConfig || {};
        State.level = levelData.id;
        State.score = 0;
        State.tideTimer = levelData.tideDuration;
        State.temperature = levelData.baseTemperature;
        State.thermalPhase = 'normal';
        State.thermalNextExtreme = tc.initialNextExtreme === 'cool' ? 'cool' : 'warm';
        State.thermalPhaseTimer = 0;
        State.expansionLevel = 0;
        State.contractionLevel = 0;
        State.thermalFactor = 0;
        State.thermometerFill = Math.max(0, Math.min(1, (levelData.baseTemperature - 4) / 34));
        State.rigScaleMultiplier = 1;
        State.pendulumLengthMultiplier = 1;
        State.thermalDampingFactor = 1;
        State.thermalStabilityOffset = 0;
        State.pathDistance = 0;
        State.pathTotalDistance = levelData.route.totalLength;
        State.pathDistanceMeters = 0;
        State.pathTotalMeters = levelData.route.totalMeters;
        State.pathProgress = 0;
        State.pathLateralOffset = 0;
        State.pathSlopeDeg = levelData.route.samples[0] ? levelData.route.samples[0].slopeDeg : 0;
        State.pathCurvature = 0;
        State.pathRoughness = levelData.route.samples[0] ? levelData.route.samples[0].roughness : 0;
        State.pathSegmentType = levelData.route.samples[0] ? levelData.route.samples[0].segmentType : 'straight';
        State.checkpointsReached = 0;
        State.totalCheckpoints = levelData.route.checkpoints.length;
        State.reachedCheckpointIds = [];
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

        if (Tidepool.Tide && typeof Tidepool.Tide.resetForLevel === 'function') {
            Tidepool.Tide.resetForLevel(levelData);
        }

        if (Tidepool.Eddies && typeof Tidepool.Eddies.resetForLevel === 'function') {
            Tidepool.Eddies.resetForLevel(levelData);
        }

        if (Tidepool.Scoring && typeof Tidepool.Scoring.resetForLevel === 'function') {
            Tidepool.Scoring.resetForLevel();
        }

        if (Tidepool.Particles && typeof Tidepool.Particles.clear === 'function') {
            Tidepool.Particles.clear();
        }

        if (Tidepool.Player && typeof Tidepool.Player.reset === 'function') {
            Tidepool.Player.reset(levelData.spawn);
        }

        return levelData;
    }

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
