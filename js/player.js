/**
 * player.js
 * Player entity controller navigating along smooth switchback coastal routes,
 * detecting sprite collisions against path boundaries, blocked sections, rocks,
 * and cargo obstacles with smooth movement correction and a recovery period.
 */
(function (global) {
    'use strict';

    const Tidepool = (global.Tidepool = global.Tidepool || {});
    const { CONFIG, State, StateActions, Physics, Collision, Path, Sprites } = Tidepool;

    const MAX_LATERAL_OFFSET = 13;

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

            const col = State.collision;
            const shakeAmp = col && col.shakeTimer > 0 ? Math.sin(State.elapsedTime * 55) * 2.4 * (col.shakeTimer / 0.25) : 0;
            const recoveryAlpha =
                col && col.recoveryTimer > 0
                    ? 0.72 + 0.28 * Math.sin(State.elapsedTime * 18)
                    : 1;

            characterSprite.setScale(s);
            characterSprite.facing = this.facing;
            characterSprite.alpha = recoveryAlpha;
            characterSprite.setPosition(pos.x - 24 * s * this.facing + shakeAmp, pos.y + bob * 0.65);
            characterSprite.setRotation(rigTiltRad * 0.25);

            const rigThermalScale = State.rigScaleMultiplier || 1;
            rigSprite.setScale(s * rigThermalScale);
            rigSprite.facing = this.facing;
            rigSprite.alpha = recoveryAlpha;
            rigSprite.setPosition(pos.x + 12 * s * this.facing + shakeAmp, pos.y + bob);
            rigSprite.setRotation(rigTiltRad);
            rigSprite.balanceZone = State.balanceZone;
            rigSprite.instabilityWarning = State.instabilityWarning;
            rigSprite.thermalExpansion = State.expansionLevel || 0;
            rigSprite.thermalContraction = State.contractionLevel || 0;

            const deckPos = rigSprite.getCargoDeckWorldPosition();
            cargoSprite.setScale(s * (1 + (State.thermalFactor || 0) * 0.04));
            cargoSprite.facing = this.facing;
            cargoSprite.alpha = recoveryAlpha;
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
            plumbBobSprite.lengthMultiplier = State.pendulumLengthMultiplier || 1;
            plumbBobSprite.facing = this.facing;
            plumbBobSprite.alpha = recoveryAlpha;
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
         * Resets player position, route progress, collision state, and sprites.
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
            State.loadShockPenalty = 0;
            if (State.collision) {
                State.collision.totalCount = 0;
                State.collision.lastType = 'none';
                State.collision.lastMessage = '';
                State.collision.lastSourceId = null;
                State.collision.recoveryTimer = 0;
                State.collision.flashTimer = 0;
                State.collision.shakeTimer = 0;
                State.collision.boundaryCooldown = 0;
                State.collision.activeContactIds = [];
            }
            StateActions.syncPlayerPosition(this.x, this.y);
            this.syncSprites(0);
        },

        /**
         * Updates path-locked navigation, sprite collisions, recovery timers,
         * checkpoint detection, and inclinometer physics.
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

            // Decay collision recovery, flash, shake, and temporary shock penalty
            const col = State.collision;
            if (col.recoveryTimer > 0) col.recoveryTimer = Math.max(0, col.recoveryTimer - dt);
            if (col.flashTimer > 0) col.flashTimer = Math.max(0, col.flashTimer - dt);
            if (col.shakeTimer > 0) col.shakeTimer = Math.max(0, col.shakeTimer - dt);
            if (col.boundaryCooldown > 0) col.boundaryCooldown = Math.max(0, col.boundaryCooldown - dt);
            if (State.loadShockPenalty > 0) {
                State.loadShockPenalty = Math.max(0, State.loadShockPenalty - CONFIG.COLLISION.SHOCK_RECOVERY_RATE * dt);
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
                const prevDistance = this.pathDistance;
                const prevDistanceMeters = State.pathDistanceMeters || 0;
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

                // Apply controlled tidepool eddy current push along route and cross-corridor drift
                const ed = State.eddies;
                const edCfg = CONFIG.EDDIES || {};
                const curSample = Path.sampleAtDistance(route, this.pathDistance);
                let eddyPathPush = 0;
                let eddyLateralDrift = 0;
                if (ed && ed.currentIntensity > 0.01) {
                    const dangerPushMult = ed.inDangerZone ? 1.25 : 1;
                    eddyPathPush =
                        (ed.flowX * curSample.tangentX + ed.flowY * curSample.tangentY) *
                        (edCfg.PLAYER_PUSH_SCALE || 88) *
                        dangerPushMult;
                    eddyLateralDrift =
                        (ed.flowX * curSample.normalX + ed.flowY * curSample.normalY) *
                        (edCfg.LATERAL_DRIFT_SCALE || 18) *
                        dangerPushMult;
                }

                let nextDistance = Physics.clamp(
                    this.pathDistance + (this.pathSpeed + eddyPathPush) * dt,
                    0,
                    route.totalLength
                );
                if (nextDistance <= 0 && this.pathSpeed < 0) this.pathSpeed = 0;
                if (nextDistance >= route.totalLength && this.pathSpeed > 0) this.pathSpeed = 0;

                // Sample preliminary route tangent for screen-consistent Up/Down lane steering
                const preSample = Path.sampleAtDistance(route, nextDistance);
                const verticalSign = preSample.normalY >= 0 ? 1 : -1;

                if (Math.abs(inputAxis.y) > 0.05) {
                    const rawLateral = this.lateralOffset + (inputAxis.y * verticalSign * 58 + eddyLateralDrift) * dt;
                    const boundaryCheck = Collision.checkPathBoundary(rawLateral, MAX_LATERAL_OFFSET);
                    this.lateralOffset = boundaryCheck.clampedOffset;

                    if (boundaryCheck.hit && col.boundaryCooldown <= 0) {
                        col.totalCount += 1;
                        col.lastType = 'path_boundary';
                        col.lastMessage = 'PATH BOUNDARY CONTACT';
                        col.lastHitX = preSample.x + preSample.normalX * boundaryCheck.side * (MAX_LATERAL_OFFSET + 6);
                        col.lastHitY = preSample.y + preSample.normalY * boundaryCheck.side * (MAX_LATERAL_OFFSET + 6);
                        col.boundaryCooldown = CONFIG.COLLISION.BOUNDARY_COOLDOWN;
                        col.flashTimer = 0.24;
                        State.plumbBobAngularVelocity += boundaryCheck.side * 16;
                    }
                } else {
                    // Gentle centering inside the path corridor when no vertical input (plus current drift)
                    const centered = Physics.lerp(this.lateralOffset, 0, Physics.clamp(dt * 1.6, 0, 1));
                    this.lateralOffset = Physics.clamp(
                        centered + eddyLateralDrift * dt,
                        -MAX_LATERAL_OFFSET,
                        MAX_LATERAL_OFFSET
                    );
                }

                // Prevent player from crossing blocked path sections (static rockslides + rising-tide closures)
                const activeBlockedSections =
                    Tidepool.Tide && typeof Tidepool.Tide.getBlockedSectionsForPlayer === 'function'
                        ? Tidepool.Tide.getBlockedSectionsForPlayer(levelData)
                        : levelData.blockedSections;

                const blockCheck = Collision.checkBlockedPathSections(
                    prevDistance,
                    nextDistance,
                    this.lateralOffset,
                    activeBlockedSections
                );

                if (blockCheck.blocked) {
                    nextDistance = Physics.clamp(blockCheck.clampedDistance, 0, route.totalLength);
                    this.pathSpeed *= -0.25;

                    if (blockCheck.nudgeLateral !== 0) {
                        this.lateralOffset = Physics.clamp(
                            this.lateralOffset + blockCheck.nudgeLateral * 34 * dt,
                            -MAX_LATERAL_OFFSET,
                            MAX_LATERAL_OFFSET
                        );
                    }

                    if (col.boundaryCooldown <= 0 && blockCheck.section) {
                        col.totalCount += 1;
                        col.lastType = 'blocked_section';
                        const steerHint = blockCheck.section.blockedLane === 'full' ? ' \u2014 ROUTE SEALED' : ' \u2014 USE SAFE LANE';
                        col.lastMessage = (blockCheck.section.label || 'PATH BLOCKED').toUpperCase() + steerHint;
                        col.lastHitX = blockCheck.section.cx;
                        col.lastHitY = blockCheck.section.cy;
                        col.boundaryCooldown = 0.7;
                        col.flashTimer = 0.34;
                        col.shakeTimer = 0.16;
                        if (Tidepool.Scoring && typeof Tidepool.Scoring.applyCollisionPenalty === 'function') {
                            Tidepool.Scoring.applyCollisionPenalty('blocked_section');
                        }
                        if (Tidepool.Particles && typeof Tidepool.Particles.emitCollisionBurst === 'function') {
                            Tidepool.Particles.emitCollisionBurst(blockCheck.section.cx, blockCheck.section.cy, false);
                        }
                        if (Tidepool.Audio && typeof Tidepool.Audio.playCollision === 'function') {
                            Tidepool.Audio.playCollision(obsHit.type === 'cargo_obstacle');
                        }
                    }
                }

                this.pathDistance = nextDistance;
                let sample = Path.sampleAtDistance(route, this.pathDistance);

                this.x = sample.x + sample.normalX * this.lateralOffset;
                this.y = sample.y + sample.normalY * this.lateralOffset;
                if (Math.abs(sample.tangentX) > 0.16) {
                    this.facing = sample.tangentX >= 0 ? 1 : -1;
                }

                // Sync sprite positions so hitbox collision checks use actual world sprite coordinates
                StateActions.syncPlayerPosition(this.x, this.y);
                this.syncSprites(0);

                // Sprite-based bounding-box collision checks for Player, Rig, and Cargo vs Obstacles
                const obsHit = Collision.detectObstacleCollisions({
                    playerSprite: characterSprite,
                    rigSprite: rigSprite,
                    cargoSprite: cargoSprite,
                    obstacles: levelData.obstacles,
                    recoveryActive: col.recoveryTimer > 0,
                    activeContactIds: col.activeContactIds
                });

                col.activeContactIds = obsHit.activeContactIds;

                if (obsHit.hit) {
                    // Smooth movement correction projected onto route tangent & normal
                    const tangentPush = obsHit.pushX * sample.tangentX + obsHit.pushY * sample.tangentY;
                    const normalPush = obsHit.pushX * sample.normalX + obsHit.pushY * sample.normalY;

                    this.pathDistance = Physics.clamp(this.pathDistance + tangentPush * 0.85, 0, route.totalLength);
                    this.lateralOffset = Physics.clamp(
                        this.lateralOffset + normalPush * 0.85,
                        -MAX_LATERAL_OFFSET,
                        MAX_LATERAL_OFFSET
                    );

                    sample = Path.sampleAtDistance(route, this.pathDistance);
                    this.x = sample.x + sample.normalX * this.lateralOffset;
                    this.y = sample.y + sample.normalY * this.lateralOffset;

                    if (obsHit.isNewImpact) {
                        this.pathSpeed *= -CONFIG.COLLISION.REBOUND_DAMPING;

                        col.totalCount += 1;
                        col.lastType = obsHit.type;
                        col.lastMessage = obsHit.message;
                        col.lastSourceId = obsHit.sourceId;
                        col.lastHitX = obsHit.hitX;
                        col.lastHitY = obsHit.hitY;
                        col.recoveryTimer = CONFIG.COLLISION.RECOVERY_DURATION;
                        col.flashTimer = CONFIG.COLLISION.FLASH_DURATION;
                        col.shakeTimer = 0.25;

                        const shock = obsHit.type === 'cargo_obstacle'
                            ? CONFIG.COLLISION.CARGO_IMPACT_PENALTY
                            : CONFIG.COLLISION.IMPACT_SHOCK_PENALTY;
                        State.loadShockPenalty = Math.min(58, State.loadShockPenalty + shock);

                        const joltSign = obsHit.pushX >= 0 ? -1 : 1;
                        State.plumbBobAngularVelocity += joltSign * 44;
                        State.balance = Physics.clamp(
                            State.balance + joltSign * 6.5,
                            -CONFIG.PHYSICS.MAX_TILT_DEG,
                            CONFIG.PHYSICS.MAX_TILT_DEG
                        );

                        if (Tidepool.Scoring && typeof Tidepool.Scoring.applyCollisionPenalty === 'function') {
                            Tidepool.Scoring.applyCollisionPenalty(obsHit.type);
                        }

                        if (Tidepool.Particles && typeof Tidepool.Particles.emitCollisionBurst === 'function') {
                            Tidepool.Particles.emitCollisionBurst(obsHit.hitX, obsHit.hitY, obsHit.type === 'cargo_obstacle');
                        }

                        if (Tidepool.Audio && typeof Tidepool.Audio.playCollision === 'function') {
                            Tidepool.Audio.playCollision(obsHit.type === 'cargo_obstacle');
                        }
                    }
                }

                this.vx = sample.tangentX * this.pathSpeed;
                this.vy = sample.tangentY * this.pathSpeed;

                // Checkpoints along the switchback route
                const checkpoints = route.checkpoints || [];
                for (let i = 0; i < checkpoints.length; i++) {
                    const cp = checkpoints[i];
                    if (this.pathDistance >= cp.dist && State.reachedCheckpointIds.indexOf(cp.id) === -1) {
                        State.reachedCheckpointIds.push(cp.id);
                        State.checkpointsReached = State.reachedCheckpointIds.length;
                        const safeCheckpoint =
                            State.balanceZone === 'safe' &&
                            !State.unsafeTiltWarning &&
                            col.recoveryTimer <= 0;
                        if (Tidepool.Scoring && typeof Tidepool.Scoring.awardCheckpoint === 'function') {
                            Tidepool.Scoring.awardCheckpoint(safeCheckpoint);
                        } else {
                            State.score += safeCheckpoint ? 125 : 80;
                        }
                        if (Tidepool.Particles && typeof Tidepool.Particles.emitCheckpointBurst === 'function') {
                            Tidepool.Particles.emitCheckpointBurst(cp.x, cp.y, safeCheckpoint);
                        }
                        if (Tidepool.Audio && typeof Tidepool.Audio.playCheckpoint === 'function') {
                            Tidepool.Audio.playCheckpoint(safeCheckpoint);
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
                    comInfo,
                    {
                        expansionLevel: State.expansionLevel || 0,
                        contractionLevel: State.contractionLevel || 0
                    },
                    State.eddies
                );

                const isCounterSteering =
                    (State.balance > 4 && inputAxis.x < -0.1) ||
                    (State.balance < -4 && inputAxis.x > 0.1);
                const passiveWeightDamp = 1 / (1 + comInfo.weightRatio * 0.12);
                const thermalRecoveryFactor =
                    1 - (State.expansionLevel || 0) * 0.12 + (State.contractionLevel || 0) * 0.12;
                const recoveryMult = (isCounterSteering ? 1.45 : passiveWeightDamp) * thermalRecoveryFactor;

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

                // Apply collision shock, thermal stability modifiers, and water eddy disturbances
                const thermalLoadShift = State.thermalStabilityOffset || 0;
                const eddyDisturbance = ed
                    ? ed.stabilityPenalty * 14 + (ed.inDangerZone ? 9 : 0)
                    : 0;
                const adjBalanceStability = Physics.clamp(
                    stabilityInfo.balanceStability - State.loadShockPenalty * 0.65 - thermalLoadShift * 0.45 - eddyDisturbance * 0.55,
                    0,
                    100
                );
                const adjLoadStability = Physics.clamp(
                    stabilityInfo.loadStability - State.loadShockPenalty - thermalLoadShift - eddyDisturbance,
                    0,
                    100
                );
                const minAdj = Math.min(adjBalanceStability, adjLoadStability);

                let zone = 'safe';
                let warnIntensity = 0;
                if (minAdj < CONFIG.PHYSICS.STABILITY_MODERATE_MIN) {
                    zone = 'critical';
                    warnIntensity = 1;
                } else if (minAdj < CONFIG.PHYSICS.STABILITY_SAFE_MIN) {
                    zone = 'moderate';
                    warnIntensity = 0.45;
                }

                const wasUnsafe = State.unsafeTiltWarning;
                State.balanceStability = adjBalanceStability;
                State.loadStability = adjLoadStability;
                State.balanceZone = zone;
                State.unsafeTiltWarning = minAdj < CONFIG.PHYSICS.UNSAFE_WARNING_THRESHOLD;
                State.instabilityWarning = Physics.lerp(
                    State.instabilityWarning,
                    warnIntensity,
                    Physics.clamp(dt * 8, 0, 1)
                );

                // Update dynamic balance, safe navigation, unsafe penalties & nearby hazards
                if (Tidepool.Scoring && typeof Tidepool.Scoring.update === 'function') {
                    Tidepool.Scoring.update(dt, levelData, {
                        prevDistanceMeters: prevDistanceMeters,
                        currentDistanceMeters: sample.meters,
                        speed: this.pathSpeed
                    });
                }

                // Check destination beacon goal reached before moon-tide route closure
                if (levelData.goalZone) {
                    const g = levelData.goalZone;
                    const distToGoal = Math.hypot(this.x - g.x, this.y - g.y);
                    if (this.pathDistance >= route.totalLength - 18 || distToGoal <= g.radius + 8) {
                        if (State.tide) {
                            State.tide.objectiveReached = true;
                        }
                        let ratingCode = 'B';
                        if (Tidepool.Scoring && typeof Tidepool.Scoring.finalizeLevelScore === 'function') {
                            const finalResult = Tidepool.Scoring.finalizeLevelScore(levelData);
                            ratingCode = finalResult.rating;
                        } else {
                            State.score += Math.round(150 + (State.tideTimer || 0) * 10 + (State.loadStability || 0) * 3);
                        }
                        StateActions.completeLevel(levelData.id, State.score, ratingCode);
                        const totalLvls = Tidepool.Levels && typeof Tidepool.Levels.getTotalLevels === 'function'
                            ? Tidepool.Levels.getTotalLevels()
                            : CONFIG.TOTAL_LEVELS;
                        const nextStatus = levelData.id >= totalLvls
                            ? CONFIG.STATUS.VICTORY
                            : CONFIG.STATUS.LEVEL_COMPLETE;
                        StateActions.setGameStatus(nextStatus);
                        if (Tidepool.Input && typeof Tidepool.Input.clearInputs === 'function') {
                            Tidepool.Input.clearInputs();
                        }
                        if (Tidepool.Menu && typeof Tidepool.Menu.syncOverlayWithStatus === 'function') {
                            Tidepool.Menu.syncOverlayWithStatus();
                        }
                        if (Tidepool.Particles && typeof Tidepool.Particles.emitAchievementBurst === 'function') {
                            Tidepool.Particles.emitAchievementBurst(g.x, g.y);
                        }
                        if (Tidepool.Audio && typeof Tidepool.Audio.playLevelComplete === 'function') {
                            Tidepool.Audio.playLevelComplete(nextStatus === CONFIG.STATUS.VICTORY);
                        } else if (Tidepool.Audio && typeof Tidepool.Audio.playTransition === 'function') {
                            Tidepool.Audio.playTransition();
                        }
                    }
                }

                if ((State.unsafeTiltWarning || (ed && ed.inDangerZone)) && !wasUnsafe && warningCooldown <= 0) {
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
            const plumbVelRad = ((State.plumbBobAngularVelocity || 0) * Math.PI) / 180;
            characterSprite.vx = this.vx;
            characterSprite.vy = this.vy;
            rigSprite.vx = this.vx;
            rigSprite.vy = this.vy;

            characterSprite.update(dt);
            rigSprite.update(dt);
            cargoSprite.update(dt);
            plumbBobSprite.update(dt, plumbAngleRad, plumbVelRad);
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
