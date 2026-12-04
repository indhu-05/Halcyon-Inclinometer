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
        const stability = Math.max(0, Math.min(100, Math.round(State.balanceStability)));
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
        const loadPct = Math.max(0, Math.min(100, Math.round(State.loadStability)));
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
     * Renders a sleek bottom-center route distance and checkpoint progress pill.
     * @param {CanvasRenderingContext2D} ctx
     */
    function renderRouteProgressPill(ctx) {
        const { LOGICAL_WIDTH: W, LOGICAL_HEIGHT: H } = CONFIG.CANVAS;
        const { PALETTE } = CONFIG;

        const pillW = 380;
        const pillH = 38;
        const pillX = (W - pillW) / 2;
        const pillY = H - pillH - 14;

        drawPanel(ctx, pillX, pillY, pillW, pillH);

        const distM = Math.max(0, Math.round(State.pathDistanceMeters || 0));
        const totalM = Math.max(1, Math.round(State.pathTotalMeters || 1));
        const pct = Math.max(0, Math.min(100, State.pathProgress || 0));

        ctx.fillStyle = PALETTE.TEXT_MUTED;
        ctx.font = '600 11px "Segoe UI", sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText('DIST', pillX + 14, pillY + 23);

        ctx.fillStyle = PALETTE.TEXT_LIGHT;
        ctx.font = '700 12px "Segoe UI", sans-serif';
        ctx.fillText(distM + ' / ' + totalM + ' m', pillX + 48, pillY + 23);

        // Route progress track
        const barX = pillX + 136;
        const barY = pillY + 15;
        const barW = 110;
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
        ctx.fillText('CP ' + reached + '/' + totalCp, pillX + 258, pillY + 23);

        const dotStartX = pillX + 312;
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
    }

    /**
     * Renders a minimal collision or unsafe-tilt warning pill below the top HUD bar.
     * @param {CanvasRenderingContext2D} ctx
     */
    function renderUnsafeWarningBanner(ctx) {
        if (State.gameStatus !== CONFIG.STATUS.PLAYING) return;

        const col = State.collision;
        const hasCollisionAlert = col && (col.flashTimer > 0 || col.recoveryTimer > 0.45) && col.lastMessage;
        const hasTiltAlert = State.unsafeTiltWarning || State.balanceZone === 'critical';

        if (!hasCollisionAlert && !hasTiltAlert) return;

        const { LOGICAL_WIDTH: W } = CONFIG.CANVAS;
        const pulse = 0.76 + 0.24 * Math.sin(State.elapsedTime * 11);

        let message = '';
        let isCritical = State.balanceZone === 'critical';

        if (hasCollisionAlert) {
            message = col.lastMessage;
            if (col.recoveryTimer > 0.1) {
                message += ' \u00B7 RECOVERING';
            }
            if (col.lastType === 'cargo_obstacle' || col.lastType === 'blocked_section') {
                isCritical = true;
            }
        } else {
            message = isCritical
                ? 'UNSAFE CARGO TILT \u2014 COUNTER-STEER TO STABILIZE'
                : 'CARGO BALANCE CAUTION \u2014 EASE TURNS';
        }

        const pillW = 380;
        const pillH = 26;
        const pillX = (W - pillW) / 2;
        const pillY = 74;

        ctx.save();
        ctx.globalAlpha *= pulse;
        ctx.fillStyle = isCritical ? 'rgba(138, 34, 30, 0.9)' : 'rgba(122, 86, 20, 0.86)';
        ctx.strokeStyle = isCritical ? '#eb5e55' : '#f2c14e';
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
            drawAnimatedOverlayCard(ctx, t.readyAlpha, 560, 214, function (cardX, cardY) {
                ctx.fillStyle = PALETTE.BRASS;
                ctx.font = '700 12px "Segoe UI", sans-serif';
                ctx.fillText('COASTAL SURVEY \u00B7 LEVEL ' + levelData.id + ' OF ' + Levels.getTotalLevels(), W / 2, cardY + 36);

                ctx.fillStyle = PALETTE.TEXT_LIGHT;
                ctx.font = '700 30px "Segoe UI", sans-serif';
                ctx.fillText(CONFIG.GAME_TITLE, W / 2, cardY + 76);

                ctx.fillStyle = PALETTE.TEXT_MUTED;
                ctx.font = '400 15px "Segoe UI", sans-serif';
                ctx.fillText(levelData.name + ' \u2014 ' + State.cargo.name + ' (' + State.cargo.weightKg.toFixed(1) + ' kg)', W / 2, cardY + 108);

                ctx.fillStyle = PALETTE.FOAM;
                ctx.font = '600 15px "Segoe UI", sans-serif';
                ctx.fillText('Press SPACE or Tap to Launch  \u00B7  Move: WASD / Arrows', W / 2, cardY + 154);

                ctx.fillStyle = PALETTE.TEXT_MUTED;
                ctx.font = '400 13px "Segoe UI", sans-serif';
                ctx.fillText('Pause: P / Esc   \u00B7   Reset: R', W / 2, cardY + 184);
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

        if (t.statusBannerAlpha > 0.01) {
            drawAnimatedOverlayCard(ctx, t.statusBannerAlpha, 480, 148, function (cardX, cardY) {
                const label = State.gameStatus.toUpperCase().replace('_', ' ');
                ctx.fillStyle = PALETTE.BRASS;
                ctx.font = '700 26px "Segoe UI", sans-serif';
                ctx.fillText(label, W / 2, cardY + 62);

                ctx.fillStyle = PALETTE.TEXT_MUTED;
                ctx.font = '400 15px "Segoe UI", sans-serif';
                ctx.fillText('Press R to Reset', W / 2, cardY + 104);
            });
        }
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

        const topY = 16;
        const panelH = 52;

        ctx.save();
        ctx.globalAlpha = hudAlpha;

        // 1. Score panel
        drawPanel(ctx, 20, topY, 112, panelH);
        ctx.fillStyle = PALETTE.TEXT_MUTED;
        ctx.font = '600 10px "Segoe UI", sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText('SCORE', 30, topY + 18);
        ctx.fillStyle = PALETTE.TEXT_LIGHT;
        ctx.font = '700 19px "Segoe UI", sans-serif';
        ctx.fillText(String(State.score).padStart(5, '0'), 30, topY + 41, 92);

        // 2. Level panel
        drawPanel(ctx, 142, topY, 196, panelH);
        ctx.fillStyle = PALETTE.TEXT_MUTED;
        ctx.font = '600 10px "Segoe UI", sans-serif';
        ctx.fillText('LEVEL ' + State.level + ' / ' + Levels.getTotalLevels(), 152, topY + 18);
        ctx.fillStyle = PALETTE.TEXT_LIGHT;
        ctx.font = '700 15px "Segoe UI", sans-serif';
        ctx.fillText(levelData.name, 152, topY + 40, 176);

        // 3. Balance Meter & Tilt Angle
        renderBalanceGauge(ctx, 348, topY, 252, panelH);

        // 4. Cargo Weight & Load Stability
        renderCargoGauge(ctx, 610, topY, 232, panelH);

        // 5. Visual Thermometer & Warm-Phase Expansion Indicator
        renderTemperatureGauge(ctx, 852, topY, 168, panelH);

        // 6. Tide Timer panel
        drawPanel(ctx, 1030, topY, 118, panelH);
        ctx.fillStyle = PALETTE.TEXT_MUTED;
        ctx.font = '600 10px "Segoe UI", sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText('TIDE TIMER', 1040, topY + 18);
        ctx.fillStyle = PALETTE.BRASS;
        ctx.font = '700 17px "Segoe UI", sans-serif';
        ctx.fillText(formatTideTime(State.tideTimer), 1040, topY + 41, 98);

        // 7. Game Status badge
        drawPanel(ctx, 1158, topY, 102, panelH);
        ctx.fillStyle = PALETTE.TEXT_MUTED;
        ctx.font = '600 10px "Segoe UI", sans-serif';
        ctx.fillText('STATUS', 1168, topY + 18);
        ctx.fillStyle = State.gameStatus === CONFIG.STATUS.PLAYING ? '#8de99b' : PALETTE.TEXT_LIGHT;
        ctx.font = '700 13px "Segoe UI", sans-serif';
        ctx.fillText(State.gameStatus.toUpperCase().replace('_', ' '), 1168, topY + 40, 82);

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
