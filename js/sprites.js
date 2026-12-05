/**
 * sprites.js
 * Reusable 2D illustrated sprite classes for Tidepool Eddy Inclinometer:
 *   - BaseSprite
 *   - PlayerCharacterSprite (Eddy, the coastal surveyor)
 *   - InclinometerRigSprite (frame, measuring scale, pivot, and buoyant skids)
 *   - PlumbBobSprite (hanging cord & brass plumb-bob pointer)
 *   - CargoSprite (strapped specimen crate & sea-glass tide canister)
 *
 * Prepared with position, rotation, scale, facing, velocity, and hitbox
 * properties for Phase 06 movement, balancing physics, and collision detection.
 */
(function (global) {
    'use strict';

    const Tidepool = (global.Tidepool = global.Tidepool || {});
    const { CONFIG } = Tidepool;

    const OUTLINE_COLOR = '#1d343d';

    /**
     * Shared base class for all illustrated 2D sprites.
     */
    class BaseSprite {
        constructor(options) {
            const opts = options || {};
            this.x = typeof opts.x === 'number' ? opts.x : 0;
            this.y = typeof opts.y === 'number' ? opts.y : 0;
            this.vx = typeof opts.vx === 'number' ? opts.vx : 0;
            this.vy = typeof opts.vy === 'number' ? opts.vy : 0;
            this.scale = typeof opts.scale === 'number' ? opts.scale : 1;
            this.rotation = typeof opts.rotation === 'number' ? opts.rotation : 0;
            this.facing = opts.facing === -1 ? -1 : 1;
            this.visible = opts.visible !== false;
            this.alpha = typeof opts.alpha === 'number' ? opts.alpha : 1;
            this.idleTime = typeof opts.idleTime === 'number' ? opts.idleTime : 0;
            this.bounds = Object.assign(
                { width: 32, height: 32, radius: 16, offsetX: 0, offsetY: 0 },
                opts.bounds || {}
            );
            this._hitbox = { x: 0, y: 0, width: 32, height: 32, radius: 16 };
        }

        setPosition(x, y) {
            this.x = x;
            this.y = y;
        }

        setScale(scale) {
            this.scale = Math.max(0.1, scale);
        }

        setRotation(radians) {
            this.rotation = radians;
        }

        /**
         * Returns world-space bounds for future Phase 06 collision detection.
         * @returns {{ x: number, y: number, width: number, height: number, radius: number }}
         */
        getHitbox() {
            const w = this.bounds.width * this.scale;
            const h = this.bounds.height * this.scale;
            const cx = this.x + this.bounds.offsetX * this.scale * this.facing;
            const cy = this.y + this.bounds.offsetY * this.scale;
            this._hitbox.x = cx - w / 2;
            this._hitbox.y = cy - h / 2;
            this._hitbox.width = w;
            this._hitbox.height = h;
            this._hitbox.radius = this.bounds.radius * this.scale;
            return this._hitbox;
        }

        /**
         * Applies shared position, facing flip, uniform scale, rotation, and alpha.
         * @param {CanvasRenderingContext2D} ctx
         * @param {Function} drawFn
         */
        withTransform(ctx, drawFn) {
            if (!this.visible || this.alpha <= 0.005) return;
            ctx.save();
            ctx.globalAlpha *= this.alpha;
            ctx.translate(this.x, this.y);
            ctx.rotate(this.rotation);
            ctx.scale(this.scale * this.facing, this.scale);
            drawFn.call(this, ctx);
            ctx.restore();
        }

        update(dt) {
            this.idleTime += dt;
        }

        render(_ctx) {
            // Implemented by subclasses
        }
    }

    /**
     * Eddy: friendly 2D coastal surveyor character with expedition slicker,
     * brass tidepool goggles, breathing idle motion, and periodic eye blink.
     */
    class PlayerCharacterSprite extends BaseSprite {
        constructor(options) {
            super(
                Object.assign(
                    {
                        bounds: { width: 20, height: 38, radius: 13, offsetX: 0, offsetY: 0 }
                    },
                    options
                )
            );
            this.blinkTimer = 2.4;
            this.isBlinking = false;
            this.armReach = 18;
            this.stridePhase = 0;
            this.moveIntensity = 0;
        }

        update(dt) {
            super.update(dt);
            const speed = Math.hypot(this.vx || 0, this.vy || 0);
            const targetIntensity = Math.min(1, speed / CONFIG.PHYSICS.MAX_SPEED);
            this.moveIntensity += (targetIntensity - this.moveIntensity) * Math.min(1, dt * 10);
            if (this.moveIntensity > 0.01) {
                this.stridePhase += dt * (3.0 + this.moveIntensity * 10.0);
            }

            this.blinkTimer -= dt;
            if (this.blinkTimer <= 0) {
                if (this.isBlinking) {
                    this.isBlinking = false;
                    this.blinkTimer = 2.6 + (Math.sin(this.idleTime * 1.7) + 1) * 0.9;
                } else {
                    this.isBlinking = true;
                    this.blinkTimer = 0.13;
                }
            }
        }

        render(ctx) {
            const { PALETTE } = CONFIG;
            const breath = Math.sin(this.idleTime * 2.4) * 1.3;
            const headBob = Math.sin(this.idleTime * 2.4 - 0.5) * 0.9;
            const moveAmp = this.moveIntensity;
            const stride = Math.sin(this.stridePhase) * 4.4 * moveAmp;
            const liftL = Math.max(0, Math.cos(this.stridePhase)) * 2.3 * moveAmp;
            const liftR = Math.max(0, -Math.cos(this.stridePhase)) * 2.3 * moveAmp;
            const strideBounce = Math.abs(Math.sin(this.stridePhase)) * 1.4 * moveAmp;
            const pushLean = moveAmp * 0.065;

            this.withTransform(ctx, function (c) {
                c.lineJoin = 'round';
                c.lineCap = 'round';

                // Soft path contact shadow beneath Eddy
                c.fillStyle = 'rgba(8, 28, 38, 0.28)';
                c.beginPath();
                c.ellipse(0, 20, 14 + moveAmp * 1.8, 4.5, 0, 0, Math.PI * 2);
                c.fill();

                // Coastal boots with smooth alternating stride
                c.fillStyle = '#2c4147';
                c.strokeStyle = OUTLINE_COLOR;
                c.lineWidth = 1.6;
                c.beginPath();
                c.ellipse(-4.5 - stride, 17.5 - liftL, 4.8, 3.2, 0, 0, Math.PI * 2);
                c.ellipse(4.5 + stride, 17.5 - liftR, 4.8, 3.2, 0, 0, Math.PI * 2);
                c.fill();
                c.stroke();

                // Sea-green expedition trousers tracking boot stride
                c.fillStyle = '#2d6d71';
                c.fillRect(-7 - stride * 0.6, 9 - liftL * 0.4, 5.5, 8);
                c.fillRect(1.5 + stride * 0.6, 9 - liftR * 0.4, 5.5, 8);
                c.strokeRect(-7 - stride * 0.6, 9 - liftL * 0.4, 5.5, 8);
                c.strokeRect(1.5 + stride * 0.6, 9 - liftR * 0.4, 5.5, 8);

                // Upper body with gentle forward push lean & stride bounce
                c.save();
                c.translate(0, 9 - strideBounce);
                c.rotate(pushLean);
                c.translate(0, -9);

                // Warm amber-sand coastal slicker coat
                c.fillStyle = '#e4a74e';
                c.beginPath();
                c.moveTo(-9, -6 + breath);
                c.lineTo(9, -6 + breath);
                c.lineTo(11, 11 + breath * 0.5);
                c.quadraticCurveTo(0, 13.5 + breath * 0.5, -11, 11 + breath * 0.5);
                c.closePath();
                c.fill();
                c.stroke();

                // Sea-green scarf / collar accent with animated breeze flutter when walking
                const scarfFlutter = Math.sin(this.stridePhase * 1.15 + this.idleTime * 2.5) * (1.2 + moveAmp * 3.4);
                c.fillStyle = PALETTE.KELP;
                c.beginPath();
                c.moveTo(-6, -7 + breath);
                c.quadraticCurveTo(-13 - moveAmp * 3, -5 + breath + scarfFlutter * 0.6, -15 - moveAmp * 4, -2 + breath + scarfFlutter);
                c.quadraticCurveTo(-10, -1 + breath + scarfFlutter * 0.4, -5, -5 + breath);
                c.closePath();
                c.fill();
                c.stroke();

                c.beginPath();
                c.ellipse(0, -6.5 + breath, 7.5, 3, 0, 0, Math.PI * 2);
                c.fill();
                c.stroke();

                // Brass coat buttons
                c.fillStyle = PALETTE.BRASS;
                c.beginPath();
                c.arc(2.5, 0 + breath * 0.8, 1.4, 0, Math.PI * 2);
                c.arc(2.5, 5.5 + breath * 0.6, 1.4, 0, Math.PI * 2);
                c.fill();

                // Head
                c.save();
                c.translate(0, -14 + headBob);

                c.fillStyle = '#f6d2b5';
                c.beginPath();
                c.arc(0, 0, 8.8, 0, Math.PI * 2);
                c.fill();
                c.stroke();

                // Rosy coastal cheek
                c.fillStyle = 'rgba(217, 123, 98, 0.36)';
                c.beginPath();
                c.ellipse(4.5, 2.2, 2.3, 1.5, 0, 0, Math.PI * 2);
                c.fill();

                // Expressive eye (blinks periodically)
                if (this.isBlinking) {
                    c.strokeStyle = OUTLINE_COLOR;
                    c.lineWidth = 1.6;
                    c.beginPath();
                    c.moveTo(2.4, -0.8);
                    c.lineTo(5.6, -0.8);
                    c.stroke();
                } else {
                    c.fillStyle = OUTLINE_COLOR;
                    c.beginPath();
                    c.arc(4.0, -1.0, 1.5, 0, Math.PI * 2);
                    c.fill();
                    c.fillStyle = '#ffffff';
                    c.beginPath();
                    c.arc(4.5, -1.5, 0.55, 0, Math.PI * 2);
                    c.fill();
                }

                // Friendly smile
                c.strokeStyle = OUTLINE_COLOR;
                c.lineWidth = 1.3;
                c.beginPath();
                c.arc(2.8, 2.4, 2.4, 0.15, Math.PI * 0.72);
                c.stroke();

                // Coastal explorer cap with brass goggle trim
                c.fillStyle = '#2d7a7f';
                c.strokeStyle = OUTLINE_COLOR;
                c.lineWidth = 1.6;
                c.beginPath();
                c.arc(-0.5, -3.5, 9.2, Math.PI, 0);
                c.lineTo(11, -3.5);
                c.quadraticCurveTo(10, -1.2, -9.8, -2.5);
                c.closePath();
                c.fill();
                c.stroke();

                // Brass goggle perched on cap brim
                c.fillStyle = PALETTE.BRASS;
                c.beginPath();
                c.arc(4.2, -5.8, 2.7, 0, Math.PI * 2);
                c.fill();
                c.stroke();
                c.fillStyle = '#aee7ef';
                c.beginPath();
                c.arc(4.2, -5.8, 1.4, 0, Math.PI * 2);
                c.fill();

                c.restore();

                // Guiding arm reaching forward toward the inclinometer rig handle
                c.strokeStyle = OUTLINE_COLOR;
                c.lineWidth = 5.2;
                c.beginPath();
                c.moveTo(4, -2 + breath);
                c.quadraticCurveTo(10, 1 + breath * 0.6, this.armReach, -1.5);
                c.stroke();

                c.strokeStyle = '#e4a74e';
                c.lineWidth = 3.0;
                c.beginPath();
                c.moveTo(4, -2 + breath);
                c.quadraticCurveTo(10, 1 + breath * 0.6, this.armReach, -1.5);
                c.stroke();

                // Hand gripping handle
                c.fillStyle = '#f6d2b5';
                c.strokeStyle = OUTLINE_COLOR;
                c.lineWidth = 1.4;
                c.beginPath();
                c.arc(this.armReach, -1.5, 2.8, 0, Math.PI * 2);
                c.fill();
                c.stroke();

                c.restore();
            });
        }
    }

    /**
     * Inclinometer Rig: coastal driftwood & brass arched surveyor frame
     * featuring twin buoyant skids, push-handle, curved degree measuring scale,
     * and an upper brass pivot pin for the hanging plumb-bob.
     */
    class InclinometerRigSprite extends BaseSprite {
        constructor(options) {
            super(
                Object.assign(
                    {
                        bounds: { width: 34, height: 34, radius: 17, offsetX: 0, offsetY: 2 }
                    },
                    options
                )
            );
            // Local coordinates relative to rig center
            this.pivotOffset = { x: 0, y: -27 };
            this.cargoDeckOffset = { x: 0, y: 9 };
            this.handleOffset = { x: -20, y: -1.5 };
            this.scaleRadius = 15;
            this.balanceZone = 'safe';
            this.instabilityWarning = 0;
            this.thermalExpansion = 0;
            this.thermalContraction = 0;
            this._pivotPos = { x: 0, y: 0 };
            this._deckPos = { x: 0, y: 0 };
        }

        /**
         * Returns the world-space position of the rig's top pivot pin,
         * accounting for rig position, scale, facing, and rotation.
         * @returns {{ x: number, y: number }}
         */
        getPivotWorldPosition() {
            const cos = Math.cos(this.rotation);
            const sin = Math.sin(this.rotation);
            const lx = this.pivotOffset.x * this.scale * this.facing;
            const ly = this.pivotOffset.y * this.scale;
            this._pivotPos.x = this.x + lx * cos - ly * sin;
            this._pivotPos.y = this.y + lx * sin + ly * cos;
            return this._pivotPos;
        }

        /**
         * Returns the world-space position of the cargo mounting deck.
         * @returns {{ x: number, y: number }}
         */
        getCargoDeckWorldPosition() {
            const cos = Math.cos(this.rotation);
            const sin = Math.sin(this.rotation);
            const lx = this.cargoDeckOffset.x * this.scale * this.facing;
            const ly = this.cargoDeckOffset.y * this.scale;
            this._deckPos.x = this.x + lx * cos - ly * sin;
            this._deckPos.y = this.y + lx * sin + ly * cos;
            return this._deckPos;
        }

        render(ctx) {
            const { PALETTE } = CONFIG;

            this.withTransform(ctx, function (c) {
                c.lineJoin = 'round';
                c.lineCap = 'round';

                // Soft contact shadow under rig skids
                c.fillStyle = 'rgba(8, 28, 38, 0.28)';
                c.beginPath();
                c.ellipse(0, 20.5, 25, 5, 0, 0, Math.PI * 2);
                c.fill();

                // Push-handle connecting back toward Eddy
                c.strokeStyle = OUTLINE_COLOR;
                c.lineWidth = 4.2;
                c.beginPath();
                c.moveTo(-14, 1);
                c.lineTo(this.handleOffset.x, this.handleOffset.y);
                c.stroke();

                c.strokeStyle = PALETTE.BRASS;
                c.lineWidth = 2.0;
                c.beginPath();
                c.moveTo(-14, 1);
                c.lineTo(this.handleOffset.x, this.handleOffset.y);
                c.stroke();

                // Twin buoyant coastal skids / pontoons
                c.fillStyle = '#38575c';
                c.strokeStyle = OUTLINE_COLOR;
                c.lineWidth = 1.6;
                c.beginPath();
                c.moveTo(-22, 16);
                c.lineTo(21, 16);
                c.quadraticCurveTo(25, 16, 23, 19);
                c.lineTo(-21, 19);
                c.quadraticCurveTo(-24, 19, -22, 16);
                c.closePath();
                c.fill();
                c.stroke();

                // Brass skid front cap
                c.fillStyle = PALETTE.BRASS;
                c.beginPath();
                c.arc(21, 17.5, 2.2, 0, Math.PI * 2);
                c.fill();

                // Wooden lower cargo deck beam
                c.fillStyle = '#9c6e44';
                c.strokeStyle = OUTLINE_COLOR;
                c.lineWidth = 1.6;
                c.beginPath();
                c.rect(-17, 10, 34, 6);
                c.fill();
                c.stroke();

                // Thermal expansion (warm orange) or contraction (cool cyan) aura + micro shimmer particles
                if (this.thermalExpansion > 0.08) {
                    const shimmer = 0.8 + 0.2 * Math.sin(this.idleTime * 6.5);
                    const glowAlpha = Math.min(0.45, this.thermalExpansion * 0.42) * shimmer;
                    c.strokeStyle = 'rgba(242, 153, 74, ' + glowAlpha.toFixed(2) + ')';
                    c.lineWidth = 5.5 + this.thermalExpansion * 1.4;
                    c.beginPath();
                    c.moveTo(-15, 10);
                    c.lineTo(0, this.pivotOffset.y);
                    c.lineTo(15, 10);
                    c.stroke();

                    if (this.thermalExpansion > 0.3) {
                        c.fillStyle = 'rgba(247, 201, 107, ' + (0.65 * this.thermalExpansion * shimmer).toFixed(2) + ')';
                        for (let h = 0; h < 2; h++) {
                            const rise = ((this.idleTime * 18 + h * 11) % 24);
                            const hx = (h === 0 ? -9 : 9) + Math.sin(this.idleTime * 4 + h) * 2;
                            c.beginPath();
                            c.arc(hx, 8 - rise, 1.4, 0, Math.PI * 2);
                            c.fill();
                        }
                    }
                } else if (this.thermalContraction > 0.08) {
                    const shimmer = 0.8 + 0.2 * Math.sin(this.idleTime * 5.2);
                    const coolAlpha = Math.min(0.48, this.thermalContraction * 0.45) * shimmer;
                    c.strokeStyle = 'rgba(114, 210, 240, ' + coolAlpha.toFixed(2) + ')';
                    c.lineWidth = 5.2;
                    c.beginPath();
                    c.moveTo(-15, 10);
                    c.lineTo(0, this.pivotOffset.y);
                    c.lineTo(15, 10);
                    c.stroke();

                    if (this.thermalContraction > 0.3) {
                        c.fillStyle = 'rgba(224, 247, 255, ' + (0.7 * this.thermalContraction * shimmer).toFixed(2) + ')';
                        c.beginPath();
                        c.arc(-8, -6 + Math.sin(this.idleTime * 3) * 2, 1.3, 0, Math.PI * 2);
                        c.arc(8, -10 + Math.cos(this.idleTime * 3) * 2, 1.3, 0, Math.PI * 2);
                        c.fill();
                    }
                }

                // Arched brass & driftwood inclinometer A-frame
                c.strokeStyle = OUTLINE_COLOR;
                c.lineWidth = 5.4;
                c.beginPath();
                c.moveTo(-15, 10);
                c.lineTo(0, this.pivotOffset.y);
                c.lineTo(15, 10);
                c.stroke();

                c.strokeStyle = this.thermalExpansion > 0.25
                    ? '#f2a65a'
                    : this.thermalContraction > 0.25
                        ? '#88dcf2'
                        : PALETTE.BRASS;
                c.lineWidth = 2.8;
                c.beginPath();
                c.moveTo(-15, 10);
                c.lineTo(0, this.pivotOffset.y);
                c.lineTo(15, 10);
                c.stroke();

                // Curved ivory measuring scale arc inside the upper arch
                const r = this.scaleRadius;
                const startA = Math.PI * 0.5 - 0.72;
                const endA = Math.PI * 0.5 + 0.72;

                c.save();
                c.translate(0, this.pivotOffset.y);

                // Cream dial backing band
                c.strokeStyle = '#f5eedc';
                c.lineWidth = 7;
                c.beginPath();
                c.arc(0, 0, r, startA, endA);
                c.stroke();

                // Dial outer rim
                c.strokeStyle = OUTLINE_COLOR;
                c.lineWidth = 1.2;
                c.beginPath();
                c.arc(0, 0, r + 3.5, startA, endA);
                c.stroke();

                // Outer unstable warning zones on scale edges
                c.strokeStyle = '#eb5e55';
                c.lineWidth = 2.0;
                c.beginPath();
                c.arc(0, 0, r, startA, startA + 0.22);
                c.stroke();
                c.beginPath();
                c.arc(0, 0, r, endA - 0.22, endA);
                c.stroke();

                // Safe center green zone on scale (-15°..+15°)
                c.strokeStyle = '#3b9a89';
                c.lineWidth = 2.4;
                c.beginPath();
                c.arc(0, 0, r, Math.PI * 0.5 - 0.25, Math.PI * 0.5 + 0.25);
                c.stroke();

                // Instability glow feedback around the scale when moderate or critical
                if (this.instabilityWarning > 0.08) {
                    const pulse = 0.55 + 0.45 * Math.sin(this.idleTime * 9);
                    const isCritical = this.balanceZone === 'critical';
                    c.strokeStyle = isCritical
                        ? 'rgba(235, 94, 85, ' + (0.68 * pulse).toFixed(2) + ')'
                        : 'rgba(242, 193, 78, ' + (0.55 * pulse).toFixed(2) + ')';
                    c.lineWidth = isCritical ? 3.2 : 2.2;
                    c.beginPath();
                    c.arc(0, 0, r + 5.5, startA - 0.08, endA + 0.08);
                    c.stroke();

                    if (isCritical) {
                        c.fillStyle = '#eb5e55';
                        c.strokeStyle = OUTLINE_COLOR;
                        c.lineWidth = 1.2;
                        c.beginPath();
                        c.arc(0, -11.5, 5.5, 0, Math.PI * 2);
                        c.fill();
                        c.stroke();

                        c.fillStyle = '#ffffff';
                        c.font = '700 8px "Segoe UI", sans-serif';
                        c.textAlign = 'center';
                        c.textBaseline = 'middle';
                        c.fillText('!', 0, -11.2);
                    }
                }

                // Degree tick marks along scale
                c.strokeStyle = OUTLINE_COLOR;
                c.lineWidth = 1.1;
                for (let t = -3; t <= 3; t++) {
                    const a = Math.PI * 0.5 + t * 0.21;
                    const inner = t === 0 ? r - 4.2 : r - 2.6;
                    const outer = r + 3.2;
                    c.beginPath();
                    c.moveTo(Math.cos(a) * inner, Math.sin(a) * inner);
                    c.lineTo(Math.cos(a) * outer, Math.sin(a) * outer);
                    c.stroke();
                }

                // Top brass pivot pin housing
                c.fillStyle = PALETTE.BRASS;
                c.strokeStyle = OUTLINE_COLOR;
                c.lineWidth = 1.6;
                c.beginPath();
                c.arc(0, 0, 4.2, 0, Math.PI * 2);
                c.fill();
                c.stroke();

                c.fillStyle = PALETTE.FOAM;
                c.beginPath();
                c.arc(-0.8, -0.8, 1.3, 0, Math.PI * 2);
                c.fill();

                c.restore();
            });
        }
    }

    /**
     * Hanging Plumb-Bob: suspended from the rig's top pivot pin,
     * swinging gently during idle and prepared for Phase 06 pendulum physics.
     */
    class PlumbBobSprite extends BaseSprite {
        constructor(options) {
            const opts = options || {};
            super(
                Object.assign(
                    {
                        bounds: { width: 12, height: 24, radius: 6, offsetX: 0, offsetY: 16 }
                    },
                    opts
                )
            );
            this.length = typeof opts.length === 'number' ? opts.length : 13;
            this.lengthMultiplier = 1;
            this.swingAngle = 0; // Radians relative to vertical down
            this.angularVelocity = 0;
        }

        update(dt, physicsAngleRad, angularVelRad) {
            super.update(dt);
            if (typeof physicsAngleRad === 'number') {
                this.swingAngle = physicsAngleRad;
            } else {
                this.swingAngle = Math.sin(this.idleTime * 2.1) * 0.035;
            }
            this.angularVelocity = typeof angularVelRad === 'number' ? angularVelRad : 0;
            this.rotation = this.swingAngle;
        }

        render(ctx) {
            const { PALETTE } = CONFIG;
            const effLen = this.length * (this.lengthMultiplier || 1);
            const vel = this.angularVelocity || 0;

            // Subtle velocity motion-trail arc behind the brass plumb-bob tip during brisk swings
            if (Math.abs(vel) > 0.35 && this.visible && this.alpha > 0.05) {
                const trailSpan = Math.max(-0.34, Math.min(0.34, -vel * 0.14));
                ctx.save();
                ctx.globalAlpha *= this.alpha * Math.min(0.42, Math.abs(vel) * 0.22);
                ctx.translate(this.x, this.y);
                ctx.strokeStyle = PALETTE.BRASS;
                ctx.lineWidth = 2.0;
                ctx.lineCap = 'round';
                ctx.beginPath();
                const baseA = Math.PI * 0.5 - this.rotation * this.facing;
                const a1 = baseA;
                const a2 = baseA + trailSpan * this.facing;
                ctx.arc(0, 0, (effLen + 3) * this.scale, Math.min(a1, a2), Math.max(a1, a2));
                ctx.stroke();
                ctx.restore();
            }

            this.withTransform(ctx, function (c) {
                c.lineJoin = 'round';
                c.lineCap = 'round';

                // Taut brass suspension cord
                c.strokeStyle = OUTLINE_COLOR;
                c.lineWidth = 1.6;
                c.beginPath();
                c.moveTo(0, 2);
                c.lineTo(0, effLen);
                c.stroke();

                // Teardrop brass plumb-bob body + coral-red pointer tip
                c.fillStyle = PALETTE.BRASS;
                c.strokeStyle = OUTLINE_COLOR;
                c.lineWidth = 1.4;
                c.beginPath();
                c.moveTo(0, effLen - 2);
                c.lineTo(4.2, effLen + 2.2);
                c.lineTo(0, effLen + 7.5);
                c.lineTo(-4.2, effLen + 2.2);
                c.closePath();
                c.fill();
                c.stroke();

                // Coral pointer tip for crisp readability against ivory scale
                c.fillStyle = PALETTE.CORAL_ACCENT;
                c.beginPath();
                c.moveTo(-2.2, effLen + 4.4);
                c.lineTo(2.2, effLen + 4.4);
                c.lineTo(0, effLen + 8.2);
                c.closePath();
                c.fill();

                // Pivot ring accent
                c.fillStyle = PALETTE.FOAM;
                c.beginPath();
                c.arc(0, 0, 1.5, 0, Math.PI * 2);
                c.fill();
            });
        }
    }

    /**
     * Cargo Load: coastal specimen crate, tank, core, or beacon strapped
     * rigidly onto the inclinometer rig's deck attachment point.
     */
    class CargoSprite extends BaseSprite {
        constructor(options) {
            const opts = options || {};
            super(
                Object.assign(
                    {
                        bounds: { width: 20, height: 14, radius: 9, offsetX: 0, offsetY: -4 }
                    },
                    opts
                )
            );
            this.loadType = opts.loadType || 'tide_vial';
            this.mass = typeof opts.mass === 'number' ? opts.mass : 6.0;
            this.centerOffsetX = typeof opts.centerOffsetX === 'number' ? opts.centerOffsetX : 0;
            this.centerOffsetY = typeof opts.centerOffsetY === 'number' ? opts.centerOffsetY : 0.35;
            this.stability = 1.0;
            this.unsafeWarning = false;
        }

        update(dt) {
            super.update(dt);
            // Cargo stays strictly locked to its rig deck attachment point (no independent movement)
        }

        render(ctx) {
            const { PALETTE } = CONFIG;
            const spec = (CONFIG.CARGO_TYPES && CONFIG.CARGO_TYPES[this.loadType]) || {
                bodyColor: '#c88d55',
                accentColor: '#6fe3d6',
                shape: 'crate'
            };

            const accentColor =
                this.stability < 0.25
                    ? '#eb5e55'
                    : this.stability < 0.6
                        ? '#f2c14e'
                        : spec.accentColor;

            this.withTransform(ctx, function (c) {
                c.lineJoin = 'round';
                c.lineCap = 'round';

                // Unsafe tilt caution aura around attached cargo
                if (this.unsafeWarning) {
                    const pulse = 0.55 + 0.45 * Math.sin(this.idleTime * 10);
                    c.strokeStyle = 'rgba(235, 94, 85, ' + (0.75 * pulse).toFixed(2) + ')';
                    c.lineWidth = 2.4;
                    c.beginPath();
                    c.ellipse(0, -5, 14, 9.5, 0, 0, Math.PI * 2);
                    c.stroke();
                }

                c.strokeStyle = OUTLINE_COLOR;
                c.lineWidth = 1.5;

                if (spec.shape === 'tank') {
                    // Kelp Press Tank
                    c.fillStyle = spec.bodyColor;
                    c.beginPath();
                    c.rect(-10, -10, 20, 12);
                    c.fill();
                    c.stroke();

                    c.fillStyle = accentColor;
                    c.fillRect(-6, -8, 12, 8);
                    c.strokeRect(-6, -8, 12, 8);
                } else if (spec.shape === 'core') {
                    // Heavy Vent / Basalt Core Drum
                    c.fillStyle = spec.bodyColor;
                    c.beginPath();
                    c.rect(-11, -10, 22, 12);
                    c.fill();
                    c.stroke();

                    c.fillStyle = accentColor;
                    c.fillRect(-11, -6, 22, 4);
                    c.strokeRect(-11, -6, 22, 4);
                } else if (spec.shape === 'beacon') {
                    // Deep Sonar Buoy
                    c.fillStyle = spec.bodyColor;
                    c.beginPath();
                    c.moveTo(-10, 2);
                    c.lineTo(-7, -10);
                    c.lineTo(7, -10);
                    c.lineTo(10, 2);
                    c.closePath();
                    c.fill();
                    c.stroke();

                    c.fillStyle = accentColor;
                    c.beginPath();
                    c.arc(0, -10.5, 4.5, Math.PI, 0);
                    c.fill();
                    c.stroke();
                } else if (spec.shape === 'bell') {
                    // Abyssal Pressure Bell Dome
                    c.fillStyle = spec.bodyColor;
                    c.beginPath();
                    c.arc(0, 1, 11.5, Math.PI, 0);
                    c.lineTo(11.5, 2);
                    c.lineTo(-11.5, 2);
                    c.closePath();
                    c.fill();
                    c.stroke();

                    c.fillStyle = accentColor;
                    c.beginPath();
                    c.arc(0, -4.5, 3.6, 0, Math.PI * 2);
                    c.fill();
                    c.stroke();
                } else {
                    // Specimen Crate + Tide Canister
                    c.fillStyle = spec.bodyColor;
                    c.beginPath();
                    c.rect(-10, -8, 20, 10);
                    c.fill();
                    c.stroke();

                    c.strokeStyle = '#8b572c';
                    c.lineWidth = 1.1;
                    c.beginPath();
                    c.moveTo(-9, -3);
                    c.lineTo(9, -3);
                    c.stroke();

                    c.fillStyle = PALETTE.BRASS;
                    c.fillRect(-10, -8, 3, 3);
                    c.fillRect(7, -8, 3, 3);

                    c.fillStyle = accentColor;
                    c.strokeStyle = OUTLINE_COLOR;
                    c.lineWidth = 1.3;
                    c.beginPath();
                    c.ellipse(0, -10.5, 5.5, 3.2, 0, 0, Math.PI * 2);
                    c.fill();
                    c.stroke();
                }

                // Rigid leather/brass tie-down straps locked to rig deck
                c.strokeStyle = '#4e331f';
                c.lineWidth = 1.9;
                c.beginPath();
                c.moveTo(-5, 2);
                c.lineTo(-5, -8);
                c.moveTo(5, 2);
                c.lineTo(5, -8);
                c.stroke();

                // Subtle Center-of-Mass marker dot & dynamic fluid/pressure shimmer inside cargo
                const shimmerShift = Math.sin(this.idleTime * 3.4) * (1.2 + (1 - this.stability) * 2.5);
                const comMarkX = Math.max(-7, Math.min(7, this.centerOffsetX * 1.6 + shimmerShift * 0.25));
                const comMarkY = -3 - Math.min(5, this.centerOffsetY * 3.2);
                c.fillStyle = PALETTE.FOAM;
                c.beginPath();
                c.arc(comMarkX, comMarkY, 1.5, 0, Math.PI * 2);
                c.fill();

                c.strokeStyle = 'rgba(244, 251, 252, 0.38)';
                c.lineWidth = 1;
                c.beginPath();
                c.moveTo(-4, -5 + shimmerShift * 0.18);
                c.lineTo(4, -5 - shimmerShift * 0.18);
                c.stroke();
            });
        }
    }

    Tidepool.Sprites = {
        BaseSprite,
        PlayerCharacterSprite,
        InclinometerRigSprite,
        PlumbBobSprite,
        CargoSprite
    };
})(window);
