// ==================== 贪吃蛇游戏 - 增强版 ====================

const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

// ==================== DOM 元素 ====================
const scoreEl = document.getElementById('score');
const highScoreEl = document.getElementById('highScore');
const lengthEl = document.getElementById('lengthDisplay');
const comboEl = document.getElementById('comboDisplay');
const comboCard = document.getElementById('comboCard');
const levelEl = document.getElementById('levelDisplay');
const levelCard = document.getElementById('levelCard');
const overlay = document.getElementById('gameOverlay');
const overlayTitle = document.getElementById('overlayTitle');
const overlayText = document.getElementById('overlayText');
const btnStart = document.getElementById('btnStart');
const soundToggle = document.getElementById('soundToggle');
const musicToggle = document.getElementById('musicToggle');

// ==================== 游戏配置 ====================
const CELL_SIZE = 20;
const COLS = 20;
const ROWS = 20;
canvas.width = COLS * CELL_SIZE;
canvas.height = ROWS * CELL_SIZE;

const DIFFICULTY = {
    easy:   { speed: 130, label: '简单', baseSpeed: 130 },
    normal: { speed: 95,  label: '普通', baseSpeed: 95 },
    hard:   { speed: 60,  label: '困难', baseSpeed: 60 },
};

// ==================== 游戏状态 ====================
let snake = [];
let food = null;
let specialFood = null;
let specialFoodTimer = 0;
let obstacles = [];           // 障碍物列表
let direction = { x: 1, y: 0 };
let nextDirection = { x: 1, y: 0 };
let score = 0;
let highScore = 0;
let gameLoop = null;
let isRunning = false;
let isPaused = false;
let isGameOver = false;
let gameMode = 'classic';     // classic | maze | wrap
let difficulty = 'normal';
let particles = [];
let floatingTexts = [];
let frameCount = 0;
let screenShake = 0;
let soundEnabled = true;
let musicEnabled = true;

// 连击系统
let comboCount = 0;
let comboTimer = 0;
const COMBO_TIMEOUT = 40;     // 帧数内吃下一个食物算连击
const COMBO_THRESHOLDS = [3, 6, 10, 15, 20, 30]; // 连击档位

// 等级/加速系统
let level = 1;
let speedBoost = false;       // 按住 Shift 加速
let speedBoostDrain = 0;      // 加速消耗条

// ==================== Web Audio API 音效系统 ====================
let audioCtx = null;
let musicGain = null;
let musicOscillators = [];
let musicPlaying = false;

function initAudio() {
    if (!audioCtx) {
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (audioCtx.state === 'suspended') {
        audioCtx.resume();
    }
}

function playSound(type) {
    if (!soundEnabled) return;
    initAudio();
    const now = audioCtx.currentTime;
    const gain = audioCtx.createGain();
    gain.connect(audioCtx.destination);

    switch (type) {
        case 'eat': {
            const osc = audioCtx.createOscillator();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(660, now);
            osc.frequency.exponentialRampToValueAtTime(880, now + 0.06);
            osc.frequency.exponentialRampToValueAtTime(1100, now + 0.1);
            osc.connect(gain);
            gain.gain.setValueAtTime(0.15, now);
            gain.gain.exponentialRampToValueAtTime(0.01, now + 0.15);
            osc.start(now);
            osc.stop(now + 0.15);
            break;
        }
        case 'combo': {
            // 连击音效 - 根据连击数变高
            const baseFreq = 440 + Math.min(comboCount, 20) * 30;
            const osc = audioCtx.createOscillator();
            osc.type = 'square';
            const g = audioCtx.createGain();
            g.connect(audioCtx.destination);
            osc.connect(g);
            osc.frequency.setValueAtTime(baseFreq, now);
            osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.5, now + 0.08);
            g.gain.setValueAtTime(0.06, now);
            g.gain.exponentialRampToValueAtTime(0.01, now + 0.12);
            osc.start(now);
            osc.stop(now + 0.12);
            break;
        }
        case 'special': {
            [523, 659, 784, 1047].forEach((freq, i) => {
                const osc = audioCtx.createOscillator();
                osc.type = 'triangle';
                const g = audioCtx.createGain();
                g.connect(audioCtx.destination);
                osc.connect(g);
                const t = now + i * 0.06;
                osc.frequency.setValueAtTime(freq, t);
                g.gain.setValueAtTime(0.12, t);
                g.gain.exponentialRampToValueAtTime(0.01, t + 0.18);
                osc.start(t);
                osc.stop(t + 0.18);
            });
            break;
        }
        case 'die': {
            const osc = audioCtx.createOscillator();
            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(400, now);
            osc.frequency.exponentialRampToValueAtTime(80, now + 0.5);
            osc.connect(gain);
            gain.gain.setValueAtTime(0.1, now);
            gain.gain.exponentialRampToValueAtTime(0.01, now + 0.5);
            osc.start(now);
            osc.stop(now + 0.5);

            const osc2 = audioCtx.createOscillator();
            osc2.type = 'sine';
            osc2.frequency.setValueAtTime(60, now);
            const g2 = audioCtx.createGain();
            g2.connect(audioCtx.destination);
            osc2.connect(g2);
            g2.gain.setValueAtTime(0.2, now);
            g2.gain.exponentialRampToValueAtTime(0.01, now + 0.3);
            osc2.start(now);
            osc2.stop(now + 0.3);
            break;
        }
        case 'start': {
            [523, 659, 784].forEach((freq, i) => {
                const osc = audioCtx.createOscillator();
                osc.type = 'sine';
                const g = audioCtx.createGain();
                g.connect(audioCtx.destination);
                osc.connect(g);
                const t = now + i * 0.08;
                osc.frequency.setValueAtTime(freq, t);
                g.gain.setValueAtTime(0.1, t);
                g.gain.exponentialRampToValueAtTime(0.01, t + 0.12);
                osc.start(t);
                osc.stop(t + 0.12);
            });
            break;
        }
        case 'pause': {
            const osc = audioCtx.createOscillator();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(300, now);
            osc.frequency.exponentialRampToValueAtTime(200, now + 0.1);
            osc.connect(gain);
            gain.gain.setValueAtTime(0.08, now);
            gain.gain.exponentialRampToValueAtTime(0.01, now + 0.1);
            osc.start(now);
            osc.stop(now + 0.1);
            break;
        }
        case 'resume': {
            const osc = audioCtx.createOscillator();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(200, now);
            osc.frequency.exponentialRampToValueAtTime(400, now + 0.1);
            osc.connect(gain);
            gain.gain.setValueAtTime(0.08, now);
            gain.gain.exponentialRampToValueAtTime(0.01, now + 0.12);
            osc.start(now);
            osc.stop(now + 0.12);
            break;
        }
        case 'levelup': {
            [523, 659, 784, 1047, 784].forEach((freq, i) => {
                const osc = audioCtx.createOscillator();
                osc.type = 'sine';
                const g = audioCtx.createGain();
                g.connect(audioCtx.destination);
                osc.connect(g);
                const t = now + i * 0.07;
                osc.frequency.setValueAtTime(freq, t);
                g.gain.setValueAtTime(0.1, t);
                g.gain.exponentialRampToValueAtTime(0.01, t + 0.14);
                osc.start(t);
                osc.stop(t + 0.14);
            });
            break;
        }
        case 'turn': {
            const osc = audioCtx.createOscillator();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(440, now);
            osc.connect(gain);
            gain.gain.setValueAtTime(0.04, now);
            gain.gain.exponentialRampToValueAtTime(0.01, now + 0.05);
            osc.start(now);
            osc.stop(now + 0.05);
            break;
        }
        case 'obstacle': {
            const osc = audioCtx.createOscillator();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(200, now);
            osc.frequency.exponentialRampToValueAtTime(100, now + 0.2);
            osc.connect(gain);
            gain.gain.setValueAtTime(0.08, now);
            gain.gain.exponentialRampToValueAtTime(0.01, now + 0.2);
            osc.start(now);
            osc.stop(now + 0.2);
            break;
        }
    }
}

