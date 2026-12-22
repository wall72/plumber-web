const {
    MODES, PIECES, rowOf, colOf, openingsOf, newGame, placePiece, startFlow,
    flowStep, isValidSavedGame,
    DEFAULT_PLAYER_NAME, sanitizePlayerName, normalizeEntries, entriesForMode,
    addLeaderboardEntry, formatSeconds
} = PlumberLogic;

const REMOTE_TIMEOUT_MS = 10000;
const DEFAULT_MODE = 'normal';

// localStorage keys are prefixed: GitHub Pages serves every wall72 game from one origin,
// so unprefixed keys would collide with sibling game saves.
const STORAGE_PREFIX = 'plumber-';

const I18N = {
    en: {
        score: 'Score', pipes: 'Pipes', time: 'Time', next: 'Next',
        mode: 'Mode', modeNormal: 'Normal', modeHard: 'Hard',
        newGame: 'New Game', startFlow: 'Start Flow',
        records: 'Records', leaderboard: 'Leaderboard',
        nameLabel: 'Enter your name to save your record',
        namePlaceholder: 'Name (max 12 characters)',
        saveRecord: 'Save Record', saveAnon: 'Save as Anonymous',
        topRecords: modeName => `Top Records — ${modeName}`,
        continue: 'Continue', close: 'Close', language: 'Language',
        howToPlay: 'How to Play', boardLabel: 'Plumber board', queueLabel: 'Next pipes',
        ready: sec => `Build a pipe run from the orange source. Water flows in ${sec}s!`,
        flowing: 'Water is flowing — keep building ahead of it!',
        leak: 'Leak! The water escaped.',
        bonus: points => `Early start bonus +${points}!`,
        overwritten: 'Overwritten (-5).',
        inProgress: 'In Progress', noRecords: 'No records yet.',
        confirmNewGame: 'Discard the current game and start a new one?',
        confirmMode: 'Switching mode discards the current game. Continue?',
        status: (score, pipes) => `Score ${score}, ${pipes} pipes filled.`,
        recordLine: (score, pipes) => `${score} pts · ${pipes} pipes`,
        htpPlaceTitle: 'Place —',
        htpPlace: 'Tap a cell to place the next pipe from the queue (highlighted). Tapping a placed but not yet filled pipe overwrites it for -5 points. Filled pipes and the source cannot be changed.',
        htpFlowTitle: 'Flow —',
        htpFlow: 'When the countdown ends, water flows from the orange source one cell at a time. The game ends when it leaks into an empty cell, a wrong opening, the board edge, or an already-filled pipe. You can keep placing while it flows.',
        htpScoreTitle: 'Score —',
        htpScore: '+10 for each pipe the water fills, +50 when water passes through a cross pipe a second time (crosswise), -5 per overwrite. Starting the flow early with the Start Flow button earns +2 per countdown second left. Records rank by score, then pipes filled.',
        htpModeTitle: 'Modes —',
        htpMode: 'Normal: 7x9, 18s countdown, water every 1.3s. Hard: 8x10, 12s countdown, water every 0.9s.',
        htpAssistTitle: 'Note —',
        htpAssist: 'The queue shows the next five pipes. Your game is saved automatically, even mid-flow.',
        loading: 'Loading server records…', submitting: 'Saving your record…',
        offline: 'Cannot reach the server. Showing records from this device.',
        saveFailed: 'Could not save to the server. Saved on this device only.',
        saved: 'Record saved.'
    },
    ko: {
        score: '점수', pipes: '파이프', time: '시간', next: '다음',
        mode: '모드', modeNormal: '보통', modeHard: '어려움',
        newGame: '새 게임', startFlow: '물 흘리기',
        records: '기록 보기', leaderboard: '리더보드',
        nameLabel: '이름을 입력해 기록을 저장하세요',
        namePlaceholder: '이름 (최대 12자)',
        saveRecord: '기록 저장', saveAnon: '익명으로 저장',
        topRecords: modeName => `상위 기록 — ${modeName}`,
        continue: '계속하기', close: '닫기', language: '언어',
        howToPlay: '게임 방법', boardLabel: '플러머 보드', queueLabel: '다음 파이프',
        ready: sec => `주황색 수원지에서 파이프를 이어보세요. ${sec}초 뒤 물이 흐릅니다!`,
        flowing: '물이 흐르고 있어요 — 앞쪽을 계속 이어보세요!',
        leak: '누수! 물이 새어 나갔습니다.',
        bonus: points => `조기 시작 보너스 +${points}!`,
        overwritten: '덮어썼습니다 (-5).',
        inProgress: '진행 중', noRecords: '기록이 없습니다.',
        confirmNewGame: '진행 중인 게임을 버리고 새 게임을 시작할까요?',
        confirmMode: '모드를 바꾸면 진행 중인 게임이 사라집니다. 계속할까요?',
        status: (score, pipes) => `점수 ${score}, 파이프 ${pipes}개 채움.`,
        recordLine: (score, pipes) => `${score}점 · 파이프 ${pipes}개`,
        htpPlaceTitle: '배치 —',
        htpPlace: '칸을 눌러 대기열의 다음 파이프(강조 표시)를 놓으세요. 이미 놓았지만 아직 물이 차지 않은 파이프를 누르면 -5점으로 덮어씁니다. 물이 찬 파이프와 수원지는 바꿀 수 없습니다.',
        htpFlowTitle: '흐름 —',
        htpFlow: '카운트다운이 끝나면 주황색 수원지에서 물이 한 칸씩 흐릅니다. 빈 칸, 맞지 않는 입구, 보드 가장자리, 이미 물이 찬 파이프로 새면 게임이 끝납니다. 흐르는 동안에도 계속 놓을 수 있습니다.',
        htpScoreTitle: '점수 —',
        htpScore: '물이 채운 파이프마다 +10, 십자 파이프를 두 번째로 가로질러 통과하면 +50, 덮어쓰기마다 -5입니다. 물 흘리기 버튼으로 일찍 시작하면 남은 카운트다운 1초마다 +2를 받습니다. 기록은 점수, 그다음 채운 파이프 수 순입니다.',
        htpModeTitle: '모드 —',
        htpMode: '보통: 7x9, 카운트다운 18초, 물은 1.3초마다 한 칸. 어려움: 8x10, 카운트다운 12초, 물은 0.9초마다 한 칸.',
        htpAssistTitle: '참고 —',
        htpAssist: '대기열에 다음 파이프 다섯 개가 보입니다. 게임은 물이 흐르는 중에도 자동 저장됩니다.',
        loading: '서버 기록을 불러오는 중…', submitting: '기록을 저장하는 중…',
        offline: '서버에 연결할 수 없어 이 기기의 기록을 표시합니다.',
        saveFailed: '서버에 저장하지 못해 이 기기에만 기록했습니다.',
        saved: '기록을 저장했습니다.'
    }
};
const DEFAULT_LANGUAGE = 'en';
const MODE_KEYS = { normal: 'modeNormal', hard: 'modeHard' };
let language = DEFAULT_LANGUAGE;
const t = (key, ...args) => {
    const value = I18N[language][key];
    return typeof value === 'function' ? value(...args) : value;
};
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

