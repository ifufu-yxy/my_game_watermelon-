// 游戏配置
const CONFIG = {
    canvasWidth: 540,
    canvasHeight: 800,
    gravity: 0.3,
    maxVelocity: 6,
    friction: 0.98,
    restitution: 0.5,
    warningLine: 100,
    minFruitType: 0,
    maxFruitType: 3,
};

// 水果类型和配置
const FRUITS = [
    { name: '葡萄', emoji: '🍇', size: 40, color: '#9c27b0', score: 1 },
    { name: '樱桃', emoji: '🍒', size: 50, color: '#f44336', score: 2 },
    { name: '橘子', emoji: '🍊', size: 60, color: '#ff9800', score: 3 },
    { name: '柠檬', emoji: '🍋', size: 70, color: '#ffeb3b', score: 4 },
    { name: '猕猴桃', emoji: '🥝', size: 80, color: '#8bc34a', score: 5 },
    { name: '番茄', emoji: '🍅', size: 90, color: '#f44336', score: 6 },
    { name: '桃子', emoji: '🍑', size: 100, color: '#ff9800', score: 7 },
    { name: '菠萝', emoji: '🍍', size: 110, color: '#ffc107', score: 8 },
    { name: '椰子', emoji: '🥥', size: 120, color: '#795548', score: 9 },
    { name: '半个西瓜', emoji: '🍉', size: 130, color: '#4caf50', score: 10 },
    { name: '大西瓜', emoji: '🍉', size: 150, color: '#2e7d32', score: 100 },
];

// 游戏状态
let gameState = {
    isPlaying: false,
    isPaused: false,
    score: 0,
    highScore: parseInt(localStorage.getItem('highScore') || '0'),
    fruits: [],
    currentFruit: null,
    nextFruitType: 0,
    animationId: null,
    mouseX: CONFIG.canvasWidth / 2, // 初始化mouseX，防止为0
    mergingFruits: [],
    clickEffects: [], // 点击特效数组
    collisionEffects: [], // 碰撞特效数组
    comboCount: 0, // 当前回合的combo次数
    comboEffects: [], // combo特效数组
    screenShake: { intensity: 0, duration: 0, startTime: 0 }, // 屏幕震动
    particleRain: [], // 粒子雨
    specialEffects: [], // 特殊光效（如光环）
};

// Canvas和上下文
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const nextCanvas = document.getElementById('nextCanvas');
const nextCtx = nextCanvas.getContext('2d');

// 设置canvas尺寸
canvas.width = CONFIG.canvasWidth;
canvas.height = CONFIG.canvasHeight;
nextCanvas.width = 60;
nextCanvas.height = 60;

// 水果类
class Fruit {
    constructor(type, x, y) {
        this.type = type;
        this.x = x;
        this.y = y;
        this.vx = 0;
        this.vy = 0;
        this.size = FRUITS[type].size;
        this.radius = this.size / 2;
        this.isStatic = false;
        this.color = FRUITS[type].color;
        this.emoji = FRUITS[type].emoji;
        this.isDropping = false;
    }

    draw() {
        ctx.save();
        ctx.translate(this.x, this.y);
        
        const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, this.radius);
        gradient.addColorStop(0, this.color);
        gradient.addColorStop(1, this.darkenColor(this.color, 20));
        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.arc(0, 0, this.radius, 0, Math.PI * 2);
        ctx.fill();
        
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
        ctx.lineWidth = 2;
        ctx.stroke();
        
        ctx.font = `${this.size * 0.6}px Arial`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(this.emoji, 0, 0);
        
        ctx.restore();
    }

    darkenColor(color, percent) {
        const num = parseInt(color.replace("#", ""), 16);
        const r = Math.max(0, (num >> 16) - percent);
        const g = Math.max(0, ((num >> 8) & 0x00FF) - percent);
        const b = Math.max(0, (num & 0x0000FF) - percent);
        return "#" + (0x1000000 + (r << 16) + (g << 8) + b).toString(16).slice(1);
    }

    update() {
        // 即使是静态水果，也应该继续响应碰撞
        // 但静态水果不需要更新速度和位置，因为它们的运动由碰撞解析决定
        // 所以这里保留isStatic检查，但在resolveCollision方法中确保静态水果可以被推动
        if (this.isStatic) return;
        
        // 确保非静态的水果都标记为正在掉落，以保持重力
        if (!this.isDropping) {
            this.isDropping = true;
        }

        this.vy += CONFIG.gravity;
        if (this.vy > CONFIG.maxVelocity) {
            this.vy = CONFIG.maxVelocity;
        }

        this.x += this.vx;
        this.y += this.vy;

        if (this.x - this.radius < 0) {
            this.x = this.radius;
            this.vx *= -CONFIG.restitution;
        }
        if (this.x + this.radius > CONFIG.canvasWidth) {
            this.x = CONFIG.canvasWidth - this.radius;
            this.vx *= -CONFIG.restitution;
        }
        
        if (this.y - this.radius < 0) {
            this.y = this.radius;
            this.vy *= -CONFIG.restitution;
        }

        if (this.y + this.radius > CONFIG.canvasHeight) {
            this.y = CONFIG.canvasHeight - this.radius;
            this.vy *= -CONFIG.restitution;
            // 减少地面摩擦力，从CONFIG.friction改为0.995，让水果更容易被推动
            this.vx *= 0.995;
            
            if (Math.abs(this.vy) < 0.5) {
                this.vy = 0;
            }
            // 增加水平速度阈值，从0.1改为0.3，让水果在速度较低时仍然保持非静态
            if (Math.abs(this.vx) < 0.3) {
                this.vx = 0;
                // 只有当水果真正静止时才设为静态
                // 但即使设为静态，仍然可以被其他水果推动
                // 因为碰撞检测和解析在resolveCollision方法中处理
                this.isStatic = true;
                this.isDropping = false;
            }
        }

        this.x = Math.max(this.radius, Math.min(this.x, CONFIG.canvasWidth - this.radius));
        this.y = Math.max(this.radius, Math.min(this.y, CONFIG.canvasHeight - this.radius));
        this.vx *= CONFIG.friction;
    }

    checkCollision(other) {
        const dx = this.x - other.x;
        const dy = this.y - other.y;
        const distance = Math.sqrt(dx * dx + dy * dy);
        const minDistance = this.radius + other.radius;
        return distance <= minDistance + 2;
    }

    resolveCollision(other) {
        const dx = other.x - this.x;
        const dy = other.y - this.y;
        const distance = Math.sqrt(dx * dx + dy * dy);
        const minDistance = this.radius + other.radius;

        if (distance < minDistance && distance > 0) {
            const overlap = minDistance - distance;
            const separationX = (dx / distance) * overlap * 1.1;
            const separationY = (dy / distance) * overlap * 1.1;

            if (this.isStatic && other.isStatic) {
                // 两个静态水果碰撞时，都给予一定速度，使其能够被推动
                this.x -= separationX * 0.5;
                this.y -= separationY * 0.5;
                other.x += separationX * 0.5;
                other.y += separationY * 0.5;
                
                // 给两个静态水果一个小速度，使其能够继续移动
                const collisionSpeed = 0.5; // 基础碰撞速度
                this.vx = -separationX * 0.05 * collisionSpeed;
                this.vy = -separationY * 0.05 * collisionSpeed;
                other.vx = separationX * 0.05 * collisionSpeed;
                other.vy = separationY * 0.05 * collisionSpeed;
                
                // 重置为非静态状态
                this.isStatic = false;
                this.isDropping = true;
                other.isStatic = false;
                other.isDropping = true;
            } else if (this.isStatic) {
                other.x += separationX;
                other.y += separationY;
                
                // 给静态水果一个速度，使其能够被推动
                const collisionSpeed = Math.sqrt(other.vx * other.vx + other.vy * other.vy) || 0.5;
                this.vx = -separationX * 0.1 * collisionSpeed;
                this.vy = -separationY * 0.1 * collisionSpeed;
                
                // 重置为非静态状态
                this.isStatic = false;
                this.isDropping = true;
            } else if (other.isStatic) {
                this.x -= separationX;
                this.y -= separationY;
                
                // 给静态水果一个速度，使其能够被推动
                const collisionSpeed = Math.sqrt(this.vx * this.vx + this.vy * this.vy) || 0.5;
                other.vx = separationX * 0.1 * collisionSpeed;
                other.vy = separationY * 0.1 * collisionSpeed;
                
                // 重置为非静态状态
                other.isStatic = false;
                other.isDropping = true;
            } else {
                this.x -= separationX * 0.5;
                this.y -= separationY * 0.5;
                other.x += separationX * 0.5;
                other.y += separationY * 0.5;
            }

            this.x = Math.max(this.radius, Math.min(this.x, CONFIG.canvasWidth - this.radius));
            this.y = Math.max(this.radius, Math.min(this.y, CONFIG.canvasHeight - this.radius));
            other.x = Math.max(other.radius, Math.min(other.x, CONFIG.canvasWidth - other.radius));
            other.y = Math.max(other.radius, Math.min(other.y, CONFIG.canvasHeight - other.radius));

            const relativeVx = other.vx - this.vx;
            const relativeVy = other.vy - this.vy;
            const dotProduct = relativeVx * dx + relativeVy * dy;

            if (dotProduct > 0 && distance > 0) {
                const collisionScale = dotProduct / (distance * distance);
                const collisionX = dx * collisionScale;
                const collisionY = dy * collisionScale;
                const impulse = 2 * CONFIG.restitution / 2;

                if (!this.isStatic) {
                    this.vx += collisionX * impulse;
                    this.vy += collisionY * impulse;
                }
                if (!other.isStatic) {
                    other.vx -= collisionX * impulse;
                    other.vy -= collisionY * impulse;
                }
            }
        }
    }
}

