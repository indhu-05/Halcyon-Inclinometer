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
    let endgameOverlayEl = null;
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
     * Generates a compact coastal SVG illustration banner tailored to each level's palette and terrain.
     * @param {Object} lvl
     * @param {boolean} unlocked
     * @param {boolean} completed
     * @returns {string}
     */
    function buildLevelCardArt(lvl, unlocked, completed) {
        const sky = (lvl.environment && lvl.environment.skyTop) || '#cbe6f0';
        const horizon = (lvl.environment && lvl.environment.skyHorizon) || '#f3e7d1';
        const waterTop = (lvl.waterTint && lvl.waterTint.top) || '#5ebec9';
        const waterDeep = (lvl.waterTint && lvl.waterTint.deep) || '#144555';
        const cliff = (lvl.environment && lvl.environment.cliffBase) || '#4a5a5c';
        const gradId = 'lvl-art-' + lvl.id;
        const orbX = 28 + ((lvl.id * 37) % 160);
        const orbColor = lvl.id >= 6 ? '#bae6fd' : '#fff3cf';

        return (
            '<div class="level-art-strip" aria-hidden="true">' +
                '<svg class="level-art-svg" viewBox="0 0 240 44" preserveAspectRatio="none">' +
                    '<defs>' +
                        '<linearGradient id="' + gradId + '" x1="0" y1="0" x2="0" y2="1">' +
                            '<stop offset="0%" stop-color="' + sky + '"/>' +
                            '<stop offset="48%" stop-color="' + horizon + '"/>' +
                            '<stop offset="50%" stop-color="' + waterTop + '"/>' +
                            '<stop offset="100%" stop-color="' + waterDeep + '"/>' +
                        '</linearGradient>' +
                    '</defs>' +
                    '<rect width="240" height="44" fill="url(#' + gradId + ')"/>' +
                    '<circle cx="' + orbX + '" cy="13" r="6.5" fill="' + orbColor + '" opacity="0.88"/>' +
                    '<path d="M0 24 Q45 ' + (14 + (lvl.id % 3) * 3) + ' 95 23 T190 21 T240 24 L240 44 L0 44 Z" fill="' + cliff + '" opacity="0.45"/>' +
                    '<path d="M0 30 Q30 25 60 30 T120 30 T180 30 T240 30 L240 44 L0 44 Z" fill="' + waterDeep + '" opacity="0.58"/>' +
                    '<path d="M0 31 Q30 27 60 31 T120 31 T180 31 T240 31" stroke="#f4fbfc" stroke-width="1.3" fill="none" opacity="0.65"/>' +
                    (completed
                        ? '<circle cx="222" cy="14" r="6" fill="#4cd98a" opacity="0.9"/><path d="M219 14 L221.3 16.3 L225.5 11.8" stroke="#0d2b36" stroke-width="1.6" fill="none" stroke-linecap="round"/>'
                        : (!unlocked ? '<rect x="215" y="12" width="12" height="9" rx="2" fill="rgba(13,40,54,0.85)" stroke="#9ad1de" stroke-width="1"/>' : '')) +
                '</svg>' +
            '</div>'
        );
    }

    /**
     * Populates the 7 level slots inside the Level Selection grid.
     * Level 1 is unlocked initially; Levels 2-7 stay locked until previous levels are completed.
     */
    function renderLevelSlots() {
        if (!levelGridEl) return;

        const levels = Levels.LEVEL_DEFINITIONS;
        const bestScores = (State.progression && State.progression.bestScores) || {};
        const bestRatings = (State.progression && State.progression.bestRatings) || {};
        levelGridEl.innerHTML = '';

        for (let i = 0; i < levels.length; i++) {
            const lvl = levels[i];
            const unlocked = StateActions.isLevelUnlocked(lvl.id);
            const completed = StateActions.isLevelCompleted(lvl.id);
            const cargoInfo = CONFIG.CARGO_TYPES && CONFIG.CARGO_TYPES[lvl.cargoType];
            const bestScore = bestScores[String(lvl.id)] || 0;
            const bestRating = bestRatings[String(lvl.id)] || '';

            const card = global.document.createElement('button');
            card.type = 'button';
            card.className =
                'level-card ' +
                (unlocked ? 'is-unlocked' : 'is-locked') +
                (completed ? ' is-completed' : '');
            card.setAttribute('role', 'listitem');
            card.setAttribute('data-level-id', String(lvl.id));
            if (!unlocked) {
                card.setAttribute('aria-disabled', 'true');
            }

            let statusText = 'Locked';
            let statusClass = 'is-locked';
            if (completed) {
                statusText = '\u2713 Completed';
                statusClass = 'is-done';
            } else if (unlocked) {
                statusText = 'Unlocked';
                statusClass = 'is-open';
            }

            let pipsHtml = '';
            for (let d = 1; d <= levels.length; d++) {
                pipsHtml += '<span class="diff-pip' + (d <= lvl.difficulty ? ' is-filled' : '') + '"></span>';
            }

            const cargoWeight = cargoInfo ? cargoInfo.weightKg.toFixed(1) + ' kg' : '';
            const metaText = unlocked
                ? (lvl.difficultyLabel || ('Tier ' + lvl.difficulty)) + ' \u00B7 ' + cargoWeight + ' \u00B7 ' + lvl.tideDuration + 's Tide'
                : 'Complete Level ' + (lvl.id - 1) + ' to unlock';

            card.innerHTML =
                buildLevelCardArt(lvl, unlocked, completed) +
                '<div class="level-card-top">' +
                    '<span class="level-number">Level ' + String(lvl.id).padStart(2, '0') + '</span>' +
                    '<span class="level-status-pill ' + statusClass + '">' + statusText + '</span>' +
                '</div>' +
                '<div class="level-name">' + lvl.name + '</div>' +
                '<div class="level-diff-row">' +
                    '<span class="level-diff-pips" aria-label="Difficulty ' + lvl.difficulty + ' of 7">' + pipsHtml + '</span>' +
                    (completed && bestScore > 0 ? '<span class="level-best-score">' + (bestRating ? bestRating + ' \u00B7 ' : '') + 'Best ' + bestScore + '</span>' : '') +
                '</div>' +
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
        const isMuted = Boolean(s.muted);
        const masterToggle = global.document.getElementById('toggle-mute');
        const masterDesc = global.document.getElementById('desc-master-audio');
        const masterCard = global.document.getElementById('card-setting-master');
        const soundCard = global.document.getElementById('card-setting-sound');
        const musicCard = global.document.getElementById('card-setting-music');
        const soundToggle = global.document.getElementById('toggle-sound');
        const musicToggle = global.document.getElementById('toggle-music');
        const soundRange = global.document.getElementById('range-sound');
        const musicRange = global.document.getElementById('range-music');
        const soundValue = global.document.getElementById('value-sound');
        const musicValue = global.document.getElementById('value-music');
        const hudMuteBtn = global.document.getElementById('btn-hud-mute');

        if (masterToggle) {
            masterToggle.classList.toggle('is-on', !isMuted);
            masterToggle.classList.toggle('is-muted-warn', isMuted);
            masterToggle.setAttribute('aria-checked', String(!isMuted));
            const textEl = masterToggle.querySelector('.toggle-text');
            if (textEl) textEl.textContent = isMuted ? 'MUTED' : 'ON';
        }
        if (masterCard) masterCard.classList.toggle('is-muted', isMuted);
        if (masterDesc) {
            masterDesc.textContent = isMuted
                ? 'All game audio is muted — toggle ON to restore ocean ambience and SFX'
                : 'All coastal music, ocean waves, and gameplay sound effects active';
        }

        if (soundToggle) {
            soundToggle.classList.toggle('is-on', s.soundEnabled && !isMuted);
            soundToggle.setAttribute('aria-checked', String(s.soundEnabled));
            const textEl = soundToggle.querySelector('.toggle-text');
            if (textEl) textEl.textContent = isMuted ? 'MUTED' : (s.soundEnabled ? 'ON' : 'OFF');
        }

        if (musicToggle) {
            musicToggle.classList.toggle('is-on', s.musicEnabled && !isMuted);
            musicToggle.setAttribute('aria-checked', String(s.musicEnabled));
            const textEl = musicToggle.querySelector('.toggle-text');
            if (textEl) textEl.textContent = isMuted ? 'MUTED' : (s.musicEnabled ? 'ON' : 'OFF');
        }

        if (soundCard) soundCard.classList.toggle('is-muted', isMuted || !s.soundEnabled);
        if (musicCard) musicCard.classList.toggle('is-muted', isMuted || !s.musicEnabled);

        const soundPct = Math.round(s.soundVolume * 100);
        const musicPct = Math.round(s.musicVolume * 100);

        if (soundRange) {
            soundRange.value = String(soundPct);
            soundRange.disabled = isMuted || !s.soundEnabled;
        }
        if (musicRange) {
            musicRange.value = String(musicPct);
            musicRange.disabled = isMuted || !s.musicEnabled;
        }
        if (soundValue) soundValue.textContent = (isMuted || !s.soundEnabled) ? 'Muted' : (soundPct + '%');
        if (musicValue) musicValue.textContent = (isMuted || !s.musicEnabled) ? 'Muted' : (musicPct + '%');

        if (hudMuteBtn) {
            hudMuteBtn.classList.toggle('is-muted', isMuted);
            hudMuteBtn.setAttribute('aria-pressed', String(isMuted));
            hudMuteBtn.textContent = isMuted ? 'Audio: OFF' : 'Audio: ON';
        }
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

    function syncEndgameModal() {
        if (!endgameOverlayEl) return;

        const status = State.gameStatus;
        const isLevelComplete = status === CONFIG.STATUS.LEVEL_COMPLETE;
        const isVictory = status === CONFIG.STATUS.VICTORY;
        const isFailure = status === CONFIG.STATUS.GAME_OVER;
        const isTerminal = isLevelComplete || isVictory || isFailure;

        endgameOverlayEl.classList.toggle('is-active', isTerminal);
        endgameOverlayEl.classList.toggle('is-failure', isFailure);
        endgameOverlayEl.setAttribute('aria-hidden', String(!isTerminal));

        if (!isTerminal) return;

        const lvl = Levels.getCurrentLevelData();
        const totalLvls = Levels.getTotalLevels();
        const eyebrowEl = global.document.getElementById('endgame-eyebrow');
        const titleEl = global.document.getElementById('endgame-title');
        const subtitleEl = global.document.getElementById('endgame-subtitle');
        const unlockEl = global.document.getElementById('endgame-unlock-pill');
        const scoreEl = global.document.getElementById('endgame-score');
        const cpEl = global.document.getElementById('endgame-checkpoints');
        const tideLabelEl = global.document.getElementById('endgame-tide-label');
        const tideEl = global.document.getElementById('endgame-tide');
        const continueBtn = global.document.getElementById('btn-end-continue');
        const continueTag = global.document.getElementById('endgame-continue-tag');
        const ratingRow = global.document.getElementById('endgame-rating-row');
        const ratingBadge = global.document.getElementById('endgame-rating-badge');
        const ratingTitle = global.document.getElementById('endgame-rating-title');
        const newBestEl = global.document.getElementById('endgame-new-best');
        const breakdownEl = global.document.getElementById('endgame-breakdown');
        const bdBalanceEl = global.document.getElementById('bd-balance');
        const bdCheckpointsEl = global.document.getElementById('bd-checkpoints');
        const bdBonusEl = global.document.getElementById('bd-bonus');
        const bdPenaltiesEl = global.document.getElementById('bd-penalties');

        const secs = Math.max(0, Math.ceil(State.tideTimer || 0));
        const timeStr = String(Math.floor(secs / 60)).padStart(2, '0') + ':' + String(secs % 60).padStart(2, '0');
        const sc = State.scoring || {};

        if (scoreEl) scoreEl.textContent = String(State.score || 0);
        if (cpEl) cpEl.textContent = (State.checkpointsReached || 0) + ' / ' + (State.totalCheckpoints || 0);

        if (isFailure) {
            const tide = State.tide || {};
            if (eyebrowEl) eyebrowEl.textContent = 'High Tide Failure \u00B7 Level ' + lvl.id;
            if (titleEl) titleEl.textContent = 'Route Flooded';
            if (subtitleEl) subtitleEl.textContent = tide.failureReason || 'The rising moon tide closed the coastal route before reaching the beacon.';
            if (ratingRow) ratingRow.hidden = true;
            if (breakdownEl) breakdownEl.hidden = true;
            if (unlockEl) unlockEl.hidden = true;
            if (tideLabelEl) tideLabelEl.textContent = 'Tide Level';
            if (tideEl) tideEl.textContent = (tide.levelPct || 100) + '%';
            if (continueBtn) continueBtn.hidden = true;
        } else {
            if (ratingRow) ratingRow.hidden = false;
            if (ratingBadge) ratingBadge.textContent = sc.rating || 'B';
            if (ratingTitle) ratingTitle.textContent = sc.ratingTitle || 'Coastal Crew';
            if (newBestEl) newBestEl.hidden = !sc.isNewBest;

            if (breakdownEl) breakdownEl.hidden = false;
            const balPts = Math.round((sc.balancePoints || 0) + (sc.navigationPoints || 0));
            const cpPts = Math.round(sc.checkpointBonus || 0);
            const timeStabPts = Math.round((sc.timeBonus || 0) + (sc.stabilityBonus || 0));
            const penPts = Math.round(sc.penalties || 0);
            if (bdBalanceEl) bdBalanceEl.textContent = '+' + balPts;
            if (bdCheckpointsEl) bdCheckpointsEl.textContent = '+' + cpPts;
            if (bdBonusEl) bdBonusEl.textContent = '+' + timeStabPts;
            if (bdPenaltiesEl) bdPenaltiesEl.textContent = '-' + penPts;

            if (isVictory) {
                if (eyebrowEl) eyebrowEl.textContent = 'All 7 Coastal Passages Complete';
                if (titleEl) titleEl.textContent = 'Coastal Survey Victory!';
                if (subtitleEl) subtitleEl.textContent = 'You conquered ' + lvl.name + ' and completed the full Halcyon Tidepool survey!';
                if (unlockEl) {
                    unlockEl.hidden = false;
                    unlockEl.textContent = 'All 7 Levels Completed & Saved!';
                }
                if (tideLabelEl) tideLabelEl.textContent = 'Tide Left';
                if (tideEl) tideEl.textContent = timeStr;
                if (continueBtn) {
                    continueBtn.hidden = false;
                    if (continueTag) continueTag.textContent = 'Play Level 1';
                }
            } else {
                const nextLvl = Levels.getLevel(Math.min(totalLvls, lvl.id + 1));
                if (eyebrowEl) eyebrowEl.textContent = 'Beacon Reached \u00B7 Level ' + lvl.id + ' of ' + totalLvls;
                if (titleEl) titleEl.textContent = lvl.name + ' Complete!';
                if (subtitleEl) subtitleEl.textContent = 'Cargo delivered safely ahead of the rising moon tide.';
                if (unlockEl) {
                    unlockEl.hidden = false;
                    unlockEl.textContent = 'Unlocked: Level ' + nextLvl.id + ' \u2014 ' + nextLvl.name;
                }
                if (tideLabelEl) tideLabelEl.textContent = 'Tide Left';
                if (tideEl) tideEl.textContent = timeStr;
                if (continueBtn) {
                    continueBtn.hidden = false;
                    if (continueTag) continueTag.textContent = 'Level ' + nextLvl.id;
                }
            }
        }
    }

    /**
     * Synchronizes DOM menu, endgame modal & corner gameplay buttons with State.gameStatus.
     */
    function syncOverlayWithStatus() {
        const isMenu = State.gameStatus === CONFIG.STATUS.MENU;
        const isPaused = State.gameStatus === CONFIG.STATUS.PAUSED;
        const isPlaying = State.gameStatus === CONFIG.STATUS.PLAYING;
        const isTerminal =
            State.gameStatus === CONFIG.STATUS.LEVEL_COMPLETE ||
            State.gameStatus === CONFIG.STATUS.GAME_OVER ||
            State.gameStatus === CONFIG.STATUS.VICTORY;

        if (overlayEl) {
            overlayEl.classList.toggle('is-active', isMenu);
            overlayEl.setAttribute('aria-hidden', String(!isMenu));
        }

        if (gameplayControlsEl) {
            gameplayControlsEl.classList.toggle('is-visible', !isMenu && !isTerminal);
            gameplayControlsEl.setAttribute('aria-hidden', String(isMenu || isTerminal));
        }

        if (touchControlsEl) {
            touchControlsEl.classList.toggle('is-visible', isPlaying);
            touchControlsEl.setAttribute('aria-hidden', String(!isPlaying));
        }

        if (!isPlaying && Tidepool.Input && typeof Tidepool.Input.clearInputs === 'function') {
            Tidepool.Input.clearInputs();
        }

        if (pauseBtnEl) {
            pauseBtnEl.style.display = isTerminal ? 'none' : '';
            pauseBtnEl.textContent = isPaused ? 'Resume' : 'Pause';
        }

        syncEndgameModal();
        refreshSummaryBadges();
    }

    /**
     * Wires settings toggle and volume slider events.
     */
    function bindSettingsControls() {
        const masterToggle = global.document.getElementById('toggle-mute');
        const soundToggle = global.document.getElementById('toggle-sound');
        const musicToggle = global.document.getElementById('toggle-music');
        const soundRange = global.document.getElementById('range-sound');
        const musicRange = global.document.getElementById('range-music');

        if (masterToggle) {
            attachButtonFeedback(masterToggle);
            masterToggle.addEventListener('click', function () {
                if (Audio && typeof Audio.toggleMute === 'function') {
                    Audio.toggleMute();
                } else {
                    StateActions.updateSettings({ muted: !State.settings.muted });
                }
                syncSettingsUI();
            });
        }

        if (soundToggle) {
            attachButtonFeedback(soundToggle);
            soundToggle.addEventListener('click', function () {
                if (Audio) Audio.unlockFromGesture();
                StateActions.updateSettings({ soundEnabled: !State.settings.soundEnabled, muted: false });
                syncSettingsUI();
                if (Audio) {
                    Audio.syncMusicPlayback();
                    if (State.settings.soundEnabled) Audio.playClick();
                }
            });
        }

        if (musicToggle) {
            attachButtonFeedback(musicToggle);
            musicToggle.addEventListener('click', function () {
                if (Audio) Audio.unlockFromGesture();
                StateActions.updateSettings({ musicEnabled: !State.settings.musicEnabled, muted: false });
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
        endgameOverlayEl = global.document.getElementById('endgame-overlay');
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

            const hudMuteBtn = global.document.getElementById('btn-hud-mute');
            if (hudMuteBtn) {
                hudMuteBtn.addEventListener('click', function () {
                    if (Audio && typeof Audio.toggleMute === 'function') {
                        Audio.toggleMute();
                    } else {
                        StateActions.updateSettings({ muted: !State.settings.muted });
                    }
                    syncSettingsUI();
                });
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

        const endContinueBtn = global.document.getElementById('btn-end-continue');
        if (endContinueBtn) {
            attachButtonFeedback(endContinueBtn);
            endContinueBtn.addEventListener('click', function () {
                if (Audio) {
                    Audio.unlockFromGesture();
                    Audio.playTransition();
                }
                const nextLevel = State.gameStatus === CONFIG.STATUS.VICTORY ? 1 : Math.min(Levels.getTotalLevels(), (State.level || 1) + 1);
                launchLevel(nextLevel);
            });
        }

        const endRestartBtn = global.document.getElementById('btn-end-restart');
        if (endRestartBtn) {
            attachButtonFeedback(endRestartBtn);
            endRestartBtn.addEventListener('click', function () {
                if (Audio) {
                    Audio.unlockFromGesture();
                    Audio.playClick();
                }
                launchLevel(State.level || 1);
            });
        }

        const endMenuBtn = global.document.getElementById('btn-end-menu');
        if (endMenuBtn) {
            attachButtonFeedback(endMenuBtn);
            endMenuBtn.addEventListener('click', function () {
                if (Audio) {
                    Audio.unlockFromGesture();
                    Audio.playClick();
                }
                openMainMenu();
            });
        }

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
        syncSettingsUI,
        getCurrentView
    };
})(window);