function readStorage(key) {
    try {
        const data = localStorage.getItem(STORAGE_PREFIX + key);
        return data ? JSON.parse(data) : null;
    } catch (error) {
        console.warn(`Failed to read "${key}". Resetting saved data.`, error);
        try { localStorage.removeItem(STORAGE_PREFIX + key); } catch (e) { /* unavailable */ }
        return null;
    }
}
function writeStorage(key, value) {
    try {
        localStorage.setItem(STORAGE_PREFIX + key, JSON.stringify(value));
    } catch (error) {
        console.warn(`Failed to save "${key}".`, error);
    }
}

// Pipe drawing: thick slate arms from the cell center to each opening, a pale
// inner channel, and a blue water core on the arms the water has filled.
const ARM_END = [[50, 0], [100, 50], [50, 100], [0, 50]];
function pipeSvg(type, cell) {
    const openings = openingsOf(type);
    const arm = (dir, stroke, width) => {
        const [x, y] = ARM_END[dir];
        return `<line x1="50" y1="50" x2="${x}" y2="${y}" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round"/>`;
    };
    let svg = '<svg viewBox="0 0 100 100" aria-hidden="true">';
    svg += openings.map(dir => arm(dir, '#546e7a', 40)).join('');
    svg += openings.map(dir => arm(dir, '#eceff1', 26)).join('');
    if (cell && cell.filled) {
        const waterDirs = openings.filter(dir => type !== 'cross'
            || cell.passes >= 2 || dir % 2 === cell.firstEntryDir % 2);
        svg += waterDirs.map(dir => arm(dir, '#1e88e5', 18)).join('');
    }
    svg += '<circle cx="50" cy="50" r="13" fill="#546e7a"/>';
    if (cell && cell.filled) svg += '<circle cx="50" cy="50" r="9" fill="#1e88e5"/>';
    return svg + '</svg>';
}
function sourceSvg(sourceDir) {
    const [x, y] = ARM_END[sourceDir];
    return '<svg viewBox="0 0 100 100" aria-hidden="true">'
        + `<line x1="50" y1="50" x2="${x}" y2="${y}" stroke="#546e7a" stroke-width="40" stroke-linecap="round"/>`
        + `<line x1="50" y1="50" x2="${x}" y2="${y}" stroke="#1e88e5" stroke-width="18" stroke-linecap="round"/>`
        + '<rect x="18" y="18" width="64" height="64" rx="16" fill="#fb8c00" stroke="#e65100" stroke-width="5"/>'
        + '<path d="M28 58 q11 -12 22 0 q11 12 22 0" fill="none" stroke="#ffffff" stroke-width="7" stroke-linecap="round"/>'
        + '<circle cx="50" cy="38" r="7" fill="#ffffff"/></svg>';
}