function getRandomFruitType() {
    return Math.floor(Math.random() * (CONFIG.maxFruitType + 1));
}

// 创建当前水果 - 关键修复：确保总是能成功创建
function createCurrentFruit() {
    // 确保nextFruitType有效
    if (typeof gameState.nextFruitType === 'undefined') {
        gameState.nextFruitType = getRandomFruitType();
    }
    
    const type = gameState.nextFruitType;
    // 关键修复：确保mouseX有有效值（不能为0或undefined）
    let defaultX = CONFIG.canvasWidth / 2;
    let targetX = gameState.mouseX;
    
    // 如果mouseX为0、undefined、null或NaN，使用默认值
    if (!targetX || targetX === 0 || isNaN(targetX)) {
        targetX = defaultX;
        gameState.mouseX = defaultX; // 同时更新gameState.mouseX
    }
    
    const radius = FRUITS[type].size / 2;
    const clampedX = Math.max(radius, Math.min(targetX, CONFIG.canvasWidth - radius));
    const y = 50;
    
    gameState.currentFruit = new Fruit(type, clampedX, y);
    gameState.currentFruit.isDropping = false;
    gameState.nextFruitType = getRandomFruitType();
    
    // 确保创建成功
    if (!gameState.currentFruit) {
        console.error('Failed to create current fruit!');
        gameState.currentFruit = new Fruit(type, defaultX, y);
        gameState.currentFruit.isDropping = false;
    }
    
    drawNextFruit();
}

function drawNextFruit() {
    nextCtx.clearRect(0, 0, nextCanvas.width, nextCanvas.height);
    const fruit = FRUITS[gameState.nextFruitType];
    const size = 40;
    const radius = size / 2;
    
    nextCtx.save();
    nextCtx.translate(nextCanvas.width / 2, nextCanvas.height / 2);
    
    const gradient = nextCtx.createRadialGradient(0, 0, 0, 0, 0, radius);
    gradient.addColorStop(0, fruit.color);
    gradient.addColorStop(1, darkenColor(fruit.color, 20));
    nextCtx.fillStyle = gradient;
    nextCtx.beginPath();
    nextCtx.arc(0, 0, radius, 0, Math.PI * 2);
    nextCtx.fill();
    
    nextCtx.font = `${size * 0.6}px Arial`;
    nextCtx.textAlign = 'center';
    nextCtx.textBaseline = 'middle';
    nextCtx.fillText(fruit.emoji, 0, 0);
    
    nextCtx.restore();
}

function darkenColor(color, percent) {
    const num = parseInt(color.replace("#", ""), 16);
    const r = Math.max(0, (num >> 16) - percent);
    const g = Math.max(0, ((num >> 8) & 0x00FF) - percent);
    const b = Math.max(0, (num & 0x0000FF) - percent);
    return "#" + (0x1000000 + (r << 16) + (g << 8) + b).toString(16).slice(1);
}

// 颜色混合辅助函数
function hexToRgb(hex) {
    const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
    return result ? {
        r: parseInt(result[1], 16),
        g: parseInt(result[2], 16),
        b: parseInt(result[3], 16)
    } : null;
}

function rgbToHex(rgb) {
    return "#" + ((1 << 24) + (rgb.r << 16) + (rgb.g << 8) + rgb.b).toString(16).slice(1);
}

function blendColors(color1, color2, t) {
    return {
        r: Math.round(color1.r + (color2.r - color1.r) * t),
        g: Math.round(color1.g + (color2.g - color1.g) * t),
        b: Math.round(color1.b + (color2.b - color1.b) * t)
    };
}

