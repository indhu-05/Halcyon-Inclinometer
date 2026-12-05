/**
 * particles.js
 * Lightweight, pre-allocated Canvas particle pool for Tidepool Eddy Inclinometer (Phase 18).
 * Handles water wake droplets, collision splash bursts, checkpoint chimes,
 * and level completion achievement sparkles without per-frame GC allocations.
 */
(function (global) {
    'use strict';

    const Tidepool = (global.Tidepool = global.Tidepool || {});

    const MAX_PARTICLES = 64;
    const TWO_PI = Math.PI * 2;
    const pool = [];

    for (let i = 0; i < MAX_PARTICLES; i++) {
        pool.push({
            active: false,
            x: 0,
            y: 0,
            vx: 0,
            vy: 0,
            gravity: 0,
            size: 2.5,
            life: 0,
            maxLife: 0.6,
            color: '#f4fbfc',
            shape: 'circle' // 'circle' | 'spark'
        });
    }

    let wakeTimer = 0;

    function spawn(opts) {
        for (let i = 0; i < MAX_PARTICLES; i++) {
            const p = pool[i];
            if (!p.active) {
                p.active = true;
                p.x = opts.x || 0;
                p.y = opts.y || 0;
                p.vx = opts.vx || 0;
                p.vy = opts.vy || 0;
                p.gravity = typeof opts.gravity === 'number' ? opts.gravity : 45;
                p.size = typeof opts.size === 'number' ? opts.size : 2.6;
                p.life = 0;
                p.maxLife = typeof opts.maxLife === 'number' ? opts.maxLife : 0.6;
                p.color = opts.color || '#f4fbfc';
                p.shape = opts.shape || 'circle';
                return;
            }
        }
    }

    const Particles = {
        clear() {
            wakeTimer = 0;
            for (let i = 0; i < MAX_PARTICLES; i++) {
                pool[i].active = false;
            }
        },

        emitWake(x, y, dirX) {
            spawn({
                x: x - dirX * 14 + (Math.random() - 0.5) * 6,
                y: y + 18 + (Math.random() - 0.5) * 3,
                vx: -dirX * (18 + Math.random() * 22),
                vy: -8 - Math.random() * 14,
                gravity: 22,
                size: 1.8 + Math.random() * 1.4,
                maxLife: 0.35 + Math.random() * 0.2,
                color: '#d8f3f7',
                shape: 'circle'
            });
        },

        emitCollisionBurst(x, y, isCargo) {
            const count = isCargo ? 14 : 10;
            for (let i = 0; i < count; i++) {
                const a = (i / count) * TWO_PI + (Math.random() - 0.5) * 0.4;
                const spd = 45 + Math.random() * 75;
                spawn({
                    x: x,
                    y: y,
                    vx: Math.cos(a) * spd,
                    vy: Math.sin(a) * spd - 18,
                    gravity: 95,
                    size: 2.2 + Math.random() * 2.0,
                    maxLife: 0.42 + Math.random() * 0.25,
                    color: i % 3 === 0 ? '#f4fbfc' : (isCargo ? '#f2c14e' : '#eb5e55'),
                    shape: i % 2 === 0 ? 'spark' : 'circle'
                });
            }
        },

        emitCheckpointBurst(x, y, isSafe) {
            const count = 14;
            for (let i = 0; i < count; i++) {
                const a = -Math.PI + (i / (count - 1)) * Math.PI + (Math.random() - 0.5) * 0.2;
                const spd = 38 + Math.random() * 68;
                spawn({
                    x: x,
                    y: y - 10,
                    vx: Math.cos(a) * spd,
                    vy: Math.sin(a) * spd - 20,
                    gravity: 48,
                    size: 2.4 + Math.random() * 2.0,
                    maxLife: 0.55 + Math.random() * 0.3,
                    color: i % 2 === 0 ? (isSafe ? '#4cd98a' : '#d4a34a') : '#f4fbfc',
                    shape: 'spark'
                });
            }
        },

        emitAchievementBurst(x, y) {
            const count = 24;
            for (let i = 0; i < count; i++) {
                const a = (i / count) * TWO_PI + Math.random() * 0.25;
                const spd = 55 + Math.random() * 95;
                spawn({
                    x: x,
                    y: y,
                    vx: Math.cos(a) * spd,
                    vy: Math.sin(a) * spd - 28,
                    gravity: 55,
                    size: 2.6 + Math.random() * 2.2,
                    maxLife: 0.7 + Math.random() * 0.35,
                    color: i % 3 === 0 ? '#6ee7b7' : (i % 2 === 0 ? '#f7c96b' : '#bae6fd'),
                    shape: 'spark'
                });
            }
        },

        update(dt, playerInfo) {
            const clampedDt = Math.min(dt, 0.05);

            // Subtle movement wake droplets behind rig skids
            if (playerInfo && Math.abs(playerInfo.speed || 0) > 68) {
                wakeTimer += clampedDt;
                if (wakeTimer >= 0.095) {
                    wakeTimer = 0;
                    Particles.emitWake(playerInfo.x, playerInfo.y, playerInfo.facing || 1);
                }
            } else {
                wakeTimer = 0;
            }

            for (let i = 0; i < MAX_PARTICLES; i++) {
                const p = pool[i];
                if (!p.active) continue;
                p.life += clampedDt;
                if (p.life >= p.maxLife) {
                    p.active = false;
                    continue;
                }
                p.vy += p.gravity * clampedDt;
                p.x += p.vx * clampedDt;
                p.y += p.vy * clampedDt;
            }
        },

        render(ctx) {
            ctx.save();
            for (let i = 0; i < MAX_PARTICLES; i++) {
                const p = pool[i];
                if (!p.active) continue;
                const progress = p.life / p.maxLife;
                const alpha = Math.max(0, 1 - progress * progress);
                if (alpha <= 0.02) continue;

                const radius = Math.max(0.6, p.size * (1 - progress * 0.45));
                ctx.globalAlpha = alpha;
                ctx.fillStyle = p.color;

                if (p.shape === 'spark') {
                    ctx.beginPath();
                    ctx.moveTo(p.x, p.y - radius * 1.45);
                    ctx.lineTo(p.x + radius, p.y);
                    ctx.lineTo(p.x, p.y + radius * 1.45);
                    ctx.lineTo(p.x - radius, p.y);
                    ctx.closePath();
                    ctx.fill();
                } else {
                    ctx.beginPath();
                    ctx.arc(p.x, p.y, radius, 0, TWO_PI);
                    ctx.fill();
                }
            }
            ctx.restore();
        }
    };

    Tidepool.Particles = Particles;
})(window);
