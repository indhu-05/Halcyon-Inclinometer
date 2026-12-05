/**
 * environment.js
 * Modular 2D illustrated coastal cove environment renderer with offscreen caching
 * for smooth performance across all seven levels.
 * Separates cached background/terrain layers, lightweight animated water & sea plants,
 * and subtle foreground depth framing.
 */
(function (global) {
    'use strict';

    const Tidepool = (global.Tidepool = global.Tidepool || {});
    const { CONFIG, State } = Tidepool;

    // Offscreen cache for static per-level environment geometry
    let cacheCanvas = null;
    let cacheCtx = null;
    let cachedLevelId = -1;
    let cachedDpr = 0;
    let cachedVignette = null;
    let cachedVignetteCtx = null;
    let cachedVignetteTint = '';

    /**
     * Resolves merged environment theme settings for a given level.
     * @param {Object} levelData
     * @returns {Object}
     */
    function getTheme(levelData) {
        const { PALETTE } = CONFIG;
        const env = (levelData && levelData.environment) || {};
        return {
            skyTop: env.skyTop || PALETTE.SKY_TOP,
            skyHorizon: env.skyHorizon || PALETTE.SKY_HORIZON,
            sunX: typeof env.sunX === 'number' ? env.sunX : 980,
            sunY: typeof env.sunY === 'number' ? env.sunY : 52,
            cliffBase: env.cliffBase || PALETTE.CLIFF_BASE,
            cliffHighlight: env.cliffHighlight || PALETTE.CLIFF_HIGHLIGHT,
            kelpTint: env.kelpTint || PALETTE.KELP,
            rocks: Array.isArray(env.rocks) ? env.rocks : [],
            plants: Array.isArray(env.plants) ? env.plants : [],
            shells: Array.isArray(env.shells) ? env.shells : []
        };
    }

    /**
     * Draws soft coastal mist clouds in the upper sky band.
     * @param {CanvasRenderingContext2D} ctx
     * @param {number} W
     */
    function drawCoastalClouds(ctx, W) {
        const clouds = [
            { x: W * 0.2, y: 42, scale: 1.0 },
            { x: W * 0.54, y: 34, scale: 0.85 },
            { x: W * 0.86, y: 46, scale: 0.78 }
        ];

        ctx.save();
        ctx.fillStyle = 'rgba(255, 252, 245, 0.42)';
        for (let i = 0; i < clouds.length; i++) {
            const c = clouds[i];
            ctx.beginPath();
            ctx.ellipse(c.x, c.y, 64 * c.scale, 13 * c.scale, 0, 0, Math.PI * 2);
            ctx.ellipse(c.x - 28 * c.scale, c.y + 3, 38 * c.scale, 10 * c.scale, 0, 0, Math.PI * 2);
            ctx.ellipse(c.x + 30 * c.scale, c.y + 4, 42 * c.scale, 9 * c.scale, 0, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.restore();
    }

    /**
     * Draws sheltered cove headlands and natural rock boundary cliffs with
     * soft highlights, rock facets, and cliff-top coastal grass tufts.
     * @param {CanvasRenderingContext2D} ctx
     * @param {Object} theme
     * @param {number} W
     * @param {number} waterY
     * @param {number} seabedY
     */
    function drawCoastalCliffs(ctx, theme, W, waterY, seabedY) {
        const { PALETTE } = CONFIG;

        // Distant sheltered cove headland arches
        ctx.save();
        ctx.fillStyle = PALETTE.CLIFF_FAR;
        ctx.globalAlpha = 0.46;
        ctx.beginPath();
        ctx.moveTo(0, waterY);
        ctx.lineTo(0, waterY - 38);
        ctx.lineTo(145, waterY - 52);
        ctx.lineTo(280, waterY - 26);
        ctx.lineTo(430, waterY - 12);
        ctx.lineTo(540, waterY);
        ctx.closePath();
        ctx.fill();

        ctx.beginPath();
        ctx.moveTo(W, waterY);
        ctx.lineTo(W, waterY - 42);
        ctx.lineTo(W - 155, waterY - 54);
        ctx.lineTo(W - 300, waterY - 22);
        ctx.lineTo(W - 440, waterY - 8);
        ctx.lineTo(W - 520, waterY);
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        // Left & right rocky cove perimeter walls (aligned with 42px playable boundary)
        ctx.save();

        // Subtle inner drop-shadow along cliff walls for depth
        ctx.fillStyle = PALETTE.SHADOW_SOFT;
        ctx.fillRect(38, waterY, 10, seabedY - waterY);
        ctx.fillRect(W - 48, waterY, 10, seabedY - waterY);

        // Left cliff silhouette
        ctx.fillStyle = theme.cliffBase;
        ctx.beginPath();
        ctx.moveTo(0, waterY - 44);
        ctx.lineTo(44, waterY - 32);
        ctx.lineTo(50, waterY + 24);
        ctx.lineTo(38, waterY + 145);
        ctx.lineTo(45, waterY + 295);
        ctx.lineTo(35, seabedY - 36);
        ctx.lineTo(48, seabedY + 14);
        ctx.lineTo(0, seabedY + 24);
        ctx.closePath();
        ctx.fill();

        // Left cliff sunlit top & inner edge highlight
        ctx.fillStyle = theme.cliffHighlight;
        ctx.beginPath();
        ctx.moveTo(0, waterY - 44);
        ctx.lineTo(44, waterY - 32);
        ctx.lineTo(36, waterY - 18);
        ctx.lineTo(0, waterY - 26);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = 'rgba(237, 224, 199, 0.28)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(44, waterY - 30);
        ctx.lineTo(50, waterY + 24);
        ctx.lineTo(38, waterY + 145);
        ctx.lineTo(45, waterY + 295);
        ctx.lineTo(35, seabedY - 36);
        ctx.stroke();

        // Right cliff silhouette
        ctx.fillStyle = theme.cliffBase;
        ctx.beginPath();
        ctx.moveTo(W, waterY - 48);
        ctx.lineTo(W - 46, waterY - 34);
        ctx.lineTo(W - 52, waterY + 30);
        ctx.lineTo(W - 38, waterY + 165);
        ctx.lineTo(W - 46, waterY + 315);
        ctx.lineTo(W - 34, seabedY - 32);
        ctx.lineTo(W - 48, seabedY + 14);
        ctx.lineTo(W, seabedY + 24);
        ctx.closePath();
        ctx.fill();

        // Right cliff sunlit top & inner edge highlight
        ctx.fillStyle = theme.cliffHighlight;
        ctx.beginPath();
        ctx.moveTo(W, waterY - 48);
        ctx.lineTo(W - 46, waterY - 34);
        ctx.lineTo(W - 36, waterY - 18);
        ctx.lineTo(W, waterY - 26);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = 'rgba(237, 224, 199, 0.32)';
        ctx.beginPath();
        ctx.moveTo(W - 46, waterY - 32);
        ctx.lineTo(W - 52, waterY + 30);
        ctx.lineTo(W - 38, waterY + 165);
        ctx.lineTo(W - 46, waterY + 315);
        ctx.lineTo(W - 34, seabedY - 32);
        ctx.stroke();

        // Soft coastal grass tufts atop cliffs
        ctx.fillStyle = theme.kelpTint;
        ctx.beginPath();
        ctx.ellipse(22, waterY - 40, 18, 5, 0.15, 0, Math.PI * 2);
        ctx.ellipse(W - 24, waterY - 44, 19, 5, -0.15, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
    }

    /**
     * Draws a reusable illustrated coastal boulder cluster with soft shadow & rim light.
     * @param {CanvasRenderingContext2D} ctx
     * @param {{ x: number, y: number, rx: number, ry: number, variant?: number }} rock
     * @param {Object} theme
     */
    function drawRockCluster(ctx, rock, theme) {
        const { PALETTE } = CONFIG;
        const v = rock.variant || 0;

        ctx.save();
        ctx.translate(rock.x, rock.y);

        // Soft contact shadow on sand
        ctx.fillStyle = PALETTE.SHADOW_SOFT;
        ctx.beginPath();
        ctx.ellipse(3, rock.ry * 0.52, rock.rx * 1.05, rock.ry * 0.42, 0, 0, Math.PI * 2);
        ctx.fill();

        // Main stone boulder
        ctx.fillStyle = theme.cliffBase;
        ctx.beginPath();
        ctx.ellipse(0, 0, rock.rx, rock.ry, v === 1 ? -0.08 : 0.06, 0, Math.PI * 2);
        ctx.fill();

        // Sunlit top facet
        ctx.fillStyle = theme.cliffHighlight;
        ctx.beginPath();
        ctx.ellipse(-rock.rx * 0.15, -rock.ry * 0.28, rock.rx * 0.68, rock.ry * 0.46, -0.1, 0, Math.PI * 2);
        ctx.fill();

        // Companion coastal pebble
        const side = v % 2 === 0 ? 1 : -1;
        ctx.fillStyle = PALETTE.ROCK_BASE;
        ctx.beginPath();
        ctx.ellipse(side * rock.rx * 0.76, rock.ry * 0.25, rock.rx * 0.36, rock.ry * 0.48, 0.12 * side, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
    }

    /**
     * Draws a reusable coastal shell or starfish accent along the sandy cove floor.
     * @param {CanvasRenderingContext2D} ctx
     * @param {{ x: number, y: number, scale?: number, kind?: string, angle?: number }} shell
     */
    function drawShell(ctx, shell) {
        const { PALETTE } = CONFIG;
        const s = shell.scale || 1;

        ctx.save();
        ctx.translate(shell.x, shell.y);
        ctx.rotate(shell.angle || 0);
        ctx.scale(s, s);

        // Soft shadow
        ctx.fillStyle = 'rgba(8, 28, 38, 0.18)';
        ctx.beginPath();
        ctx.ellipse(1, 3, 9, 4, 0, 0, Math.PI * 2);
        ctx.fill();

        if (shell.kind === 'starfish') {
            ctx.fillStyle = PALETTE.SHELL_ACCENT;
            ctx.beginPath();
            for (let i = 0; i < 10; i++) {
                const r = i % 2 === 0 ? 9 : 4;
                const a = (i * Math.PI) / 5 - Math.PI / 2;
                const px = Math.cos(a) * r;
                const py = Math.sin(a) * r * 0.72;
                if (i === 0) ctx.moveTo(px, py);
                else ctx.lineTo(px, py);
            }
            ctx.closePath();
            ctx.fill();
        } else if (shell.kind === 'spiral') {
            ctx.fillStyle = PALETTE.SHELL_LIGHT;
            ctx.beginPath();
            ctx.moveTo(-8, 2);
            ctx.quadraticCurveTo(0, -8, 9, 0);
            ctx.quadraticCurveTo(2, 6, -8, 2);
            ctx.fill();
            ctx.strokeStyle = PALETTE.SAND_DARK;
            ctx.lineWidth = 1.1;
            ctx.beginPath();
            ctx.moveTo(-1, -3);
            ctx.lineTo(1, 3);
            ctx.moveTo(3, -2);
            ctx.lineTo(4, 2);
            ctx.stroke();
        } else {
            // Scallop shell
            ctx.fillStyle = PALETTE.SHELL_LIGHT;
            ctx.beginPath();
            ctx.arc(0, 2, 8, Math.PI, 0);
            ctx.lineTo(3, 5);
            ctx.lineTo(-3, 5);
            ctx.closePath();
            ctx.fill();
            ctx.strokeStyle = PALETTE.SAND_DARK;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(0, 4);
            ctx.lineTo(-4, -3);
            ctx.moveTo(0, 4);
            ctx.lineTo(0, -5);
            ctx.moveTo(0, 4);
            ctx.lineTo(4, -3);
            ctx.stroke();
        }

        ctx.restore();
    }

    /**
     * Draws a smooth switchback coastal path with visible stone/timber boundaries,
     * uneven cobblestone terrain sections, directional chevrons, and launch pad.
     * @param {CanvasRenderingContext2D} ctx
     * @param {Object} route
     * @param {{ x: number, y: number }} spawn
     */
    function drawSwitchbackRoute(ctx, route, spawn) {
        const samples = route && route.samples;
        if (!Array.isArray(samples) || samples.length < 2) return;

        const { PALETTE } = CONFIG;

        const traceSamples = function () {
            ctx.beginPath();
            ctx.moveTo(samples[0].x, samples[0].y);
            for (let i = 1; i < samples.length; i++) {
                ctx.lineTo(samples[i].x, samples[i].y);
            }
        };

        const tracePolyline = function (pts) {
            if (!pts || pts.length < 2) return;
            ctx.beginPath();
            ctx.moveTo(pts[0].x, pts[0].y);
            for (let i = 1; i < pts.length; i++) {
                ctx.lineTo(pts[i].x, pts[i].y);
            }
        };

        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        // 1. Soft depth drop-shadow beneath elevated switchback deck
        ctx.save();
        ctx.translate(0, 5);
        ctx.globalAlpha = 0.24;
        ctx.strokeStyle = PALETTE.WATER_DEEP;
        ctx.lineWidth = 46;
        traceSamples();
        ctx.stroke();
        ctx.restore();

        // 2. Visible dark natural-rock outer curb backing
        ctx.globalAlpha = 0.62;
        ctx.strokeStyle = PALETTE.ROCK_BASE;
        ctx.lineWidth = 42;
        traceSamples();
        ctx.stroke();

        // 3. Sandy-beige raised transport deck
        ctx.globalAlpha = 0.56;
        ctx.strokeStyle = PALETTE.PATH_EDGE;
        ctx.lineWidth = 34;
        traceSamples();
        ctx.stroke();

        ctx.globalAlpha = 0.64;
        ctx.strokeStyle = PALETTE.PATH_STONE;
        ctx.lineWidth = 28;
        traceSamples();
        ctx.stroke();

        // 4. Crisp visible boundary rails along left and right edges of the route
        ctx.globalAlpha = 0.72;
        ctx.strokeStyle = PALETTE.SAND_LIGHT;
        ctx.lineWidth = 2.0;
        tracePolyline(route.leftBoundary);
        ctx.stroke();
        tracePolyline(route.rightBoundary);
        ctx.stroke();

        // Small boundary guard posts spaced cleanly along the edges
        ctx.globalAlpha = 0.85;
        for (let i = 4; i < samples.length - 4; i += 14) {
            const s = samples[i];
            const hw = route.corridorHalfWidth || 20;
            for (let side = -1; side <= 1; side += 2) {
                const px = s.x + s.normalX * hw * side;
                const py = s.y + s.normalY * hw * side;
                ctx.fillStyle = PALETTE.BRASS_DARK;
                ctx.beginPath();
                ctx.arc(px, py, 2.5, 0, Math.PI * 2);
                ctx.fill();
                ctx.fillStyle = PALETTE.SAND_LIGHT;
                ctx.beginPath();
                ctx.arc(px - 0.5, py - 0.5, 1.3, 0, Math.PI * 2);
                ctx.fill();
            }
        }

        // 5. Uneven terrain cobblestone ribs & amber warning edge markers
        const unevenSpans = route.unevenSpans || [];
        for (let u = 0; u < unevenSpans.length; u++) {
            const span = unevenSpans[u];
            ctx.save();
            ctx.globalAlpha = 0.72;
            for (let idx = span.startIdx; idx <= span.endIdx; idx += 2) {
                const s = samples[idx];
                const angle = Math.atan2(s.tangentY, s.tangentX);
                const jitter = ((idx % 4) - 1.5) * 3.5;
                ctx.save();
                ctx.translate(s.x + s.normalX * jitter, s.y + s.normalY * jitter);
                ctx.rotate(angle);
                ctx.fillStyle = idx % 4 === 0 ? PALETTE.ROCK_BASE : PALETTE.ROCK_HIGHLIGHT;
                ctx.beginPath();
                ctx.ellipse(0, 0, 4.5, 7.5, 0, 0, Math.PI * 2);
                ctx.fill();
                ctx.restore();
            }
            ctx.restore();
        }

        // 6. Subtle centerline dashes & directional slope chevrons
        ctx.globalAlpha = 0.42;
        ctx.strokeStyle = PALETTE.FOAM;
        ctx.lineWidth = 1.6;
        ctx.setLineDash([7, 13]);
        traceSamples();
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.globalAlpha = 0.52;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.8;
        for (let i = 10; i < samples.length - 10; i += 24) {
            const s = samples[i];
            const angle = Math.atan2(s.tangentY, s.tangentX);
            ctx.save();
            ctx.translate(s.x, s.y);
            ctx.rotate(angle);
            ctx.beginPath();
            ctx.moveTo(-4, -4);
            ctx.lineTo(2, 0);
            ctx.lineTo(-4, 4);
            ctx.stroke();
            ctx.restore();
        }

        // 7. Subtle decorative coastal pebbles flanking switchback turns
        ctx.globalAlpha = 0.72;
        for (let i = 18; i < samples.length - 18; i += 32) {
            const s = samples[i];
            if (Math.abs(s.curvature) > 0.015) {
                const dir = s.curvature > 0 ? -1 : 1;
                const rx = s.x + s.normalX * 34 * dir;
                const ry = s.y + s.normalY * 34 * dir;
                if (ry > CONFIG.ENVIRONMENT.WATER_SURFACE_Y + 24 && ry < CONFIG.ENVIRONMENT.SEABED_Y - 18) {
                    ctx.fillStyle = PALETTE.ROCK_BASE;
                    ctx.beginPath();
                    ctx.ellipse(rx, ry, 7, 4.5, 0.2, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.fillStyle = PALETTE.SAND_LIGHT;
                    ctx.beginPath();
                    ctx.ellipse(rx + 6, ry + 3, 4, 2.5, -0.2, 0, Math.PI * 2);
                    ctx.fill();
                }
            }
        }

        // 8. Launch pad marker at route start
        if (spawn) {
            ctx.globalAlpha = 0.65;
            ctx.strokeStyle = PALETTE.SAND_LIGHT;
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.arc(spawn.x, spawn.y, 24, 0, Math.PI * 2);
            ctx.stroke();
        }

        ctx.restore();
    }

    /**
     * Draws route-side rocks and cargo-height driftwood overhangs from levelData.obstacles.
     * @param {CanvasRenderingContext2D} ctx
     * @param {Array<Object>} obstacles
     * @param {Object} theme
     */
    function drawRouteObstacles(ctx, obstacles, theme) {
        if (!Array.isArray(obstacles) || obstacles.length === 0) return;
        const { PALETTE } = CONFIG;

        ctx.save();
        for (let i = 0; i < obstacles.length; i++) {
            const obs = obstacles[i];
            const cx = obs.x + obs.width / 2;
            const cy = obs.y + obs.height / 2;

            if (obs.cargoOnly) {
                // Overhead cargo-height driftwood/reef spar with caution stripes
                ctx.fillStyle = PALETTE.SHADOW_SOFT;
                ctx.beginPath();
                ctx.ellipse(cx + 2, cy + obs.height * 0.75, obs.width * 0.55, 4, 0, 0, Math.PI * 2);
                ctx.fill();

                ctx.fillStyle = '#7a5233';
                ctx.strokeStyle = '#243a42';
                ctx.lineWidth = 1.6;
                ctx.beginPath();
                ctx.rect(obs.x, obs.y, obs.width, obs.height);
                ctx.fill();
                ctx.stroke();

                // Caution stripes
                ctx.fillStyle = PALETTE.CORAL_ACCENT;
                ctx.fillRect(obs.x + 3, obs.y + 3, 5, obs.height - 6);
                ctx.fillRect(obs.x + obs.width - 8, obs.y + 3, 5, obs.height - 6);
            } else {
                // Route boulder obstacle
                ctx.fillStyle = PALETTE.SHADOW_SOFT;
                ctx.beginPath();
                ctx.ellipse(cx + 2, cy + obs.height * 0.35, obs.width * 0.56, obs.height * 0.32, 0, 0, Math.PI * 2);
                ctx.fill();

                ctx.fillStyle = theme.cliffBase;
                ctx.strokeStyle = '#243a42';
                ctx.lineWidth = 1.6;
                ctx.beginPath();
                ctx.ellipse(cx, cy, obs.width * 0.5, obs.height * 0.5, 0.08, 0, Math.PI * 2);
                ctx.fill();
                ctx.stroke();

                ctx.fillStyle = theme.cliffHighlight;
                ctx.beginPath();
                ctx.ellipse(cx - 2, cy - 2, obs.width * 0.3, obs.height * 0.25, -0.1, 0, Math.PI * 2);
                ctx.fill();
            }
        }
        ctx.restore();
    }

    /**
     * Draws blocked coastal path barriers with clear coral/cream warning chevrons.
     * @param {CanvasRenderingContext2D} ctx
     * @param {Array<Object>} blockedSections
     */
    function drawBlockedSections(ctx, blockedSections) {
        if (!Array.isArray(blockedSections) || blockedSections.length === 0) return;
        const { PALETTE } = CONFIG;

        ctx.save();
        for (let i = 0; i < blockedSections.length; i++) {
            const b = blockedSections[i];
            const angle = Math.atan2(b.tangentY || 0, b.tangentX || 1);

            ctx.save();
            ctx.translate(b.cx, b.cy);
            ctx.rotate(angle);

            // Soft shadow
            ctx.fillStyle = PALETTE.SHADOW_SOFT;
            ctx.beginPath();
            ctx.ellipse(1, 5, 13, 8, 0, 0, Math.PI * 2);
            ctx.fill();

            // Rockslide barrier base
            ctx.fillStyle = PALETTE.ROCK_BASE;
            ctx.strokeStyle = '#1d343d';
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.rect(-11, -8, 22, 16);
            ctx.fill();
            ctx.stroke();

            // Caution warning bar across barrier
            ctx.fillStyle = PALETTE.CORAL_ACCENT;
            ctx.fillRect(-9, -3, 18, 6);
            ctx.fillStyle = PALETTE.SAND_LIGHT;
            ctx.fillRect(-5, -3, 4, 6);
            ctx.fillRect(3, -3, 4, 6);

            ctx.restore();
        }
        ctx.restore();
    }

    /**
     * Draws transient impact splash ring when a sprite collision occurs.
     * @param {CanvasRenderingContext2D} ctx
     */
    function drawCollisionImpactEffect(ctx) {
        const col = State && State.collision;
        if (!col || col.flashTimer <= 0.005) return;

        const progress = 1 - Math.min(1, col.flashTimer / CONFIG.COLLISION.FLASH_DURATION);
        const radius = 10 + progress * 24;
        const alpha = Math.max(0, 1 - progress);

        ctx.save();
        ctx.strokeStyle = 'rgba(235, 94, 85, ' + (0.85 * alpha).toFixed(2) + ')';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(col.lastHitX, col.lastHitY, radius, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(244, 251, 252, ' + (0.7 * alpha).toFixed(2) + ')';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(col.lastHitX, col.lastHitY, radius * 0.62, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
    }

    /**
     * Draws coastal brass survey checkpoints along the switchback route.
     * Highlights checkpoints dynamically once reached.
     * @param {CanvasRenderingContext2D} ctx
     * @param {Object} route
     * @param {number} time
     */
    function drawCheckpoints(ctx, route, time) {
        const checkpoints = route && route.checkpoints;
        if (!Array.isArray(checkpoints) || checkpoints.length === 0) return;

        const { PALETTE } = CONFIG;
        const reachedIds = (State && Array.isArray(State.reachedCheckpointIds)) ? State.reachedCheckpointIds : [];

        ctx.save();
        for (let i = 0; i < checkpoints.length; i++) {
            const cp = checkpoints[i];
            const isReached = reachedIds.indexOf(cp.id) !== -1;

            // Subtle threshold marker across the path centerline
            ctx.strokeStyle = isReached ? 'rgba(76, 217, 138, 0.72)' : 'rgba(212, 163, 74, 0.55)';
            ctx.lineWidth = 2.4;
            ctx.beginPath();
            ctx.moveTo(cp.x - cp.normalX * 16, cp.y - cp.normalY * 16);
            ctx.lineTo(cp.x + cp.normalX * 16, cp.y + cp.normalY * 16);
            ctx.stroke();

            // Coastal flag post positioned beside path boundary
            const postX = cp.x + cp.normalX * 26;
            const postY = cp.y + cp.normalY * 26;

            ctx.fillStyle = 'rgba(8, 28, 38, 0.25)';
            ctx.beginPath();
            ctx.ellipse(postX, postY + 2, 7, 3, 0, 0, Math.PI * 2);
            ctx.fill();

            ctx.strokeStyle = PALETTE.BRASS_DARK;
            ctx.lineWidth = 2.6;
            ctx.beginPath();
            ctx.moveTo(postX, postY + 2);
            ctx.lineTo(postX, postY - 22);
            ctx.stroke();

            // Fluttering coastal pennant
            const flutter = Math.sin(time * 3.4 + cp.id) * 2.2;
            ctx.fillStyle = isReached ? '#4cd98a' : PALETTE.CORAL_ACCENT;
            ctx.beginPath();
            ctx.moveTo(postX, postY - 22);
            ctx.lineTo(postX + 14, postY - 17 + flutter);
            ctx.lineTo(postX, postY - 12);
            ctx.closePath();
            ctx.fill();

            // Brass finial orb (with subtle celebratory emerald halo once reached)
            if (isReached) {
                const cpPulse = 0.72 + 0.28 * Math.sin(time * 4.2 + cp.id);
                ctx.fillStyle = 'rgba(76, 217, 138, ' + (0.28 * cpPulse).toFixed(2) + ')';
                ctx.beginPath();
                ctx.arc(postX, postY - 23, 7.5 + cpPulse * 2, 0, Math.PI * 2);
                ctx.fill();
            }

            ctx.fillStyle = isReached ? '#a9f5b4' : PALETTE.BRASS;
            ctx.beginPath();
            ctx.arc(postX, postY - 23, 3.2, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.restore();
    }

    /**
     * Draws sandy seabed dunes and static stone rims for rocky tidepools.
     * @param {CanvasRenderingContext2D} ctx
     * @param {Object} levelData
     * @param {number} W
     * @param {number} H
     * @param {number} seabedY
     */
    function drawSeabedAndStaticTidepools(ctx, levelData, W, H, seabedY) {
        const { PALETTE } = CONFIG;

        // Sandy beige cove floor with soft shoreline rim
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(0, seabedY);
        for (let x = 0; x <= W; x += 32) {
            const dune = Math.sin(x * 0.011 + levelData.id) * 6.5 + Math.cos(x * 0.023) * 3;
            ctx.lineTo(x, seabedY + dune);
        }
        ctx.lineTo(W, H);
        ctx.lineTo(0, H);
        ctx.closePath();

        const sandGrad = ctx.createLinearGradient(0, seabedY - 6, 0, H);
        sandGrad.addColorStop(0, PALETTE.SAND_LIGHT);
        sandGrad.addColorStop(0.45, PALETTE.SAND_MID);
        sandGrad.addColorStop(1, PALETTE.SAND_DARK);
        ctx.fillStyle = sandGrad;
        ctx.fill();

        // Sunlit seabed crest line (clear bottom playable boundary)
        ctx.strokeStyle = 'rgba(255, 250, 238, 0.52)';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        for (let x = 0; x <= W; x += 32) {
            const dune = Math.sin(x * 0.011 + levelData.id) * 6.5 + Math.cos(x * 0.023) * 3;
            if (x === 0) ctx.moveTo(x, seabedY + dune);
            else ctx.lineTo(x, seabedY + dune);
        }
        ctx.stroke();
        ctx.restore();

        // Recessed rocky tidepool basins
        const pools = levelData.tidepools || [];
        ctx.save();
        for (let i = 0; i < pools.length; i++) {
            const pool = pools[i];

            // Outer ambient shadow
            ctx.fillStyle = PALETTE.SHADOW_SOFT;
            ctx.beginPath();
            ctx.ellipse(pool.x + 2, pool.y + 7, pool.rx + 15, pool.ry + 7, 0, 0, Math.PI * 2);
            ctx.fill();

            // Natural stone basin rim
            ctx.fillStyle = PALETTE.ROCK_BASE;
            ctx.beginPath();
            ctx.ellipse(pool.x, pool.y + 4, pool.rx + 12, pool.ry + 6, 0, 0, Math.PI * 2);
            ctx.fill();

            // Sunlit inner rock bevel
            ctx.fillStyle = PALETTE.ROCK_HIGHLIGHT;
            ctx.beginPath();
            ctx.ellipse(pool.x, pool.y + 2, pool.rx + 5, pool.ry + 2, 0, 0, Math.PI * 2);
            ctx.fill();

            // Sea-green pooled water
            ctx.fillStyle = PALETTE.TIDEPOOL_WATER;
            ctx.beginPath();
            ctx.ellipse(pool.x, pool.y + 3, pool.rx - 4, pool.ry - 3, 0, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.restore();
    }

    /**
     * Draws natural basalt shelf platforms with soft under-shadows and top highlights.
     * @param {CanvasRenderingContext2D} ctx
     * @param {Array<{ x: number, y: number, width: number, height: number }>} platforms
     */
    function drawPlatforms(ctx, platforms) {
        if (!Array.isArray(platforms)) return;
        const { PALETTE } = CONFIG;

        ctx.save();
        for (let i = 0; i < platforms.length; i++) {
            const p = platforms[i];
            const bevel = 6;

            // Soft under-shelf water shadow
            ctx.fillStyle = PALETTE.SHADOW_SOFT;
            ctx.beginPath();
            if (typeof ctx.roundRect === 'function') {
                ctx.roundRect(p.x + 4, p.y + 6, p.width, p.height, 8);
            } else {
                ctx.rect(p.x + 4, p.y + 6, p.width, p.height);
            }
            ctx.fill();

            // Chamfered basalt shelf body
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

            // Sunlit top rock lip
            ctx.fillStyle = PALETTE.ROCK_HIGHLIGHT;
            ctx.fillRect(p.x + bevel, p.y + 2, p.width - bevel * 2, 5);
        }
        ctx.restore();
    }

    /**
     * Builds or refreshes the offscreen static environment cache for a level.
     * @param {Object} levelData
     * @param {number} dpr
     */
    function ensureStaticCache(levelData, dpr) {
        const { LOGICAL_WIDTH: W, LOGICAL_HEIGHT: H } = CONFIG.CANVAS;
        const { WATER_SURFACE_Y, SEABED_Y } = CONFIG.ENVIRONMENT;
        const { PALETTE } = CONFIG;
        const targetDpr = Math.min(2.5, Math.max(1, dpr || 1));

        if (
            cacheCanvas &&
            cachedLevelId === levelData.id &&
            Math.abs(cachedDpr - targetDpr) < 0.01
        ) {
            return;
        }

        if (!cacheCanvas) {
            cacheCanvas = global.document.createElement('canvas');
            cacheCtx = cacheCanvas.getContext('2d');
        }

        if (!cacheCtx) return;

        cacheCanvas.width = Math.round(W * targetDpr);
        cacheCanvas.height = Math.round(H * targetDpr);
        cacheCtx.setTransform(targetDpr, 0, 0, targetDpr, 0, 0);
        cacheCtx.clearRect(0, 0, W, H);

        const theme = getTheme(levelData);

        // 1. Background Sky & Sun Halo
        const skyGrad = cacheCtx.createLinearGradient(0, 0, 0, WATER_SURFACE_Y + 12);
        skyGrad.addColorStop(0, theme.skyTop);
        skyGrad.addColorStop(1, theme.skyHorizon);
        cacheCtx.fillStyle = skyGrad;
        cacheCtx.fillRect(0, 0, W, WATER_SURFACE_Y + 12);

        const sunGrad = cacheCtx.createRadialGradient(
            theme.sunX,
            theme.sunY,
            8,
            theme.sunX,
            theme.sunY,
            175
        );
        sunGrad.addColorStop(0, 'rgba(255, 246, 222, 0.92)');
        sunGrad.addColorStop(1, 'rgba(255, 246, 222, 0)');
        cacheCtx.fillStyle = sunGrad;
        cacheCtx.fillRect(0, 0, W, WATER_SURFACE_Y + 24);

        drawCoastalClouds(cacheCtx, W);

        // Distant ocean horizon band
        cacheCtx.fillStyle = PALETTE.OCEAN_DISTANT;
        cacheCtx.fillRect(0, WATER_SURFACE_Y - 12, W, 16);

        // 2. Sheltered Cove Ocean Water Column
        const waterGrad = cacheCtx.createLinearGradient(0, WATER_SURFACE_Y, 0, H);
        waterGrad.addColorStop(0, levelData.waterTint.top);
        waterGrad.addColorStop(0.45, levelData.waterTint.mid);
        waterGrad.addColorStop(1, levelData.waterTint.deep);
        cacheCtx.fillStyle = waterGrad;
        cacheCtx.fillRect(0, WATER_SURFACE_Y, W, H - WATER_SURFACE_Y);

        // 3. Coastal Cliffs & Sheltered Cove Boundaries
        drawCoastalCliffs(cacheCtx, theme, W, WATER_SURFACE_Y, SEABED_Y);

        // 4. Switchback Transport Route with visible boundaries & uneven sections
        drawSwitchbackRoute(cacheCtx, levelData.route, levelData.spawn);

        // 5. Sandy Seabed & Rocky Tidepool Basins
        drawSeabedAndStaticTidepools(cacheCtx, levelData, W, H, SEABED_Y);

        // 6. Basalt Platform Shelves, Route Obstacles, Blocked Barriers & Props
        drawPlatforms(cacheCtx, levelData.platforms);
        drawRouteObstacles(cacheCtx, levelData.obstacles, theme);
        drawBlockedSections(cacheCtx, levelData.blockedSections);

        for (let i = 0; i < theme.rocks.length; i++) {
            drawRockCluster(cacheCtx, theme.rocks[i], theme);
        }
        for (let i = 0; i < theme.shells.length; i++) {
            drawShell(cacheCtx, theme.shells[i]);
        }

        cachedLevelId = levelData.id;
        cachedDpr = targetDpr;
    }

    /**
     * Draws a reusable swaying sea plant (kelp/seagrass cluster).
     * @param {CanvasRenderingContext2D} ctx
     * @param {{ x: number, y: number, height: number, blades?: number, phase?: number }} plant
     * @param {string} baseColor
     * @param {number} time
     */
    function drawSeaPlant(ctx, plant, baseColor, time) {
        const { PALETTE } = CONFIG;
        const blades = plant.blades || 3;
        const phase = plant.phase || 0;

        ctx.save();
        ctx.lineCap = 'round';

        for (let b = 0; b < blades; b++) {
            const offset = (b - (blades - 1) / 2) * 7;
            const h = plant.height * (0.76 + (b % 2) * 0.24);
            const sway = Math.sin(time * 1.35 + phase + b * 0.8) * (7 + h * 0.06);

            ctx.strokeStyle = b % 2 === 0 ? baseColor : PALETTE.SEA_PLANT_LIGHT;
            ctx.lineWidth = b % 2 === 0 ? 4.2 : 3.2;

            ctx.beginPath();
            ctx.moveTo(plant.x + offset, plant.y);
            ctx.quadraticCurveTo(
                plant.x + offset + sway * 0.55,
                plant.y - h * 0.5,
                plant.x + offset + sway,
                plant.y - h
            );
            ctx.stroke();
        }
        ctx.restore();
    }

    /**
     * Renders lightweight animated water reflections, caustics, surface waves,
     * swaying sea plants, tidepool shimmer, eddy guides, and destination beacon.
     * @param {CanvasRenderingContext2D} ctx
     * @param {Object} levelData
     * @param {number} time
     */
    function renderBackgroundAndMidground(ctx, levelData, time, dpr) {
        const { LOGICAL_WIDTH: W, LOGICAL_HEIGHT: H } = CONFIG.CANVAS;
        const { WATER_SURFACE_Y, SEABED_Y } = CONFIG.ENVIRONMENT;
        const { PALETTE } = CONFIG;
        const theme = getTheme(levelData);

        ensureStaticCache(levelData, dpr);

        // Draw cached static cove backdrop
        if (cacheCanvas) {
            ctx.drawImage(cacheCanvas, 0, 0, W, H);
        }

        // 1. Subtle underwater caustic sunbeams
        ctx.save();
        ctx.globalAlpha = 0.065;
        ctx.fillStyle = '#ffffff';
        for (let i = 0; i < 4; i++) {
            const sway = Math.sin(time * 0.45 + i * 1.5) * 20;
            const baseX = 210 + i * 260 + sway;
            ctx.beginPath();
            ctx.moveTo(baseX, WATER_SURFACE_Y);
            ctx.lineTo(baseX + 68, WATER_SURFACE_Y);
            ctx.lineTo(baseX + 145, SEABED_Y);
            ctx.lineTo(baseX - 18, SEABED_Y);
            ctx.closePath();
            ctx.fill();
        }
        ctx.restore();

        // 2. Water surface reflections & animated ocean wave swell
        ctx.save();
        // Horizontal sunlight reflection ribbons near surface
        ctx.strokeStyle = 'rgba(244, 251, 252, 0.24)';
        ctx.lineWidth = 1.6;
        for (let r = 0; r < 4; r++) {
            const rx = 240 + r * 220 + Math.sin(time * 0.9 + r) * 18;
            const ry = WATER_SURFACE_Y + 16 + (r % 2) * 10;
            ctx.beginPath();
            ctx.moveTo(rx - 28, ry);
            ctx.lineTo(rx + 28, ry);
            ctx.stroke();
        }

        // Translucent dual-layer surface swell & crisp seafoam crest
        ctx.beginPath();
        ctx.moveTo(0, WATER_SURFACE_Y + 3);
        for (let x = 0; x <= W; x += 24) {
            const backWaveY = WATER_SURFACE_Y + 2 + Math.cos(x * 0.013 - time * 1.1) * 3.2;
            ctx.lineTo(x, backWaveY);
        }
        ctx.strokeStyle = 'rgba(244, 251, 252, 0.32)';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(0, WATER_SURFACE_Y);
        for (let x = 0; x <= W; x += 24) {
            const waveY = WATER_SURFACE_Y + Math.sin(x * 0.015 + time * 1.5) * 4;
            ctx.lineTo(x, waveY);
        }
        ctx.lineTo(W, WATER_SURFACE_Y - 12);
        ctx.lineTo(0, WATER_SURFACE_Y - 12);
        ctx.closePath();
        ctx.fillStyle = 'rgba(244, 251, 252, 0.22)';
        ctx.fill();

        ctx.beginPath();
        for (let x = 0; x <= W; x += 24) {
            const waveY = WATER_SURFACE_Y + Math.sin(x * 0.015 + time * 1.5) * 4;
            if (x === 0) ctx.moveTo(x, waveY);
            else ctx.lineTo(x, waveY);
        }
        ctx.strokeStyle = PALETTE.FOAM;
        ctx.lineWidth = 2.2;
        ctx.stroke();
        ctx.restore();

        // 3. Calm water reflections & concentric ripples inside rocky tidepools
        const pools = levelData.tidepools || [];
        ctx.save();
        for (let i = 0; i < pools.length; i++) {
            const pool = pools[i];
            const shimmer = Math.sin(time * 1.3 + i * 1.7) * 5;
            ctx.strokeStyle = 'rgba(244, 251, 252, 0.46)';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.moveTo(pool.x - pool.rx * 0.42 + shimmer, pool.y + 1);
            ctx.lineTo(pool.x + pool.rx * 0.34 + shimmer, pool.y + 1);
            ctx.stroke();

            const ripPhase = ((time * 0.36 + i * 0.38) % 1);
            const ripAlpha = (1 - ripPhase) * 0.28;
            ctx.strokeStyle = 'rgba(204, 240, 246, ' + ripAlpha.toFixed(2) + ')';
            ctx.lineWidth = 1.1;
            ctx.beginPath();
            ctx.ellipse(
                pool.x,
                pool.y + 2,
                pool.rx * (0.28 + ripPhase * 0.56),
                pool.ry * (0.28 + ripPhase * 0.56),
                0,
                0,
                Math.PI * 2
            );
            ctx.stroke();
        }
        ctx.restore();

        // 4. Rising moon-tide coastal water backdrop, Swaying sea plants, Checkpoints & Tide Route Overlays
        if (Tidepool.Tide && typeof Tidepool.Tide.renderWaterBackdrop === 'function') {
            Tidepool.Tide.renderWaterBackdrop(ctx, levelData, time);
        }
        for (let i = 0; i < theme.plants.length; i++) {
            drawSeaPlant(ctx, theme.plants[i], theme.kelpTint, time);
        }
        drawCheckpoints(ctx, levelData.route, time);
        if (Tidepool.Tide && typeof Tidepool.Tide.renderRouteTideOverlays === 'function') {
            Tidepool.Tide.renderRouteTideOverlays(ctx, levelData, time);
        }
        drawCollisionImpactEffect(ctx);

        // 5. Animated tidepool water currents & swirling eddies (Phase 13)
        if (Tidepool.Eddies && typeof Tidepool.Eddies.render === 'function') {
            Tidepool.Eddies.render(ctx, time);
        } else {
            ctx.save();
            for (let i = 0; i < levelData.eddies.length; i++) {
                const eddy = levelData.eddies[i];
                const pulse = 1 + Math.sin(time * 1.8 + i) * 0.035;
                ctx.strokeStyle = 'rgba(154, 209, 222, 0.26)';
                ctx.lineWidth = 1.6;
                ctx.setLineDash([8, 8]);
                ctx.beginPath();
                ctx.arc(eddy.x, eddy.y, eddy.radius * pulse, time * eddy.spin, time * eddy.spin + Math.PI * 1.85);
                ctx.stroke();
            }
            ctx.restore();
        }

        // 6. Destination beacon buoy with gentle rotating compass rays & pulsing beacon ring
        if (levelData.goalZone) {
            const g = levelData.goalZone;
            const bob = Math.sin(time * 2.1) * 3;
            const pulse = 0.72 + 0.28 * Math.sin(time * 3.1);
            ctx.save();

            // Rotating subtle brass beacon rays
            ctx.strokeStyle = 'rgba(247, 201, 107, 0.26)';
            ctx.lineWidth = 1.6;
            for (let r = 0; r < 4; r++) {
                const a = time * 0.65 + r * (Math.PI * 0.5);
                ctx.beginPath();
                ctx.moveTo(g.x + Math.cos(a) * (g.radius + 3), g.y + bob + Math.sin(a) * (g.radius + 3));
                ctx.lineTo(g.x + Math.cos(a) * (g.radius + 11), g.y + bob + Math.sin(a) * (g.radius + 11));
                ctx.stroke();
            }

            // Outer soft glow
            ctx.fillStyle = 'rgba(212, 163, 74, ' + (0.14 * pulse + 0.04).toFixed(2) + ')';
            ctx.beginPath();
            ctx.arc(g.x, g.y + bob, g.radius + 6 + pulse * 3, 0, Math.PI * 2);
            ctx.fill();

            ctx.strokeStyle = 'rgba(212, 163, 74, 0.72)';
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.arc(g.x, g.y + bob, g.radius, 0, Math.PI * 2);
            ctx.stroke();

            ctx.fillStyle = 'rgba(237, 224, 199, 0.3)';
            ctx.beginPath();
            ctx.arc(g.x, g.y + bob, g.radius * 0.45, 0, Math.PI * 2);
            ctx.fill();

            ctx.restore();
        }
    }

    /**
     * Renders subtle foreground depth silhouettes and soft cove edge framing
     * above the active player layer without obscuring gameplay or HUD.
     * @param {CanvasRenderingContext2D} ctx
     * @param {Object} levelData
     * @param {number} time
     */
    function renderForegroundLayer(ctx, levelData, time) {
        const { LOGICAL_WIDTH: W, LOGICAL_HEIGHT: H } = CONFIG.CANVAS;
        const theme = getTheme(levelData);

        ctx.save();

        // Subtle foreground corner boulders at very bottom edges
        ctx.fillStyle = 'rgba(16, 42, 54, 0.48)';
        ctx.beginPath();
        ctx.ellipse(38, H + 6, 78, 32, 0.08, 0, Math.PI * 2);
        ctx.ellipse(W - 42, H + 8, 86, 34, -0.08, 0, Math.PI * 2);
        ctx.fill();

        // Gentle foreground kelp silhouettes at far lower left/right edges
        ctx.globalAlpha = 0.42;
        drawSeaPlant(ctx, { x: 26, y: H + 2, height: 82, blades: 2, phase: 0.4 }, theme.kelpTint, time);
        drawSeaPlant(ctx, { x: W - 26, y: H + 2, height: 88, blades: 2, phase: 2.1 }, theme.kelpTint, time);

        // Soft cove edge depth vignette + subtle warm/cool atmospheric edge tint
        const exp = (State && State.expansionLevel) || 0;
        const con = (State && State.contractionLevel) || 0;
        const edgeTint = exp > 0.15
            ? 'rgba(242, 153, 74, ' + (0.07 * exp).toFixed(2) + ')'
            : con > 0.15
                ? 'rgba(114, 210, 240, ' + (0.07 * con).toFixed(2) + ')'
                : 'rgba(9, 28, 38, 0.16)';

        if (!cachedVignette || cachedVignetteCtx !== ctx || cachedVignetteTint !== edgeTint) {
            cachedVignette = ctx.createRadialGradient(W * 0.5, H * 0.5, W * 0.34, W * 0.5, H * 0.5, W * 0.72);
            cachedVignette.addColorStop(0, 'rgba(9, 28, 38, 0)');
            cachedVignette.addColorStop(1, edgeTint);
            cachedVignetteCtx = ctx;
            cachedVignetteTint = edgeTint;
        }
        ctx.globalAlpha = 1;
        ctx.fillStyle = cachedVignette;
        ctx.fillRect(0, 0, W, H);

        ctx.restore();
    }

    /**
     * Clears the cached static environment (useful if level props change dynamically).
     */
    function invalidateCache() {
        cachedLevelId = -1;
        cachedDpr = 0;
        cachedVignette = null;
        cachedVignetteCtx = null;
        cachedVignetteTint = '';
    }

    Tidepool.Environment = {
        renderBackgroundAndMidground,
        renderForegroundLayer,
        drawRockCluster,
        drawSeaPlant,
        drawShell,
        invalidateCache
    };
})(window);
