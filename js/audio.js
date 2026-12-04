/**
 * audio.js
 * Lightweight, zero-asset Web Audio API synthesizer for coastal UI feedback
 * and ambient ocean pad music, governed by centralized State.settings.
 */
(function (global) {
    'use strict';

    const Tidepool = (global.Tidepool = global.Tidepool || {});
    const { State } = Tidepool;

    let audioCtx = null;
    let sfxGain = null;
    let musicGain = null;
    let musicTimerId = null;
    let musicChordIndex = 0;

    // Gentle coastal pentatonic / major-9 ambient chords (Hz)
    const COASTAL_CHORDS = [
        [196.0, 246.94, 293.66, 369.99], // Gmaj7
        [174.61, 220.0, 261.63, 329.63], // Fmaj7
        [164.81, 196.0, 246.94, 293.66], // Em7
        [146.83, 220.0, 261.63, 329.63]  // Dm9
    ];

    /**
     * Lazily creates and resumes the AudioContext on a user gesture.
     * @returns {AudioContext|null}
     */
    function ensureContext() {
        const AudioCtor = global.AudioContext || global.webkitAudioContext;
        if (!AudioCtor) return null;

        if (!audioCtx) {
            try {
                audioCtx = new AudioCtor();
                sfxGain = audioCtx.createGain();
                musicGain = audioCtx.createGain();
                sfxGain.connect(audioCtx.destination);
                musicGain.connect(audioCtx.destination);
                syncVolumes();
            } catch (_err) {
                audioCtx = null;
                return null;
            }
        }

        if (audioCtx.state === 'suspended') {
            audioCtx.resume().catch(function () {
                // Ignore autoplay suspension until next user gesture
            });
        }

        return audioCtx;
    }

    /**
     * Synchronizes master SFX and Music gain nodes with State.settings.
     */
    function syncVolumes() {
        if (!audioCtx || !sfxGain || !musicGain) return;

        const now = audioCtx.currentTime;
        const targetSfx = State.settings.soundEnabled ? State.settings.soundVolume : 0;
        const targetMusic = State.settings.musicEnabled ? State.settings.musicVolume * 0.22 : 0;

        sfxGain.gain.setTargetAtTime(targetSfx, now, 0.04);
        musicGain.gain.setTargetAtTime(targetMusic, now, 0.08);
    }

    /**
     * Plays a brief synthesized tone through the SFX bus.
     * @param {number} freqStart
     * @param {number} freqEnd
     * @param {number} duration
     * @param {string} [type='sine']
     * @param {number} [peak=0.14]
     */
    function playTone(freqStart, freqEnd, duration, type, peak) {
        if (!State.settings.soundEnabled || State.settings.soundVolume <= 0) return;
        const ctx = ensureContext();
        if (!ctx || !sfxGain || ctx.state !== 'running') return;

        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const env = ctx.createGain();

        osc.type = type || 'sine';
        osc.frequency.setValueAtTime(freqStart, now);
        if (freqEnd !== freqStart) {
            osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);
        }

        const level = typeof peak === 'number' ? peak : 0.14;
        env.gain.setValueAtTime(0.0001, now);
        env.gain.linearRampToValueAtTime(level, now + 0.012);
        env.gain.exponentialRampToValueAtTime(0.0001, now + duration);

        osc.connect(env);
        env.connect(sfxGain);

        osc.start(now);
        osc.stop(now + duration + 0.02);
    }

    function playHover() {
        playTone(520, 610, 0.05, 'sine', 0.05);
    }

    function playClick() {
        playTone(440, 660, 0.09, 'triangle', 0.13);
    }

    function playLocked() {
        playTone(210, 150, 0.14, 'sine', 0.12);
    }

    function playTransition() {
        playTone(330, 523.25, 0.24, 'sine', 0.12);
    }

    function playWarning() {
        playTone(480, 340, 0.16, 'triangle', 0.11);
    }

    function playCheckpoint() {
        playTone(523.25, 783.99, 0.2, 'sine', 0.14);
    }

    function playCollision() {
        playTone(175, 85, 0.18, 'triangle', 0.16);
    }

    /**
     * Schedules a single calm coastal chord swell on the ambient music bus.
     */
    function scheduleChord() {
        if (!audioCtx || !musicGain || !State.settings.musicEnabled) return;
        if (audioCtx.state !== 'running') return;

        const chord = COASTAL_CHORDS[musicChordIndex % COASTAL_CHORDS.length];
        musicChordIndex += 1;

        const now = audioCtx.currentTime;
        const dur = 3.8;

        for (let i = 0; i < chord.length; i++) {
            const osc = audioCtx.createOscillator();
            const env = audioCtx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(chord[i], now);

            env.gain.setValueAtTime(0.0001, now);
            env.gain.linearRampToValueAtTime(0.18 / chord.length, now + 0.9);
            env.gain.linearRampToValueAtTime(0.0001, now + dur);

            osc.connect(env);
            env.connect(musicGain);

            osc.start(now);
            osc.stop(now + dur + 0.05);
        }
    }

    /**
     * Starts or updates the ambient coastal music loop according to State.settings.
     */
    function syncMusicPlayback() {
        syncVolumes();

        if (State.settings.musicEnabled) {
            const ctx = ensureContext();
            if (!ctx) return;

            if (musicTimerId === null) {
                scheduleChord();
                musicTimerId = global.setInterval(scheduleChord, 3600);
            }
        } else if (musicTimerId !== null) {
            global.clearInterval(musicTimerId);
            musicTimerId = null;
        }
    }

    /**
     * Unlocks Web Audio on the first user gesture and starts music if enabled.
     */
    function unlockFromGesture() {
        const ctx = ensureContext();
        if (!ctx) return;
        syncVolumes();
        if (State.settings.musicEnabled && musicTimerId === null) {
            if (ctx.state === 'running') {
                syncMusicPlayback();
            } else {
                ctx.resume().then(function () {
                    syncMusicPlayback();
                }).catch(function () {});
            }
        }
    }

    Tidepool.Audio = {
        unlockFromGesture,
        syncVolumes,
        syncMusicPlayback,
        playHover,
        playClick,
        playLocked,
        playTransition,
        playWarning,
        playCheckpoint,
        playCollision
    };
})(window);