function checkMerge() {
    const toMerge = [];
    
    for (let i = 0; i < gameState.fruits.length; i++) {
        for (let j = i + 1; j < gameState.fruits.length; j++) {
            const fruit1 = gameState.fruits[i];
            const fruit2 = gameState.fruits[j];

            // 跳过正在合并的水果
            if (fruit1.isMerging || fruit2.isMerging) continue;

            if (fruit1.type === fruit2.type && fruit1.type < FRUITS.length - 1) {
                if (fruit1.checkCollision(fruit2)) {
                    toMerge.push({ fruit1: i, fruit2: j, type: fruit1.type });
                }
            }
        }
    }
    
    if (toMerge.length > 0) {
        const merge = toMerge[0];
        const fruit1 = gameState.fruits[merge.fruit1];
        const fruit2 = gameState.fruits[merge.fruit2];
        
        // 关键修复：新水果的位置基于两个旧水果中静止或速度较慢的那一个
        // 计算两个水果的速度
        const speed1 = Math.sqrt(fruit1.vx * fruit1.vx + fruit1.vy * fruit1.vy);
        const speed2 = Math.sqrt(fruit2.vx * fruit2.vx + fruit2.vy * fruit2.vy);
        
        // 选择速度较慢的水果作为基准位置
        // 如果一个是静态，另一个不是，选择静态的
        // 如果都是静态或速度相近，选择位置较低的（更稳定的）
        let baseFruit;
        if (fruit1.isStatic && !fruit2.isStatic) {
            baseFruit = fruit1;
        } else if (!fruit1.isStatic && fruit2.isStatic) {
            baseFruit = fruit2;
        } else if (speed1 < speed2 - 0.1) {
            baseFruit = fruit1;
        } else if (speed2 < speed1 - 0.1) {
            baseFruit = fruit2;
        } else {
            // 速度相近，选择位置较低的（更稳定的）
            baseFruit = fruit1.y > fruit2.y ? fruit1 : fruit2;
        }
        
        // 基于选择的基准水果计算新位置
        const newX = baseFruit.x;
        const newY = baseFruit.y - FRUITS[baseFruit.type + 1].size / 2;
        const newType = baseFruit.type + 1;

        const mergeAnimation = {
            fruit1: {
                x: fruit1.x,
                y: fruit1.y,
                type: fruit1.type,
                radius: fruit1.radius,
                color: fruit1.color,
                emoji: fruit1.emoji
            },
            fruit2: {
                x: fruit2.x,
                y: fruit2.y,
                type: fruit2.type,
                radius: fruit2.radius,
                color: fruit2.color,
                emoji: fruit2.emoji
            },
            targetX: newX,
            targetY: newY,
            targetType: newType,
            progress: 0,
            duration: 150,
            startTime: Date.now(),
            // 修复：保存原始水果引用，在动画完成前保持它们的物理模型
            originalFruit1: fruit1,
            originalFruit2: fruit2,
            originalFruit1Index: merge.fruit1,
            originalFruit2Index: merge.fruit2
        };
        
        gameState.mergingFruits.push(mergeAnimation);

        // 修复：不要立即移除水果，而是标记为"正在合并"，保持物理模型
        fruit1.isMerging = true;
        fruit2.isMerging = true;
        
        // 增加combo计数
        gameState.comboCount++;
        updateComboDisplay();
        
        // 检查特殊combo特效（3, 5, 7, 10）
        if ([3, 5, 7, 10].includes(gameState.comboCount)) {
            createComboEffect(gameState.comboCount);
        }
        
        // 检查是否是半个西瓜或大西瓜
        if (newType === 9) { // 半个西瓜
            createWatermelonEffect(newX, newY, false);
        } else if (newType === 10) { // 大西瓜
            createWatermelonEffect(newX, newY, true);
        }
        
        // 播放合成音效
        playMergeSound();

        const points = FRUITS[newType].score;
        gameState.score += points;
        updateScore();

        return true;
    }
    return false;
}

function updateMergeAnimations() {
    const now = Date.now();
    for (let i = gameState.mergingFruits.length - 1; i >= 0; i--) {
        const anim = gameState.mergingFruits[i];
        const elapsed = now - anim.startTime;
        anim.progress = Math.min(elapsed / anim.duration, 1);
        
        if (anim.progress >= 1) {
            const newFruit = new Fruit(anim.targetType, anim.targetX, anim.targetY);
            newFruit.isDropping = true;
            newFruit.vy = -1;
            
            let adjustedX = anim.targetX;
            let adjustedY = anim.targetY;
            const newRadius = newFruit.radius;
            let hasCollision = true;
            let attempts = 0;
            
            while (hasCollision && attempts < 20) {
                hasCollision = false;
                for (let fruit of gameState.fruits) {
                    // 跳过正在合并的水果
                    if (fruit.isMerging) continue;
                    const dx = adjustedX - fruit.x;
                    const dy = adjustedY - fruit.y;
                    const distance = Math.sqrt(dx * dx + dy * dy);
                    const minDistance = newRadius + fruit.radius;
                    
                    if (distance < minDistance && distance > 0) {
                        hasCollision = true;
                        const overlap = minDistance - distance;
                        const separationX = (dx / distance) * overlap;
                        const separationY = (dy / distance) * overlap;
                        adjustedX += separationX * 0.5;
                        adjustedY += separationY * 0.5;
                        adjustedX = Math.max(newRadius, Math.min(adjustedX, CONFIG.canvasWidth - newRadius));
                        adjustedY = Math.max(newRadius, adjustedY);
                        break;
                    }
                }
                attempts++;
            }
            
            newFruit.x = adjustedX;
            newFruit.y = adjustedY;
            gameState.fruits.push(newFruit);
            
            // 修复：现在才真正移除原始水果
            if (anim.originalFruit1) {
                const index1 = gameState.fruits.indexOf(anim.originalFruit1);
                if (index1 > -1) gameState.fruits.splice(index1, 1);
            }
            if (anim.originalFruit2) {
                const index2 = gameState.fruits.indexOf(anim.originalFruit2);
                if (index2 > -1) gameState.fruits.splice(index2, 1);
            }
            
            gameState.mergingFruits.splice(i, 1);
            
            let merged = true;
            let mergeCount = 0;
            while (merged && mergeCount < 10) {
                merged = checkMerge();
                mergeCount++;
            }
        }
    }
}

// 点击特效系统
function createClickEffect(x, y) {
    const colors = ['#FF6B6B', '#4ECDC4', '#45B7D1', '#FFA07A', '#98D8C8', '#F7DC6F', '#BB8FCE', '#85C1E2'];
    const particles = [];
    const particleCount = 20;
    
    for (let i = 0; i < particleCount; i++) {
        const angle = (Math.PI * 2 * i) / particleCount + Math.random() * 0.5;
        const speed = 2 + Math.random() * 4;
        particles.push({
            x: x,
            y: y,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            color: colors[Math.floor(Math.random() * colors.length)],
            size: 3 + Math.random() * 4,
            life: 1.0,
            decay: 0.02 + Math.random() * 0.03
        });
    }
    
    gameState.clickEffects.push({
        particles: particles,
        startTime: Date.now(),
        duration: 500
    });
}