// Talks to the Google Apps Script web app (server/apps-script). Disabled when no URL is configured.
class RemoteLeaderboard {
    constructor(url) {
        this.url = typeof url === 'string' ? url.trim() : '';
    }
    get enabled() { return this.url !== ''; }

    async request(url, options = {}) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), REMOTE_TIMEOUT_MS);
        try {
            const response = await fetch(url, { ...options, signal: controller.signal, redirect: 'follow' });
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            const data = await response.json();
            if (!data || data.ok !== true) throw new Error('Unexpected leaderboard response');
            return normalizeEntries(data.entries);
        } finally {
            clearTimeout(timer);
        }
    }

    list() {
        const url = new URL(this.url);
        url.searchParams.set('action', 'list');
        return this.request(url.toString());
    }

    // Sent as text/plain so the browser does not make a CORS preflight request (Apps Script cannot answer one).
    submit({ name, mode, score, pipes }) {
        return this.request(this.url, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify({ action: 'submit', name, mode, score, pipes })
        });
    }
}

// Local records are always kept (offline fallback); server records, when loaded, are shown instead.
class LeaderboardManager {
    constructor() {
        this.entries = this.load();
        this.remoteEntries = null;
    }
    load() { return normalizeEntries(readStorage('leaderboard')); }
    addEntry(name, mode, score, pipes) {
        const entry = {
            name: sanitizePlayerName(name) || DEFAULT_PLAYER_NAME,
            mode, score, pipes,
            date: new Date().toISOString(),
            timestamp: Date.now()
        };
        // Re-read first so records saved by another tab are not overwritten.
        this.entries = addLeaderboardEntry(this.load(), entry);
        writeStorage('leaderboard', this.entries);
    }
    getTopEntries(mode, count = 10) {
        return entriesForMode(this.remoteEntries || this.entries, mode).slice(0, count);
    }
}

class PlumberGame {
    constructor() {
        this.mode = DEFAULT_MODE;
        this.state = null;
        this.submitted = true;
        this.generation = 0;
        this.countdownLeftSec = 0;
        this.countdownEndsAt = null;
        this.timerId = null;
        this.flowTimerId = null;
        this.tiles = [];
        this.boardSignature = '';
        this.leaderboard = new LeaderboardManager();
        this.remote = new RemoteLeaderboard((window.PLUMBER_CONFIG || {}).leaderboardApiUrl);
        this.remoteToken = 0;
        this.leaderboardStatusKey = '';
        this.initElements();
        this.initLanguage();
        const save = readStorage('save');
        if (isValidSavedGame(save)) this.restore(save);
        else this.deal(DEFAULT_MODE);
        this.syncModeButtons();
        this.render();
        this.loadRemoteLeaderboard();
    }

    get spec() { return MODES[this.mode]; }
    get phase() { return this.state ? this.state.phase : 'countdown'; }

