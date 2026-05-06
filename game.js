const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

// UI要素の取得
const screens = {
    title: document.getElementById('title-screen'),
    hud: document.getElementById('hud-screen'),
    clear: document.getElementById('clear-screen'),
    gameover: document.getElementById('gameover-screen'),
    allclear: document.getElementById('allclear-screen')
};

const UI = {
    stage: document.getElementById('stage-display'),
    score: document.getElementById('score-display'),
    hpBar: document.getElementById('hp-bar'),
    bossWarning: document.getElementById('boss-warning'),
    bossHpContainer: document.getElementById('boss-hp-container'),
    bossHpBar: document.getElementById('boss-hp-bar'),
    finalStage: document.getElementById('final-stage'),
    finalScore: document.getElementById('final-score'),
    perfectScore: document.getElementById('perfect-score')
};

// ゲーム状態
let gameState = 'TITLE'; 
let lastTime = 0;
let animationId;
let bgScrollY = 0;

// ゲーム設定
const config = {
    scrollSpeed: 200, // 背景がスクロールする速度
    maxStage: 100
};

// プレイヤー画像の読み込み
let playerImg = new Image();
let playerImageReady = false;

playerImg.onload = () => {
    // ローカルファイル(file://)で実行した際のセキュリティエラー(CORS)を防ぐため、
    // 複雑な透過処理をスキップして直接画像を有効にします。
    playerImageReady = true;
};

playerImg.onerror = () => {
    alert("画像の読み込みに失敗しました！\nファイル名が「player.png」になっているか確認してください。（※拡張子が .pmg 等になっている場合は .png に直してください）");
};

// 拡張子間違い対策として、とりあえず player.png を読み込む
playerImg.src = 'player.png';

// 画面サイズ調整
function resize() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
}
window.addEventListener('resize', resize);
resize();

// キー入力管理
const keys = { w: false, a: false, s: false, d: false };
window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if(keys.hasOwnProperty(k)) keys[k] = true;
});
window.addEventListener('keyup', (e) => {
    const k = e.key.toLowerCase();
    if(keys.hasOwnProperty(k)) keys[k] = false;
});

// ユーティリティ
function drawNeonRect(ctx, x, y, width, height, color) {
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.shadowBlur = 10;
    ctx.shadowColor = color;
    ctx.strokeRect(x, y, width, height);
    ctx.shadowBlur = 0;
}

// クラス定義
class Player {
    constructor() {
        this.reset();
    }
    
    reset() {
        this.width = 80;
        this.height = 80;
        this.x = canvas.width / 2;
        this.y = canvas.height - 150;
        this.speed = 400;
        this.hp = 100;
        this.maxHp = 100;
        this.fireTimer = 0;
        this.fireRate = 0.15;
    }

    update(dt) {
        // 移動処理
        const moveAmount = this.speed * dt;
        if (keys.w) this.y -= moveAmount;
        if (keys.s) this.y += moveAmount;
        if (keys.a) this.x -= moveAmount;
        if (keys.d) this.x += moveAmount;

        // 移動範囲制限 (画面内)
        this.x = Math.max(this.width/2, Math.min(canvas.width - this.width/2, this.x));
        this.y = Math.max(this.height/2, Math.min(canvas.height - this.height/2, this.y));

        // 自動射撃
        this.fireTimer -= dt;
        if (this.fireTimer <= 0) {
            this.fire();
            this.fireTimer = this.fireRate;
        }
        
        UI.hpBar.style.width = `${Math.max(0, (this.hp / this.maxHp) * 100)}%`;
        if(this.hp <= 0) changeState('GAMEOVER');
    }

    fire() {
        // 上方向へ発射
        projectiles.push(new Projectile(this.x, this.y - this.height/2, 0, -1000, true));
    }

    draw(ctx) {
        if (playerImageReady) {
            // 画像を描画
            ctx.drawImage(playerImg, this.x - this.width/2, this.y - this.height/2, this.width, this.height);
        } else {
            // 画像がない場合の代替描画
            ctx.fillStyle = '#0ff';
            ctx.beginPath();
            ctx.moveTo(this.x, this.y - this.height/2);
            ctx.lineTo(this.x - this.width/2, this.y + this.height/2);
            ctx.lineTo(this.x + this.width/2, this.y + this.height/2);
            ctx.fill();
        }
    }
}

