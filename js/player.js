/**
 * player.js
 * Player entity controller composing reusable sprite classes (Eddy, InclinometerRig,
 * PlumbBob, and Cargo) driven by centralized State variables.
 * Prepared for Phase 06 movement, balancing physics, and collision detection.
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
         * (State.playerPosition, State.balance) and active facing/scale.
         * @param {number} [idleBob=0]
         */
        syncSprites(idleBob) {
            const bob = typeof idleBob === 'number' ? idleBob : 0;
            const s = this.spriteScale;
            const pos = State.playerPosition;
            const rigTiltRad = (State.balance * Math.PI) / 180;

            characterSprite.setScale(s);
            characterSprite.facing = this.facing;
            characterSprite.setPosition(pos.x - 24 * s * this.facing, pos.y + bob * 0.65);
            characterSprite.setRotation(rigTiltRad * 0.25);

            rigSprite.setScale(s);
            rigSprite.facing = this.facing;
            rigSprite.setPosition(pos.x + 12 * s * this.facing, pos.y + bob);
            rigSprite.setRotation(rigTiltRad);

            const deckPos = rigSprite.getCargoDeckWorldPosition();
            cargoSprite.setScale(s);
            cargoSprite.facing = this.facing;
            cargoSprite.setPosition(deckPos.x, deckPos.y);
            cargoSprite.setRotation(rigTiltRad);

            const pivotPos = rigSprite.getPivotWorldPosition();
            plumbBobSprite.setScale(s);
            plumbBobSprite.facing = this.facing;
            plumbBobSprite.setPosition(pivotPos.x, pivotPos.y);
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
         * Returns combined world-space collider bounds prepared for Phase 06.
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
         * Resets the player entity and sprites to a spawn coordinate on the coastal path.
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
            StateActions.syncPlayerPosition(this.x, this.y);
            this.syncSprites(0);
        },

        /**
         * Updates player position, sprite idle animations, and state-driven transforms.
         * Full balancing physics and hazard collisions remain deferred to Phase 06.
         * @param {number} dt - Delta time in seconds
         * @param {{ x: number, y: number }} inputAxis - Normalized input vector
         * @param {Object} levelData - Active level configuration
         */
        update(dt, inputAxis, levelData) {
            this.bobPhase += dt * 2.2;

            if (State.gameStatus === CONFIG.STATUS.PLAYING) {
                if (Math.abs(inputAxis.x) > 0.1) {
                    this.facing = inputAxis.x > 0 ? 1 : -1;
                }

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

            const isIdleState =
                State.gameStatus === CONFIG.STATUS.READY ||
                State.gameStatus === CONFIG.STATUS.MENU;
            const idleBob = isIdleState ? Math.sin(this.bobPhase) * 3.5 : Math.sin(this.bobPhase * 0.9) * 1.1;

            this.syncSprites(idleBob);

            characterSprite.vx = this.vx;
            characterSprite.vy = this.vy;
            rigSprite.vx = this.vx;
            rigSprite.vy = this.vy;

            characterSprite.update(dt);
            rigSprite.update(dt);
            cargoSprite.update(dt, rigSprite.rotation);
            plumbBobSprite.update(dt, rigSprite.rotation);
        },

        /**
         * Renders the assembled rig, cargo, plumb-bob, and Eddy character sprites.
         * @param {CanvasRenderingContext2D} ctx
         */
        render(ctx) {
            // Ensure sprites match centralized State even on first frame before update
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