    initElements() {
        const $ = id => document.getElementById(id);
        this.gameScreen = $('gameScreen');
        this.leaderboardScreen = $('leaderboardScreen');
        this.boardElement = $('board');
        this.queueElement = $('queue');
        this.scoreElement = $('scoreCount');
        this.pipesElement = $('pipesCount');
        this.timeElement = $('time');
        this.statusElement = $('status');
        this.noticeElement = $('notice');
        this.modeButtons = [...document.querySelectorAll('.mode-btn')];
        this.resultTitle = $('resultTitle');
        this.finalMode = $('finalMode');
        this.finalScore = $('finalScore');
        this.finalPipes = $('finalPipes');
        this.topRecordsTitle = $('topRecordsTitle');
        this.leaderboardEntries = $('leaderboardEntries');
        this.leaderboardStatus = $('leaderboardStatus');
        this.nameForm = $('nameForm');
        this.playerNameInput = $('playerName');
        this.newGameBtn = $('newGameBtn');
        this.continueBtn = $('continueBtn');
        this.startFlowBtn = $('startFlowBtn');

        $('newGameBtn2').addEventListener('click', () => this.confirmNewGame());
        $('recordsBtn').addEventListener('click', () => this.showResult());
        this.startFlowBtn.addEventListener('click', () => this.beginFlow(true));
        this.newGameBtn.addEventListener('click', () => this.deal(this.mode));
        this.continueBtn.addEventListener('click', () => this.showGameScreen());
        this.modeButtons.forEach(button => {
            button.addEventListener('click', () => this.changeMode(button.dataset.mode));
        });
        this.nameForm.addEventListener('submit', event => {
            event.preventDefault();
            this.submitRecord(this.playerNameInput.value);
        });
        $('skipScoreBtn').addEventListener('click', () => this.submitRecord(''));

        this.boardElement.addEventListener('pointerdown', event => {
            if (event.button !== undefined && event.button !== 0) return;
            const cell = this.cellFromEvent(event);
            if (cell !== null) this.tapCell(cell);
        });
        this.boardElement.addEventListener('contextmenu', event => event.preventDefault());

        document.addEventListener('keydown', event => {
            if (this.gameScreen.classList.contains('hidden')) return;
            if (event.target && (event.target.tagName === 'INPUT' || event.target.tagName === 'TEXTAREA')) return;
            if (event.key === 'n' || event.key === 'N') this.confirmNewGame();
            if (event.key === ' ') { event.preventDefault(); this.beginFlow(true); }
        });

        this.howToPlayDialog = $('howToPlayDialog');
        document.addEventListener('click', event => {
            const trigger = event.target.closest('[data-action="howToPlay"]');
            if (trigger) this.howToPlayDialog.showModal();
        });
        $('howToPlayClose').addEventListener('click', () => this.howToPlayDialog.close());
        this.howToPlayDialog.addEventListener('click', event => {
            if (event.target === this.howToPlayDialog) this.howToPlayDialog.close();
        });
    }

    cellFromEvent(event) {
        const rect = this.boardElement.getBoundingClientRect();
        const c = Math.floor((event.clientX - rect.left) / rect.width * this.spec.cols);
        const r = Math.floor((event.clientY - rect.top) / rect.height * this.spec.rows);
        return r >= 0 && r < this.spec.rows && c >= 0 && c < this.spec.cols
            ? r * this.spec.cols + c : null;
    }