// ==================== 背景音乐 ====================
function startMusic() {
    if (!musicEnabled || musicPlaying) return;
    initAudio();
    musicPlaying = true;

    const now = audioCtx.currentTime;
    musicGain = audioCtx.createGain();
    musicGain.gain.setValueAtTime(0.025, now);
    musicGain.connect(audioCtx.destination);

    const bassNotes = [55, 55, 65.4, 55, 73.4, 65.4, 55, 55];
    const beatDuration = 0.5;

    function playBassLoop() {
        if (!musicPlaying || !musicEnabled) return;
        const t = audioCtx.currentTime;

        bassNotes.forEach((freq, i) => {
            const osc = audioCtx.createOscillator();
            osc.type = 'triangle';
            const g = audioCtx.createGain();
            g.connect(musicGain);
            osc.connect(g);
            const startTime = t + i * beatDuration;
            osc.frequency.setValueAtTime(freq, startTime);
            g.gain.setValueAtTime(0.5, startTime);
            g.gain.exponentialRampToValueAtTime(0.01, startTime + beatDuration * 0.8);
            osc.start(startTime);
            osc.stop(startTime + beatDuration);
            musicOscillators.push(osc);
        });

        const melody = [220, 261.6, 293.7, 261.6, 329.6, 293.7, 261.6, 220];
        melody.forEach((freq, i) => {
            const osc = audioCtx.createOscillator();
            osc.type = 'sine';
            const g = audioCtx.createGain();
            g.connect(musicGain);
            osc.connect(g);
            const startTime = t + i * beatDuration + beatDuration * 0.5;
            osc.frequency.setValueAtTime(freq, startTime);
            g.gain.setValueAtTime(0.3, startTime);
            g.gain.exponentialRampToValueAtTime(0.01, startTime + beatDuration * 0.6);
            osc.start(startTime);
            osc.stop(startTime + beatDuration);
            musicOscillators.push(osc);
        });

        setTimeout(playBassLoop, bassNotes.length * beatDuration * 1000);
    }

    playBassLoop();
}

function stopMusic() {
    musicPlaying = false;
    musicOscillators.forEach(osc => {
        try { osc.stop(); } catch(e) {}
    });
    musicOscillators = [];
}

// ==================== 背景粒子系统 ====================
const bgCanvas = document.getElementById('bgCanvas');
const bgCtx = bgCanvas.getContext('2d');
let bgParticles = [];

function resizeBgCanvas() {
    bgCanvas.width = window.innerWidth;
    bgCanvas.height = window.innerHeight;
}

