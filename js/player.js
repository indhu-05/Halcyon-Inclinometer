/**
 * player.js
 * Player entity controller navigating along smooth switchback coastal routes,
 * clamped within visible path boundaries, tracking checkpoints and distance,
 * and coupling slopes, sharp turns, and uneven terrain to rig/plumb-bob physics.
 */
(function (global) {
    'use strict';

    const Tidepool = (global.Tidepool = global.Tidepool || {});
    const { CONFIG, State, StateActions, Physics, Path, Sprites } = Tidepool;

    const MAX_LATERAL_OFFSET = 8;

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

    let warningCooldown = 0;

    const Player = {
        x: CONFIG.PLAYER.START_X,
        y: CONFIG.PLAYER.START_Y,
        vx: 0,
        vy: 0,
        pathDistance: 0,
        pathSpeed: 0,
        lateralOffset: 0,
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
         * while keeping Cargo rigidly attached to the rig's deck mount.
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
            cargoSprite.loadType = State.cargo.type;
            cargoSprite.mass = State.cargo.weightKg;
            cargoSprite.centerOffsetX = State.cargo.centerOffsetX;
            cargoSprite.centerOffsetY = State.cargo.centerOffsetY;
            cargoSprite.stability = State.loadStability / 100;
            cargoSprite.unsafeWarning = State.unsafeTiltWarning;

            const pivotPos = rigSprite.getPivotWorldPosition();
            plumbBobSprite.setScale(s);
            plumbBobSprite.facing = this.facing;
            plumbBobSprite.setPosition(pivotPos.x, pivotPos.y);
            plumbBobSprite.setRotation(plumbAngleRad);
        },

        setScale(scale) {
            this.spriteScale = Math.max(0.4, Math.min(2.0, scale));
            this.syncSprites(0);
        },

        setCargoLoad(cargoSpec) {
            StateActions.setCargoLoad(cargoSpec);
            this.syncSprites(0);
        },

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
         * Resets player position, route progress, pendulum state, and sprites.
         * @param {{ x: number, y: number }} [spawn]
         */
        reset(spawn) {
            const target = spawn || { x: CONFIG.PLAYER.START_X, y: CONFIG.PLAYER.START_Y };
            this.x = target.x;
            this.y = target.y;
            this.vx = 0;
            this.vy = 0;
            this.pathDistance = 0;
            this.pathSpeed = 0;
            this.lateralOffset = 0;
            this.bobPhase = 0;
            this.facing = 1;
            warningCooldown = 0;
            characterSprite.stridePhase = 0;
            characterSprite.moveIntensity = 0;
            State.balance = 0;
            State.plumbBobAngle = 0;
            State.plumbBobAngularVelocity = 0;
            State.plumbBobAngularAcceleration = 0;
            State.balanceStability = 100;
            State.loadStability = 100;
            State.balanceZone = 'safe';
            State.instabilityWarning = 0;
            State.unsafeTiltWarning = false;
            StateActions.syncPlayerPosition(this.x, this.y);
            this.syncSprites(0);
        },

        /**
         * Updates path-locked navigation, checkpoint detection, slope/turn/uneven
         * inclinometer physics, and sprite animations.
         * @param {number} dt - Delta time in seconds
         * @param {{ x: number, y: number }} inputAxis - Normalized input vector
         * @param {Object} levelData - Active level configuration
         */
        update(dt, inputAxis, levelData) {
            if (State.gameStatus === CONFIG.STATUS.PAUSED) {
                return;
            }

            this.bobPhase += dt * 2.2;
            if (warningCooldown > 0) {
                warningCooldown = Math.max(0, warningCooldown - dt);
            }

            const comInfo = Physics.computeCargoCenterOfMass(State.cargo, State.balance);
            State.cargo.comX = comInfo.comX;
            State.cargo.comY = comInfo.comY;

            const isTerminalState =
                State.gameStatus === CONFIG.STATUS.LEVEL_COMPLETE ||
                State.gameStatus === CONFIG.STATUS.GAME_OVER ||
                State.gameStatus === CONFIG.STATUS.VICTORY;

            if (isTerminalState) {
                this.vx = 0;
                this.vy = 0;
                this.pathSpeed = 0;
                characterSprite.vx = 0;
                characterSprite.vy = 0;
                rigSprite.vx = 0;
                rigSprite.vy = 0;
                return;
            }

            const route = levelData && levelData.route ? levelData.route : null;

            if (State.gameStatus === CONFIG.STATUS.PLAYING && route) {
                const prevSpeed = this.pathSpeed;
                const prevBalance = State.balance;

                // Smooth forward/backward acceleration along the switchback route
                const massAccelScale = 1 / (1 + Math.max(0, comInfo.weightRatio - 0.5) * 0.12);
                const accelRate = 620 * massAccelScale;
                const decelRate = 480;
                const maxSpeed = CONFIG.PHYSICS.MAX_SPEED * (1 / (1 + Math.max(0, comInfo.weightRatio - 0.6) * 0.08));

                const pathVel = { vx: this.pathSpeed, vy: 0 };
                Physics.stepSmoothVelocity(
                    pathVel,
                    { x: inputAxis.x, y: 0 },
                    accelRate,
                    decelRate,
                    maxSpeed,
                    dt
                );
                this.pathSpeed = pathVel.vx;

                // Advance along route and enforce route start/end boundaries
                this.pathDistance += this.pathSpeed * dt;
                if (this.pathDistance <= 0) {
                    this.pathDistance = 0;
                    if (this.pathSpeed < 0) this.pathSpeed = 0;
                } else if (this.pathDistance >= route.totalLength) {
                    this.pathDistance = route.totalLength;
                    if (this.pathSpeed > 0) this.pathSpeed = 0;
                }

                // Subtle lateral adjustment strictly inside visible path boundaries
                if (Math.abs(inputAxis.y) > 0.05) {
                    this.lateralOffset = Physics.clamp(
                        this.lateralOffset + inputAxis.y * 42 * dt,
                        -MAX_LATERAL_OFFSET,
                        MAX_LATERAL_OFFSET
                    );
                } else {
                    // Gentle centering inside the path corridor
                    this.lateralOffset = Physics.lerp(this.lateralOffset, 0, Physics.clamp(dt * 2.2, 0, 1));
                }

                // Sample exact position, tangent, slope, curvature & roughness along switchback
                const sample = Path.sampleAtDistance(route, this.pathDistance);
                this.x = sample.x + sample.normalX * this.lateralOffset;
                this.y = sample.y + sample.normalY * this.lateralOffset;
                this.vx = sample.tangentX * this.pathSpeed;
                this.vy = sample.tangentY * this.pathSpeed;

                if (Math.abs(sample.tangentX) > 0.16) {
                    this.facing = sample.tangentX >= 0 ? 1 : -1;
                }

                // Checkpoints along the switchback route
                const checkpoints = route.checkpoints || [];
                for (let i = 0; i < checkpoints.length; i++) {
                    const cp = checkpoints[i];
                    if (this.pathDistance >= cp.dist && State.reachedCheckpointIds.indexOf(cp.id) === -1) {
                        State.reachedCheckpointIds.push(cp.id);
                        State.checkpointsReached = State.reachedCheckpointIds.length;
                        if (Tidepool.Audio && typeof Tidepool.Audio.playCheckpoint === 'function') {
                            Tidepool.Audio.playCheckpoint();
                        }
                    }
                }

                // Sync route telemetry to centralized State
                State.pathDistance = this.pathDistance;
                State.pathTotalDistance = route.totalLength;
                State.pathDistanceMeters = sample.meters;
                State.pathTotalMeters = route.totalMeters;
                State.pathProgress = route.totalLength > 0 ? (this.pathDistance / route.totalLength) * 100 : 0;
                State.pathLateralOffset = this.lateralOffset;
                State.pathSlopeDeg = sample.slopeDeg;
                State.pathCurvature = sample.curvature;
                State.pathRoughness = sample.roughness;
                State.pathSegmentType = sample.segmentType;

                const pathAccel = dt > 0 ? (this.pathSpeed - prevSpeed) / dt : 0;
                const pathForces = Physics.computePathTiltAndForces(
                    sample,
                    this.pathSpeed,
                    pathAccel,
                    levelData,
                    State.elapsedTime,
                    comInfo
                );

                // Gradual recovery boost when player eases or counter-steers against tilt
                const isCounterSteering =
                    (State.balance > 4 && inputAxis.x < -0.1) ||
                    (State.balance < -4 && inputAxis.x > 0.1);
                const passiveWeightDamp = 1 / (1 + comInfo.weightRatio * 0.12);
                const recoveryMult = isCounterSteering ? 1.45 : passiveWeightDamp;

                State.balance = Physics.updateInclinometerBalance(
                    State.balance,
                    pathForces.targetRigTiltDeg,
                    dt,
                    recoveryMult
                );

                const rigTiltRate = dt > 0 ? (State.balance - prevBalance) / dt : 0;
                Physics.stepPendulumPhysics(State, pathForces.effectivePendulumAccel, rigTiltRate, dt, comInfo);

                const speed = Math.abs(this.pathSpeed);
                const stabilityInfo = Physics.evaluateBalanceStability(
                    State.balance,
                    State.plumbBobAngle,
                    levelData,
                    State.cargo,
                    comInfo,
                    {
                        speed: speed,
                        vx: this.pathSpeed,
                        inputX: inputAxis.x,
                        curvature: sample.curvature,
                        roughness: sample.roughness
                    }
                );

                const wasUnsafe = State.unsafeTiltWarning;
                State.balanceStability = stabilityInfo.balanceStability;
                State.loadStability = stabilityInfo.loadStability;
                State.balanceZone = stabilityInfo.balanceZone;
                State.unsafeTiltWarning = stabilityInfo.unsafeTiltWarning;
                State.instabilityWarning = Physics.lerp(
                    State.instabilityWarning,
                    stabilityInfo.instabilityWarning,
                    Physics.clamp(dt * 8, 0, 1)
                );

                if (State.unsafeTiltWarning && !wasUnsafe && warningCooldown <= 0) {
                    warningCooldown = 2.4;
                    if (Tidepool.Audio && typeof Tidepool.Audio.playWarning === 'function') {
                        Tidepool.Audio.playWarning();
                    }
                }

                StateActions.syncPlayerPosition(this.x, this.y);
            } else if (State.gameStatus === CONFIG.STATUS.READY || State.gameStatus === CONFIG.STATUS.MENU) {
                const calmRest = Math.sin(this.bobPhase) * 1.8 + comInfo.loadTiltBiasDeg * 0.35;
                State.balance = Physics.updateInclinometerBalance(State.balance, calmRest, dt, 1.15);
                Physics.stepPendulumPhysics(State, 0, 0, dt, comInfo);

                const stabilityInfo = Physics.evaluateBalanceStability(
                    State.balance,
                    State.plumbBobAngle,
                    levelData,
                    State.cargo,
                    comInfo
                );
                State.balanceStability = stabilityInfo.balanceStability;
                State.loadStability = stabilityInfo.loadStability;
                State.balanceZone = stabilityInfo.balanceZone;
                State.unsafeTiltWarning = false;
                State.instabilityWarning = Physics.lerp(
                    State.instabilityWarning,
                    stabilityInfo.instabilityWarning,
                    Physics.clamp(dt * 8, 0, 1)
                );
            }

            const isIdleState =
                State.gameStatus === CONFIG.STATUS.READY ||
                State.gameStatus === CONFIG.STATUS.MENU;
            const idleBob = isIdleState ? Math.sin(this.bobPhase) * 3.5 : Math.sin(this.bobPhase * 0.9) * 1.0;

            this.syncSprites(idleBob);

            const plumbAngleRad = (State.plumbBobAngle * Math.PI) / 180;
            characterSprite.vx = this.vx;
            characterSprite.vy = this.vy;
            rigSprite.vx = this.vx;
            rigSprite.vy = this.vy;

            characterSprite.update(dt);
            rigSprite.update(dt);
            cargoSprite.update(dt);
            plumbBobSprite.update(dt, plumbAngleRad);
        },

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