function updateClickEffects() {
    const now = Date.now();
    for (let i = gameState.clickEffects.length - 1; i >= 0; i--) {
        const effect = gameState.clickEffects[i];
        const elapsed = now - effect.startTime;
        const progress = elapsed / effect.duration;
        
        if (progress >= 1) {
            gameState.clickEffects.splice(i, 1);
            continue;
        }
        
        for (let particle of effect.particles) {
            particle.x += particle.vx;
            particle.y += particle.vy;
            particle.vy += 0.2; // 重力
            particle.vx *= 0.98; // 摩擦力
            particle.life -= particle.decay;
        }
    }
}

function drawClickEffects() {
    for (let effect of gameState.clickEffects) {
        for (let particle of effect.particles) {
            if (particle.life > 0) {
                ctx.save();
                ctx.globalAlpha = particle.life;
                ctx.fillStyle = particle.color;
                ctx.beginPath();
                ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
                ctx.fill();
                ctx.restore();
            }
        }
    }
}

// 碰撞特效系统
function createCollisionEffect(x, y, color1, color2) {
    const colors = [color1, color2, '#FFD700', '#FF6B6B', '#4ECDC4'];
    const particles = [];
    const particleCount = 15;
    
    // 闪光效果
    for (let i = 0; i < 5; i++) {
        const angle = (Math.PI * 2 * i) / 5;
        particles.push({
            x: x,
            y: y,
            vx: Math.cos(angle) * 3,
            vy: Math.sin(angle) * 3,
            color: colors[Math.floor(Math.random() * colors.length)],
            size: 4 + Math.random() * 3,
            life: 1.0,
            decay: 0.05
        });
    }
    
    // 小光点炸开
    for (let i = 0; i < particleCount; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 1 + Math.random() * 3;
        particles.push({
            x: x,
            y: y,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            color: colors[Math.floor(Math.random() * colors.length)],
            size: 2 + Math.random() * 2,
            life: 1.0,
            decay: 0.03 + Math.random() * 0.02
        });
    }
    
    gameState.collisionEffects.push({
        particles: particles,
        startTime: Date.now(),
        duration: 400
    });
}

function updateCollisionEffects() {
    const now = Date.now();
    for (let i = gameState.collisionEffects.length - 1; i >= 0; i--) {
        const effect = gameState.collisionEffects[i];
        const elapsed = now - effect.startTime;
        const progress = elapsed / effect.duration;
        
        if (progress >= 1) {
            gameState.collisionEffects.splice(i, 1);
            continue;
        }
        
        for (let particle of effect.particles) {
            particle.x += particle.vx;
            particle.y += particle.vy;
            particle.vy += 0.15; // 重力
            particle.vx *= 0.98; // 摩擦力
            particle.life -= particle.decay;
        }
    }
}

function drawCollisionEffects() {
    for (let effect of gameState.collisionEffects) {
        for (let particle of effect.particles) {
            if (particle.life > 0) {
                ctx.save();
                ctx.globalAlpha = particle.life;
                ctx.fillStyle = particle.color;
                ctx.beginPath();
                ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
                ctx.fill();
                ctx.restore();
            }
        }
    }
}

// Combo系统
function updateComboDisplay() {
    const comboElement = document.getElementById('comboDisplay');
    if (comboElement) {
        comboElement.textContent = `combo: ${gameState.comboCount}`;
    }
}

function createComboEffect(combo) {
    // 清除之前的combo特效
    gameState.comboEffects = [];
    
    const colors = {
        3: '#2196F3', // 蓝色
        5: '#FF9800', // 橙色
        7: '#F44336', // 红色
        10: '#FFD700' // 金色
    };
    
    gameState.comboEffects.push({
        combo: combo,
        color: colors[combo],
        progress: 0,
        duration: 1500,
        startTime: Date.now(),
        alpha: 0.8
    });
}

function updateComboEffects() {
    const now = Date.now();
    for (let i = gameState.comboEffects.length - 1; i >= 0; i--) {
        const effect = gameState.comboEffects[i];
        const elapsed = now - effect.startTime;
        effect.progress = Math.min(elapsed / effect.duration, 1);
        
        // 透明程度递减
        effect.alpha = 0.8 * (1 - effect.progress);
        
        if (effect.progress >= 1) {
            gameState.comboEffects.splice(i, 1);
        }
    }
}

function drawComboEffects() {
    for (let effect of gameState.comboEffects) {
        ctx.save();
        ctx.globalAlpha = effect.alpha;
        ctx.font = 'bold 60px Arial';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = effect.color;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
        ctx.lineWidth = 3;
        const text = `${effect.combo} combo!`;
        ctx.strokeText(text, CONFIG.canvasWidth / 2, CONFIG.canvasHeight / 2);
        ctx.fillText(text, CONFIG.canvasWidth / 2, CONFIG.canvasHeight / 2);
        ctx.restore();
    }
}

// 西瓜特效系统（震动、粒子雨、光环）
function createWatermelonEffect(x, y, isBigWatermelon) {
    // 屏幕震动
    gameState.screenShake = {
        intensity: isBigWatermelon ? 15 : 10,
        duration: isBigWatermelon ? 500 : 400,
        startTime: Date.now()
    };
    
    // 粒子雨
    const colors = ['#FF6B6B', '#4ECDC4', '#45B7D1', '#FFA07A', '#98D8C8', '#F7DC6F', '#FFD700'];
    for (let i = 0; i < (isBigWatermelon ? 100 : 70); i++) {
        gameState.particleRain.push({
            x: Math.random() * CONFIG.canvasWidth,
            y: -10 - Math.random() * 100,
            vx: (Math.random() - 0.5) * 2,
            vy: 2 + Math.random() * 4,
            color: colors[Math.floor(Math.random() * colors.length)],
            size: 3 + Math.random() * 4,
            life: 1.0,
            decay: 0.01
        });
    }
    
    // 光环特效
    gameState.specialEffects.push({
        type: 'halo',
        x: x,
        y: y,
        radius: isBigWatermelon ? 100 : 80,
        progress: 0,
        duration: isBigWatermelon ? 2000 : 1500,
        startTime: Date.now(),
        color: isBigWatermelon ? '#FFD700' : '#4ECDC4'
    });
}