function initBgParticles() {
    bgParticles = [];
    const count = 60;
    for (let i = 0; i < count; i++) {
        bgParticles.push({
            x: Math.random() * bgCanvas.width,
            y: Math.random() * bgCanvas.height,
            vx: (Math.random() - 0.5) * 0.3,
            vy: (Math.random() - 0.5) * 0.3,
            size: Math.random() * 2 + 0.5,
            alpha: Math.random() * 0.4 + 0.1,
            alphaDir: Math.random() > 0.5 ? 1 : -1,
            alphaSpeed: Math.random() * 0.003 + 0.001,
        });
    }
}

function drawBgParticles() {
    bgCtx.clearRect(0, 0, bgCanvas.width, bgCanvas.height);
    for (const p of bgParticles) {
        p.x += p.vx;
        p.y += p.vy;
        p.alpha += p.alphaDir * p.alphaSpeed;
        if (p.alpha > 0.5 || p.alpha < 0.05) p.alphaDir *= -1;
        if (p.x < 0) p.x = bgCanvas.width;
        if (p.x > bgCanvas.width) p.x = 0;
        if (p.y < 0) p.y = bgCanvas.height;
        if (p.y > bgCanvas.height) p.y = 0;

        bgCtx.fillStyle = `rgba(105, 240, 174, ${p.alpha})`;
        bgCtx.beginPath();
        bgCtx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        bgCtx.fill();
    }
    for (let i = 0; i < bgParticles.length; i++) {
        for (let j = i + 1; j < bgParticles.length; j++) {
            const dx = bgParticles[i].x - bgParticles[j].x;
            const dy = bgParticles[i].y - bgParticles[j].y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            if (dist < 120) {
                bgCtx.strokeStyle = `rgba(105, 240, 174, ${0.06 * (1 - dist / 120)})`;
                bgCtx.lineWidth = 0.5;
                bgCtx.beginPath();
                bgCtx.moveTo(bgParticles[i].x, bgParticles[i].y);
                bgCtx.lineTo(bgParticles[j].x, bgParticles[j].y);
                bgCtx.stroke();
            }
        }
    }
}

function animateBg() {
    drawBgParticles();
    requestAnimationFrame(animateBg);
}

resizeBgCanvas();
initBgParticles();
animateBg();
window.addEventListener('resize', () => {
    resizeBgCanvas();
    initBgParticles();
});

// ==================== 浮动文字 ====================
function addFloatingText(x, y, text, color = '#fff', size = 14) {
    floatingTexts.push({
        x, y, text, color, size,
        life: 1,
        vy: -2.5,
    });
}

function updateFloatingTexts() {
    for (let i = floatingTexts.length - 1; i >= 0; i--) {
        const t = floatingTexts[i];
        t.y += t.vy;
        t.life -= 0.025;
        if (t.life <= 0) floatingTexts.splice(i, 1);
    }
}

