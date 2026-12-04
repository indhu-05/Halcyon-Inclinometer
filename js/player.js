/**
 * player.js
 * Player entity controller composing reusable sprite classes (Eddy, InclinometerRig,
 * PlumbBob, and Cargo) driven by centralized State and independent Physics calculations.
 */
(function (global) {
    'use strict';

    const Tidepool = (global.Tidepool = global.Tidepool || {});
    const { CONFIG, State, StateActions, Physics, Collision, Sprites } = Tidepool;

    const characterSprite = new Sprites.PlayerCharacterSprite({
        x: CONFIG.PLAYER.START_X - 24,
        y: CONFIG.PLAYER.START_Y,
        scale: CONFIG.PLAYER.SPRITE_SCALE
    });

    const rigSprite = new Sprites.InclinometerRigSprite({
        x: CONFIG.PLAYER.START_X + 12,
        y: CONFIG.PLAYER.START_Y,
        scale: CONFIG.PLAYER.SPRITE_SCALE
    });

    const plumbBobSprite = new Sprites.PlumbBobSprite({
        x: CONFIG.PLAYER.START_X + 12,
        y: CONFIG.PLAYER.START_Y - 27,
        scale: CONFIG.PLAYER.SPRITE_SCALE
    });

    const cargoSprite = new Sprites.CargoSprite({
        x: CONFIG.PLAYER.START_X + 12,
        y: CONFIG.PLAYER.START_Y + 9,
        scale: CONFIG.PLAYER.SPRITE_SCALE
    });

    const Player = {
        x: CONFIG.PLAYER.START_X,
        y: CONFIG.PLAYER.START_Y,
        vx: 0,
        vy: 0,
        radius: CONFIG.PLAYER.RADIUS,
        bobPhase: 0,
        facing: 1,
        spriteScale: CONFIG.PLAYER.SPRITE_SCALE,

        sprites: {
            character: characterSprite,
            rig: rigSprite,
            plumbBob: plumbBobSprite,
            cargo: cargoSprite
        },

        /**
         * Synchronizes all four sprite components from centralized State
         * (State.playerPosition, State.balance, State.plumbBobAngle, State.balanceZone).
         * @param {number} [idleBob=0]
         */
        syncSprites(idleBob) {
            const bob = typeof idleBob === 'number' ? idleBob : 0;
            const s = this.spriteScale;
            const pos = State.playerPosition;
            const rigTiltRad = (State.balance * Math.PI) / 180;
            const plumbAngleRad = (State.plumbBobAngle * Math.PI) / 180;

            characterSprite.setScale(s);
            characterSprite.facing = this.facing;
            characterSprite.setPosition(pos.x - 24 * s * this.facing, pos.y + bob * 0.65);
            characterSprite.setRotation(rigTiltRad * 0.25);

            rigSprite.setScale(s);
            rigSprite.facing = this.facing;
            rigSprite.setPosition(pos.x + 12 * s * this.facing, pos.y + bob);
            rigSprite.setRotation(rigTiltRad);
            rigSprite.balanceZone = State.balanceZone;
            rigSprite.instabilityWarning = State.instabilityWarning;

            const deckPos = rigSprite.getCargoDeckWorldPosition();
            cargoSprite.setScale(s);
            cargoSprite.facing = this.facing;
            cargoSprite.setPosition(deckPos.x, deckPos.y);
            cargoSprite.setRotation(rigTiltRad);
            cargoSprite.stability = State.balanceStability / 100;

            const pivotPos = rigSprite.getPivotWorldPosition();
            plumbBobSprite.setScale(s);
            plumbBobSprite.facing = this.facing;
            plumbBobSprite.setPosition(pivotPos.x, pivotPos.y);
            plumbBobSprite.setRotation(plumbAngleRad);
        },

        /**
         * Adjusts uniform scale across Eddy, Rig, Plumb-Bob, and Cargo sprites.
         * @param {number} scale
         */
        setScale(scale) {
            this.spriteScale = Math.max(0.4, Math.min(2.0, scale));
            this.syncSprites(0);
        },

        /**
         * Returns combined world-space collider bounds prepared for future phases.
         * @returns {{ x: number, y: number, width: number, height: number, radius: number }}
         */
        getColliderBounds() {
            const s = this.spriteScale;
            const w = CONFIG.PLAYER.HITBOX_WIDTH * s;
            const h = CONFIG.PLAYER.HITBOX_HEIGHT * s;
            return {
                x: this.x - w / 2,
                y: this.y - h / 2,
                width: w,
                height: h,
                radius: this.radius * s
            };
        },

        /**
         * Resets the player entity, pendulum state, and sprites to a spawn coordinate.
         * @param {{ x: number, y: number }} [spawn]
         */
        reset(spawn) {
            const target = spawn || { x: CONFIG.PLAYER.START_X, y: CONFIG.PLAYER.START_Y };
            this.x = target.x;
            this.y = target.y;
            this.vx = 0;
            this.vy = 0;
            this.bobPhase = 0;
            this.facing = 1;
            State.balance = 0;
            State.plumbBobAngle = 0;
            State.plumbBobAngularVelocity = 0;
            State.plumbBobAngularAcceleration = 0;
            State.balanceStability = 100;
            State.balanceZone = 'safe';
            State.instabilityWarning = 0;
            StateActions.syncPlayerPosition(this.x, this.y);
            this.syncSprites(0);
        },

        /**
         * Updates player movement, uneven-path rig tilt, plumb-bob pendulum physics,
         * and sprite animations using delta time.
         * @param {number} dt - Delta time in seconds
         * @param {{ x: number, y: number }} inputAxis - Normalized input vector
         * @param {Object} levelData - Active level configuration
         */
        update(dt, inputAxis, levelData) {
            if (State.gameStatus === CONFIG.STATUS.PAUSED) {
                return;
            }

            this.bobPhase += dt * 2.2;

            if (State.gameStatus === CONFIG.STATUS.PLAYING) {
                if (Math.abs(inputAxis.x) > 0.1) {
                    this.facing = inputAxis.x > 0 ? 1 : -1;
                }

                const prevVx = this.vx;
                const prevBalance = State.balance;

                const accel = CONFIG.PHYSICS.THRUST_ACCEL;
                Physics.integrateVelocity(this, inputAxis.x * accel, inputAxis.y * accel, dt);
                Physics.applyWaterDrag(this, dt);

                this.x += this.vx * dt;
                this.y += this.vy * dt;

                Collision.resolvePlatformCollisions(this, levelData ? levelData.platforms : []);
                Collision.clampEntityToTidepool(this);

                // Compute horizontal acceleration for natural plumb-bob inertial swing
                const horizontalAccel = dt > 0 ? (this.vx - prevVx) / dt : 0;

                // Rig tilts naturally across uneven coastal path & slopes
                const terrain = Physics.computeTerrainTilt(
                    this.x,
                    this.y,
                    this.vx,
                    this.vy,
                    levelData,
                    State.elapsedTime
                );
                State.balance = Physics.updateInclinometerBalance(
                    State.balance,
                    terrain.targetRigTiltDeg,
                    dt
                );

                const rigTiltRate = dt > 0 ? (State.balance - prevBalance) / dt : 0;
                Physics.stepPendulumPhysics(State, horizontalAccel, rigTiltRate, dt);

                const stabilityInfo = Physics.evaluateBalanceStability(
                    State.balance,
                    State.plumbBobAngle,
                    levelData
                );
                State.balanceStability = stabilityInfo.balanceStability;
                State.balanceZone = stabilityInfo.balanceZone;
                State.instabilityWarning = Physics.lerp(
                    State.instabilityWarning,
                    stabilityInfo.instabilityWarning,
                    Physics.clamp(dt * 8, 0, 1)
                );

                StateActions.syncPlayerPosition(this.x, this.y);
            } else if (State.gameStatus === CONFIG.STATUS.READY || State.gameStatus === CONFIG.STATUS.MENU) {
                // Smoothly settle rig tilt & pendulum back toward resting equilibrium
                const calmSwell = Math.sin(this.bobPhase) * 2.2;
                State.balance = Physics.updateInclinometerBalance(State.balance, calmSwell, dt);
                Physics.stepPendulumPhysics(State, 0, 0, dt);

                const stabilityInfo = Physics.evaluateBalanceStability(
                    State.balance,
                    State.plumbBobAngle,
                    levelData
                );
                State.balanceStability = stabilityInfo.balanceStability;
                State.balanceZone = stabilityInfo.balanceZone;
                State.instabilityWarning = Physics.lerp(
                    State.instabilityWarning,
                    stabilityInfo.instabilityWarning,
                    Physics.clamp(dt * 8, 0, 1)
                );
            }

            const isIdleState =
                State.gameStatus === CONFIG.STATUS.READY ||
                State.gameStatus === CONFIG.STATUS.MENU;
            const idleBob = isIdleState ? Math.sin(this.bobPhase) * 3.5 : Math.sin(this.bobPhase * 0.9) * 1.1;

            this.syncSprites(idleBob);

            const plumbAngleRad = (State.plumbBobAngle * Math.PI) / 180;
            characterSprite.vx = this.vx;
            characterSprite.vy = this.vy;
            rigSprite.vx = this.vx;
            rigSprite.vy = this.vy;

            characterSprite.update(dt);
            rigSprite.update(dt);
            cargoSprite.update(dt, rigSprite.rotation);
            plumbBobSprite.update(dt, plumbAngleRad);
        },

        /**
         * Renders the assembled rig, cargo, plumb-bob, and Eddy character sprites.
         * @param {CanvasRenderingContext2D} ctx
         */
        render(ctx) {
            if (State.deltaTime === 0) {
                this.syncSprites(0);
            }

            rigSprite.render(ctx);
            cargoSprite.render(ctx);
            plumbBobSprite.render(ctx);
            characterSprite.render(ctx);
        }
    };

    Tidepool.Player = Player;
})(window);
