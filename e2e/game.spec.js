const { test, expect } = require('@playwright/test');
const L = require('../logic.js');

test.beforeEach(async ({ page }) => {
    // The shipped config.js may point at the real leaderboard; tests must never read or write it.
    await page.route('**/config.js', route => route.fulfill({
        contentType: 'text/javascript',
        body: "window.PLUMBER_CONFIG = { leaderboardApiUrl: '' };"
    }));
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', msg => msg.type() === 'error' && errors.push(msg.text()));
    test.info().errors = errors;
});

test.afterEach(() => {
    expect(test.info().errors).toEqual([]);
});

async function clickCell(page, index, cols, rows) {
    const box = await page.locator('#board').boundingBox();
    const x = box.x + (index % cols + 0.5) / cols * box.width;
    const y = box.y + (Math.floor(index / cols) + 0.5) / rows * box.height;
    await page.mouse.click(x, y);
}

// A deterministic normal game: source 31 (row 4, col 3) heading east.
function seedState(overrides = {}) {
    const state = L.newGame('normal', L.mulberry32(1));
    return {
        version: 1,
        ...state,
        grid: new Array(63).fill(null),
        source: 31,
        sourceDir: 1,
        queue: ['straight-h', 'elbow-sw', 'straight-v', 'cross', 'elbow-ne'],
        score: 0, pipes: 0, placed: 0, overwrites: 0, crossBonuses: 0,
        phase: 'countdown', head: null, leakCell: -1, leakDir: -1,
        countdownLeftSec: 18, submitted: true,
        ...overrides
    };
}

async function seedSave(page, save) {
    await page.addInitScript(value => {
        localStorage.setItem('plumber-save', JSON.stringify(value));
    }, save);
}

test('deals a normal board: 63 cells, queue of five, counters, v1 shell cache', async ({ page }) => {
    await seedSave(page, seedState());
    await page.goto('/');
    await expect(page.locator('.tile')).toHaveCount(63);
    await expect(page.locator('.queue-item')).toHaveCount(5);
    await expect(page.locator('.queue-item.next')).toHaveAttribute('data-type', 'straight-h');
    await expect(page.locator('#scoreCount')).toHaveText('0');
    await expect(page.locator('#pipesCount')).toHaveText('0');
    await expect(page.locator('#time')).toHaveText('0:18');
    const sw = await page.evaluate(async () => (await fetch('sw.js')).text());
    expect(sw).toContain("'plumber-v2'");
    expect(sw).toContain('apple-touch-icon.png');
});

test('placement consumes the queue; overwrite costs 5', async ({ page }) => {
    await seedSave(page, seedState({ score: 30 }));
    await page.goto('/');
    await clickCell(page, 32, 7, 9);
    await expect(page.locator('.tile[data-index="32"] svg')).toHaveCount(1);
    await expect(page.locator('.queue-item.next')).toHaveAttribute('data-type', 'elbow-sw');
    await clickCell(page, 32, 7, 9); // overwrite the unfilled pipe
    await expect(page.locator('#scoreCount')).toHaveText('25');
    await expect(page.locator('.queue-item.next')).toHaveAttribute('data-type', 'straight-v');
    await clickCell(page, 31, 7, 9); // source ignores taps
    await expect(page.locator('.queue-item.next')).toHaveAttribute('data-type', 'straight-v');
});

test('hard mode redeals 8x10 with a 12s countdown', async ({ page }) => {
    await seedSave(page, seedState());
    await page.goto('/');
    await page.locator('.mode-btn[data-mode="hard"]').click();
    await expect(page.locator('.tile')).toHaveCount(80);
    await expect(page.locator('#time')).toHaveText('0:12');
});

test('seeded save survives reload; flow fills then leaks; record saves locally', async ({ page }) => {
    await page.goto('/');
    const save = seedState();
    save.grid[32] = { type: 'straight-h', filled: false, passes: 0 };
    save.placed = 1;
    await page.evaluate(value => {
        localStorage.setItem('plumber-save', JSON.stringify(value));
    }, save);
    await page.reload();
    await expect(page.locator('.tile[data-index="32"] svg')).toHaveCount(1);
    await page.locator('#startFlowBtn').click(); // early start: bonus +2/sec left
    await expect(page.locator('#leaderboardScreen')).toBeVisible({ timeout: 15000 });
    await expect(page.locator('#finalPipes')).toHaveText('1');
    const finalScore = Number(await page.locator('#finalScore').textContent());
    expect(finalScore).toBeGreaterThanOrEqual(10 + 2 * 15); // pipe + early bonus
    await page.locator('#playerName').fill('tester');
    await page.locator('#nameForm button[type="submit"]').click();
    await expect(page.locator('.entry-name')).toHaveText('tester');
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('plumber-leaderboard')));
    expect(saved[0]).toMatchObject({ name: 'tester', mode: 'normal', pipes: 1 });
});

test('pipe and source colors contrast with the board', async ({ page }) => {
    const save = seedState();
    save.grid[32] = { type: 'cross', filled: true, passes: 1, firstEntryDir: 3 };
    save.grid[33] = { type: 'elbow-sw', filled: false, passes: 0 };
    save.pipes = 1;
    save.score = 10;
    await seedSave(page, save);
    await page.goto('/');
    const check = await page.evaluate(() => {
        const strokes = sel => [...document.querySelectorAll(sel)]
            .map(el => el.getAttribute('stroke'));
        const board = getComputedStyle(document.querySelector('#board'));
        return {
            pipeStrokes: strokes('.tile[data-index="32"] line'),
            sourceFill: document.querySelector('.tile[data-index="31"] rect').getAttribute('fill'),
            boardBg: board.backgroundImage,
            nextBorder: getComputedStyle(document.querySelector('.queue-item.next')).boxShadow
        };
    });
    expect(check.pipeStrokes).toContain('#546e7a'); // slate pipe body
    expect(check.pipeStrokes).toContain('#1e88e5'); // blue water core
    expect(check.sourceFill).toBe('#fb8c00'); // orange source tank
    expect(check.boardBg).toContain('gradient');
    expect(check.nextBorder).toContain('251, 140, 0'); // orange highlight
});

test('records screen, language toggle, how to play', async ({ page }) => {
    await seedSave(page, seedState());
    await page.goto('/');
    await page.locator('#recordsBtn').click();
    await expect(page.locator('#leaderboardScreen')).toBeVisible();
    await page.locator('#continueBtn').click();
    await expect(page.locator('#gameScreen')).toBeVisible();
    await page.locator('.lang-btn[data-lang="ko"]').first().click();
    await expect(page.locator('#newGameBtn2')).toHaveText('새 게임');
    await page.locator('[data-action="howToPlay"]').first().click();
    await expect(page.locator('#howToPlayDialog')).toBeVisible();
    await page.locator('#howToPlayClose').click();
});
