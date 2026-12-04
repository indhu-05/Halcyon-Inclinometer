/**
 * hud.js
 * Coastal-themed Heads-Up Display renderer for Tidepool Eddy Inclinometer.
 * Reads centralized GameState to display score, level, balance, temperature,
 * tide timer, status, and smoothly animated state transition overlays.
 */
(function (global) {
    'use strict';

    const Tidepool = (global.Tidepool = global.Tidepool || {});
    const { CONFIG, State, Levels } = Tidepool;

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
     */
    function drawPanel(ctx, x, y, w, h) {
        ctx.fillStyle = CONFIG.PALETTE.HUD_BG;
        ctx.strokeStyle = CONFIG.PALETTE.HUD_BORDER;
        ctx.lineWidth = 1.5;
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
     * Renders the inclinometer balance dial and readout.
     * @param {CanvasRenderingContext2D} ctx
     * @param {number} x
     * @param {number} y
     * @param {number} w
     * @param {number} h
     */
    function renderBalanceGauge(ctx, x, y, w, h) {
        drawPanel(ctx, x, y, w, h);

        const { PALETTE } = CONFIG;
        ctx.fillStyle = PALETTE.TEXT_MUTED;
        ctx.font = '600 11px "Segoe UI", sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText('INCLINOMETER', x + 12, y + 18);

        const formattedTilt = (State.balance >= 0 ? '+' : '') + State.balance.toFixed(1) + '\u00B0';
        ctx.fillStyle = PALETTE.TEXT_LIGHT;
        ctx.font = '700 15px "Segoe UI", sans-serif';
        ctx.textAlign = 'right';
        ctx.fillText(formattedTilt, x + w - 12, y + 20);

        const barX = x + 12;
        const barY = y + 32;
        const barW = w - 24;
        const barH = 7;

        ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
        traceRoundedRect(ctx, barX, barY, barW, barH, 4);
        ctx.fill();

        const center = barX + barW / 2;
        const norm = Math.max(-1, Math.min(1, State.balance / CONFIG.PHYSICS.MAX_TILT_DEG));
        const markerX = center + norm * (barW / 2 - 4);

        ctx.fillStyle = PALETTE.BRASS;
        ctx.beginPath();
        ctx.arc(markerX, barY + barH / 2, 5, 0, Math.PI * 2);
        ctx.fill();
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
                ctx.fillText(levelData.name + ' \u2014 ' + levelData.subtitle, W / 2, cardY + 108);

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
        drawPanel(ctx, 20, topY, 150, panelH);
        ctx.fillStyle = PALETTE.TEXT_MUTED;
        ctx.font = '600 11px "Segoe UI", sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText('SCORE', 32, topY + 18);
        ctx.fillStyle = PALETTE.TEXT_LIGHT;
        ctx.font = '700 20px "Segoe UI", sans-serif';
        ctx.fillText(String(State.score).padStart(5, '0'), 32, topY + 41);

        // 2. Level panel
        drawPanel(ctx, 184, topY, 270, panelH);
        ctx.fillStyle = PALETTE.TEXT_MUTED;
        ctx.font = '600 11px "Segoe UI", sans-serif';
        ctx.fillText('LEVEL ' + State.level + ' / ' + Levels.getTotalLevels(), 196, topY + 18);
        ctx.fillStyle = PALETTE.TEXT_LIGHT;
        ctx.font = '700 16px "Segoe UI", sans-serif';
        ctx.fillText(levelData.name, 196, topY + 40);

        // 3. Inclinometer Balance Gauge
        renderBalanceGauge(ctx, 468, topY, 220, panelH);

        // 4. Water Temperature panel
        drawPanel(ctx, 702, topY, 170, panelH);
        ctx.fillStyle = PALETTE.TEXT_MUTED;
        ctx.font = '600 11px "Segoe UI", sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText('WATER TEMP', 714, topY + 18);
        ctx.fillStyle = PALETTE.FOAM;
        ctx.font = '700 18px "Segoe UI", sans-serif';
        ctx.fillText(State.temperature.toFixed(1) + ' \u00B0C', 714, topY + 41);

        // 5. Tide Timer panel
        drawPanel(ctx, 886, topY, 175, panelH);
        ctx.fillStyle = PALETTE.TEXT_MUTED;
        ctx.font = '600 11px "Segoe UI", sans-serif';
        ctx.fillText('TIDE TIMER', 898, topY + 18);
        ctx.fillStyle = PALETTE.BRASS;
        ctx.font = '700 18px "Segoe UI", sans-serif';
        ctx.fillText(formatTideTime(State.tideTimer), 898, topY + 41);

        // 6. Game Status badge
        drawPanel(ctx, 1075, topY, 185, panelH);
        ctx.fillStyle = PALETTE.TEXT_MUTED;
        ctx.font = '600 11px "Segoe UI", sans-serif';
        ctx.fillText('STATUS', 1087, topY + 18);
        ctx.fillStyle = State.gameStatus === CONFIG.STATUS.PLAYING ? '#8de99b' : PALETTE.TEXT_LIGHT;
        ctx.font = '700 15px "Segoe UI", sans-serif';
        ctx.fillText(State.gameStatus.toUpperCase().replace('_', ' '), 1087, topY + 40);

        // 7. Smooth state transition overlays
        renderStatusOverlay(ctx, levelData);

        ctx.restore();
    }

    Tidepool.HUD = {
        render
    };
})(window);