class Enemy {
    constructor(stage) {
        this.width = 50;
        this.height = 50;
        this.x = Math.random() * (canvas.width - this.width) + this.width/2;
        this.y = -this.height; // 画面上部から
        this.hp = 10 + stage * 2;
        this.speedY = 150 + Math.random() * 100 + (stage * 5); // 下方向のスピード
        this.color = '#f0f';
        this.fireTimer = Math.random() * 2;
        this.fireRate = Math.max(0.5, 3 - stage * 0.05);
        this.markedForDeletion = false;
    }

    update(dt) {
        this.y += this.speedY * dt;

        if (this.y > canvas.height + this.height) {
            this.markedForDeletion = true;
            game.player.hp -= 5;
        }

        this.fireTimer -= dt;
        if (this.fireTimer <= 0) {
            this.fire();
            this.fireTimer = this.fireRate;
        }
    }

    fire() {
        projectiles.push(new Projectile(this.x, this.y + this.height/2, 0, 400 + this.speedY, false));
    }

    draw(ctx) {
        drawNeonRect(ctx, this.x - this.width/2, this.y - this.height/2, this.width, this.height, this.color);
    }
}

class Boss {
    constructor(stage) {
        this.width = 200;
        this.height = 100;
        this.x = canvas.width / 2;
        this.y = -this.height;
        this.targetY = 150; // 出現後に止まるY座標
        this.maxHp = 500 + stage * 100;
        this.hp = this.maxHp;
        this.color = '#f00';
        this.time = 0;
        this.markedForDeletion = false;
        this.fireTimer = 1;
        this.fireRate = Math.max(0.2, 1.0 - stage * 0.01);
    }

    update(dt) {
        this.time += dt;
        
        // 登場アニメーションと左右移動
        if (this.y < this.targetY) {
            this.y += 100 * dt;
        } else {
            this.x = canvas.width / 2 + Math.sin(this.time * 2) * (canvas.width / 2 - this.width / 2 - 20);
        }

        this.fireTimer -= dt;
        if (this.fireTimer <= 0) {
            this.fire();
            this.fireTimer = this.fireRate;
        }

        UI.bossHpBar.style.width = `${Math.max(0, (this.hp / this.maxHp) * 100)}%`;

        if (this.hp <= 0) {
            this.markedForDeletion = true;
            game.score += 5000;
            createExplosion(this.x, this.y, 50, this.color);
            setTimeout(() => changeState('CLEAR'), 1000);
        }
    }

    fire() {
        for(let i = -2; i <= 2; i++) {
            projectiles.push(new Projectile(this.x + i * 40, this.y + this.height/2, i * 150, 400, false));
        }
    }

    draw(ctx) {
        ctx.beginPath();
        ctx.moveTo(this.x - this.width/2, this.y - this.height/2);
        ctx.lineTo(this.x + this.width/2, this.y - this.height/2);
        ctx.lineTo(this.x + this.width/4, this.y + this.height/2);
        ctx.lineTo(this.x - this.width/4, this.y + this.height/2);
        ctx.closePath();

        ctx.strokeStyle = this.color;
        ctx.lineWidth = 3;
        ctx.shadowBlur = 20;
        ctx.shadowColor = this.color;
        ctx.stroke();
        
        ctx.fillStyle = 'rgba(255, 0, 0, 0.2)';
        ctx.fill();
        ctx.shadowBlur = 0;
    }
}

class Projectile {
    constructor(x, y, vx, vy, isPlayer) {
        this.x = x;
        this.y = y;
        this.vx = vx;
        this.vy = vy; // 上方向ならマイナス、下方向ならプラス
        this.isPlayer = isPlayer;
        this.markedForDeletion = false;
        this.radius = isPlayer ? 6 : 10;
        this.color = isPlayer ? '#0f0' : '#fa0';
    }

    update(dt) {
        this.x += this.vx * dt;
        this.y += this.vy * dt;

        if (this.y < -50 || this.y > canvas.height + 50 || this.x < -50 || this.x > canvas.width + 50) {
            this.markedForDeletion = true;
        }
    }

    draw(ctx) {
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
        ctx.fillStyle = this.color;
        ctx.shadowBlur = 10;
        ctx.shadowColor = this.color;
        ctx.fill();
        ctx.shadowBlur = 0;
    }
}

class Particle {
    constructor(x, y, color) {
        this.x = x;
        this.y = y;
        this.vx = (Math.random() - 0.5) * 400;
        this.vy = (Math.random() - 0.5) * 400;
        this.life = 1.0;
        this.color = color;
    }