function drawFloatingTexts() {
    for (const t of floatingTexts) {
        ctx.globalAlpha = t.life;
        ctx.fillStyle = t.color;
        ctx.font = `bold ${t.size}px "PingFang SC", "Microsoft YaHei", sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText(t.text, t.x, t.y);
    }
    ctx.textAlign = 'start';
    ctx.globalAlpha = 1;
}

// ==================== 障碍物生成（迷宫模式） ====================
function generateObstacles() {
    obstacles = [];
    if (gameMode !== 'maze') return;

    // 生成5-8个障碍物，每个障碍物是2x2的方块
    const count = 5 + Math.floor(Math.random() * 4);
    const occupied = new Set();

    // 排除蛇初始位置周围的区域
    const startX = Math.floor(COLS / 2);
    const startY = Math.floor(ROWS / 2);
    for (let dx = -3; dx <= 3; dx++) {
        for (let dy = -3; dy <= 3; dy++) {
            occupied.add(`${startX + dx},${startY + dy}`);
        }
    }

    for (let i = 0; i < count; i++) {
        let tries = 0;
        while (tries < 50) {
            const ox = 2 + Math.floor(Math.random() * (COLS - 5));
            const oy = 2 + Math.floor(Math.random() * (ROWS - 5));
            // 2x2障碍
            const cells = [
                `${ox},${oy}`, `${ox+1},${oy}`,
                `${ox},${oy+1}`, `${ox+1},${oy+1}`,
            ];
            const blocked = cells.some(c => occupied.has(c));
            if (!blocked) {
                cells.forEach(c => occupied.add(c));
                obstacles.push({ x: ox, y: oy, w: 2, h: 2 });
                break;
            }
            tries++;
        }
    }
}

function isOnObstacle(x, y) {
    return obstacles.some(o =>
        x >= o.x && x < o.x + o.w && y >= o.y && y < o.y + o.h
    );
}

// ==================== 初始化 ====================
function init() {
    const saved = localStorage.getItem('snake_high_score');
    if (saved) {
        highScore = parseInt(saved, 10);
        highScoreEl.textContent = highScore;
    }
    resetGame();
    drawGame();
    overlay.classList.remove('hidden');
}

function resetGame() {
    const startX = Math.floor(COLS / 2);
    const startY = Math.floor(ROWS / 2);
    snake = [
        { x: startX, y: startY },
        { x: startX - 1, y: startY },
        { x: startX - 2, y: startY },
    ];
    direction = { x: 1, y: 0 };
    nextDirection = { x: 1, y: 0 };
    score = 0;
    specialFood = null;
    specialFoodTimer = 0;
    particles = [];
    floatingTexts = [];
    frameCount = 0;
    screenShake = 0;
    comboCount = 0;
    comboTimer = 0;
    level = 1;
    speedBoost = false;
    speedBoostDrain = 100;
    scoreEl.textContent = '0';
    lengthEl.textContent = '3';
    comboEl.textContent = 'x1';
    levelEl.textContent = 'Lv.1';
    isGameOver = false;
    isPaused = false;
    scoreEl.classList.remove('pulse');
    comboCard.classList.remove('active-combo');
    levelCard.classList.remove('active-combo');

    generateObstacles();
    spawnFood();
}

// ==================== 食物 ====================
function getRandomPosition() {
    const occupied = new Set();
    snake.forEach(s => occupied.add(`${s.x},${s.y}`));
    if (food) occupied.add(`${food.x},${food.y}`);
    if (specialFood) occupied.add(`${specialFood.x},${specialFood.y}`);
    obstacles.forEach(o => {
        for (let dx = 0; dx < o.w; dx++)
            for (let dy = 0; dy < o.h; dy++)
                occupied.add(`${o.x + dx},${o.y + dy}`);
    });

    const free = [];
    for (let x = 0; x < COLS; x++) {
        for (let y = 0; y < ROWS; y++) {
            if (!occupied.has(`${x},${y}`)) free.push({ x, y });
        }
    }
    if (free.length === 0) return { x: 0, y: 0 };
    return free[Math.floor(Math.random() * free.length)];
}

function spawnFood() {
    food = getRandomPosition();
}

function spawnSpecialFood() {
    if (specialFood) return;
    specialFood = getRandomPosition();
    specialFoodTimer = 70;
}

// ==================== 粒子效果 ====================
function createParticles(x, y, color, count = 8, spread = 3) {
    for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 / count) * i + Math.random() * 0.5;
        const speed = 1 + Math.random() * spread;
        particles.push({
            x: x * CELL_SIZE + CELL_SIZE / 2,
            y: y * CELL_SIZE + CELL_SIZE / 2,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            life: 1,
            decay: 0.02 + Math.random() * 0.04,
            color,
            size: 2 + Math.random() * 3,
        });
    }
}

function updateParticles() {
    for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vx *= 0.98;
        p.vy *= 0.98;
        p.life -= p.decay;
        if (p.life <= 0) particles.splice(i, 1);
    }
}

function drawParticles() {
    for (const p of particles) {
        ctx.globalAlpha = p.life;
        ctx.fillStyle = p.color;
        ctx.shadowColor = p.color;
        ctx.shadowBlur = 4;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
    }
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 1;
}

// ==================== 连击系统 ====================
function getComboMultiplier() {
    if (comboCount < 3) return 1;
    if (comboCount < 6) return 1.5;
    if (comboCount < 10) return 2;
    if (comboCount < 15) return 2.5;
    if (comboCount < 20) return 3;
    return 4;
}

function updateCombo(eaten) {
    if (eaten) {
        comboCount++;
        comboTimer = COMBO_TIMEOUT;
        if (comboCount >= 3) {
            comboCard.classList.add('active-combo');
            comboEl.textContent = `x${getComboMultiplier()} (${comboCount})`;
            playSound('combo');
        } else {
            comboEl.textContent = `x${comboCount}`;
        }
    } else {
        if (comboTimer > 0) {
            comboTimer--;
            if (comboTimer <= 0) {
                comboCount = 0;
                comboEl.textContent = 'x1';
                comboCard.classList.remove('active-combo');
            }
        }
    }
}

// ==================== 等级系统 ====================
function updateLevel() {
    const newLevel = Math.floor(score / 100) + 1;
    if (newLevel > level) {
        level = newLevel;
        levelEl.textContent = `Lv.${level}`;
        levelCard.classList.add('active-combo');
        playSound('levelup');
        addFloatingText(
            canvas.width / 2,
            canvas.height / 2 - 20,
            `⬆ 升级! Lv.${level}`,
            '#40c4ff',
            20
        );
        // 升级速度加快
        startGameLoop();
        setTimeout(() => levelCard.classList.remove('active-combo'), 800);
    }
}

function getCurrentSpeed() {
    const base = DIFFICULTY[difficulty].baseSpeed;
    // 等级加速：每级快3ms
    const levelBonus = (level - 1) * 3;
    // Shift 加速：速度变为原来的60%
    const boostMultiplier = speedBoost ? 0.55 : 1;
    return Math.max(30, (base - levelBonus) * boostMultiplier);
}

// ==================== 游戏逻辑 ====================
function update() {
    if (!isRunning || isPaused || isGameOver) return;

    frameCount++;
    direction = { ...nextDirection };

    // Shift 加速消耗
    if (speedBoost) {
        speedBoostDrain -= 1.5;
        if (speedBoostDrain <= 0) {
            speedBoost = false;
            speedBoostDrain = 0;
            startGameLoop();
        }
    } else if (speedBoostDrain < 100) {
        speedBoostDrain = Math.min(100, speedBoostDrain + 0.3);
    }

    const head = snake[0];
    const newHead = {
        x: head.x + direction.x,
        y: head.y + direction.y,
    };

    // 撞墙检测（穿墙模式除外）
    if (gameMode === 'wrap') {
        newHead.x = ((newHead.x % COLS) + COLS) % COLS;
        newHead.y = ((newHead.y % ROWS) + ROWS) % ROWS;
    } else {
        if (newHead.x < 0 || newHead.x >= COLS || newHead.y < 0 || newHead.y >= ROWS) {
            endGame();
            return;
        }
    }

    // 撞障碍物（迷宫模式）
    if (gameMode === 'maze' && isOnObstacle(newHead.x, newHead.y)) {
        playSound('obstacle');
        screenShake = 8;
        endGame();
        return;
    }

    const willEat = food && newHead.x === food.x && newHead.y === food.y;
    const willEatSpecial = specialFood && newHead.x === specialFood.x && newHead.y === specialFood.y;
    const checkLength = willEat || willEatSpecial ? snake.length : snake.length - 1;

    // 撞自己
    for (let i = 0; i < checkLength; i++) {
        if (snake[i].x === newHead.x && snake[i].y === newHead.y) {
            endGame();
            return;
        }
    }

    snake.unshift(newHead);

    if (willEat) {
        const comboMult = getComboMultiplier();
        const basePoints = 10;
        const earnedPoints = Math.floor(basePoints * comboMult);
        score += earnedPoints;
        scoreEl.textContent = score;
        lengthEl.textContent = snake.length;
        updateCombo(true);
        updateLevel();

        playSound('eat');
        createParticles(food.x, food.y, '#ff5252', 10, 3);

        const comboText = comboCount >= 3 ? ` x${comboMult}` : '';
        addFloatingText(
            food.x * CELL_SIZE + CELL_SIZE / 2,
            food.y * CELL_SIZE - 4,
            `+${earnedPoints}${comboText}`,
            comboCount >= 6 ? '#ffd740' : '#ff5252',
            comboCount >= 6 ? 16 : 14
        );

        scoreEl.classList.remove('pulse');
        void scoreEl.offsetWidth;
        scoreEl.classList.add('pulse');
        spawnFood();

        // 每50分生成特殊食物
        if (score % 50 === 0 && score >= 50 && !specialFood) {
            spawnSpecialFood();
        }
    } else if (willEatSpecial) {
        const comboMult = getComboMultiplier();
        const bonus = Math.floor(30 * comboMult);
        score += bonus;
        scoreEl.textContent = score;
        lengthEl.textContent = snake.length;
        updateCombo(true);
        updateLevel();

        playSound('special');
        createParticles(specialFood.x, specialFood.y, '#ffd740', 18, 4);
        addFloatingText(
            specialFood.x * CELL_SIZE + CELL_SIZE / 2,
            specialFood.y * CELL_SIZE - 4,
            `+${bonus}⭐`,
            '#ffd740',
            16
        );
        scoreEl.classList.remove('pulse');
        void scoreEl.offsetWidth;
        scoreEl.classList.add('pulse');
        specialFood = null;
        specialFoodTimer = 0;
    } else {
        snake.pop();
        updateCombo(false);
    }

    // 特殊食物倒计时
    if (specialFood) {
        specialFoodTimer--;
        if (specialFoodTimer <= 0) {
            createParticles(specialFood.x, specialFood.y, 'rgba(255,215,64,0.5)', 6, 2);
            specialFood = null;
            specialFoodTimer = 0;
        }
    }

    if (screenShake > 0) screenShake -= 0.5;
    updateParticles();
    updateFloatingTexts();
}

function endGame() {
    isGameOver = true;
    isRunning = false;
    clearInterval(gameLoop);
    gameLoop = null;
    screenShake = 12;
    playSound('die');
    stopMusic();
    speedBoost = false;

    if (snake.length > 0) {
        const head = snake[0];
        createParticles(head.x, head.y, '#ff5252', 30, 5);
    }

    if (score > highScore) {
        highScore = score;
        highScoreEl.textContent = highScore;
        localStorage.setItem('snake_high_score', highScore);
        overlayTitle.textContent = '🎉 新纪录！';
    } else {
        overlayTitle.textContent = '游戏结束';
    }
    overlayText.textContent = `得分：${score} | 长度：${snake.length} | 连击：${comboCount} | 等级：Lv.${level}`;
    btnStart.innerHTML = '<span>再 来 一 局</span>';
    overlay.classList.remove('hidden');

    let deathFrames = 0;
    function deathAnim() {
        if (deathFrames > 30) return;
        deathFrames++;
        if (screenShake > 0) screenShake -= 0.5;
        updateParticles();
        drawGame();
        requestAnimationFrame(deathAnim);
    }
    deathAnim();
}

// ==================== 渲染 ====================
function drawGame() {
    ctx.save();

    let shakeX = 0, shakeY = 0;
    if (screenShake > 0) {
        shakeX = (Math.random() - 0.5) * screenShake;
        shakeY = (Math.random() - 0.5) * screenShake;
        ctx.translate(shakeX, shakeY);
    }

    // 背景
    ctx.fillStyle = '#0d0d20';
    ctx.fillRect(-4, -4, canvas.width + 8, canvas.height + 8);

    // 网格
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.025)';
    ctx.lineWidth = 0.5;
    for (let x = 0; x <= COLS; x++) {
        ctx.beginPath();
        ctx.moveTo(x * CELL_SIZE, 0);
        ctx.lineTo(x * CELL_SIZE, canvas.height);
        ctx.stroke();
    }
    for (let y = 0; y <= ROWS; y++) {
        ctx.beginPath();
        ctx.moveTo(0, y * CELL_SIZE);
        ctx.lineTo(canvas.width, y * CELL_SIZE);
        ctx.stroke();
    }

    // 绘制障碍物（迷宫模式）
    if (gameMode === 'maze') {
        for (const o of obstacles) {
            ctx.fillStyle = '#2a1a3e';
            ctx.fillRect(o.x * CELL_SIZE, o.y * CELL_SIZE, o.w * CELL_SIZE, o.h * CELL_SIZE);
            ctx.strokeStyle = 'rgba(180, 100, 255, 0.4)';
            ctx.lineWidth = 1.5;
            ctx.strokeRect(o.x * CELL_SIZE + 1, o.y * CELL_SIZE + 1, o.w * CELL_SIZE - 2, o.h * CELL_SIZE - 2);
            // 危险条纹
            ctx.strokeStyle = 'rgba(255, 82, 82, 0.15)';
            ctx.lineWidth = 1;
            ctx.setLineDash([3, 3]);
            const cx = o.x * CELL_SIZE + o.w * CELL_SIZE / 2;
            const cy = o.y * CELL_SIZE + o.h * CELL_SIZE / 2;
            ctx.beginPath();
            ctx.moveTo(cx - 6, cy - 6);
            ctx.lineTo(cx + 6, cy + 6);
            ctx.moveTo(cx + 6, cy - 6);
            ctx.lineTo(cx - 6, cy + 6);
            ctx.stroke();
            ctx.setLineDash([]);
        }
    }

    // 穿墙模式边框提示
    if (gameMode === 'wrap') {
        ctx.strokeStyle = 'rgba(64, 196, 255, 0.15)';
        ctx.lineWidth = 3;
        ctx.setLineDash([8, 4]);
        ctx.strokeRect(2, 2, canvas.width - 4, canvas.height - 4);
        ctx.setLineDash([]);
    }

    // 绘制食物
    if (food) {
        const pulse = 1 + Math.sin(frameCount * 0.1) * 0.1;
        ctx.save();
        const cx = food.x * CELL_SIZE + CELL_SIZE / 2;
        const cy = food.y * CELL_SIZE + CELL_SIZE / 2;
        ctx.translate(cx, cy);
        ctx.scale(pulse, pulse);
        ctx.translate(-cx, -cy);
        drawFood(food.x, food.y, '#ff5252', '#d50000');
        ctx.restore();
    }

    // 绘制特殊食物
    if (specialFood) {
        const cx = specialFood.x * CELL_SIZE + CELL_SIZE / 2;
        const cy = specialFood.y * CELL_SIZE + CELL_SIZE / 2;
        const rotation = frameCount * 0.05;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(rotation);
        ctx.strokeStyle = 'rgba(255, 215, 64, 0.3)';
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 4]);
        ctx.lineDashOffset = -frameCount * 2;
        ctx.beginPath();
        ctx.arc(0, 0, CELL_SIZE / 2 + 4, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();

        const blinking = specialFoodTimer < 18 && specialFoodTimer % 3 < 2;
        if (!blinking) {
            const pulse = 1 + Math.sin(frameCount * 0.15) * 0.12;
            ctx.save();
            ctx.translate(cx, cy);
            ctx.scale(pulse, pulse);
            ctx.translate(-cx, -cy);
            drawFood(specialFood.x, specialFood.y, '#ffd740', '#ffab00');
            ctx.restore();
        }
    }

    // 绘制蛇
    drawSnake();

    // 粒子
    drawParticles();

    // 浮动文字
    drawFloatingTexts();

    // 加速能量条（在画布顶部）
    if (isRunning && !isGameOver) {
        const barWidth = 80;
        const barHeight = 4;
        const barX = canvas.width - barWidth - 8;
        const barY = 8;
        ctx.fillStyle = 'rgba(0,0,0,0.4)';
        ctx.fillRect(barX - 1, barY - 1, barWidth + 2, barHeight + 2);
        const barColor = speedBoost ? '#ffd740' : '#40c4ff';
        ctx.fillStyle = barColor;
        ctx.fillRect(barX, barY, barWidth * (speedBoostDrain / 100), barHeight);
        ctx.fillStyle = 'rgba(255,255,255,0.5)';
        ctx.font = '8px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'right';
        ctx.fillText(speedBoost ? '加速中' : 'Shift', canvas.width - 8, barY - 2);
        ctx.textAlign = 'start';
    }

    // 暂停蒙层
    if (isPaused && !isGameOver) {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 32px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('⏸ 已暂停', canvas.width / 2, canvas.height / 2 - 8);
        ctx.font = '14px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.fillStyle = '#888';
        ctx.fillText('按空格键继续', canvas.width / 2, canvas.height / 2 + 24);
        ctx.textAlign = 'start';
    }

    ctx.restore();
}

function drawSnake() {
    // 加速时蛇身发光更亮
    const glowBoost = speedBoost ? 1.8 : 1;

    for (let i = snake.length - 1; i >= 0; i--) {
        const seg = snake[i];
        const x = seg.x * CELL_SIZE;
        const y = seg.y * CELL_SIZE;
        const padding = i === 0 ? 1 : 1.5;

        if (i === 0) {
            ctx.shadowColor = speedBoost ? '#ffd740' : '#69f0ae';
            ctx.shadowBlur = (10 + Math.sin(frameCount * 0.2) * 3) * glowBoost;

            const gradient = ctx.createLinearGradient(x, y, x + CELL_SIZE, y + CELL_SIZE);
            if (speedBoost) {
                gradient.addColorStop(0, '#ffd740');
                gradient.addColorStop(0.5, '#ffab00');
                gradient.addColorStop(1, '#ff6d00');
            } else {
                gradient.addColorStop(0, '#69f0ae');
                gradient.addColorStop(0.5, '#00e676');
                gradient.addColorStop(1, '#00c853');
            }
            ctx.fillStyle = gradient;
            roundRect(x + padding, y + padding, CELL_SIZE - padding * 2, CELL_SIZE - padding * 2, 6);
            ctx.fill();
            ctx.shadowBlur = 0;

            ctx.fillStyle = 'rgba(255,255,255,0.12)';
            roundRect(x + 4, y + 4, CELL_SIZE - 8, CELL_SIZE / 2 - 3, 3);
            ctx.fill();

            drawEyes(x, y, direction);
        } else {
            const ratio = 1 - (i / Math.max(snake.length, 1)) * 0.55;
            let r, g, b;
            if (speedBoost) {
                r = Math.floor(255 * ratio);
                g = Math.floor(180 * ratio);
                b = Math.floor(40 * ratio);
            } else {
                r = Math.floor(40 * ratio);
                g = Math.floor(200 * ratio);
                b = Math.floor(90 * ratio);
            }

            ctx.shadowColor = `rgba(${r}, ${g}, ${b}, 0.5)`;
            ctx.shadowBlur = 4 * glowBoost;
            ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
            roundRect(x + padding, y + padding, CELL_SIZE - padding * 2, CELL_SIZE - padding * 2, 5);
            ctx.fill();
            ctx.shadowBlur = 0;

            ctx.fillStyle = `rgba(255,255,255,${0.08 * ratio})`;
            roundRect(x + 4, y + 4, CELL_SIZE - 8, CELL_SIZE - 8, 3);
            ctx.fill();

            if (i % 3 === 0) {
                ctx.fillStyle = `rgba(255,255,255,${0.04 * ratio})`;
                ctx.fillRect(x + 6, y + 6, CELL_SIZE - 12, 2);
            }
        }
    }
}

function drawFood(x, y, color1, color2) {
    const cx = x * CELL_SIZE + CELL_SIZE / 2;
    const cy = y * CELL_SIZE + CELL_SIZE / 2;
    const radius = CELL_SIZE / 2 - 2;

    ctx.shadowColor = color1;
    ctx.shadowBlur = 8;
    const glow = ctx.createRadialGradient(cx, cy, radius * 0.1, cx, cy, radius * 1.6);
    glow.addColorStop(0, color1);
    glow.addColorStop(1, 'transparent');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 1.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    const gradient = ctx.createRadialGradient(cx - 1.5, cy - 1.5, radius * 0.1, cx, cy, radius);
    gradient.addColorStop(0, color1);
    gradient.addColorStop(0.7, color2);
    gradient.addColorStop(1, '#00000022');
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.beginPath();
    ctx.arc(cx - 2.5, cy - 2.5, radius * 0.32, 0, Math.PI * 2);
    ctx.fill();
}

function drawEyes(x, y, dir) {
    const cx = x + CELL_SIZE / 2;
    const cy = y + CELL_SIZE / 2;
    let e1x, e1y, e2x, e2y;
    const offset = 3.5;

    if (dir.x === 1)       { e1x = cx + offset; e1y = cy - offset; e2x = cx + offset; e2y = cy + offset; }
    else if (dir.x === -1)  { e1x = cx - offset; e1y = cy - offset; e2x = cx - offset; e2y = cy + offset; }
    else if (dir.y === -1)  { e1x = cx - offset; e1y = cy - offset; e2x = cx + offset; e2y = cy - offset; }
    else                    { e1x = cx - offset; e1y = cy + offset; e2x = cx + offset; e2y = cy + offset; }

    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(e1x, e1y, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(e2x, e2y, 3, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#111';
    ctx.beginPath();
    ctx.arc(e1x + dir.x * 0.8, e1y + dir.y * 0.8, 1.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(e2x + dir.x * 0.8, e2y + dir.y * 0.8, 1.6, 0, Math.PI * 2);
    ctx.fill();
}

function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.arcTo(x + w, y, x + w, y + r, r);
    ctx.lineTo(x + w, y + h - r);
    ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
    ctx.lineTo(x + r, y + h);
    ctx.arcTo(x, y + h, x, y + h - r, r);
    ctx.lineTo(x, y + r);
    ctx.arcTo(x, y, x + r, y, r);
    ctx.closePath();
}

// ==================== 游戏循环 ====================
function startGameLoop() {
    if (gameLoop) clearInterval(gameLoop);
    const speed = getCurrentSpeed();
    gameLoop = setInterval(() => {
        update();
        drawGame();
    }, speed);
}

function startGame() {
    resetGame();
    isRunning = true;
    isGameOver = false;
    isPaused = false;
    overlay.classList.add('hidden');
    playSound('start');
    if (musicEnabled) startMusic();
    startGameLoop();
    drawGame();
}

function togglePause() {
    if (!isRunning || isGameOver) return;
    if (isPaused) {
        isPaused = false;
        overlay.classList.add('hidden');
        playSound('resume');
        if (musicEnabled) startMusic();
        startGameLoop();
    } else {
        isPaused = true;
        clearInterval(gameLoop);
        gameLoop = null;
        playSound('pause');
        stopMusic();
        overlayTitle.textContent = '⏸ 已暂停';
        overlayText.textContent = '按 空格键 继续';
        btnStart.innerHTML = '<span>继 续 游 戏</span>';
        overlay.classList.remove('hidden');
    }
    drawGame();
}

// ==================== 事件监听 ====================
const keysPressed = {};
document.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) {
        e.preventDefault();
    }

    keysPressed[e.key] = true;

    let turned = false;
    switch (e.key) {
        case 'ArrowUp': case 'w': case 'W':
            if (direction.y !== 1) { nextDirection = { x: 0, y: -1 }; turned = true; }
            break;
        case 'ArrowDown': case 's': case 'S':
            if (direction.y !== -1) { nextDirection = { x: 0, y: 1 }; turned = true; }
            break;
        case 'ArrowLeft': case 'a': case 'A':
            if (direction.x !== 1) { nextDirection = { x: -1, y: 0 }; turned = true; }
            break;
        case 'ArrowRight': case 'd': case 'D':
            if (direction.x !== -1) { nextDirection = { x: 1, y: 0 }; turned = true; }
            break;
        case ' ':
            if (isGameOver) startGame();
            else togglePause();
            break;
        case 'r': case 'R':
            stopMusic();
            startGame();
            break;
    }

    if (turned && isRunning && !isPaused && !isGameOver) {
        playSound('turn');
    }

    // Shift 加速
    if (e.key === 'Shift' && isRunning && !isPaused && !isGameOver) {
        if (speedBoostDrain > 5) {
            speedBoost = true;
            startGameLoop();
        }
    }
});

document.addEventListener('keyup', (e) => {
    keysPressed[e.key] = false;
    if (e.key === 'Shift') {
        speedBoost = false;
        startGameLoop();
    }
});

btnStart.addEventListener('click', () => {
    initAudio();
    startGame();
});

// 模式按钮
document.querySelectorAll('.mode-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        document.querySelectorAll('.mode-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        gameMode = btn.dataset.mode;
        stopMusic();
        startGame();
    });
});

// 难度按钮
document.querySelectorAll('.diff-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        document.querySelectorAll('.diff-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        difficulty = btn.dataset.difficulty;
        if (isRunning && !isPaused && !isGameOver) {
            startGameLoop();
        }
    });
});

// 音效开关
soundToggle.addEventListener('click', () => {
    soundEnabled = !soundEnabled;
    if (soundEnabled) {
        soundToggle.classList.remove('muted');
        soundToggle.classList.add('active');
        soundToggle.querySelector('.sound-icon').textContent = '🔊';
        soundToggle.querySelector('.sound-text').textContent = '音效';
    } else {
        soundToggle.classList.add('muted');
        soundToggle.classList.remove('active');
        soundToggle.querySelector('.sound-icon').textContent = '🔇';
        soundToggle.querySelector('.sound-text').textContent = '静音';
    }
});

// 音乐开关
musicToggle.addEventListener('click', () => {
    musicEnabled = !musicEnabled;
    if (musicEnabled) {
        musicToggle.classList.remove('muted');
        musicToggle.classList.add('active');
        musicToggle.querySelector('.sound-icon').textContent = '🎵';
        musicToggle.querySelector('.sound-text').textContent = '音乐';
        if (isRunning && !isPaused && !isGameOver) startMusic();
    } else {
        musicToggle.classList.add('muted');
        musicToggle.classList.remove('active');
        musicToggle.querySelector('.sound-icon').textContent = '🔇';
        musicToggle.querySelector('.sound-text').textContent = '静音';
        stopMusic();
    }
});

// 触摸支持
let touchStartX = 0, touchStartY = 0;
canvas.addEventListener('touchstart', (e) => {
    e.preventDefault();
    touchStartX = e.touches[0].clientX;
    touchStartY = e.touches[0].clientY;
    // 双指触摸 = 加速
    if (e.touches.length >= 2 && isRunning && !isPaused && !isGameOver) {
        if (speedBoostDrain > 5) {
            speedBoost = true;
            startGameLoop();
        }
    }
});
canvas.addEventListener('touchmove', (e) => e.preventDefault());
canvas.addEventListener('touchend', (e) => {
    e.preventDefault();
    speedBoost = false;
    startGameLoop();
    if (!isRunning || isGameOver || isPaused) return;

    const dx = e.changedTouches[0].clientX - touchStartX;
    const dy = e.changedTouches[0].clientY - touchStartY;
    const threshold = 20;

    if (Math.abs(dx) > Math.abs(dy)) {
        if (dx > threshold && direction.x !== -1) nextDirection = { x: 1, y: 0 };
        else if (dx < -threshold && direction.x !== 1) nextDirection = { x: -1, y: 0 };
    } else {
        if (dy > threshold && direction.y !== -1) nextDirection = { x: 0, y: 1 };
        else if (dy < -threshold && direction.y !== 1) nextDirection = { x: 0, y: -1 };
    }
});

// ==================== 启动 ====================
init();
