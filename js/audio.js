/**
 * audio.js
 * Complete, lightweight Web Audio API synthesizer for Tidepool Eddy Inclinometer (Phase 17).
 * Provides coastal ambient music, modulated ocean waves ambience, movement/pendulum/balance cues,
 * collision & warning alerts, thermal phase chimes, tide countdown ticks, checkpoint/completion
 * fanfares, menu SFX, master mute/unmute, and anti-overlap voice limiting.
 */
(function (global) {
    'use strict';

    const Tidepool = (global.Tidepool = global.Tidepool || {});
    const { CONFIG, State, StateActions } = Tidepool;

    let audioCtx = null;
    let masterGain = null;
    let sfxGain = null;
    let musicGain = null;
    let ambienceGain = null;
    let musicFilter = null;
    let waveSource = null;
    let waveLfo = null;
    let waveBuffer = null;

    let musicTimerId = null;
    let musicChordIndex = 0;
    let userUnlocked = false;
    let activeSfxVoices = 0;
    const MAX_CONCURRENT_SFX = 8;

    // Anti-overlap cooldown tracker (category -> last performance.now() timestamp)
    const lastPlayed = {};

    // Gameplay continuous audio trackers
    let moveStepTimer = 0;
    let prevZone = 'safe';
    let prevTideWholeSec = -1;

    // Gentle coastal pentatonic / major-9 ambient chords (Hz)
    const COASTAL_CHORDS = [
        [196.0, 246.94, 293.66, 369.99], // Gmaj7
        [174.61, 220.0, 261.63, 329.63], // Fmaj7
        [164.81, 196.0, 246.94, 293.66], // Em7
        [146.83, 220.0, 261.63, 329.63], // Dm9
        [130.81, 196.0, 246.94, 293.66]  // Cmaj9
    ];

    function nowMs() {
        return (global.performance && typeof global.performance.now === 'function')
            ? global.performance.now()
            : Date.now();
    }

    function canTrigger(key, cooldownMs) {
        if (State.settings.muted || !State.settings.soundEnabled || State.settings.soundVolume <= 0) {
            return false;
        }
        if (activeSfxVoices >= MAX_CONCURRENT_SFX) {
            return false;
        }
        const t = nowMs();
        const prev = lastPlayed[key] || 0;
        if (t - prev < cooldownMs) {
            return false;
        }
        lastPlayed[key] = t;
        return true;
    }

    function createOceanSurfBuffer(ctx) {
        if (waveBuffer) return waveBuffer;
        const sampleRate = ctx.sampleRate || 44100;
        const length = Math.floor(sampleRate * 2.5);
        const buffer = ctx.createBuffer(1, length, sampleRate);
        const data = buffer.getChannelData(0);

        // Smooth pink/brown noise approximation for soft surf texture
        let b0 = 0;
        let b1 = 0;
        let b2 = 0;
        for (let i = 0; i < length; i++) {
            const white = Math.random() * 2 - 1;
            b0 = 0.996 * b0 + white * 0.045;
            b1 = 0.985 * b1 + white * 0.075;
            b2 = 0.94 * b2 + white * 0.11;
            data[i] = Math.max(-0.85, Math.min(0.85, (b0 + b1 + b2) * 0.55));
        }

        // Crossfade ends so looping is click-free
        const fadeLen = Math.floor(sampleRate * 0.15);
        for (let i = 0; i < fadeLen; i++) {
            const g = i / fadeLen;
            data[i] *= g;
            data[length - 1 - i] *= g;
        }

        waveBuffer = buffer;
        return waveBuffer;
    }

    function ensureOceanAmbience(ctx) {
        if (!ctx || !ambienceGain || waveSource) return;

        try {
            const buffer = createOceanSurfBuffer(ctx);
            const src = ctx.createBufferSource();
            src.buffer = buffer;
            src.loop = true;

            const filter = ctx.createBiquadFilter();
            filter.type = 'lowpass';
            filter.frequency.value = 460;
            filter.Q.value = 0.75;

            // Slow 7.5-second rolling wave swell LFO modulating surf brightness
            const lfo = ctx.createOscillator();
            const lfoDepth = ctx.createGain();
            lfo.type = 'sine';
            lfo.frequency.value = 0.135;
            lfoDepth.gain.value = 210;

            lfo.connect(lfoDepth);
            lfoDepth.connect(filter.frequency);

            src.connect(filter);
            filter.connect(ambienceGain);

            src.start();
            lfo.start();

            waveSource = src;
            waveLfo = lfo;
        } catch (_err) {
            // Gracefully ignore if buffer source creation is restricted
        }
    }

    /**
     * Lazily creates and initializes Web Audio buses strictly from a user gesture.
     * @returns {AudioContext|null}
     */
    function ensureContext() {
        if (!userUnlocked) return null;

        const AudioCtor = global.AudioContext || global.webkitAudioContext;
        if (!AudioCtor) return null;

        if (!audioCtx) {
            try {
                audioCtx = new AudioCtor();
                masterGain = audioCtx.createGain();
                sfxGain = audioCtx.createGain();
                musicGain = audioCtx.createGain();
                ambienceGain = audioCtx.createGain();
                musicFilter = audioCtx.createBiquadFilter();

                musicFilter.type = 'lowpass';
                musicFilter.frequency.value = 960;
                musicFilter.Q.value = 0.6;

                sfxGain.connect(masterGain);
                musicFilter.connect(musicGain);
                ambienceGain.connect(musicGain);
                musicGain.connect(masterGain);
                masterGain.connect(audioCtx.destination);

                syncVolumes();
            } catch (_err) {
                audioCtx = null;
                return null;
            }
        }

        if (audioCtx.state === 'suspended') {
            audioCtx.resume().catch(function () {});
        }

        return audioCtx;
    }

    /**
     * Synchronizes Master, SFX, and Music/Ambience gain nodes with State.settings.
     */
    function syncVolumes() {
        if (!audioCtx || !masterGain || !sfxGain || !musicGain || !ambienceGain) return;

        const now = audioCtx.currentTime;
        const muted = Boolean(State.settings.muted);
        const targetMaster = muted ? 0 : 1;
        const targetSfx = (!muted && State.settings.soundEnabled) ? State.settings.soundVolume : 0;
        const targetMusic = (!muted && State.settings.musicEnabled) ? State.settings.musicVolume * 0.24 : 0;

        masterGain.gain.setTargetAtTime(targetMaster, now, 0.03);
        sfxGain.gain.setTargetAtTime(targetSfx, now, 0.04);
        musicGain.gain.setTargetAtTime(targetMusic, now, 0.08);
        ambienceGain.gain.setTargetAtTime(0.32, now, 0.08);
    }

    function playTone(freqStart, freqEnd, duration, type, peak, delaySec) {
        if (!userUnlocked || State.settings.muted || !State.settings.soundEnabled || State.settings.soundVolume <= 0) {
            return;
        }
        const ctx = ensureContext();
        if (!ctx || !sfxGain || ctx.state !== 'running') return;
        if (activeSfxVoices >= MAX_CONCURRENT_SFX) return;

        const startAt = ctx.currentTime + (delaySec || 0);
        const osc = ctx.createOscillator();
        const env = ctx.createGain();

        osc.type = type || 'sine';
        osc.frequency.setValueAtTime(Math.max(40, freqStart), startAt);
        if (freqEnd && freqEnd !== freqStart) {
            osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), startAt + duration);
        }

        const level = typeof peak === 'number' ? peak : 0.14;
        env.gain.setValueAtTime(0.0001, startAt);
        env.gain.linearRampToValueAtTime(level, startAt + 0.012);
        env.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);

        osc.connect(env);
        env.connect(sfxGain);

        activeSfxVoices += 1;
        osc.onended = function () {
            activeSfxVoices = Math.max(0, activeSfxVoices - 1);
            osc.disconnect();
            env.disconnect();
        };

        osc.start(startAt);
        osc.stop(startAt + duration + 0.025);
    }

    function playHover() {
        if (!canTrigger('hover', 70)) return;
        playTone(540, 630, 0.045, 'sine', 0.045);
    }

    function playClick() {
        if (!canTrigger('click', 65)) return;
        playTone(440, 660, 0.085, 'triangle', 0.12);
    }

    function playLocked() {
        if (!canTrigger('locked', 160)) return;
        playTone(210, 145, 0.14, 'triangle', 0.12);
    }

    function playTransition() {
        if (!canTrigger('transition', 220)) return;
        playTone(330, 523.25, 0.22, 'sine', 0.11);
        playTone(523.25, 659.25, 0.2, 'sine', 0.08, 0.08);
    }

    function playMoveStep(speedRatio) {
        if (!canTrigger('move', 290)) return;
        const pitch = 210 + Math.min(1, speedRatio || 0.5) * 95;
        playTone(pitch, pitch * 0.78, 0.06, 'sine', 0.032);
    }

    function playPendulumSwing(intensity) {
        if (!canTrigger('swing', 620)) return;
        const gain = 0.022 + Math.min(1, intensity || 0.5) * 0.016;
        playTone(920, 740, 0.045, 'sine', gain);
    }

    function playBalanceSettled() {
        if (!canTrigger('balance', 1800)) return;
        playTone(587.33, 783.99, 0.16, 'sine', 0.06);
    }

    function playWarning() {
        if (!canTrigger('warning', 1600)) return;
        playTone(520, 380, 0.12, 'triangle', 0.1);
        playTone(440, 340, 0.14, 'triangle', 0.09, 0.13);
    }

    function playCollision(isCargo) {
        if (!canTrigger('collision', 260)) return;
        playTone(170, 72, 0.18, 'triangle', 0.16);
        if (isCargo) {
            playTone(390, 260, 0.13, 'sine', 0.09, 0.04);
        }
    }

    function playThermalShift(phase) {
        if (!canTrigger('thermal', 900)) return;
        if (phase === 'warm') {
            playTone(349.23, 523.25, 0.24, 'sine', 0.09);
            playTone(523.25, 659.25, 0.22, 'sine', 0.06, 0.1);
        } else if (phase === 'cool') {
            playTone(698.46, 523.25, 0.22, 'triangle', 0.08);
            playTone(523.25, 392.0, 0.22, 'sine', 0.06, 0.1);
        } else {
            playTone(440, 493.88, 0.16, 'sine', 0.06);
        }
    }

    function playTideTick(isCritical) {
        if (!canTrigger('tideTick', 820)) return;
        const freq = isCritical ? 880 : 660;
        playTone(freq, freq * 0.92, 0.08, 'sine', isCritical ? 0.09 : 0.055);
    }

    function playRouteBlocked() {
        if (!canTrigger('routeBlock', 950)) return;
        playTone(290, 155, 0.24, 'triangle', 0.13);
        playTone(220, 130, 0.22, 'sine', 0.09, 0.09);
    }

    function playCheckpoint(isSafe) {
        if (!canTrigger('checkpoint', 320)) return;
        playTone(523.25, 659.25, 0.14, 'sine', 0.12);
        playTone(659.25, 783.99, 0.18, 'sine', 0.12, 0.09);
        if (isSafe) {
            playTone(1046.5, 1046.5, 0.22, 'sine', 0.09, 0.18);
        }
    }

    function playLevelComplete(isVictory) {
        if (!canTrigger('levelComplete', 650)) return;
        const notes = isVictory
            ? [523.25, 659.25, 783.99, 1046.5, 1318.51]
            : [523.25, 659.25, 783.99, 1046.5];
        for (let i = 0; i < notes.length; i++) {
            playTone(notes[i], notes[i] * 1.01, 0.26, 'sine', 0.12, i * 0.09);
        }
    }

    function playFailure() {
        if (!canTrigger('failure', 650)) return;
        playTone(329.63, 246.94, 0.22, 'triangle', 0.12, 0);
        playTone(246.94, 174.61, 0.28, 'sine', 0.11, 0.14);
    }

    /**
     * Schedules a calm layered coastal pad chord + occasional soft marimba shimmer.
     */
    function scheduleChord() {
        if (!audioCtx || !musicFilter || State.settings.muted || !State.settings.musicEnabled) return;
        if (audioCtx.state !== 'running') return;

        const chord = COASTAL_CHORDS[musicChordIndex % COASTAL_CHORDS.length];
        musicChordIndex += 1;

        const now = audioCtx.currentTime;
        const dur = 3.9;

        for (let i = 0; i < chord.length; i++) {
            const osc = audioCtx.createOscillator();
            const env = audioCtx.createGain();
            osc.type = i === 0 ? 'triangle' : 'sine';
            osc.frequency.setValueAtTime(chord[i], now);

            env.gain.setValueAtTime(0.0001, now);
            env.gain.linearRampToValueAtTime(0.16 / chord.length, now + 0.95);
            env.gain.linearRampToValueAtTime(0.0001, now + dur);

            osc.connect(env);
            env.connect(musicFilter);

            osc.start(now);
            osc.stop(now + dur + 0.06);
        }

        // Gentle high coastal harp sparkle note midway through alternate chords
        if (musicChordIndex % 2 === 0) {
            const topNote = chord[chord.length - 1] * 2;
            const chimeOsc = audioCtx.createOscillator();
            const chimeEnv = audioCtx.createGain();
            const startChime = now + 1.45;
            chimeOsc.type = 'sine';
            chimeOsc.frequency.setValueAtTime(topNote, startChime);

            chimeEnv.gain.setValueAtTime(0.0001, startChime);
            chimeEnv.gain.linearRampToValueAtTime(0.035, startChime + 0.04);
            chimeEnv.gain.exponentialRampToValueAtTime(0.0001, startChime + 1.1);

            chimeOsc.connect(chimeEnv);
            chimeEnv.connect(musicFilter);

            chimeOsc.start(startChime);
            chimeOsc.stop(startChime + 1.15);
        }
    }

    /**
     * Updates subtle continuous gameplay SFX (movement steps, pendulum ticks,
     * balance recovery, and tide countdown pulses) without interrupting ambience.
     * @param {number} dt
     * @param {number} playerSpeed
     */
    function updateGameplayAudio(dt, playerSpeed) {
        if (!userUnlocked || State.settings.muted || State.gameStatus !== CONFIG.STATUS.PLAYING) {
            moveStepTimer = 0;
            prevZone = State.balanceZone || 'safe';
            prevTideWholeSec = -1;
            return;
        }

        const speedAbs = Math.abs(playerSpeed || 0);
        if (speedAbs > 26) {
            const speedRatio = Math.min(1, speedAbs / (CONFIG.PHYSICS.MAX_SPEED || 320));
            const interval = 0.44 - speedRatio * 0.16;
            moveStepTimer += dt;
            if (moveStepTimer >= interval) {
                moveStepTimer = 0;
                playMoveStep(speedRatio);
            }
        } else {
            moveStepTimer = Math.max(0, moveStepTimer - dt * 0.5);
        }

        // Subtle plumb-bob swing cue when angular motion briskly peaks
        const angVel = Math.abs(State.plumbBobAngularVelocity || 0);
        if (angVel > 34) {
            playPendulumSwing(Math.min(1, (angVel - 34) / 65));
        }

        // Gentle settling chime when returning into safe zone from unstable condition
        const currentZone = State.balanceZone || 'safe';
        if (currentZone === 'safe' && (prevZone === 'moderate' || prevZone === 'critical')) {
            playBalanceSettled();
        }
        prevZone = currentZone;

        // Subtle underwater countdown sonar drip during the final 10 seconds of high tide
        const secLeft = Math.ceil(State.tideTimer || 0);
        if (secLeft >= 1 && secLeft <= 10 && secLeft !== prevTideWholeSec) {
            prevTideWholeSec = secLeft;
            playTideTick(secLeft <= 5);
        } else if (secLeft > 10) {
            prevTideWholeSec = secLeft;
        }
    }

    /**
     * Starts or updates background music and ocean wave ambience according to State.settings.
     */
    function syncMusicPlayback() {
        syncVolumes();

        const shouldPlayMusic = userUnlocked && !State.settings.muted && State.settings.musicEnabled;
        if (shouldPlayMusic) {
            const ctx = ensureContext();
            if (!ctx) return;

            ensureOceanAmbience(ctx);

            if (musicTimerId === null) {
                scheduleChord();
                musicTimerId = global.setInterval(scheduleChord, 3700);
            }
        } else if (musicTimerId !== null) {
            global.clearInterval(musicTimerId);
            musicTimerId = null;
        }
    }

    /**
     * Unlocks Web Audio strictly on user gesture and starts music/ambience if enabled.
     */
    function unlockFromGesture() {
        userUnlocked = true;
        const ctx = ensureContext();
        if (!ctx) return;
        syncVolumes();

        if (!State.settings.muted && State.settings.musicEnabled && musicTimerId === null) {
            if (ctx.state === 'running') {
                syncMusicPlayback();
            } else {
                ctx.resume().then(function () {
                    syncMusicPlayback();
                }).catch(function () {});
            }
        } else if (!State.settings.muted && State.settings.musicEnabled) {
            ensureOceanAmbience(ctx);
        }
    }

    function setMuted(muted) {
        if (StateActions && typeof StateActions.updateSettings === 'function') {
            StateActions.updateSettings({ muted: Boolean(muted) });
        } else {
            State.settings.muted = Boolean(muted);
        }
        syncMusicPlayback();
        return State.settings.muted;
    }

    function toggleMute() {
        unlockFromGesture();
        const nextMuted = !State.settings.muted;
        setMuted(nextMuted);
        if (!nextMuted && State.settings.soundEnabled) {
            playClick();
        }
        return nextMuted;
    }

    // Suspend Web Audio smoothly if tab loses visibility to save CPU/battery on mobile & desktop
    if (global.document && typeof global.document.addEventListener === 'function') {
        global.document.addEventListener('visibilitychange', function () {
            if (!audioCtx) return;
            if (global.document.hidden) {
                if (audioCtx.state === 'running') {
                    audioCtx.suspend().catch(function () {});
                }
            } else if (userUnlocked && !State.settings.muted && audioCtx.state === 'suspended') {
                audioCtx.resume().then(function () {
                    syncMusicPlayback();
                }).catch(function () {});
            }
        });
    }

    Tidepool.Audio = {
        unlockFromGesture,
        syncVolumes,
        syncMusicPlayback,
        updateGameplayAudio,
        setMuted,
        toggleMute,
        playHover,
        playClick,
        playLocked,
        playTransition,
        playMoveStep,
        playPendulumSwing,
        playBalanceSettled,
        playWarning,
        playCollision,
        playThermalShift,
        playTideTick,
        playRouteBlocked,
        playCheckpoint,
        playLevelComplete,
        playFailure
    };
})(window);