function updateScreenShake() {
    if (gameState.screenShake.duration > 0) {
        const elapsed = Date.now() - gameState.screenShake.startTime;
        const progress = elapsed / gameState.screenShake.duration;
        
        if (progress >= 1) {
            gameState.screenShake.intensity = 0;
            gameState.screenShake.duration = 0;
        } else {
            gameState.screenShake.intensity = gameState.screenShake.intensity * (1 - progress);
        }
    }
}

function updateParticleRain() {
    for (let i = gameState.particleRain.length - 1; i >= 0; i--) {
        const particle = gameState.particleRain[i];
        particle.x += particle.vx;
        particle.y += particle.vy;
        particle.vy += 0.1; // 重力
        particle.life -= particle.decay;
        
        if (particle.y > CONFIG.canvasHeight || particle.life <= 0) {
            gameState.particleRain.splice(i, 1);
        }
    }
}

function drawParticleRain() {
    for (let particle of gameState.particleRain) {
        if (particle.life > 0) {
            ctx.save();
            ctx.globalAlpha = particle.life;
            ctx.fillStyle = particle.color;
            ctx.beginPath();
            ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        }
    }
}

function updateSpecialEffects() {
    const now = Date.now();
    for (let i = gameState.specialEffects.length - 1; i >= 0; i--) {
        const effect = gameState.specialEffects[i];
        const elapsed = now - effect.startTime;
        effect.progress = Math.min(elapsed / effect.duration, 1);
        
        if (effect.progress >= 1) {
            gameState.specialEffects.splice(i, 1);
        }
    }
}

function drawSpecialEffects() {
    for (let effect of gameState.specialEffects) {
        if (effect.type === 'halo') {
            ctx.save();
            const alpha = 1 - effect.progress;
            ctx.globalAlpha = alpha * 0.6;
            ctx.strokeStyle = effect.color;
            ctx.lineWidth = 3;
            ctx.beginPath();
            const radius = effect.radius + effect.progress * 50;
            ctx.arc(effect.x, effect.y, radius, 0, Math.PI * 2);
            ctx.stroke();
            
            // 内圈
            ctx.beginPath();
            ctx.arc(effect.x, effect.y, radius * 0.7, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
        }
    }
}

// 音效系统
let mergeSound = null;

function initSounds() {
    // 加载合成音效
    mergeSound = new Audio('sound.mp3');
    mergeSound.volume = 0.5;
}

function playMergeSound() {
    if (mergeSound) {
        mergeSound.currentTime = 0;
        mergeSound.play().catch(e => {
            // 如果播放失败，静默处理
            console.log('Sound play failed:', e);
        });
    }
}

// BGM系统
let bgm = null;
let bgmPlaying = false;

function initBGM() {
    bgm = new Audio('bgm.mp3');
    bgm.loop = true;
    bgm.volume = 0.3;
    
    // 尝试自动播放（需要用户交互后才能播放，所以先尝试）
    bgm.play().then(() => {
        bgmPlaying = true;
        if (document.getElementById('bgmBtn')) {
            document.getElementById('bgmBtn').textContent = '🎵';
        }
    }).catch(e => {
        // 如果自动播放失败（需要用户交互），等待用户第一次交互
        console.log('BGM auto-play failed, will start on user interaction:', e);
        bgmPlaying = false;
        if (document.getElementById('bgmBtn')) {
            document.getElementById('bgmBtn').textContent = '🔇';
        }
    });
}

function toggleBGM() {
    if (!bgm) return;
    
    if (bgmPlaying) {
        bgm.pause();
        bgmPlaying = false;
        document.getElementById('bgmBtn').textContent = '🔇';
    } else {
        bgm.play().catch(e => {
            console.log('BGM play failed:', e);
        });
        bgmPlaying = true;
        document.getElementById('bgmBtn').textContent = '🎵';
    }
}

function startBGM() {
    if (bgm && !bgmPlaying) {
        bgm.play().catch(e => {
            console.log('BGM play failed:', e);
        });
        bgmPlaying = true;
        if (document.getElementById('bgmBtn')) {
            document.getElementById('bgmBtn').textContent = '🎵';
        }
    }
}

function drawMergeAnimations() {
    for (let anim of gameState.mergingFruits) {
        const easeOut = 1 - Math.pow(1 - anim.progress, 3);
        
        const centerX = anim.targetX;
        const centerY = anim.targetY;
        
        // 修复：在动画早期阶段，继续绘制原始水果的完整模型，保持物理存在感
        if (anim.progress < 0.5 && anim.originalFruit1 && anim.originalFruit2) {
            // 绘制原始水果1（保持完整大小和位置）
            ctx.save();
            ctx.translate(anim.originalFruit1.x, anim.originalFruit1.y);
            const gradient1 = ctx.createRadialGradient(0, 0, 0, 0, 0, anim.originalFruit1.radius);
            gradient1.addColorStop(0, anim.originalFruit1.color);
            gradient1.addColorStop(1, darkenColor(anim.originalFruit1.color, 20));
            ctx.fillStyle = gradient1;
            ctx.beginPath();
            ctx.arc(0, 0, anim.originalFruit1.radius, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
            ctx.lineWidth = 2;
            ctx.stroke();
            ctx.font = `${anim.originalFruit1.radius * 0.6}px Arial`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(anim.originalFruit1.emoji, 0, 0);
            ctx.restore();
            
            // 绘制原始水果2（保持完整大小和位置）
            ctx.save();
            ctx.translate(anim.originalFruit2.x, anim.originalFruit2.y);
            const gradient2 = ctx.createRadialGradient(0, 0, 0, 0, 0, anim.originalFruit2.radius);
            gradient2.addColorStop(0, anim.originalFruit2.color);
            gradient2.addColorStop(1, darkenColor(anim.originalFruit2.color, 20));
            ctx.fillStyle = gradient2;
            ctx.beginPath();
            ctx.arc(0, 0, anim.originalFruit2.radius, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
            ctx.lineWidth = 2;
            ctx.stroke();
            ctx.font = `${anim.originalFruit2.radius * 0.6}px Arial`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(anim.originalFruit2.emoji, 0, 0);
            ctx.restore();
        }
        
        const fruit1X = anim.fruit1.x + (centerX - anim.fruit1.x) * easeOut;
        const fruit1Y = anim.fruit1.y + (centerY - anim.fruit1.y) * easeOut;
        const fruit2X = anim.fruit2.x + (centerX - anim.fruit2.x) * easeOut;
        const fruit2Y = anim.fruit2.y + (centerY - anim.fruit2.y) * easeOut;
        
        const newSize = FRUITS[anim.targetType].size;
        const scale = easeOut;
        const newRadius = (newSize / 2) * scale;
        
        const alpha1 = Math.max(0, 1 - easeOut * 1.5);
        const alpha2 = Math.max(0, 1 - easeOut * 1.5);
        
        // 只在动画后期绘制移动的水果（当原始水果已经淡出）
        // 优化：添加颜色渐变融合效果
        if (anim.progress >= 0.5) {
            const blendProgress = (anim.progress - 0.5) * 2; // 0到1的混合进度
            
            // 计算混合颜色
            const color1 = hexToRgb(anim.fruit1.color);
            const color2 = hexToRgb(anim.fruit2.color);
            const blendedColor = blendColors(color1, color2, blendProgress);
            
            ctx.save();
            ctx.globalAlpha = alpha1;
            ctx.translate(fruit1X, fruit1Y);
            // 使用混合颜色创建渐变
            const gradient1 = ctx.createRadialGradient(0, 0, 0, 0, 0, anim.fruit1.radius);
            gradient1.addColorStop(0, rgbToHex(blendedColor));
            gradient1.addColorStop(1, darkenColor(rgbToHex(blendedColor), 20));
            ctx.fillStyle = gradient1;
            ctx.beginPath();
            ctx.arc(0, 0, anim.fruit1.radius * (1 - (easeOut - 0.5) * 2), 0, Math.PI * 2);
            ctx.fill();
            ctx.font = `${anim.fruit1.radius * 0.6 * (1 - (easeOut - 0.5) * 2)}px Arial`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(anim.fruit1.emoji, 0, 0);
            ctx.restore();
            
            ctx.save();
            ctx.globalAlpha = alpha2;
            ctx.translate(fruit2X, fruit2Y);
            const gradient2 = ctx.createRadialGradient(0, 0, 0, 0, 0, anim.fruit2.radius);
            gradient2.addColorStop(0, rgbToHex(blendedColor));
            gradient2.addColorStop(1, darkenColor(rgbToHex(blendedColor), 20));
            ctx.fillStyle = gradient2;
            ctx.beginPath();
            ctx.arc(0, 0, anim.fruit2.radius * (1 - (easeOut - 0.5) * 2), 0, Math.PI * 2);
            ctx.fill();
            ctx.font = `${anim.fruit2.radius * 0.6 * (1 - (easeOut - 0.5) * 2)}px Arial`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(anim.fruit2.emoji, 0, 0);
            ctx.restore();
        }
        
        if (easeOut > 0.3) {
            const newAlpha = (easeOut - 0.3) / 0.7;
            const newFruit = FRUITS[anim.targetType];
            ctx.save();
            ctx.globalAlpha = newAlpha;
            ctx.translate(centerX, centerY);
            const gradient3 = ctx.createRadialGradient(0, 0, 0, 0, 0, newRadius);
            gradient3.addColorStop(0, newFruit.color);
            gradient3.addColorStop(1, darkenColor(newFruit.color, 20));
            ctx.fillStyle = gradient3;
            ctx.beginPath();
            ctx.arc(0, 0, newRadius, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
            ctx.lineWidth = 2;
            ctx.stroke();
            ctx.font = `${newRadius * 0.6}px Arial`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(newFruit.emoji, 0, 0);
            ctx.restore();
        }
    }
}

function updateScore() {
    document.getElementById('score').textContent = gameState.score;
    if (gameState.score > gameState.highScore) {
        gameState.highScore = gameState.score;
        localStorage.setItem('highScore', gameState.highScore.toString());
        document.getElementById('highScore').textContent = gameState.highScore;
    }
}

function updateWarningLinePosition() {
    const warningLineElement = document.querySelector('.warning-line');
    if (!warningLineElement) return;
    
    if (gameState.currentFruit && !gameState.currentFruit.isDropping) {
        const fruitY = gameState.currentFruit.y + gameState.currentFruit.radius;
        const canvasRect = canvas.getBoundingClientRect();
        const scaleY = canvasRect.height / CONFIG.canvasHeight;
        const linePosition = fruitY * scaleY + 30;
        
        warningLineElement.style.top = linePosition + 'px';
        CONFIG.warningLine = fruitY + 30;
    } else {
        warningLineElement.style.top = '100px';
        CONFIG.warningLine = 100;
    }
}

function checkGameOver() {
    for (let fruit of gameState.fruits) {
        if (fruit.y - fruit.radius < CONFIG.warningLine) {
            return true;
        }
    }
    return false;
}

function drawGrid() {
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.05)';
    ctx.lineWidth = 1;
    for (let x = 0; x < CONFIG.canvasWidth; x += 50) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, CONFIG.canvasHeight);
        ctx.stroke();
    }
    for (let y = 0; y < CONFIG.canvasHeight; y += 50) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(CONFIG.canvasWidth, y);
        ctx.stroke();
    }
}