    initLanguage() {
        const saved = readStorage('language');
        language = saved === 'ko' ? 'ko' : DEFAULT_LANGUAGE;
        document.querySelectorAll('.lang-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                language = btn.dataset.lang;
                writeStorage('language', language);
                this.applyLanguage();
            });
        });
        this.applyLanguage();
    }

    applyLanguage() {
        document.documentElement.lang = language;
        document.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n); });
        document.querySelectorAll('[data-i18n-placeholder]').forEach(el => { el.placeholder = t(el.dataset.i18nPlaceholder); });
        document.querySelectorAll('[data-i18n-aria]').forEach(el => { el.setAttribute('aria-label', t(el.dataset.i18nAria)); });
        document.querySelectorAll('.lang-btn').forEach(btn => {
            btn.setAttribute('aria-pressed', String(btn.dataset.lang === language));
        });
        if (this.state && this.phase === 'countdown' && this.state.placed === 0) {
            this.noticeElement.textContent = t('ready', this.spec.countdownSec);
        }
        this.renderLeaderboard();
        this.setLeaderboardStatus(this.leaderboardStatusKey);
        this.render();
    }

    deal(mode) {
        this.mode = mode;
        this.resetProgress();
        this.state = newGame(mode);
        this.countdownLeftSec = this.spec.countdownSec;
        this.save();
        this.syncModeButtons();
        this.showGameScreen();
        this.noticeElement.textContent = t('ready', this.spec.countdownSec);
        this.render();
        this.startCountdown();
        this.loadRemoteLeaderboard();
    }

    restore(save) {
        this.mode = save.mode;
        this.resetProgress();
        this.state = {
            mode: save.mode,
            grid: save.grid.map(cell => (cell ? { ...cell } : null)),
            source: save.source, sourceDir: save.sourceDir,
            queue: save.queue.slice(),
            score: save.score, pipes: save.pipes, placed: save.placed,
            overwrites: save.overwrites, crossBonuses: save.crossBonuses,
            phase: save.phase,
            head: save.head ? { ...save.head } : null,
            leakCell: save.leakCell, leakDir: save.leakDir
        };
        this.countdownLeftSec = save.countdownLeftSec;
        this.submitted = save.submitted !== false;
        if (this.phase === 'countdown') {
            this.noticeElement.textContent = t('ready', Math.ceil(this.countdownLeftSec));
            this.startCountdown();
        } else if (this.phase === 'flowing') {
            this.noticeElement.textContent = t('flowing');
            this.startFlowTimer();
        } else {
            this.noticeElement.textContent = t('leak');
        }
    }

    resetProgress() {
        this.generation++;
        this.submitted = true;
        this.stopTimers();
        this.boardSignature = '';
    }

    stopTimers() {
        if (this.timerId) clearInterval(this.timerId);
        if (this.flowTimerId) clearInterval(this.flowTimerId);
        this.timerId = null;
        this.flowTimerId = null;
        this.countdownEndsAt = null;
    }

    save() {
        if (!this.state) return;
        writeStorage('save', {
            version: 1,
            ...this.state,
            grid: this.state.grid.map(cell => (cell ? { ...cell } : null)),
            queue: this.state.queue.slice(),
            head: this.state.head ? { ...this.state.head } : null,
            countdownLeftSec: this.phase === 'countdown'
                ? Math.max(0, this.currentCountdownLeft()) : 0,
            submitted: this.submitted
        });
    }

    currentCountdownLeft() {
        if (this.countdownEndsAt) {
            return Math.max(0, (this.countdownEndsAt - Date.now()) / 1000);
        }
        return this.countdownLeftSec;
    }

    startCountdown() {
        this.stopTimers();
        this.countdownEndsAt = Date.now() + this.countdownLeftSec * 1000;
        const gen = this.generation;
        this.timerId = setInterval(() => {
            if (gen !== this.generation) return;
            this.renderTime();
            if (this.currentCountdownLeft() <= 0) this.beginFlow(false);
        }, 100);
        this.renderTime();
    }

    beginFlow(early) {
        if (this.phase !== 'countdown') return;
        const left = early ? this.currentCountdownLeft() : 0;
        const { state, event, bonus } = startFlow(this.state, left);
        if (event === 'ignored') return;
        this.state = state;
        this.stopTimers();
        this.countdownLeftSec = 0;
        this.noticeElement.textContent = bonus > 0 ? t('bonus', bonus) : t('flowing');
        this.save();
        this.render();
        this.startFlowTimer();
    }

    startFlowTimer() {
        if (this.flowTimerId) clearInterval(this.flowTimerId);
        const gen = this.generation;
        this.flowTimerId = setInterval(() => {
            if (gen !== this.generation) return;
            this.stepFlow();
        }, this.spec.flowMs);
    }

    stepFlow() {
        const { state, event } = flowStep(this.state);
        if (event === 'ignored') return;
        this.state = state;
        if (event === 'leak') {
            this.stopTimers();
            this.submitted = false;
            this.noticeElement.textContent = t('leak');
            this.save();
            this.render();
            const gen = this.generation;
            delay(1300).then(() => { if (gen === this.generation) this.showResult(); });
            return;
        }
        this.save();
        this.render();
    }

    isInProgress() {
        return this.state && this.phase !== 'over' && this.state.placed > 0;
    }
    confirmNewGame() {
        if (this.isInProgress() && !window.confirm(t('confirmNewGame'))) return;
        this.deal(this.mode);
    }
    changeMode(mode) {
        if (mode === this.mode) return;
        if (this.isInProgress() && !window.confirm(t('confirmMode'))) return;
        this.deal(mode);
    }
    syncModeButtons() {
        this.modeButtons.forEach(btn => btn.setAttribute('aria-pressed', String(btn.dataset.mode === this.mode)));
    }

    tapCell(cell) {
        const { state, event } = placePiece(this.state, cell);
        if (event === 'ignored') return;
        this.state = state;
        this.noticeElement.textContent = event === 'overwritten' ? t('overwritten') : '';
        this.save();
        this.render();
    }

    async loadRemoteLeaderboard() {
        if (!this.remote.enabled) { this.renderLeaderboard(); return; }
        const token = ++this.remoteToken;
        this.setLeaderboardStatus('loading');
        try {
            const entries = await this.remote.list();
            if (token !== this.remoteToken) return;
            this.leaderboard.remoteEntries = entries;
            this.setLeaderboardStatus('');
        } catch (error) {
            if (token !== this.remoteToken) return;
            console.warn('Failed to load the server leaderboard.', error);
            this.leaderboard.remoteEntries = null;
            this.setLeaderboardStatus('offline');
        }
        this.renderLeaderboard();
    }

    showResult() {
        const over = this.phase === 'over';
        this.resultTitle.textContent = t(over ? 'leak' : 'inProgress');
        this.finalMode.textContent = t(MODE_KEYS[this.mode]);
        this.finalScore.textContent = this.state ? this.state.score : 0;
        this.finalPipes.textContent = this.state ? this.state.pipes : 0;
        this.renderLeaderboard();

        const awaitingName = over && !this.submitted;
        this.nameForm.classList.toggle('hidden', !awaitingName);
        if (awaitingName) {
            const remembered = readStorage('playerName');
            this.playerNameInput.value = typeof remembered === 'string' ? remembered : '';
        }
        this.gameScreen.classList.add('hidden');
        this.leaderboardScreen.classList.remove('hidden');
        this.continueBtn.classList.toggle('hidden', over);
        if (awaitingName) this.playerNameInput.focus();
        else (over ? this.newGameBtn : this.continueBtn).focus();
        this.loadRemoteLeaderboard();
    }

    setLeaderboardStatus(key) {
        this.leaderboardStatusKey = key;
        const text = key ? t(key) : '';
        if (this.leaderboardStatus.textContent !== text) this.leaderboardStatus.textContent = text;
    }

    async submitRecord(rawName) {
        if (this.phase !== 'over' || this.submitted) return;
        const name = sanitizePlayerName(rawName) || DEFAULT_PLAYER_NAME;
        const result = {
            name, mode: this.mode,
            score: this.state.score, pipes: this.state.pipes
        };
        if (name !== DEFAULT_PLAYER_NAME) writeStorage('playerName', name);

        this.submitted = true;
        this.leaderboard.addEntry(result.name, result.mode, result.score, result.pipes);
        this.save();
        this.nameForm.classList.add('hidden');
        this.newGameBtn.focus();
        this.renderLeaderboard();

        if (!this.remote.enabled) return;
        const token = ++this.remoteToken;
        this.setLeaderboardStatus('submitting');
        try {
            const entries = await this.remote.submit(result);
            if (token === this.remoteToken) {
                this.leaderboard.remoteEntries = entries;
                this.setLeaderboardStatus('saved');
            }
        } catch (error) {
            if (token === this.remoteToken) {
                console.warn('Failed to submit to the server leaderboard.', error);
                this.leaderboard.remoteEntries = null;
                this.setLeaderboardStatus('saveFailed');
            }
        }
        if (token === this.remoteToken) this.renderLeaderboard();
    }

    renderLeaderboard() {
        if (!this.leaderboardEntries) return;
        const entries = this.leaderboard.getTopEntries(this.mode);
        this.topRecordsTitle.textContent = t('topRecords', t(MODE_KEYS[this.mode]));
        this.leaderboardEntries.replaceChildren();
        if (entries.length === 0) {
            const empty = document.createElement('p');
            empty.className = 'entries-empty';
            empty.textContent = t('noRecords');
            this.leaderboardEntries.appendChild(empty);
            return;
        }
        entries.forEach((entry, index) => {
            const date = new Date(entry.date);
            const dateStr = `${date.getMonth() + 1}/${date.getDate()}`;
            const item = document.createElement('div');
            item.className = `entry rank-${index + 1}`;
            const rank = document.createElement('div');
            rank.className = 'entry-rank';
            rank.textContent = index + 1;
            const details = document.createElement('div');
            details.className = 'entry-details';
            const name = document.createElement('div');
            name.className = 'entry-name';
            name.textContent = entry.name;
            const score = document.createElement('div');
            score.className = 'entry-score';
            score.textContent = t('recordLine', entry.score, entry.pipes);
            const info = document.createElement('div');
            info.className = 'entry-info';
            info.textContent = dateStr;
            details.append(name, score, info);
            item.append(rank, details);
            this.leaderboardEntries.appendChild(item);
        });
    }

    showGameScreen() {
        this.gameScreen.classList.remove('hidden');
        this.leaderboardScreen.classList.add('hidden');
    }

    renderTime() {
        this.timeElement.textContent = this.phase === 'countdown'
            ? formatSeconds(Math.ceil(this.currentCountdownLeft()))
            : '0:00';
    }

    buildTiles() {
        const { cols, rows } = this.spec;
        const pctW = 100 / cols;
        const pctH = 100 / rows;
        const frag = document.createDocumentFragment();
        this.tiles = [];
        for (let i = 0; i < cols * rows; i++) {
            const cell = document.createElement('div');
            cell.className = 'cell' + ((rowOf(cols, i) + colOf(cols, i)) % 2 ? ' alt' : '');
            cell.style.left = colOf(cols, i) * pctW + '%';
            cell.style.top = rowOf(cols, i) * pctH + '%';
            cell.style.width = pctW + '%';
            cell.style.height = pctH + '%';
            frag.appendChild(cell);
        }
        for (let i = 0; i < cols * rows; i++) {
            const tile = document.createElement('div');
            tile.dataset.index = i;
            tile.style.left = colOf(cols, i) * pctW + '%';
            tile.style.top = rowOf(cols, i) * pctH + '%';
            tile.style.width = pctW + '%';
            tile.style.height = pctH + '%';
            tile.className = 'tile';
            frag.appendChild(tile);
            this.tiles.push(tile);
        }
        this.boardElement.replaceChildren(frag);
    }

    render() {
        if (!this.state) return; // language init renders before the first deal
        const { cols, rows } = this.spec;
        this.boardElement.style.setProperty('--cols', cols);
        this.boardElement.style.setProperty('--rows', rows);
        const signature = `${this.mode}:${this.state.source}:${this.state.sourceDir}`;
        if (signature !== this.boardSignature) {
            this.boardSignature = signature;
            this.buildTiles();
        }
        for (let i = 0; i < cols * rows; i++) {
            const tile = this.tiles[i];
            const cell = this.state.grid[i];
            let html = '';
            if (i === this.state.source) html = sourceSvg(this.state.sourceDir);
            else if (cell) html = pipeSvg(cell.type, cell);
            if (tile._html !== html) {
                tile._html = html;
                tile.innerHTML = html;
            }
            tile.className = 'tile'
                + (cell && cell.filled ? ' filled' : '')
                + (this.state.head && this.state.head.cell === i && this.phase === 'flowing' ? ' head' : '')
                + (this.phase === 'over' && this.state.leakCell === i ? ' leak' : '');
        }
        const queueHtml = this.state.queue.map((type, index) =>
            `<div class="queue-item${index === 0 ? ' next' : ''}" data-type="${type}">${pipeSvg(type, null)}</div>`).join('');
        if (this.queueElement._html !== queueHtml) {
            this.queueElement._html = queueHtml;
            this.queueElement.innerHTML = queueHtml;
        }
        this.scoreElement.textContent = this.state.score;
        this.pipesElement.textContent = this.state.pipes;
        this.startFlowBtn.disabled = this.phase !== 'countdown';
        this.renderTime();
        this.statusElement.textContent = t('status', this.state.score, this.state.pipes);
    }
}

let game;
if (document.getElementById('board')) {
    document.addEventListener('DOMContentLoaded', () => {
        game = new PlumberGame();
    });
}

if ('serviceWorker' in navigator && /^https:|^http:\/\/localhost/.test(location.href)) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('sw.js').catch(error => console.warn('Service worker failed.', error));
    });
}