    update(dt) {
        this.x += this.vx * dt;
        this.y += this.vy * dt;
        this.life -= dt * 2;
    }

    draw(ctx) {
        if (this.life <= 0) return;
        ctx.globalAlpha = this.life;
        ctx.fillStyle = this.color;
        ctx.fillRect(this.x, this.y, 4, 4);
        ctx.globalAlpha = 1.0;
    }
}

// 星(背景)クラス
class Star {
    constructor() {
        this.x = Math.random() * canvas.width;
        this.y = Math.random() * canvas.height;
        this.size = Math.random() * 2 + 1;
        this.speedMultiplier = Math.random() * 0.5 + 0.5;
    }
    update(dt) {
        this.y += config.scrollSpeed * this.speedMultiplier * dt;
        if(this.y > canvas.height) {
            this.y = 0;
            this.x = Math.random() * canvas.width;
        }
    }
    draw(ctx) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
        ctx.fillRect(this.x, this.y, this.size, this.size);
    }
}

// ゲームインスタンス変数
const game = {
    player: new Player(),
    stage: 1,
    score: 0,
    enemiesKilledInStage: 0,
    enemySpawnTimer: 0
};

let enemies = [];
let projectiles = [];
let particles = [];
let stars = [];
let currentBoss = null;

function initStars() {
    stars = [];
    for(let i = 0; i < 150; i++) stars.push(new Star());
}

function createExplosion(x, y, count, color) {
    for(let i=0; i<count; i++){
        particles.push(new Particle(x, y, color));
    }
}

// 当たり判定 (2D距離判定)
function checkCollisions() {
    // 自機弾 vs 敵・ボス
    for (let p of projectiles) {
        if (!p.isPlayer || p.markedForDeletion) continue;

        // ボス判定
        if (currentBoss && !currentBoss.markedForDeletion) {
            const dx = Math.abs(p.x - currentBoss.x);
            const dy = Math.abs(p.y - currentBoss.y);
            
            if (dx < currentBoss.width/2 && dy < currentBoss.height/2) {
                p.markedForDeletion = true;
                currentBoss.hp -= 10;
                createExplosion(p.x, p.y, 3, currentBoss.color);
                game.score += 50;
            }
        }

        // 通常敵判定
        for (let e of enemies) {
            if (e.markedForDeletion) continue;
            const dx = Math.abs(p.x - e.x);
            const dy = Math.abs(p.y - e.y);

            if (dx < e.width/2 + p.radius && dy < e.height/2 + p.radius) {
                p.markedForDeletion = true;
                e.hp -= 10;
                if (e.hp <= 0) {
                    e.markedForDeletion = true;
                    game.score += 100;
                    game.enemiesKilledInStage++;
                    createExplosion(e.x, e.y, 10, e.color);
                } else {
                    createExplosion(p.x, p.y, 2, e.color);
                }
            }
        }
    }

    // 敵弾・敵 vs 自機
    const px = game.player.x;
    const py = game.player.y;

    for (let p of projectiles) {
        if (p.isPlayer || p.markedForDeletion) continue;
        const dx = Math.abs(p.x - px);
        const dy = Math.abs(p.y - py);

        // 自機の当たり判定は少し小さめにする（弾幕回避用）
        if (dx < game.player.width/4 && dy < game.player.height/4) {
            p.markedForDeletion = true;
            game.player.hp -= 10;
            createExplosion(px, py, 5, '#f00');
        }
    }
    
    // 敵本体との衝突
    for (let e of enemies) {
        if (e.markedForDeletion) continue;
        const dx = Math.abs(e.x - px);
        const dy = Math.abs(e.y - py);

        if (dx < game.player.width/2.5 && dy < game.player.height/2.5) {
            e.markedForDeletion = true;
            game.player.hp -= 20;
            createExplosion(px, py, 15, '#f00');
        }
    }
}