function drawGuideLine() {
    if (!gameState.currentFruit || gameState.currentFruit.isDropping) return;
    
    const fruit = gameState.currentFruit;
    const x = fruit.x;
    
    ctx.save();
    ctx.strokeStyle = 'rgba(150, 150, 150, 0.5)';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(x, fruit.y + fruit.radius);
    ctx.lineTo(x, CONFIG.canvasHeight);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
}

function gameLoop() {
    if (!gameState.isPlaying) return;

    // 处理屏幕震动
    updateScreenShake();
    let shakeX = 0;
    let shakeY = 0;
    if (gameState.screenShake.intensity > 0) {
        shakeX = (Math.random() - 0.5) * gameState.screenShake.intensity;
        shakeY = (Math.random() - 0.5) * gameState.screenShake.intensity;
    }
    
    ctx.save();
    ctx.translate(shakeX, shakeY);
    
    ctx.clearRect(0, 0, CONFIG.canvasWidth, CONFIG.canvasHeight);
    drawGrid();

    updateMergeAnimations();
    updateClickEffects();
    updateCollisionEffects();
    updateComboEffects();
    updateParticleRain();
    updateSpecialEffects();
    updateWarningLinePosition();

    for (let fruit of gameState.fruits) {
        // 修复：正在合并的水果不更新物理，但会在drawMergeAnimations中绘制
        if (!fruit.isMerging) {
            fruit.update();
        }
        // 修复：正在合并的水果不在正常绘制流程中绘制，而是在drawMergeAnimations中绘制
        if (!fruit.isMerging) {
            fruit.draw();
        }
    }

    drawMergeAnimations();
    drawClickEffects();
    drawCollisionEffects();
    drawParticleRain();
    drawSpecialEffects();
    drawComboEffects();

    // 关键修复：检查currentFruit是否存在，如果不存在则立即创建
    if (!gameState.currentFruit) {
        console.warn('Current fruit is null, creating new one');
        createCurrentFruit();
    }

    if (gameState.currentFruit) {
        if (!gameState.currentFruit.isDropping) {
            const clampedX = Math.max(gameState.currentFruit.radius, 
                                     Math.min(gameState.mouseX || CONFIG.canvasWidth / 2, CONFIG.canvasWidth - gameState.currentFruit.radius));
            gameState.currentFruit.x = clampedX;
        } else {
            gameState.currentFruit.update();
            
            let hasCollision = false;
            let shouldMerge = false;
            let collidedFruit = null;
            
            for (let fruit of gameState.fruits) {
                // 关键修复：不跳过正在合并的水果，确保currentFruit能与正在合并的水果碰撞，防止穿模
                // if (fruit.isMerging) continue;
                if (gameState.currentFruit.checkCollision(fruit)) {
                    hasCollision = true;
                    
                    // 只有当两个水果都不是正在合并时，才考虑合并
                    if (!gameState.currentFruit.isMerging && !fruit.isMerging) {
                        if (gameState.currentFruit.type === fruit.type && gameState.currentFruit.type < FRUITS.length - 1) {
                            shouldMerge = true;
                            collidedFruit = fruit;
                        } else {
                            // 不同种水果碰撞，创建闪光和粒子特效
                            const collisionX = (gameState.currentFruit.x + fruit.x) / 2;
                            const collisionY = (gameState.currentFruit.y + fruit.y) / 2;
                            createCollisionEffect(collisionX, collisionY, gameState.currentFruit.color, fruit.color);
                        }
                    }
                    
                    const dx = gameState.currentFruit.x - fruit.x;
                    const dy = gameState.currentFruit.y - fruit.y;
                    const distance = Math.sqrt(dx * dx + dy * dy);
                    const minDistance = gameState.currentFruit.radius + fruit.radius;
                    
                    if (distance < minDistance && distance > 0) {
                        const overlap = minDistance - distance;
                        const separationX = (dx / distance) * overlap;
                        const separationY = (dy / distance) * overlap;
                        
                        // 计算碰撞速度，基于currentFruit的速度
                        const collisionSpeed = Math.sqrt(gameState.currentFruit.vx * gameState.currentFruit.vx + gameState.currentFruit.vy * gameState.currentFruit.vy);
                        
                        gameState.currentFruit.x += separationX * 0.6;
                        gameState.currentFruit.y += separationY * 0.6;
                        fruit.x -= separationX * 0.4;
                        fruit.y -= separationY * 0.4;
                        
                        // 关键修复：让静态水果获得速度，使其能够被推动
                        // 基于碰撞方向和currentFruit的速度给静态水果一个速度
                        if (fruit.isStatic) {
                            // 给静态水果一个速度，使其能够继续移动
                            fruit.vx = -separationX * 0.1 * collisionSpeed;
                            fruit.vy = -separationY * 0.1 * collisionSpeed;
                            
                            // 重置为非静态状态，使其能够响应物理更新
                            fruit.isStatic = false;
                            fruit.isDropping = true;
                        }
                    }
                    
                    gameState.currentFruit.x = Math.max(gameState.currentFruit.radius, 
                                                       Math.min(gameState.currentFruit.x, CONFIG.canvasWidth - gameState.currentFruit.radius));
                    gameState.currentFruit.y = Math.max(gameState.currentFruit.radius, 
                                                       Math.min(gameState.currentFruit.y, CONFIG.canvasHeight - gameState.currentFruit.radius));
                    fruit.x = Math.max(fruit.radius, Math.min(fruit.x, CONFIG.canvasWidth - fruit.radius));
                    fruit.y = Math.max(fruit.radius, Math.min(fruit.y, CONFIG.canvasHeight - fruit.radius));
                }
            }
            
            // 要求1: 掉落的水果碰到其他水果时，立马生成下一个将要掉落的水果
            if (hasCollision) {
                // 如果是要合并的情况，先处理合并（以静止或速度较慢的水果位置为合成位置）
                if (shouldMerge && collidedFruit) {
                    // 关键修复：新水果的位置基于两个旧水果中静止或速度较慢的那一个
                    // 计算两个水果的速度
                    const speedCurrent = Math.sqrt(gameState.currentFruit.vx * gameState.currentFruit.vx + gameState.currentFruit.vy * gameState.currentFruit.vy);
                    const speedCollided = Math.sqrt(collidedFruit.vx * collidedFruit.vx + collidedFruit.vy * collidedFruit.vy);
                    
                    // 选择速度较慢的水果作为基准位置
                    // 如果一个是静态，另一个不是，选择静态的
                    // 如果都是静态或速度相近，选择位置较低的（更稳定的）
                    let baseFruit;
                    if (gameState.currentFruit.isStatic && !collidedFruit.isStatic) {
                        baseFruit = gameState.currentFruit;
                    } else if (!gameState.currentFruit.isStatic && collidedFruit.isStatic) {
                        baseFruit = collidedFruit;
                    } else if (speedCurrent < speedCollided - 0.1) {
                        baseFruit = gameState.currentFruit;
                    } else if (speedCollided < speedCurrent - 0.1) {
                        baseFruit = collidedFruit;
                    } else {
                        // 速度相近，选择位置较低的（更稳定的）
                        baseFruit = gameState.currentFruit.y > collidedFruit.y ? gameState.currentFruit : collidedFruit;
                    }
                    
                    // 基于选择的基准水果计算新位置
                    const newX = baseFruit.x;
                    const newY = baseFruit.y - FRUITS[baseFruit.type + 1].size / 2;
                    const newType = baseFruit.type + 1;

                    const mergeAnimation = {
                        fruit1: {
                            x: gameState.currentFruit.x,
                            y: gameState.currentFruit.y,
                            type: gameState.currentFruit.type,
                            radius: gameState.currentFruit.radius,
                            color: gameState.currentFruit.color,
                            emoji: gameState.currentFruit.emoji
                        },
                        fruit2: {
                            x: collidedFruit.x,
                            y: collidedFruit.y,
                            type: collidedFruit.type,
                            radius: collidedFruit.radius,
                            color: collidedFruit.color,
                            emoji: collidedFruit.emoji
                        },
                        targetX: newX,
                        targetY: newY,
                        targetType: newType,
                        progress: 0,
                        duration: 150,
                        startTime: Date.now(),
                        // 修复：保存原始水果引用，在动画完成前保持它们的物理模型
                        originalFruit1: gameState.currentFruit,
                        originalFruit2: collidedFruit
                    };
                    
                    gameState.mergingFruits.push(mergeAnimation);

                    // 修复：不要立即移除水果，而是标记为"正在合并"，保持物理模型
                    gameState.currentFruit.isMerging = true;
                    collidedFruit.isMerging = true;
                    
                    // 增加combo计数
                    gameState.comboCount++;
                    updateComboDisplay();
                    
                    // 检查特殊combo特效（3, 5, 7, 10）
                    if ([3, 5, 7, 10].includes(gameState.comboCount)) {
                        createComboEffect(gameState.comboCount);
                    }
                    
                    // 检查是否是半个西瓜或大西瓜
                    if (newType === 9) { // 半个西瓜
                        createWatermelonEffect(newX, newY, false);
                    } else if (newType === 10) { // 大西瓜
                        createWatermelonEffect(newX, newY, true);
                    }
                    
                    // 移除被合并的水果（但保持引用用于绘制）
                    const fruitIndex = gameState.fruits.indexOf(collidedFruit);
                    if (fruitIndex > -1) {
                        gameState.fruits.splice(fruitIndex, 1);
                    }
                    gameState.currentFruit = null;
                    
                    // 播放合成音效
                    playMergeSound();

                    const points = FRUITS[newType].score;
                    gameState.score += points;
                    updateScore();
                } else {
                    // 不是合并，只是碰撞，将currentFruit添加到fruits数组
                    // 修复：保持重力，不要立即设为静态，让水果继续受重力影响
                    // 只减少速度，但不停止重力
                    gameState.currentFruit.vx *= 0.5;
                    // 保持isDropping为true，让水果继续受重力影响
                    // 只有当水果真正触底且速度足够小时才设为静态
                    
                    gameState.fruits.push(gameState.currentFruit);
                    gameState.currentFruit = null;
                    
                    // 注意：combo已经在水果释放时清空了，这里不需要再次清空
                    
                    // 检查是否有其他合并（包括新添加的水果）
                    let merged = true;
                    let mergeCount = 0;
                    while (merged && mergeCount < 10) {
                        merged = checkMerge();
                        mergeCount++;
                    }
                }
                
                // 立即创建下一个水果
                createCurrentFruit();
            }
            // 原有逻辑：触底后创建下一个水果
            else if (gameState.currentFruit && gameState.currentFruit.isStatic) {
                gameState.fruits.push(gameState.currentFruit);
                gameState.currentFruit = null;
                
                // 注意：combo已经在水果释放时清空了，这里不需要再次清空
                
                let merged = true;
                let mergeCount = 0;
                while (merged && mergeCount < 10) {
                    merged = checkMerge();
                    mergeCount++;
                }
                
                createCurrentFruit();
            }
        }
        
        drawGuideLine();
        if (gameState.currentFruit) {
            gameState.currentFruit.draw();
        }
    }

    for (let iter = 0; iter < 5; iter++) {
        for (let i = 0; i < gameState.fruits.length; i++) {
            for (let j = i + 1; j < gameState.fruits.length; j++) {
                // 关键修复：正在合并的水果仍然需要参与碰撞检测，防止上方水果穿模
                // 但合并动画中的水果已经不参与物理更新，所以需要特殊处理
                // 这里我们允许正在合并的水果参与碰撞检测，确保它们仍然可以被其他水果碰撞
                gameState.fruits[i].resolveCollision(gameState.fruits[j]);
            }
        }
    }
    
    // 修复：在每次碰撞解析后都检查合并，确保新合成的水果能及时合并
    let merged = true;
    let mergeCount = 0;
    while (merged && mergeCount < 10) {
        merged = checkMerge();
        mergeCount++;
    }

    ctx.restore(); // 恢复震动变换
    
    if (checkGameOver()) {
        endGame();
        return;
    }

    gameState.animationId = requestAnimationFrame(gameLoop);
}

