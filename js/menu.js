/**
 * menu.js
 * Coastal main menu controller: manages view navigation (Home, Level Selection,
 * Settings, How to Play, Credits), 7-slot level lock/unlock rendering, audio settings,
 * smooth transitions to gameplay, and tactile hover/click/touch feedback.
 */
(function (global) {
    'use strict';

    const Tidepool = (global.Tidepool = global.Tidepool || {});
    const { CONFIG, State, StateActions, Levels, Audio } = Tidepool;

    let overlayEl = null;
    let gameplayControlsEl = null;
    let touchControlsEl = null;
    let levelGridEl = null;
    let playLevelTagEl = null;
    let unlockedCounterEl = null;
    let pauseBtnEl = null;
    let currentView = 'home';

    /**
     * Switches the active menu sub-view with smooth CSS transition.
     * @param {string} viewName - 'home' | 'levels' | 'settings' | 'howto' | 'credits'
     */
    function showView(viewName) {
        if (!overlayEl) return;
        const views = overlayEl.querySelectorAll('.menu-view');
        currentView = viewName;

        for (let i = 0; i < views.length; i++) {
            const view = views[i];
            const isTarget = view.getAttribute('data-view') === viewName;

            if (isTarget) {
                view.hidden = false;
                // Trigger CSS transition on next animation frame after unhiding
                global.requestAnimationFrame(function () {
                    view.classList.add('is-active');
                });
            } else {
                view.classList.remove('is-active');
                view.hidden = true;
            }
        }

        if (viewName === 'levels') {
            renderLevelSlots();
        } else if (viewName === 'settings') {
            syncSettingsUI();
        }
    }

    /**
     * Updates the Play button badge and level unlock count.
     */
    function refreshSummaryBadges() {
        const unlocked = State.progression.unlockedLevel;
        if (playLevelTagEl) {
            playLevelTagEl.textContent = 'Level ' + unlocked;
        }
        if (unlockedCounterEl) {
            unlockedCounterEl.textContent = unlocked + ' / ' + Levels.getTotalLevels() + ' Unlocked';
        }
    }

    /**
     * Populates the 7 level slots inside the Level Selection grid.
     * Level 1 is unlocked initially; Levels 2-7 stay locked until previous levels are completed.
     */
    function renderLevelSlots() {
        if (!levelGridEl) return;

        const levels = Levels.LEVEL_DEFINITIONS;
        levelGridEl.innerHTML = '';

        for (let i = 0; i < levels.length; i++) {
            const lvl = levels[i];
            const unlocked = StateActions.isLevelUnlocked(lvl.id);
            const completed = StateActions.isLevelCompleted(lvl.id);

            const card = global.document.createElement('button');
            card.type = 'button';
            card.className = 'level-card ' + (unlocked ? 'is-unlocked' : 'is-locked');
            card.setAttribute('role', 'listitem');
            card.setAttribute('data-level-id', String(lvl.id));
            if (!unlocked) {
                card.setAttribute('aria-disabled', 'true');
            }

            let statusText = 'Locked';
            let statusClass = 'is-locked';
            if (completed) {
                statusText = 'Completed';
                statusClass = 'is-done';
            } else if (unlocked) {
                statusText = 'Unlocked';
                statusClass = 'is-open';
            }

            const metaText = unlocked
                ? lvl.subtitle
                : 'Complete Level ' + (lvl.id - 1) + ' to unlock';

            card.innerHTML =
                '<div class="level-card-top">' +
                    '<span class="level-number">Level ' + String(lvl.id).padStart(2, '0') + '</span>' +
                    '<span class="level-status-pill ' + statusClass + '">' + statusText + '</span>' +
                '</div>' +
                '<div class="level-name">' + lvl.name + '</div>' +
                '<div class="level-meta">' + metaText + '</div>';

            attachButtonFeedback(card);

            card.addEventListener('click', function () {
                if (Audio) Audio.unlockFromGesture();

                if (!StateActions.isLevelUnlocked(lvl.id)) {
                    if (Audio) Audio.playLocked();
                    card.classList.remove('is-shake');
                    void card.offsetWidth;
                    card.classList.add('is-shake');
                    return;
                }

                if (Audio) Audio.playTransition();
                launchLevel(lvl.id);
            });

            levelGridEl.appendChild(card);
        }

        refreshSummaryBadges();
    }

    /**
     * Synchronizes Settings UI switches and sliders with State.settings.
     */
    function syncSettingsUI() {
        const s = State.settings;
        const soundToggle = global.document.getElementById('toggle-sound');
        const musicToggle = global.document.getElementById('toggle-music');
        const soundRange = global.document.getElementById('range-sound');
        const musicRange = global.document.getElementById('range-music');
        const soundValue = global.document.getElementById('value-sound');
        const musicValue = global.document.getElementById('value-music');

        if (soundToggle) {
            soundToggle.classList.toggle('is-on', s.soundEnabled);
            soundToggle.setAttribute('aria-checked', String(s.soundEnabled));
            const textEl = soundToggle.querySelector('.toggle-text');
            if (textEl) textEl.textContent = s.soundEnabled ? 'ON' : 'OFF';
        }

        if (musicToggle) {
            musicToggle.classList.toggle('is-on', s.musicEnabled);
            musicToggle.setAttribute('aria-checked', String(s.musicEnabled));
            const textEl = musicToggle.querySelector('.toggle-text');
            if (textEl) textEl.textContent = s.musicEnabled ? 'ON' : 'OFF';
        }

        const soundPct = Math.round(s.soundVolume * 100);
        const musicPct = Math.round(s.musicVolume * 100);

        if (soundRange) soundRange.value = String(soundPct);
        if (musicRange) musicRange.value = String(musicPct);
        if (soundValue) soundValue.textContent = soundPct + '%';
        if (musicValue) musicValue.textContent = musicPct + '%';
    }

    /**
     * Binds tactile hover, pointerdown, pointerup, and touch press feedback to a button.
     * @param {HTMLElement} el
     */
    function attachButtonFeedback(el) {
        if (!el || el.dataset.feedbackBound === 'true') return;
        el.dataset.feedbackBound = 'true';

        el.addEventListener('pointerenter', function (event) {
            if (event.pointerType === 'mouse' && Audio) {
                Audio.playHover();
            }
        });

        el.addEventListener('pointerdown', function () {
            el.classList.add('is-pressed');
            if (Audio) Audio.unlockFromGesture();
        });

        const clearPress = function () {
            el.classList.remove('is-pressed');
        };

        el.addEventListener('pointerup', clearPress);
        el.addEventListener('pointercancel', clearPress);
        el.addEventListener('pointerleave', clearPress);
    }

    /**
     * Transitions smoothly from the main menu into active gameplay for a chosen level.
     * @param {number} levelId
     */
    function launchLevel(levelId) {
        const targetId = StateActions.isLevelUnlocked(levelId) ? levelId : 1;
        StateActions.resetGameState(CONFIG.STATUS.PLAYING);
        Levels.loadLevel(targetId);
        StateActions.setGameStatus(CONFIG.STATUS.PLAYING);
        syncOverlayWithStatus();

        const canvas = global.document.getElementById('game-canvas');
        if (canvas) {
            canvas.focus({ preventScroll: true });
        }
    }

    /**
     * Opens the main menu cleanly from gameplay or pause.
     */
    function openMainMenu() {
        StateActions.setGameStatus(CONFIG.STATUS.MENU);
        showView('home');
        refreshSummaryBadges();
        syncOverlayWithStatus();
    }

    /**
     * Synchronizes DOM menu & corner gameplay buttons with centralized State.gameStatus.
     */
    function syncOverlayWithStatus() {
        const isMenu = State.gameStatus === CONFIG.STATUS.MENU;
        const isPaused = State.gameStatus === CONFIG.STATUS.PAUSED;
        const isPlaying = State.gameStatus === CONFIG.STATUS.PLAYING;

        if (overlayEl) {
            overlayEl.classList.toggle('is-active', isMenu);
            overlayEl.setAttribute('aria-hidden', String(!isMenu));
        }

        if (gameplayControlsEl) {
            gameplayControlsEl.classList.toggle('is-visible', !isMenu);
            gameplayControlsEl.setAttribute('aria-hidden', String(isMenu));
        }

        if (touchControlsEl) {
            touchControlsEl.classList.toggle('is-visible', isPlaying);
            touchControlsEl.setAttribute('aria-hidden', String(!isPlaying));
        }

        if (!isPlaying && Tidepool.Input && typeof Tidepool.Input.clearInputs === 'function') {
            Tidepool.Input.clearInputs();
        }

        if (pauseBtnEl) {
            const isTerminal =
                State.gameStatus === CONFIG.STATUS.GAME_OVER ||
                State.gameStatus === CONFIG.STATUS.LEVEL_COMPLETE ||
                State.gameStatus === CONFIG.STATUS.VICTORY;
            pauseBtnEl.style.display = isTerminal ? 'none' : '';
            pauseBtnEl.textContent = isPaused ? 'Resume' : 'Pause';
        }
    }

    /**
     * Wires settings toggle and volume slider events.
     */
    function bindSettingsControls() {
        const soundToggle = global.document.getElementById('toggle-sound');
        const musicToggle = global.document.getElementById('toggle-music');
        const soundRange = global.document.getElementById('range-sound');
        const musicRange = global.document.getElementById('range-music');

        if (soundToggle) {
            attachButtonFeedback(soundToggle);
            soundToggle.addEventListener('click', function () {
                if (Audio) Audio.unlockFromGesture();
                StateActions.updateSettings({ soundEnabled: !State.settings.soundEnabled });
                syncSettingsUI();
                if (Audio) {
                    Audio.syncVolumes();
                    if (State.settings.soundEnabled) Audio.playClick();
                }
            });
        }

        if (musicToggle) {
            attachButtonFeedback(musicToggle);
            musicToggle.addEventListener('click', function () {
                if (Audio) Audio.unlockFromGesture();
                StateActions.updateSettings({ musicEnabled: !State.settings.musicEnabled });
                syncSettingsUI();
                if (Audio) {
                    Audio.syncMusicPlayback();
                    Audio.playClick();
                }
            });
        }

        if (soundRange) {
            soundRange.addEventListener('input', function () {
                if (Audio) Audio.unlockFromGesture();
                const vol = Number(soundRange.value) / 100;
                StateActions.updateSettings({ soundVolume: vol });
                syncSettingsUI();
                if (Audio) Audio.syncVolumes();
            });
            soundRange.addEventListener('change', function () {
                if (Audio) Audio.playClick();
            });
        }

        if (musicRange) {
            musicRange.addEventListener('input', function () {
                if (Audio) Audio.unlockFromGesture();
                const vol = Number(musicRange.value) / 100;
                StateActions.updateSettings({ musicVolume: vol });
                syncSettingsUI();
                if (Audio) Audio.syncMusicPlayback();
            });
        }
    }

    /**
     * Initializes DOM references, button handlers, and initial menu state.
     */
    function init() {
        overlayEl = global.document.getElementById('menu-overlay');
        gameplayControlsEl = global.document.getElementById('gameplay-controls');
        touchControlsEl = global.document.getElementById('touch-controls');
        levelGridEl = global.document.getElementById('level-grid');
        playLevelTagEl = global.document.getElementById('play-level-tag');
        unlockedCounterEl = global.document.getElementById('unlocked-counter');
        pauseBtnEl = global.document.getElementById('btn-hud-pause');

        if (!overlayEl) return;

        // Bind navigation and action buttons
        const navButtons = overlayEl.querySelectorAll('[data-nav]');
        for (let i = 0; i < navButtons.length; i++) {
            const btn = navButtons[i];
            attachButtonFeedback(btn);
            btn.addEventListener('click', function () {
                if (Audio) {
                    Audio.unlockFromGesture();
                    Audio.playClick();
                }
                showView(btn.getAttribute('data-nav'));
            });
        }

        const playBtn = global.document.getElementById('btn-play');
        if (playBtn) {
            attachButtonFeedback(playBtn);
            playBtn.addEventListener('click', function () {
                if (Audio) {
                    Audio.unlockFromGesture();
                    Audio.playTransition();
                }
                launchLevel(State.progression.unlockedLevel);
            });
        }

        if (gameplayControlsEl) {
            const hudButtons = gameplayControlsEl.querySelectorAll('button');
            for (let i = 0; i < hudButtons.length; i++) {
                attachButtonFeedback(hudButtons[i]);
            }

            if (pauseBtnEl) {
                pauseBtnEl.addEventListener('click', function () {
                    if (Audio) {
                        Audio.unlockFromGesture();
                        Audio.playClick();
                    }
                    if (State.gameStatus === CONFIG.STATUS.PLAYING) {
                        StateActions.setGameStatus(CONFIG.STATUS.PAUSED);
                    } else if (State.gameStatus === CONFIG.STATUS.PAUSED) {
                        StateActions.setGameStatus(CONFIG.STATUS.PLAYING);
                    } else if (State.gameStatus === CONFIG.STATUS.READY) {
                        StateActions.setGameStatus(CONFIG.STATUS.PLAYING);
                    }
                    syncOverlayWithStatus();
                });
            }

            const restartBtnEl = global.document.getElementById('btn-hud-restart');
            if (restartBtnEl) {
                restartBtnEl.addEventListener('click', function () {
                    if (Audio) {
                        Audio.unlockFromGesture();
                        Audio.playClick();
                    }
                    launchLevel(State.level || 1);
                });
            }

            const menuBtnEl = global.document.getElementById('btn-hud-menu');
            if (menuBtnEl) {
                menuBtnEl.addEventListener('click', function () {
                    if (Audio) {
                        Audio.unlockFromGesture();
                        Audio.playClick();
                    }
                    openMainMenu();
                });
            }
        }

        bindSettingsControls();
        renderLevelSlots();
        syncSettingsUI();
        refreshSummaryBadges();
        showView('home');
        syncOverlayWithStatus();
    }

    function getCurrentView() {
        return currentView;
    }

    Tidepool.Menu = {
        init,
        showView,
        openMainMenu,
        launchLevel,
        renderLevelSlots,
        syncOverlayWithStatus,
        getCurrentView
    };
})(window);