// 状態変更
function changeState(newState) {
    gameState = newState;
    
    Object.values(screens).forEach(s => s.classList.remove('active'));
    
    if (newState === 'TITLE') {
        screens.title.classList.add('active');
        initStars();
    } else if (newState === 'PLAYING') {
        screens.hud.classList.add('active');
        UI.bossHpContainer.classList.add('hidden');
        UI.bossWarning.classList.add('hidden');
    } else if (newState === 'BOSS') {
        screens.hud.classList.add('active');
        UI.bossWarning.classList.remove('hidden');
        setTimeout(() => UI.bossWarning.classList.add('hidden'), 3000);
        UI.bossHpContainer.classList.remove('hidden');
    } else if (newState === 'CLEAR') {
        if (game.stage >= config.maxStage) {
            changeState('ALLCLEAR');
            return;
        }
        screens.clear.classList.add('active');
        screens.hud.classList.add('active');
        setTimeout(() => {
            game.stage++;
            game.player.hp = Math.min(game.player.maxHp, game.player.hp + 30);
            startStage();
        }, 3000);
    } else if (newState === 'GAMEOVER') {
        screens.gameover.classList.add('active');
        UI.finalStage.innerText = game.stage;
        UI.finalScore.innerText = game.score;
    } else if (newState === 'ALLCLEAR') {
        screens.allclear.classList.add('active');
        UI.perfectScore.innerText = game.score;
    }
}

// ステージ開始
function startStage() {
    enemies = [];
    projectiles = [];
    particles = [];
    currentBoss = null;
    game.enemiesKilledInStage = 0;
    
    UI.stage.innerText = game.stage;
    changeState('PLAYING');
}

// ゲームループの更新
function update(dt) {
    stars.forEach(s => s.update(dt));
    particles.forEach(p => p.update(dt));
    particles = particles.filter(p => p.life > 0);
    
    bgScrollY += config.scrollSpeed * dt;
    if (bgScrollY > 100) bgScrollY = 0;

    if (gameState === 'PLAYING' || gameState === 'BOSS') {
        game.player.update(dt);
        projectiles.forEach(p => p.update(dt));
        
        UI.score.innerText = game.score;

        if (gameState === 'PLAYING') {
            game.enemySpawnTimer -= dt;
            if (game.enemySpawnTimer <= 0) {
                enemies.push(new Enemy(game.stage));
                game.enemySpawnTimer = Math.max(0.3, 1.5 - game.stage * 0.01);
            }

            enemies.forEach(e => e.update(dt));

            const requiredKills = 10 + game.stage * 2;
            if (game.enemiesKilledInStage >= requiredKills && enemies.length === 0) {
                changeState('BOSS');
                currentBoss = new Boss(game.stage);
            }
        } else if (gameState === 'BOSS') {
            if (currentBoss) currentBoss.update(dt);
        }

        checkCollisions();

        enemies = enemies.filter(e => !e.markedForDeletion);
        projectiles = projectiles.filter(p => !p.markedForDeletion);
    }
}

// 描画処理
function draw() {
    // 背景クリア
    ctx.fillStyle = 'rgba(0, 0, 10, 1.0)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // グリッド線描画 (縦スクロール)
    ctx.strokeStyle = 'rgba(0, 255, 255, 0.05)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    // 縦線
    for (let x = 0; x < canvas.width; x += 100) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, canvas.height);
    }
    // 横線（スクロールする）
    for (let y = bgScrollY; y < canvas.height; y += 100) {
        ctx.moveTo(0, y);
        ctx.lineTo(canvas.width, y);
    }
    ctx.stroke();

    stars.forEach(s => s.draw(ctx));

    if (gameState === 'TITLE') return;

    if (gameState === 'PLAYING' || gameState === 'BOSS') {
        enemies.forEach(e => e.draw(ctx));
        if (currentBoss) currentBoss.draw(ctx);
        projectiles.forEach(p => p.draw(ctx));
        particles.forEach(p => p.draw(ctx));
        game.player.draw(ctx); // 自機は一番上に描画
    }
}

// メインループ
function loop(timestamp) {
    const dt = Math.min((timestamp - lastTime) / 1000, 0.1);
    lastTime = timestamp;

    update(dt);
    draw();

    animationId = requestAnimationFrame(loop);
}

// イベントリスナー
document.getElementById('start-btn').addEventListener('click', () => {
    game.player.reset();
    game.stage = 1;
    game.score = 0;
    startStage();
});

document.getElementById('restart-btn').addEventListener('click', () => {
    game.player.reset();
    game.stage = 1;
    game.score = 0;
    startStage();
});

document.getElementById('home-btn').addEventListener('click', () => {
    changeState('TITLE');
});

// 初期化
changeState('TITLE');
lastTime = performance.now();
requestAnimationFrame(loop);