function startGame() {
    gameState.isPlaying = true;
    gameState.score = 0;
    gameState.fruits = [];
    gameState.mergingFruits = [];
    gameState.mouseX = CONFIG.canvasWidth / 2; // 确保mouseX有初始值
    gameState.nextFruitType = getRandomFruitType();
    gameState.comboCount = 0;
    gameState.collisionEffects = [];
    gameState.comboEffects = [];
    gameState.particleRain = [];
    gameState.specialEffects = [];
    gameState.screenShake = { intensity: 0, duration: 0, startTime: 0 };
    
    document.getElementById('startBtn').style.display = 'none';
    document.getElementById('restartBtn').style.display = 'inline-block';
    document.getElementById('gameOver').style.display = 'none';
    
    updateScore();
    updateComboDisplay();
    createCurrentFruit();
    // 优化：重新开始游戏时，BGM继续播放（不受影响）
    // BGM已经在页面加载时初始化，这里不需要重新启动
    gameLoop();
}

function endGame() {
    gameState.isPlaying = false;
    cancelAnimationFrame(gameState.animationId);
    
    document.getElementById('finalScore').textContent = gameState.score;
    document.getElementById('gameOver').style.display = 'block';
}

canvas.addEventListener('mousemove', (e) => {
    if (!gameState.isPlaying) return;
    
    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) * (canvas.width / rect.width);
    gameState.mouseX = x;
});

