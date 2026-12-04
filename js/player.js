/**
 * player.js
 * Player entity module representing Eddy's coastal inclinometer vessel.
 * Phase 01 establishes position, gentle preview movement, balance visualization, and rendering.
 */
(function (global) {
    'use strict';

    const Tidepool = (global.Tidepool = global.Tidepool || {});
    const { CONFIG, State, StateActions, Physics, Collision } = Tidepool;

    const Player = {
        x: CONFIG.PLAYER.START_X,
        y: CONFIG.PLAYER.START_Y,
        vx: 0,
        vy: 0,
        radius: CONFIG.PLAYER.RADIUS,
        bobPhase: 0,

        /**
         * Resets the player entity to a spawn coordinate with zero velocity.
         * @param {{ x: number, y: number }} [spawn]
         */
        reset(spawn) {
            const target = spawn || { x: CONFIG.PLAYER.START_X, y: CONFIG.PLAYER.START_Y };
            this.x = target.x;
            this.y = target.y;
            this.vx = 0;
            this.vy = 0;
            this.bobPhase = 0;
            StateActions.syncPlayerPosition(this.x, this.y);
        },

        /**
         * Updates player position, fluid drag, and inclinometer tilt.
         * Full current, eddy, and thermal mechanics are deferred to Phase 02.
         * @param {number} dt - Delta time in seconds
         * @param {{ x: number, y: number }} inputAxis - Normalized input vector
         * @param {Object} levelData - Active level configuration
         */
        update(dt, inputAxis, levelData) {
            this.bobPhase += dt * 2.2;

            if (State.gameStatus === CONFIG.STATUS.PLAYING) {
                const accel = CONFIG.PHYSICS.THRUST_ACCEL;
                Physics.integrateVelocity(this, inputAxis.x * accel, inputAxis.y * accel, dt);
                Physics.applyWaterDrag(this, dt);

                this.x += this.vx * dt;
                this.y += this.vy * dt;

                Collision.resolvePlatformCollisions(this, levelData ? levelData.platforms : []);
                Collision.clampEntityToTidepool(this);

                const targetTilt = (this.vx / CONFIG.PHYSICS.MAX_SPEED) * 28;
                State.balance = Physics.updateInclinometerBalance(State.balance, targetTilt, dt);
                StateActions.syncPlayerPosition(this.x, this.y);
            } else if (State.gameStatus === CONFIG.STATUS.READY || State.gameStatus === CONFIG.STATUS.MENU) {
                // Gentle idle stabilization before gameplay begins
                State.balance = Physics.updateInclinometerBalance(State.balance, Math.sin(this.bobPhase) * 3, dt);
            }
        },

        /**
         * Renders the coastal brass-and-glass inclinometer vessel on the Canvas.
         * @param {CanvasRenderingContext2D} ctx
         */
        render(ctx) {
            const { PALETTE } = CONFIG;
            const isIdleState =
                State.gameStatus === CONFIG.STATUS.READY ||
                State.gameStatus === CONFIG.STATUS.MENU;
            const idleBob = isIdleState ? Math.sin(this.bobPhase) * 4 : 0;
            const drawX = this.x;
            const drawY = this.y + idleBob;
            const tiltRad = (State.balance * Math.PI) / 180;

            ctx.save();
            ctx.translate(drawX, drawY);
            ctx.rotate(tiltRad);

            // Outer coastal aura
            ctx.fillStyle = 'rgba(134, 211, 224, 0.16)';
            ctx.beginPath();
            ctx.arc(0, 0, this.radius + 7, 0, Math.PI * 2);
            ctx.fill();

            // Brass hull ring
            ctx.fillStyle = PALETTE.BRASS;
            ctx.strokeStyle = PALETTE.BRASS_DARK;
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.arc(0, 0, this.radius, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();

            // Glass viewport dome
            const domeGrad = ctx.createRadialGradient(-5, -6, 3, 0, 0, this.radius - 5);
            domeGrad.addColorStop(0, '#c6f1f7');
            domeGrad.addColorStop(1, '#185469');
            ctx.fillStyle = domeGrad;
            ctx.beginPath();
            ctx.arc(0, 0, this.radius - 5, 0, Math.PI * 2);
            ctx.fill();

            // Internal inclinometer horizon line & pendulum needle
            ctx.strokeStyle = 'rgba(244, 248, 250, 0.65)';
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.moveTo(-this.radius + 8, 0);
            ctx.lineTo(this.radius - 8, 0);
            ctx.stroke();

            // Counter-rotating gravity needle to show real inclination
            ctx.save();
            ctx.rotate(-tiltRad);
            ctx.strokeStyle = PALETTE.CORAL_ACCENT;
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.moveTo(0, -8);
            ctx.lineTo(0, 10);
            ctx.stroke();

            ctx.fillStyle = PALETTE.FOAM;
            ctx.beginPath();
            ctx.arc(0, 0, 3, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();

            ctx.restore();
        }
    };

    Tidepool.Player = Player;
})(window);
