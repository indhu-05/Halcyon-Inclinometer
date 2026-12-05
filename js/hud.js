/**
 * hud.js
 * Coastal-themed Heads-Up Display renderer for Tidepool Eddy Inclinometer.
 * Displays score, level, color-coded balance meter & tilt angle, cargo weight &
 * load stability meter, water temperature, tide timer, status, and unsafe tilt warnings.
 */
(function (global) {
    'use strict';

    const Tidepool = (global.Tidepool = global.Tidepool || {});
    const { CONFIG, State, Levels, Temperature } = Tidepool;

    // Smooth visual interpolation cache for HUD meters and score counters
    const hudAnim = {
        levelId: -1,
        score: 0,
        balanceStability: 100,
        loadStability: 100,
        routePct: 0,
        tideProgress: 0
    };

    function updateHudSmoothing() {
        const dt = Math.min(0.05, Math.max(0.001, State.deltaTime || 0.016));
        const targetScore = State.score || 0;
        const targetBal = typeof State.balanceStability === 'number' ? State.balanceStability : 100;
        const targetLoad = typeof State.loadStability === 'number' ? State.loadStability : 100;
        const targetRoute = State.pathProgress || 0;
        const targetTide = State.tide ? (State.tide.progress || 0) : 0;

        if (
            hudAnim.levelId !== State.level ||
            State.elapsedTime < 0.08 ||
            (targetScore === 0 && targetRoute === 0 && State.gameStatus === CONFIG.STATUS.READY)
        ) {
            hudAnim.levelId = State.level;
            hudAnim.score = targetScore;
            hudAnim.balanceStability = targetBal;
            hudAnim.loadStability = targetLoad;
            hudAnim.routePct = targetRoute;
            hudAnim.tideProgress = targetTide;
            return;
        }

        const fastStep = Math.min(1, dt * 10);
        const barStep = Math.min(1, dt * 12);
        hudAnim.score += (targetScore - hudAnim.score) * fastStep;
        hudAnim.balanceStability += (targetBal - hudAnim.balanceStability) * barStep;
        hudAnim.loadStability += (targetLoad - hudAnim.loadStability) * barStep;
        hudAnim.routePct += (targetRoute - hudAnim.routePct) * barStep;
        hudAnim.tideProgress += (targetTide - hudAnim.tideProgress) * barStep;
    }

    /**
     * Traces a rounded rectangle path with fallback for older Canvas 2D contexts.
     * @param {CanvasRenderingContext2D} ctx
     * @param {number} x
     * @param {number} y
     * @param {number} w
     * @param {number} h
     * @param {number} r
     */
    function traceRoundedRect(ctx, x, y, w, h, r) {
        ctx.beginPath();
        if (typeof ctx.roundRect === 'function') {
            ctx.roundRect(x, y, w, h, r);
            return;
        }
        const radius = Math.min(r, w / 2, h / 2);
        ctx.moveTo(x + radius, y);
        ctx.lineTo(x + w - radius, y);
        ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
        ctx.lineTo(x + w, y + h - radius);
        ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
        ctx.lineTo(x + radius, y + h);
        ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
        ctx.lineTo(x, y + radius);
        ctx.quadraticCurveTo(x, y, x + radius, y);
        ctx.closePath();
    }

    /**
     * Draws a compact rounded pill container for a HUD metric.
     * @param {CanvasRenderingContext2D} ctx
     * @param {number} x
     * @param {number} y
     * @param {number} w
     * @param {number} h
     * @param {string} [strokeOverride]
     * @param {number} [lineWidth=1.5]
     */
    function drawPanel(ctx, x, y, w, h, strokeOverride, lineWidth) {
        ctx.fillStyle = CONFIG.PALETTE.HUD_BG;
        ctx.strokeStyle = strokeOverride || CONFIG.PALETTE.HUD_BORDER;
        ctx.lineWidth = typeof lineWidth === 'number' ? lineWidth : 1.5;
        traceRoundedRect(ctx, x, y, w, h, 10);
        ctx.fill();
        ctx.stroke();
    }

    /**
     * Formats seconds as MM:SS for the tide timer display.
     * @param {number} totalSeconds
     * @returns {string}
     */
    function formatTideTime(totalSeconds) {
        const clamped = Math.max(0, Math.ceil(totalSeconds));
        const mins = Math.floor(clamped / 60);
        const secs = clamped % 60;
        return String(mins).padStart(2, '0') + ':' + String(secs).padStart(2, '0');
    }

    /**
     * Returns HUD indicator color for a stability percentage or zone.
     * @param {string} zone - 'safe' | 'moderate' | 'critical'
     * @returns {string}
     */
    function getStabilityColor(zone) {
        if (zone === 'critical') return '#eb5e55';
        if (zone === 'moderate') return '#f2c14e';
        return '#4cd98a';
    }

    /**
     * Resolves status zone ('safe' | 'moderate' | 'critical') from a 0..100 value.
     * @param {number} pct
     * @returns {string}
     */
    function getZoneFromPercent(pct) {
        if (pct < CONFIG.PHYSICS.STABILITY_MODERATE_MIN) return 'critical';
        if (pct < CONFIG.PHYSICS.STABILITY_SAFE_MIN) return 'moderate';
        return 'safe';
    }

    /**
     * Draws a clean horizontal green/yellow/red stability progress bar with zone ticks.
     * @param {CanvasRenderingContext2D} ctx
     * @param {number} barX
     * @param {number} barY
     * @param {number} barW
     * @param {number} barH
     * @param {number} pct
     * @param {string} color
     */
    function drawStabilityBar(ctx, barX, barY, barW, barH, pct, color) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
        traceRoundedRect(ctx, barX, barY, barW, barH, 4.5);
        ctx.fill();

        if (pct > 0) {
            const fillW = Math.max(barH, (barW * pct) / 100);
            ctx.fillStyle = color;
            traceRoundedRect(ctx, barX, barY, Math.min(barW, fillW), barH, 4.5);
            ctx.fill();
        }

        ctx.strokeStyle = 'rgba(13, 40, 54, 0.65)';
        ctx.lineWidth = 1.4;
        const critX = barX + barW * 0.25;
        const safeX = barX + barW * 0.6;
        ctx.beginPath();
        ctx.moveTo(critX, barY + 1);
        ctx.lineTo(critX, barY + barH - 1);
        ctx.moveTo(safeX, barY + 1);
        ctx.lineTo(safeX, barY + barH - 1);
        ctx.stroke();
    }

    /**
     * Renders the color-coded balance stability meter (green/yellow/red) and tilt angle.
     * @param {CanvasRenderingContext2D} ctx
     * @param {number} x
     * @param {number} y
     * @param {number} w
     * @param {number} h
     */
    function renderBalanceGauge(ctx, x, y, w, h) {
        const isCritical = State.balanceZone === 'critical';
        const isModerate = State.balanceZone === 'moderate';
        const border = isCritical
            ? 'rgba(235, 94, 85, 0.85)'
            : isModerate
                ? 'rgba(242, 193, 78, 0.65)'
                : CONFIG.PALETTE.HUD_BORDER;

        drawPanel(ctx, x, y, w, h, border, isCritical ? 2 : 1.5);

        const { PALETTE } = CONFIG;
        const stability = Math.max(0, Math.min(100, Math.round(hudAnim.balanceStability)));
        const zoneColor = getStabilityColor(State.balanceZone);

        ctx.fillStyle = PALETTE.TEXT_MUTED;
        ctx.font = '600 11px "Segoe UI", sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText('BALANCE', x + 12, y + 18);

        ctx.fillStyle = zoneColor;
        ctx.font = '700 12px "Segoe UI", sans-serif';
        ctx.fillText(stability + '%', x + 70, y + 18);

        const formattedTilt = (State.balance >= 0 ? '+' : '') + State.balance.toFixed(1) + '\u00B0';
        ctx.fillStyle = PALETTE.TEXT_LIGHT;
        ctx.font = '700 13px "Segoe UI", sans-serif';
        ctx.textAlign = 'right';
        ctx.fillText('TILT ' + formattedTilt, x + w - 12, y + 19);

        drawStabilityBar(ctx, x + 12, y + 31, w - 24, 9, stability, zoneColor);
    }

    /**
     * Renders the cargo weight indicator, load stability percentage, and status indicator.
     * @param {CanvasRenderingContext2D} ctx
     * @param {number} x
     * @param {number} y
     * @param {number} w
     * @param {number} h
     */
    function renderCargoGauge(ctx, x, y, w, h) {
        const { PALETTE } = CONFIG;
        const loadPct = Math.max(0, Math.min(100, Math.round(hudAnim.loadStability)));
        const loadZone = getZoneFromPercent(loadPct);
        const loadColor = getStabilityColor(loadZone);
        const isUnsafe = State.unsafeTiltWarning;

        const border = loadZone === 'critical' || isUnsafe
            ? 'rgba(235, 94, 85, 0.85)'
            : loadZone === 'moderate'
                ? 'rgba(242, 193, 78, 0.65)'
                : PALETTE.HUD_BORDER;

        drawPanel(ctx, x, y, w, h, border, isUnsafe ? 2 : 1.5);

        // Status dot
        ctx.fillStyle = loadColor;
        ctx.beginPath();
        ctx.arc(x + 16, y + 14, 4, 0, Math.PI * 2);
        ctx.fill();

        const weightText = State.cargo.weightKg.toFixed(1) + ' kg';
        ctx.fillStyle = PALETTE.TEXT_MUTED;
        ctx.font = '600 11px "Segoe UI", sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText('CARGO', x + 25, y + 18);

        ctx.fillStyle = PALETTE.SAND_LIGHT;
        ctx.font = '700 13px "Segoe UI", sans-serif';
        ctx.fillText(weightText, x + 70, y + 18);

        ctx.fillStyle = loadColor;
        ctx.font = '700 12px "Segoe UI", sans-serif';
        ctx.textAlign = 'right';
        ctx.fillText('LOAD ' + loadPct + '%', x + w - 12, y + 18);

        drawStabilityBar(ctx, x + 12, y + 31, w - 24, 9, loadPct, loadColor);
    }

    /**
     * Renders the visual thermometer, current temperature, and expansion/contraction indicators.
     * @param {CanvasRenderingContext2D} ctx
     * @param {number} x
     * @param {number} y
     * @param {number} w
     * @param {number} h
     */
    function renderTemperatureGauge(ctx, x, y, w, h) {
        const { PALETTE } = CONFIG;
        const exp = State.expansionLevel || 0;
        const con = State.contractionLevel || 0;
        const isWarm = State.thermalPhase === 'warm' || exp > 0.2;
        const isCool = !isWarm && (State.thermalPhase === 'cool' || con > 0.2);

        const border = isWarm
            ? 'rgba(242, 153, 74, 0.8)'
            : isCool
                ? 'rgba(114, 210, 240, 0.82)'
                : PALETTE.HUD_BORDER;

        drawPanel(ctx, x, y, w, h, border, (isWarm || isCool) ? 1.8 : 1.5);

        // Visual Thermometer (bulb + smooth column)
        const thermX = x + 17;
        const tubeW = 6;
        const tubeTop = y + 9;
        const tubeH = 26;
        const bulbY = tubeTop + tubeH + 4;
        const bulbR = 5.5;

        const normTemp = typeof State.thermometerFill === 'number'
            ? Math.max(0, Math.min(1, State.thermometerFill))
            : Temperature && typeof Temperature.getNormalizedTemperature === 'function'
                ? Temperature.getNormalizedTemperature()
                : Math.max(0, Math.min(1, (State.temperature - 4) / 34));

        const fluidColor = isWarm ? '#f2994a' : isCool ? '#72d2f0' : '#6cc0c8';
        const glowColor = isWarm ? '#f7c96b' : isCool ? '#a3e4f7' : PALETTE.FOAM;

        // Thermometer glass housing
        ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
        ctx.strokeStyle = 'rgba(190, 219, 227, 0.55)';
        ctx.lineWidth = 1.2;
        traceRoundedRect(ctx, thermX - tubeW / 2, tubeTop, tubeW, tubeH + 2, 3);
        ctx.fill();
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(thermX, bulbY, bulbR, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Mercury / thermal fluid column
        const fillH = Math.max(3, tubeH * normTemp);
        const fillTop = tubeTop + tubeH - fillH;
        ctx.fillStyle = fluidColor;
        traceRoundedRect(ctx, thermX - (tubeW - 2) / 2, fillTop, tubeW - 2, fillH + 3, 2);
        ctx.fill();

        ctx.beginPath();
        ctx.arc(thermX, bulbY, bulbR - 1.5, 0, Math.PI * 2);
        ctx.fill();

        // Subtle thermometer scale ticks
        ctx.strokeStyle = 'rgba(190, 219, 227, 0.45)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(thermX + 4.5, tubeTop + 5);
        ctx.lineTo(thermX + 7.5, tubeTop + 5);
        ctx.moveTo(thermX + 4.5, tubeTop + 14);
        ctx.lineTo(thermX + 7.5, tubeTop + 14);
        ctx.moveTo(thermX + 4.5, tubeTop + 23);
        ctx.lineTo(thermX + 7.5, tubeTop + 23);
        ctx.stroke();

        // Top row: label + WARM / COOL / NORM phase pill
        ctx.fillStyle = PALETTE.TEXT_MUTED;
        ctx.font = '600 10px "Segoe UI", sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText('TEMP', x + 31, y + 18);

        const badgeW = 46;
        const badgeH = 15;
        const badgeX = x + w - badgeW - 9;
        const badgeY = y + 7;
        ctx.fillStyle = isWarm
            ? 'rgba(242, 153, 74, 0.25)'
            : isCool
                ? 'rgba(114, 210, 240, 0.24)'
                : 'rgba(154, 209, 222, 0.14)';
        ctx.strokeStyle = isWarm ? '#f7c96b' : isCool ? '#72d2f0' : 'rgba(154, 209, 222, 0.35)';
        ctx.lineWidth = 1;
        traceRoundedRect(ctx, badgeX, badgeY, badgeW, badgeH, 999);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = isWarm ? '#f7c96b' : isCool ? '#a3e4f7' : PALETTE.TEXT_MUTED;
        ctx.font = '700 9px "Segoe UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(isWarm ? 'WARM' : isCool ? 'COOL' : 'NORM', badgeX + badgeW / 2, badgeY + 10.5);

        // Bottom row: temperature value + expansion/contraction readout
        ctx.fillStyle = glowColor;
        ctx.font = '700 16px "Segoe UI", sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(State.temperature.toFixed(1) + '\u00B0C', x + 31, y + 41, 74);

        if (exp > 0.04) {
            ctx.fillStyle = '#f7c96b';
            ctx.font = '700 10px "Segoe UI", sans-serif';
            ctx.textAlign = 'right';
            ctx.fillText('+' + Math.round(exp * 100) + '% EXP', x + w - 9, y + 40, 52);
        } else if (con > 0.04) {
            ctx.fillStyle = '#72d2f0';
            ctx.font = '700 10px "Segoe UI", sans-serif';
            ctx.textAlign = 'right';
            ctx.fillText('-' + Math.round(con * 100) + '% CON', x + w - 9, y + 40, 52);
        }
    }

    /**
     * Renders the moon-phase disc indicator, moon-tide countdown timer,
     * and vertical rising tide-level meter in ocean-blue coastal styling.
     * @param {CanvasRenderingContext2D} ctx
     * @param {number} x
     * @param {number} y
     * @param {number} w
     * @param {number} h
     */
    function renderMoonTidePanel(ctx, x, y, w, h) {
        const { PALETTE } = CONFIG;
        const tide = State.tide || {};
        const remaining = typeof State.tideTimer === 'number' ? State.tideTimer : 0;
        const progress = Math.max(0, Math.min(1, tide.progress || 0));
        const levelPct = Math.round(progress * 100);
        const illum = Math.max(0.05, Math.min(1, typeof tide.moonIllumination === 'number' ? tide.moonIllumination : 0.4));
        const urgent = Boolean(tide.urgentWarning) || remaining <= ((CONFIG.TIDE && CONFIG.TIDE.CRITICAL_TIMER_SEC) || 8);
        const caution = !urgent && (Boolean(tide.warningActive) || remaining <= ((CONFIG.TIDE && CONFIG.TIDE.URGENT_TIMER_SEC) || 18));

        const border = urgent
            ? 'rgba(125, 211, 252, 0.92)'
            : caution
                ? 'rgba(56, 189, 248, 0.78)'
                : PALETTE.HUD_BORDER;

        drawPanel(ctx, x, y, w, h, border, (urgent || caution) ? 1.8 : 1.5);

        // 1. Moon-phase icon (clipped lit moon disc)
        const mx = x + 21;
        const my = y + h / 2;
        const mr = 12;

        ctx.save();
        ctx.fillStyle = '#102c3d';
        ctx.strokeStyle = 'rgba(186, 230, 253, 0.55)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(mx, my, mr, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Clip interior to shade lunar illumination phase accurately
        ctx.beginPath();
        ctx.arc(mx, my, mr - 1, 0, Math.PI * 2);
        ctx.clip();

        ctx.fillStyle = '#f6efd8';
        ctx.beginPath();
        ctx.arc(mx, my, mr - 0.5, 0, Math.PI * 2);
        ctx.fill();

        // Shadow mask offset based on illumination fraction (1 = full, 0 = new)
        const shadowOffsetX = (illum - 0.5) * 2 * (mr * 1.9);
        ctx.fillStyle = '#133447';
        ctx.beginPath();
        ctx.arc(mx - shadowOffsetX, my, mr * 1.05, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // 2. Moon-Tide Label, Countdown & Moon Phase Name
        const textLeft = x + 40;
        const meterW = 10;
        const meterX = x + w - meterW - 10;
        const meterY = y + 8;
        const meterH = h - 16;

        ctx.fillStyle = (urgent || caution) ? '#7dd3fc' : PALETTE.TEXT_MUTED;
        ctx.font = '700 9.5px "Segoe UI", sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText('MOON TIDE', textLeft, y + 17);

        const pulseAlpha = urgent ? (0.68 + 0.32 * Math.sin(State.elapsedTime * 10)) : 1;
        ctx.save();
        ctx.globalAlpha *= pulseAlpha;
        ctx.fillStyle = urgent ? '#fb923c' : (caution ? '#7dd3fc' : PALETTE.BRASS);
        ctx.font = '700 17px "Segoe UI", sans-serif';
        ctx.textAlign = 'right';
        ctx.fillText(formatTideTime(remaining), meterX - 8, y + 23);
        ctx.restore();

        ctx.fillStyle = '#bae6fd';
        ctx.font = '600 10px "Segoe UI", sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText((tide.moonPhaseName || 'Crescent') + ' \u00B7 ' + levelPct + '%', textLeft, y + 40, (meterX - 8) - textLeft);

        // 3. Visual Rising Tide-Level Meter (vertical coastal water gauge)
        ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
        traceRoundedRect(ctx, meterX, meterY, meterW, meterH, 4);
        ctx.fill();

        if (progress > 0.01) {
            const fillH = Math.max(4, meterH * progress);
            const fillY = meterY + meterH - fillH;
            ctx.fillStyle = urgent ? '#38bdf8' : '#0ea5e9';
            traceRoundedRect(ctx, meterX, fillY, meterW, fillH, 4);
            ctx.fill();

            // Tiny seafoam water crest line inside meter
            ctx.fillStyle = '#e0f2fe';
            ctx.fillRect(meterX + 1, fillY, meterW - 2, 2);
        }

        ctx.strokeStyle = 'rgba(186, 230, 253, 0.5)';
        ctx.lineWidth = 1;
        traceRoundedRect(ctx, meterX, meterY, meterW, meterH, 4);
        ctx.stroke();
    }

    /**
     * Renders a sleek bottom-center route distance and checkpoint progress pill.
     * @param {CanvasRenderingContext2D} ctx
     */
    function renderRouteProgressPill(ctx) {
        const { LOGICAL_WIDTH: W, LOGICAL_HEIGHT: H } = CONFIG.CANVAS;
        const { PALETTE } = CONFIG;

        const pillW = 360;
        const currentW = 150;
        const gap = 10;
        const totalW = pillW + gap + currentW;
        const pillH = 38;
        const pillX = (W - totalW) / 2;
        const pillY = H - pillH - 14;

        drawPanel(ctx, pillX, pillY, pillW, pillH);

        const distM = Math.max(0, Math.round(State.pathDistanceMeters || 0));
        const totalM = Math.max(1, Math.round(State.pathTotalMeters || 1));
        const pct = Math.max(0, Math.min(100, hudAnim.routePct || 0));

        ctx.fillStyle = PALETTE.TEXT_MUTED;
        ctx.font = '600 11px "Segoe UI", sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText('DIST', pillX + 12, pillY + 23);

        ctx.fillStyle = PALETTE.TEXT_LIGHT;
        ctx.font = '700 12px "Segoe UI", sans-serif';
        ctx.fillText(distM + ' / ' + totalM + ' m', pillX + 44, pillY + 23);

        // Route progress track
        const barX = pillX + 130;
        const barY = pillY + 15;
        const barW = 98;
        const barH = 8;

        ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
        traceRoundedRect(ctx, barX, barY, barW, barH, 4);
        ctx.fill();

        if (pct > 0) {
            const fillW = Math.max(barH, (barW * pct) / 100);
            ctx.fillStyle = PALETTE.BRASS;
            traceRoundedRect(ctx, barX, barY, Math.min(barW, fillW), barH, 4);
            ctx.fill();
        }

        // Checkpoint progress label & indicator dots
        const reached = State.checkpointsReached || 0;
        const totalCp = State.totalCheckpoints || 0;

        ctx.fillStyle = PALETTE.TEXT_MUTED;
        ctx.font = '600 11px "Segoe UI", sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText('CP ' + reached + '/' + totalCp, pillX + 240, pillY + 23);

        const dotStartX = pillX + 292;
        for (let i = 0; i < totalCp; i++) {
            const isReached = i < reached;
            const dx = dotStartX + i * 15;
            const dy = pillY + 19;
            ctx.fillStyle = isReached ? '#4cd98a' : 'rgba(255, 255, 255, 0.2)';
            ctx.strokeStyle = isReached ? '#a9f5b4' : 'rgba(154, 209, 222, 0.45)';
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.arc(dx, dy, 4.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
        }

        // Compact Tidepool Current Direction & Strength indicator beside route progress
        renderCurrentPill(ctx, pillX + pillW + gap, pillY, currentW, pillH);
    }

    /**
     * Renders the current direction vector needle and eddy strength pill.
     */
    function renderCurrentPill(ctx, x, y, w, h) {
        const { PALETTE } = CONFIG;
        const ed = State.eddies || {};
        const intensity = Math.max(0, Math.min(1, (ed.currentIntensity || 0) / 1.15));
        const inDanger = Boolean(ed.inDangerZone);
        const inEddy = Boolean(ed.inEddy);

        drawPanel(ctx, x, y, w, h);

        if (inDanger) {
            ctx.save();
            ctx.strokeStyle = 'rgba(249, 115, 22, 0.85)';
            ctx.lineWidth = 1.6;
            traceRoundedRect(ctx, x + 0.5, y + 0.5, w - 1, h - 1, 10);
            ctx.stroke();
            ctx.restore();
        }

        // Direction compass dial
        const cx = x + 20;
        const cy = y + h / 2;
        const dialR = 11;

        ctx.save();
        ctx.fillStyle = inDanger ? 'rgba(234, 88, 12, 0.25)' : 'rgba(56, 189, 248, 0.14)';
        ctx.strokeStyle = inDanger ? '#fb923c' : (inEddy ? '#67e8f9' : 'rgba(154, 209, 222, 0.45)');
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.arc(cx, cy, dialR, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        if (intensity > 0.04) {
            const rad = ((ed.flowAngleDeg || 0) * Math.PI) / 180;
            const tipX = cx + Math.cos(rad) * 7.5;
            const tipY = cy + Math.sin(rad) * 7.5;
            const tailX = cx - Math.cos(rad) * 5;
            const tailY = cy - Math.sin(rad) * 5;

            ctx.strokeStyle = inDanger ? '#fdba74' : '#67e8f9';
            ctx.lineWidth = 2;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(tailX, tailY);
            ctx.lineTo(tipX, tipY);
            ctx.stroke();

            ctx.fillStyle = inDanger ? '#fb923c' : '#a5f3fc';
            ctx.beginPath();
            ctx.arc(tipX, tipY, 2.2, 0, Math.PI * 2);
            ctx.fill();
        } else {
            ctx.fillStyle = 'rgba(154, 209, 222, 0.55)';
            ctx.beginPath();
            ctx.arc(cx, cy, 2.2, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.restore();

        // Current label & strength bar
        const statusText = inDanger ? 'VORTEX' : (inEddy ? 'EDDY' : 'CALM');
        ctx.fillStyle = inDanger ? '#fdba74' : (inEddy ? '#67e8f9' : PALETTE.TEXT_MUTED);
        ctx.font = '700 10px "Segoe UI", sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText('FLOW ' + statusText, x + 38, y + 15);

        const barX = x + 38;
        const barY = y + 22;
        const barW = w - 50;
        const barH = 6;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
        traceRoundedRect(ctx, barX, barY, barW, barH, 3);
        ctx.fill();

        if (intensity > 0.02) {
            ctx.fillStyle = inDanger ? '#f97316' : (intensity > 0.55 ? '#38bdf8' : '#2dd4bf');
            traceRoundedRect(ctx, barX, barY, Math.max(barH, barW * intensity), barH, 3);
            ctx.fill();
        }
    }

    /**
     * Renders a minimal collision or unsafe-tilt warning pill below the top HUD bar.
     * @param {CanvasRenderingContext2D} ctx
     */
    function renderUnsafeWarningBanner(ctx) {
        if (State.gameStatus !== CONFIG.STATUS.PLAYING) return;

        const col = State.collision;
        const ed = State.eddies;
        const tide = State.tide;
        const hz = State.hazards;
        const hasCollisionAlert = col && (col.flashTimer > 0 || col.recoveryTimer > 0.45) && col.lastMessage;
        const hasTideWarning = tide && (tide.warningActive || tide.urgentWarning) && tide.warningMessage;
        const hasDangerEddy = ed && ed.inDangerZone;
        const hasTiltAlert = State.unsafeTiltWarning || State.balanceZone === 'critical';
        const hasNearbyHazard = hz && hz.nearbyCount > 0 && hz.warningText;

        if (!hasCollisionAlert && !hasTideWarning && !hasDangerEddy && !hasTiltAlert && !hasNearbyHazard) return;

        const { LOGICAL_WIDTH: W } = CONFIG.CANVAS;
        const pulse = 0.76 + 0.24 * Math.sin(State.elapsedTime * 11);

        let message = '';
        let isCritical = State.balanceZone === 'critical';
        let isOceanAlert = false;
        let isCautionOnly = false;

        if (hasCollisionAlert) {
            message = col.lastMessage;
            if (col.recoveryTimer > 0.1) {
                message += ' \u00B7 RECOVERING';
            }
            if (col.lastType === 'cargo_obstacle' || col.lastType === 'blocked_section') {
                isCritical = true;
            }
            if (col.lastType === 'blocked_section' && message.indexOf('FLOODED') !== -1) {
                isOceanAlert = true;
            }
        } else if (hasTideWarning && (tide.urgentWarning || !hasTiltAlert)) {
            message = tide.warningMessage;
            isOceanAlert = true;
            isCritical = Boolean(tide.urgentWarning);
        } else if (hasDangerEddy) {
            message = ed.dangerMessage || 'DANGER EDDY CORE \u2014 STEER OUT OF TURBULENT VORTEX!';
            isCritical = true;
        } else if (hasTiltAlert) {
            message = isCritical
                ? 'UNSAFE CARGO TILT \u2014 COUNTER-STEER TO STABILIZE'
                : 'CARGO BALANCE CAUTION \u2014 EASE TURNS';
        } else if (hasNearbyHazard) {
            message = 'NEARBY HAZARD: ' + hz.warningText;
            isCautionOnly = true;
            if (hz.nearestKind === 'eddy_danger' || hz.nearestKind === 'tide_warning') {
                isOceanAlert = true;
            }
        }

        const pillW = 410;
        const pillH = 26;
        const pillX = (W - pillW) / 2;
        const pillY = 74;

        ctx.save();
        ctx.globalAlpha *= isCautionOnly ? 0.92 : pulse;
        if (isOceanAlert) {
            ctx.fillStyle = isCritical ? 'rgba(12, 68, 102, 0.94)' : 'rgba(14, 84, 112, 0.9)';
            ctx.strokeStyle = isCritical ? '#7dd3fc' : '#38bdf8';
        } else {
            ctx.fillStyle = isCritical ? 'rgba(138, 34, 30, 0.9)' : 'rgba(122, 86, 20, 0.86)';
            ctx.strokeStyle = isCritical ? '#eb5e55' : '#f2c14e';
        }
        ctx.lineWidth = 1.5;
        traceRoundedRect(ctx, pillX, pillY, pillW, pillH, 999);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.font = '700 11px "Segoe UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(message, W / 2, pillY + 17, pillW - 24);
        ctx.restore();
    }

    /**
     * Draws a smoothly faded & subtly scaled modal card.
     * @param {CanvasRenderingContext2D} ctx
     * @param {number} alpha
     * @param {number} cardW
     * @param {number} cardH
     * @param {Function} drawContent
     */
    function drawAnimatedOverlayCard(ctx, alpha, cardW, cardH, drawContent) {
        if (alpha <= 0.01) return;

        const { LOGICAL_WIDTH: W, LOGICAL_HEIGHT: H } = CONFIG.CANVAS;
        const cardX = (W - cardW) / 2;
        const cardY = (H - cardH) / 2 + 12;
        const slideOffset = (1 - alpha) * 14;
        const scale = 0.96 + alpha * 0.04;

        ctx.save();
        ctx.globalAlpha = alpha;

        // Soft backdrop scrim
        ctx.fillStyle = 'rgba(10, 32, 44, 0.28)';
        ctx.fillRect(0, 0, W, H);

        ctx.translate(W / 2, cardY + cardH / 2 + slideOffset);
        ctx.scale(scale, scale);
        ctx.translate(-W / 2, -(cardY + cardH / 2));

        ctx.fillStyle = 'rgba(13, 40, 54, 0.88)';
        ctx.strokeStyle = 'rgba(212, 163, 74, 0.6)';
        ctx.lineWidth = 2;
        traceRoundedRect(ctx, cardX, cardY, cardW, cardH, 16);
        ctx.fill();
        ctx.stroke();

        ctx.textAlign = 'center';
        drawContent(cardX, cardY);

        ctx.restore();
    }

    /**
     * Renders smoothly interpolated Ready, Paused, and terminal status overlays.
     * @param {CanvasRenderingContext2D} ctx
     * @param {Object} levelData
     */
    function renderStatusOverlay(ctx, levelData) {
        const { LOGICAL_WIDTH: W } = CONFIG.CANVAS;
        const { PALETTE } = CONFIG;
        const t = State.transition;

        if (t.readyAlpha > 0.01) {
            drawAnimatedOverlayCard(ctx, t.readyAlpha, 600, 232, function (cardX, cardY) {
                ctx.fillStyle = PALETTE.BRASS;
                ctx.font = '700 12px "Segoe UI", sans-serif';
                ctx.fillText('COASTAL SURVEY \u00B7 LEVEL ' + levelData.id + ' OF ' + Levels.getTotalLevels() + ' (' + (levelData.difficultyLabel || ('Tier ' + levelData.difficulty)) + ')', W / 2, cardY + 34);

                ctx.fillStyle = PALETTE.TEXT_LIGHT;
                ctx.font = '700 28px "Segoe UI", sans-serif';
                ctx.fillText(levelData.name, W / 2, cardY + 70);

                ctx.fillStyle = '#bae6fd';
                ctx.font = '400 13.5px "Segoe UI", sans-serif';
                ctx.fillText(levelData.objective || levelData.subtitle, W / 2, cardY + 102, 556);

                ctx.fillStyle = PALETTE.TEXT_MUTED;
                ctx.font = '600 13.5px "Segoe UI", sans-serif';
                ctx.fillText(State.cargo.name + ' (' + State.cargo.weightKg.toFixed(1) + ' kg)  \u00B7  Tide ' + levelData.tideDuration + 's', W / 2, cardY + 132);

                ctx.fillStyle = PALETTE.FOAM;
                ctx.font = '600 15px "Segoe UI", sans-serif';
                ctx.fillText('Press SPACE or Tap to Launch  \u00B7  Move: WASD / Arrows', W / 2, cardY + 174);

                ctx.fillStyle = PALETTE.TEXT_MUTED;
                ctx.font = '400 13px "Segoe UI", sans-serif';
                ctx.fillText('Pause: P / Esc   \u00B7   Reset: R', W / 2, cardY + 204);
            });
        }

        if (t.pauseAlpha > 0.01) {
            drawAnimatedOverlayCard(ctx, t.pauseAlpha, 460, 152, function (cardX, cardY) {
                ctx.fillStyle = PALETTE.BRASS;
                ctx.font = '700 26px "Segoe UI", sans-serif';
                ctx.fillText('PAUSED', W / 2, cardY + 58);

                ctx.fillStyle = PALETTE.TEXT_MUTED;
                ctx.font = '400 15px "Segoe UI", sans-serif';
                ctx.fillText('Press SPACE, P, or Tap to Resume', W / 2, cardY + 96);

                ctx.fillStyle = PALETTE.TEXT_MUTED;
                ctx.font = '400 13px "Segoe UI", sans-serif';
                ctx.fillText('Press R to Reset', W / 2, cardY + 124);
            });
        }

        // Terminal completion/failure screens are rendered via interactive HTML modal (#endgame-overlay).
    }

    /**
     * Renders the complete coastal HUD layer onto the Canvas.
     * @param {CanvasRenderingContext2D} ctx
     * @param {Object} levelData
     */
    /**
     * Renders the live Score, saved High Score, and transient bonus/penalty delta tag.
     */
    function renderScorePanel(ctx, x, y, w, h) {
        const { PALETTE } = CONFIG;
        const sc = State.scoring || {};
        const hasEvent = sc.eventTimer > 0 && sc.lastEventText;
        const isBonus = sc.lastEventKind === 'bonus';
        const isPenalty = sc.lastEventKind === 'penalty';

        const border = hasEvent
            ? (isBonus ? 'rgba(76, 217, 138, 0.85)' : isPenalty ? 'rgba(235, 94, 85, 0.85)' : PALETTE.HUD_BORDER)
            : PALETTE.HUD_BORDER;

        drawPanel(ctx, x, y, w, h, border, hasEvent ? 1.8 : 1.5);

        ctx.fillStyle = PALETTE.TEXT_MUTED;
        ctx.font = '600 10px "Segoe UI", sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText('SCORE', x + 10, y + 17);

        if (hasEvent && sc.lastDelta !== 0) {
            const sign = sc.lastDelta > 0 ? '+' : '';
            ctx.fillStyle = isBonus ? '#6ee7b7' : '#fb7185';
            ctx.font = '700 10px "Segoe UI", sans-serif';
            ctx.textAlign = 'right';
            ctx.fillText(sign + sc.lastDelta, x + w - 8, y + 17);
        } else {
            const best = (State.progression && State.progression.bestScores && State.progression.bestScores[String(State.level)]) || 0;
            if (best > 0) {
                ctx.fillStyle = PALETTE.BRASS;
                ctx.font = '700 9px "Segoe UI", sans-serif';
                ctx.textAlign = 'right';
                ctx.fillText('BEST ' + best, x + w - 8, y + 17);
            }
        }

        const displayScore = Math.max(0, Math.round(hudAnim.score));
        ctx.fillStyle = hasEvent && isPenalty ? '#fca5a5' : PALETTE.TEXT_LIGHT;
        ctx.font = '700 19px "Segoe UI", sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(String(displayScore).padStart(5, '0'), x + 10, y + 41, w - 20);
    }

    /**
     * Renders the complete coastal HUD layer onto the Canvas.
     * @param {CanvasRenderingContext2D} ctx
     * @param {Object} levelData
     */
    function render(ctx, levelData) {
        const { PALETTE } = CONFIG;
        const menuAlpha = State.transition ? State.transition.menuAlpha : 0;
        const hudAlpha = Math.max(0, Math.min(1, 1 - menuAlpha));

        if (hudAlpha <= 0.01) {
            return;
        }

        updateHudSmoothing();

        const topY = 16;
        const panelH = 52;

        ctx.save();
        ctx.globalAlpha = hudAlpha;

        // 1. Score & High Score panel
        renderScorePanel(ctx, 20, topY, 110, panelH);

        // 2. Level panel
        drawPanel(ctx, 138, topY, 174, panelH);
        ctx.fillStyle = PALETTE.TEXT_MUTED;
        ctx.font = '600 10px "Segoe UI", sans-serif';
        ctx.fillText('LEVEL ' + State.level + ' / ' + Levels.getTotalLevels(), 148, topY + 18);
        ctx.fillStyle = PALETTE.TEXT_LIGHT;
        ctx.font = '700 14px "Segoe UI", sans-serif';
        ctx.fillText(levelData.name, 148, topY + 40, 154);

        // 3. Balance Meter & Tilt Angle
        renderBalanceGauge(ctx, 320, topY, 236, panelH);

        // 4. Cargo Weight & Load Stability
        renderCargoGauge(ctx, 564, topY, 218, panelH);

        // 5. Visual Thermometer & Warm/Cool Phase Indicator
        renderTemperatureGauge(ctx, 790, topY, 160, panelH);

        // 6. Moon-Phase, Tide Countdown & Rising Tide-Level Meter
        renderMoonTidePanel(ctx, 958, topY, 210, panelH);

        // 7. Game Status badge
        drawPanel(ctx, 1176, topY, 84, panelH);
        ctx.fillStyle = PALETTE.TEXT_MUTED;
        ctx.font = '600 10px "Segoe UI", sans-serif';
        ctx.fillText('STATUS', 1185, topY + 18);
        ctx.fillStyle = State.gameStatus === CONFIG.STATUS.PLAYING ? '#8de99b' : PALETTE.TEXT_LIGHT;
        ctx.font = '700 12px "Segoe UI", sans-serif';
        ctx.fillText(State.gameStatus.toUpperCase().replace('_', ' '), 1185, topY + 40, 68);

        // 8. Route Progress, Unsafe Cargo Tilt Warning Pill & Modal Overlays
        renderRouteProgressPill(ctx);
        renderUnsafeWarningBanner(ctx);
        renderStatusOverlay(ctx, levelData);

        ctx.restore();
    }

    Tidepool.HUD = {
        render
    };
})(window);
