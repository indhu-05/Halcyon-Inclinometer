/**
 * levels.js
 * Seven-level progression architecture and coastal environment renderer
 * for Tidepool Eddy Inclinometer.
 */
(function (global) {
    'use strict';

    const Tidepool = (global.Tidepool = global.Tidepool || {});
    const { CONFIG, State, StateActions } = Tidepool;

    /**
     * Seven progressively challenging tidepool levels.
     * Phase 02 will populate full hazard behaviors, eddy forces, and scoring triggers.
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
            waterTint: { top: '#5cc2cc', mid: '#1c7c8c', deep: '#0e3c54' },
            spawn: { x: 170, y: 340 },
            goalZone: { x: 1120, y: 310, radius: 36 },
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
            waterTint: { top: '#50b4c4', mid: '#176e80', deep: '#0c344a' },
            spawn: { x: 150, y: 420 },
            goalZone: { x: 1130, y: 240, radius: 34 },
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
            waterTint: { top: '#43a4b5', mid: '#146073', deep: '#0a2b3f' },
            spawn: { x: 140, y: 300 },
            goalZone: { x: 1135, y: 420, radius: 32 },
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
            waterTint: { top: '#3c96a8', mid: '#125368', deep: '#092438' },
            spawn: { x: 140, y: 480 },
            goalZone: { x: 1140, y: 210, radius: 32 },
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
            waterTint: { top: '#33879b', mid: '#10475c', deep: '#071d2e' },
            spawn: { x: 135, y: 260 },
            goalZone: { x: 1145, y: 500, radius: 30 },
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
            waterTint: { top: '#2b7387', mid: '#0c3a4d', deep: '#051624' },
            spawn: { x: 130, y: 500 },
            goalZone: { x: 1150, y: 190, radius: 28 },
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
            waterTint: { top: '#235e72', mid: '#092e3f', deep: '#03101a' },
            spawn: { x: 125, y: 360 },
            goalZone: { x: 1155, y: 360, radius: 26 },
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
     * Draws the layered coastal backdrop, water column, seabed, ledges,
     * and placeholder Phase 02 eddy/goal markers.
     * @param {CanvasRenderingContext2D} ctx
     * @param {Object} levelData
     * @param {number} time - Elapsed seconds for subtle wave animation
     */
    function renderScene(ctx, levelData, time) {
        const { LOGICAL_WIDTH: W, LOGICAL_HEIGHT: H } = CONFIG.CANVAS;
        const { WATER_SURFACE_Y, SEABED_Y } = CONFIG.ENVIRONMENT;
        const { PALETTE } = CONFIG;

        // 1. Coastal sky above waterline
        const skyGrad = ctx.createLinearGradient(0, 0, 0, WATER_SURFACE_Y + 12);
        skyGrad.addColorStop(0, PALETTE.SKY_TOP);
        skyGrad.addColorStop(1, PALETTE.SKY_HORIZON);
        ctx.fillStyle = skyGrad;
        ctx.fillRect(0, 0, W, WATER_SURFACE_Y + 12);

        // Soft distant coastal sun glow
        ctx.save();
        const sunGrad = ctx.createRadialGradient(W * 0.78, 44, 8, W * 0.78, 44, 150);
        sunGrad.addColorStop(0, 'rgba(255, 245, 214, 0.9)');
        sunGrad.addColorStop(1, 'rgba(255, 245, 214, 0)');
        ctx.fillStyle = sunGrad;
        ctx.fillRect(W * 0.5, 0, W * 0.5, WATER_SURFACE_Y + 20);
        ctx.restore();

        // 2. Tidepool water column gradient
        const waterGrad = ctx.createLinearGradient(0, WATER_SURFACE_Y, 0, H);
        waterGrad.addColorStop(0, levelData.waterTint.top);
        waterGrad.addColorStop(0.45, levelData.waterTint.mid);
        waterGrad.addColorStop(1, levelData.waterTint.deep);
        ctx.fillStyle = waterGrad;
        ctx.fillRect(0, WATER_SURFACE_Y, W, H - WATER_SURFACE_Y);

        // 3. Subtle underwater caustic light rays
        ctx.save();
        ctx.globalAlpha = 0.08;
        ctx.fillStyle = '#ffffff';
        for (let i = 0; i < 5; i++) {
            const sway = Math.sin(time * 0.5 + i * 1.4) * 26;
            const baseX = 160 + i * 240 + sway;
            ctx.beginPath();
            ctx.moveTo(baseX, WATER_SURFACE_Y);
            ctx.lineTo(baseX + 75, WATER_SURFACE_Y);
            ctx.lineTo(baseX + 165, SEABED_Y);
            ctx.lineTo(baseX - 20, SEABED_Y);
            ctx.closePath();
            ctx.fill();
        }
        ctx.restore();

        // 4. Animated surface swell & seafoam ribbon
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(0, WATER_SURFACE_Y);
        for (let x = 0; x <= W; x += 24) {
            const waveY = WATER_SURFACE_Y + Math.sin(x * 0.015 + time * 1.6) * 4.5;
            ctx.lineTo(x, waveY);
        }
        ctx.lineTo(W, WATER_SURFACE_Y - 12);
        ctx.lineTo(0, WATER_SURFACE_Y - 12);
        ctx.closePath();
        ctx.fillStyle = 'rgba(244, 251, 253, 0.25)';
        ctx.fill();

        ctx.beginPath();
        for (let x = 0; x <= W; x += 24) {
            const waveY = WATER_SURFACE_Y + Math.sin(x * 0.015 + time * 1.6) * 4.5;
            if (x === 0) ctx.moveTo(x, waveY);
            else ctx.lineTo(x, waveY);
        }
        ctx.strokeStyle = PALETTE.FOAM;
        ctx.lineWidth = 2.2;
        ctx.stroke();
        ctx.restore();

        // 5. Coastal sandy seabed contour
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(0, SEABED_Y);
        for (let x = 0; x <= W; x += 40) {
            const dune = Math.sin(x * 0.01 + levelData.id) * 8 + Math.cos(x * 0.024) * 4;
            ctx.lineTo(x, SEABED_Y + dune);
        }
        ctx.lineTo(W, H);
        ctx.lineTo(0, H);
        ctx.closePath();
        const sandGrad = ctx.createLinearGradient(0, SEABED_Y - 10, 0, H);
        sandGrad.addColorStop(0, PALETTE.SAND_LIGHT);
        sandGrad.addColorStop(1, PALETTE.SAND_DARK);
        ctx.fillStyle = sandGrad;
        ctx.fill();
        ctx.restore();

        // 6. Placeholder eddy rings (visual preview for Phase 02 mechanics)
        ctx.save();
        for (let i = 0; i < levelData.eddies.length; i++) {
            const eddy = levelData.eddies[i];
            const pulse = 1 + Math.sin(time * 2 + i) * 0.04;
            ctx.strokeStyle = 'rgba(134, 211, 224, 0.22)';
            ctx.lineWidth = 1.5;
            ctx.setLineDash([8, 8]);
            ctx.beginPath();
            ctx.arc(eddy.x, eddy.y, eddy.radius * pulse, time * eddy.spin, time * eddy.spin + Math.PI * 1.85);
            ctx.stroke();
        }
        ctx.restore();

        // 7. Coastal basalt shelf platforms (chamfered rock silhouette)
        ctx.save();
        for (let i = 0; i < levelData.platforms.length; i++) {
            const p = levelData.platforms[i];
            const bevel = 6;
            ctx.fillStyle = PALETTE.ROCK_BASE;
            ctx.beginPath();
            ctx.moveTo(p.x + bevel, p.y);
            ctx.lineTo(p.x + p.width - bevel, p.y);
            ctx.lineTo(p.x + p.width, p.y + bevel);
            ctx.lineTo(p.x + p.width, p.y + p.height - bevel);
            ctx.lineTo(p.x + p.width - bevel, p.y + p.height);
            ctx.lineTo(p.x + bevel, p.y + p.height);
            ctx.lineTo(p.x, p.y + p.height - bevel);
            ctx.lineTo(p.x, p.y + bevel);
            ctx.closePath();
            ctx.fill();

            ctx.fillStyle = PALETTE.ROCK_HIGHLIGHT;
            ctx.fillRect(p.x + bevel, p.y + 2, p.width - bevel * 2, 5);
        }
        ctx.restore();

        // 8. Destination beacon buoy placeholder
        if (levelData.goalZone) {
            const g = levelData.goalZone;
            const bob = Math.sin(time * 2.2) * 3;
            ctx.save();
            ctx.strokeStyle = 'rgba(212, 163, 74, 0.45)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(g.x, g.y + bob, g.radius, 0, Math.PI * 2);
            ctx.stroke();

            ctx.fillStyle = 'rgba(212, 163, 74, 0.14)';
            ctx.fill();
            ctx.restore();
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