canvas.addEventListener('click', (e) => {
    // 优化：无论什么时候点击都能出现彩带特效
    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) * (canvas.width / rect.width);
    const y = (e.clientY - rect.top) * (canvas.height / rect.height);
    
    // 创建点击特效（总是显示）
    createClickEffect(x, y);
    
    // 移除自动播放BGM的代码，确保BGM关闭后不会自动播放
    // 现在只有通过音乐开关按钮才能控制BGM的播放状态
    
    // 只有在游戏进行中且有可释放的水果时才释放
    if (!gameState.isPlaying || !gameState.currentFruit || gameState.currentFruit.isDropping) return;
    
    // 优化：在水果释放时立刻清空combo
    gameState.comboCount = 0;
    updateComboDisplay();
    
    gameState.currentFruit.isDropping = true;
});

document.getElementById('startBtn').addEventListener('click', startGame);
document.getElementById('restartBtn').addEventListener('click', () => {
    // 优化：重新开始游戏时，不reload页面，而是重置游戏状态，BGM继续播放
    endGame();
    startGame();
});

document.getElementById('highScore').textContent = gameState.highScore;
updateScore();
drawNextFruit();

// 初始化音效和BGM
initSounds();
initBGM(); // 优化：页面加载时自动尝试播放BGM

// 移除自动播放BGM的代码，确保BGM关闭后不会自动播放
// 现在只有通过音乐开关按钮才能控制BGM的播放状态
// document.addEventListener('click', () => {
//     if (bgm && !bgmPlaying) {
//         startBGM();
//     }
// }, { once: true });
// 
// document.addEventListener('keydown', () => {
//     if (bgm && !bgmPlaying) {
//         startBGM();
//     }
// }, { once: true });

// 初始化combo显示
if (!document.getElementById('comboDisplay')) {
    const comboDiv = document.createElement('div');
    comboDiv.id = 'comboDisplay';
    comboDiv.style.cssText = 'position: absolute; top: 10px; right: 10px; font-size: 20px; font-weight: bold; color: #fff; text-shadow: 2px 2px 4px rgba(0,0,0,0.5); z-index: 1000;';
    comboDiv.textContent = 'combo: 0';
    document.querySelector('.game-area').appendChild(comboDiv);
}

