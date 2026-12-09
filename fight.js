(() => {
  const canvas = document.getElementById('game-canvas');
  const ctx = canvas.getContext('2d');
  const $ = id => document.getElementById(id);
  const ui = {
    health: [$('health-one'), $('health-two')],
    wins: [$('wins-one'), $('wins-two')],
    timer: $('timer'), round: $('round-number'), callout: $('round-callout'),
    toast: $('toast'), overlay: $('start-screen'), opponent: $('opponent-label'), playerName: $('player-name'),
    enemyName: $('enemy-name'), enemyTitle: $('enemy-title'), enemyBadge: $('enemy-badge'),
    stageLocation: $('stage-location'), stageName: $('stage-name'),
    comboBanner: $('combo-banner'), comboCount: $('combo-count'), comboOwner: $('combo-owner'), comboDamage: $('combo-damage')
  };
  const keys = new Set();
  let width = 0, height = 0, dpr = 1, last = 0;
  let started = false, paused = false, roundOver = false;
  let round = 1, selectedStage = 1, clock = 60, lastClock = 0, shake = 0, roundSerial = 0;
  let sparks = [], floorMarks = [], soundOn = false, audio;

  const stages = [
    { name: '선생님', title: 'THE DOJO MASTER', badge: '師範', location: '도장 · 지하 수련장', arena: 'THE OLD DOJO', accent: '#a93a32', clothes: '#e3ddcf', skin: '#cda887', hair: '#8b8980', outfit: 'gi', hp: 100, damage: 1, skill: 1 },
    { name: '교감쌤', title: 'VICE PRINCIPAL', badge: 'VP', location: '학교 · 체육관', arena: 'SCHOOL GYMNASIUM', accent: '#527e98', clothes: '#35414a', skin: '#d4ad8c', hair: '#554c43', outfit: 'formal', hp: 112, damage: 1.12, skill: 1.25 },
    { name: '교장쌤', title: 'THE PRINCIPAL', badge: 'HEAD', location: '교장실 · 중앙 홀', arena: 'THE HEADMASTER HALL', accent: '#b18a4c', clothes: '#292b31', skin: '#d0a887', hair: '#a6a39b', outfit: 'formal', hp: 128, damage: 1.28, skill: 1.6 },
    { name: '대한민국 원수', title: 'THE PRESIDENT · FINAL BOSS', badge: 'KR', location: '대한민국 · 최후의 결전', arena: 'THE BLUE HOUSE', accent: '#bb3735', clothes: '#202c3c', skin: '#d4ad91', hair: '#373638', outfit: 'formal', hp: 150, damage: 1.48, skill: 2 }
  ];
  const fighters = [
    makeFighter(0, .29, 'KANG MIN', '#db4537', '#232b30', '#e9b78e'),
    makeFighter(1, .71, 'SENSEI', '#a93a32', '#e3ddcf', '#cda887')
  ];
  function makeFighter(id, x, name, accent, clothes, skin) {
    return { id, x, y: 0, vx: 0, vy: 0, face: id === 0 ? 1 : -1, hp: 100, maxHp: 100, damageScale: 1, aiSkill: 1, name, accent, clothes, skin,
      attack: null, cooldown: 0, guard: false, crouch: false, jumping: false, hurt: 0, ko: false,
      anim: 0, combo: 0, comboTimer: 0, aiThink: 0, hitThisAttack: false, outfit: id === 1 ? 'gi' : 'fighter' };
  }
  function resize() {
    const rect = canvas.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = rect.width; height = rect.height;
    canvas.width = Math.max(1, Math.round(width * dpr));
    canvas.height = Math.max(1, Math.round(height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener('resize', resize);
  resize();

  function start() {
    ui.overlay.classList.add('hidden');
    started = true; paused = false;
    resetMatch();
    showCallout(`ROUND ${round}`, 'FIGHT!');
    if (soundOn) playSound(440, .08);
  }
  function resetMatch() {
    round = selectedStage; resetRound(); updateHud();
  }
  function resetRound() {
    roundSerial++;
    clock = 60; lastClock = performance.now(); roundOver = false;
    const stage = stages[round - 1];
    const enemy = fighters[1];
    Object.assign(enemy, {
      name: stage.name.toUpperCase(), accent: stage.accent, clothes: stage.clothes, skin: stage.skin,
      hair: stage.hair, outfit: stage.outfit, hp: stage.hp, maxHp: stage.hp,
      damageScale: stage.damage, aiSkill: stage.skill, aiThink: 0, aiMove: 0, aiGuard: false
    });
    ui.enemyName.textContent = stage.name;
    ui.enemyTitle.textContent = stage.title;
    ui.enemyBadge.textContent = stage.badge;
    ui.stageLocation.textContent = stage.location;
    ui.stageName.textContent = stage.arena;
    fighters.forEach((f, i) => {
      f.x = i === 0 ? .29 : .71; f.y = 0; f.vx = 0; f.vy = 0;
      if (i === 0) { f.hp = 100; f.maxHp = 100; }
      f.face = i === 0 ? 1 : -1; f.attack = null; f.cooldown = 0; f.guard = false;
      f.crouch = false; f.jumping = false; f.hurt = 0; f.ko = false;
      f.combo = 0; f.comboDamage = 0; f.comboTimer = 0; f.bufferedAction = null;
    });
    sparks = []; ui.comboBanner.classList.remove('visible', 'player-two'); updateHud();
  }
  function showCallout(top, main) {
    ui.callout.innerHTML = `<span>${top}</span><b>${main}</b>`;
    ui.callout.classList.remove('show'); void ui.callout.offsetWidth; ui.callout.classList.add('show');
  }
  function updateHud() {
    fighters.forEach((f, i) => {
      ui.health[i].style.width = `${Math.max(0, f.hp / f.maxHp * 100)}%`;
      ui.wins[i].innerHTML = i === 0 ? [1, 2, 3, 4].map(n => `<i class="${round > n ? 'won' : ''}"></i>`).join('') : '';
    });
    ui.wins[1].style.display = 'none';
    ui.round.textContent = round;
    ui.timer.textContent = Math.max(0, Math.ceil(clock));
    ui.timer.style.color = clock <= 10 ? '#ff5b4d' : '';
  }

  function getBindings(player) {
    if (player === 0) return {
      left: 'ArrowLeft', right: 'ArrowRight', jump: 'ArrowUp', down: 'ArrowDown',
      punch: ['KeyA', 'KeyS'], kick: ['KeyZ', 'KeyX'], special: 'KeyL', guard: ['ShiftLeft', 'ShiftRight']
    };
    return { left: null, right: null, jump: null, down: null, punch: null, kick: null, special: null, guard: null };
  }
  function hasBinding(binding) {
    return Array.isArray(binding) ? binding.some(code => held(code)) : binding ? held(binding) : false;
  }
  function getAction(code) {
    for (let player = 0; player < 2; player++) {
      const bindings = getBindings(player);
      for (const action of ['punch', 'kick', 'special']) {
        const binding = bindings[action];
        if (Array.isArray(binding) ? binding.includes(code) : binding === code) return [action, player];
      }
    }
    return null;
  }
  function onKeyDown(e) {
    if (e.target instanceof HTMLInputElement) return;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    if (e.code === 'Escape' && started) { paused = !paused; ui.toast.textContent = paused ? 'PAUSED' : ''; return; }
    if (e.code === 'KeyR') { start(); return; }
    if (e.code === 'Enter' && !started) { start(); return; }
    keys.add(e.code);
    const entry = getAction(e.code);
    if (!entry) return;
    const [action, player] = entry;
    if (['punch', 'kick', 'special'].includes(action) && !e.repeat) attack(fighters[player], action);
  }
  function onKeyUp(e) { keys.delete(e.code); }
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', () => keys.clear());

  $('start-button').addEventListener('click', start);
  $('restart-button').addEventListener('click', start);
  const fighterNameInput = $('fighter-name');
  fighterNameInput.addEventListener('input', () => {
    const name = fighterNameInput.value.trim() || 'FIGHTER';
    fighters[0].name = name;
    ui.playerName.textContent = name;
  });
  document.querySelectorAll('.style-option').forEach(button => {
    button.addEventListener('click', () => {
      const fighter = fighters[0];
      fighter.outfit = button.dataset.style;
      fighter.clothes = fighter.outfit === 'gi' ? '#e3ddcf' : fighter.outfit === 'street' ? '#292631' : '#232b30';
      document.querySelectorAll('.style-option').forEach(option => option.classList.toggle('selected', option === button));
    });
  });
  document.querySelectorAll('.color-swatch').forEach(button => {
    button.addEventListener('click', () => {
      fighters[0].accent = button.dataset.color;
      document.querySelectorAll('.color-swatch').forEach(swatch => swatch.classList.toggle('selected', swatch === button));
    });
  });
  document.querySelectorAll('.stage-option').forEach(button => {
    button.addEventListener('click', () => {
      selectedStage = Number(button.dataset.stage);
      document.querySelectorAll('.stage-option').forEach(option => option.classList.toggle('selected', option === button));
    });
  });
  $('sound-toggle').addEventListener('click', () => {
    soundOn = !soundOn;
    $('sound-toggle').innerHTML = soundOn ? '♫ <span>사운드 켜짐</span>' : '♫ <span>사운드 켜기</span>';
    $('sound-toggle').setAttribute('aria-label', soundOn ? '사운드 끄기' : '사운드 켜기');
    if (soundOn) { audio = audio || new (window.AudioContext || window.webkitAudioContext)(); playSound(520, .1); }
  });
  document.querySelectorAll('.mobile-controls button').forEach(button => {
    const code = button.dataset.key;
    const down = e => { e.preventDefault(); keys.add(code); const action = getAction(code); if (action && !['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(code)) attack(fighters[action[1]], action[0]); };
    const up = e => { e.preventDefault(); keys.delete(code); };
    button.addEventListener('pointerdown', down);
    button.addEventListener('pointerup', up);
    button.addEventListener('pointercancel', up);
    button.addEventListener('pointerleave', up);
  });

  function attack(f, kind) {
    if (!started || paused || roundOver || f.ko) return;
    if (f.cooldown > 0 || f.attack) { f.bufferedAction = kind; return; }
    const data = {
      punch: { duration: .34, active: [.09, .21], damage: 7, range: .105, knock: .18, label: 'JAB' },
      kick: { duration: .52, active: [.17, .34], damage: 12, range: .145, knock: .27, label: 'POWER KICK' },
      special: { duration: .78, active: [.25, .47], damage: 20, range: .22, knock: .4, label: 'IRON BREAKER' }
    }[kind];
    f.attack = { kind, time: 0, ...data }; f.cooldown = kind === 'special' ? .9 : .35; f.hitThisAttack = false;
    f.guard = false;
    if (kind === 'special') { shake = .12; playSound(170, .16); }
  }
  function playSound(freq, duration) {
    if (!soundOn) return;
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      const oscillator = audio.createOscillator(), gain = audio.createGain();
      oscillator.type = 'sawtooth'; oscillator.frequency.setValueAtTime(freq, audio.currentTime);
      oscillator.frequency.exponentialRampToValueAtTime(Math.max(45, freq * .42), audio.currentTime + duration);
      gain.gain.setValueAtTime(.045, audio.currentTime); gain.gain.exponentialRampToValueAtTime(.001, audio.currentTime + duration);
      oscillator.connect(gain); gain.connect(audio.destination); oscillator.start(); oscillator.stop(audio.currentTime + duration);
    } catch (_) {}
  }
  function held(code) { return keys.has(code); }
  function update(dt) {
    if (!started || paused || roundOver) return;
    clock -= dt;
    if (clock <= 0) { clock = 0; finishRound(fighters[0].hp === fighters[1].hp ? -1 : fighters[0].hp > fighters[1].hp ? 0 : 1); }
    const [p1, p2] = fighters;
    runAI(p2, p1, dt);
    for (const f of fighters) {
      const idx = f.id;
      const isCpu = idx === 1;
      const binding = getBindings(idx);
      const left = !isCpu && hasBinding(binding.left);
      const right = !isCpu && hasBinding(binding.right);
      const up = !isCpu && hasBinding(binding.jump);
      const down = !isCpu && hasBinding(binding.down);
      const guard = isCpu ? f.aiGuard : hasBinding(binding.guard);
      f.guard = guard && !f.attack && !f.ko;
      f.crouch = down && !f.attack;
      if (!f.ko && !f.attack && f.hurt > 0) {
        f.vx *= Math.pow(.035, dt);
      } else if (!f.ko && !f.attack) {
        const move = isCpu ? f.aiMove : (Number(right) - Number(left));
        f.vx = move * (f.guard ? .28 : f.crouch ? .16 : .48);
        if (isCpu) f.vx = f.aiMove * .4;
        if (!isCpu && move) f.face = move > 0 ? 1 : -1;
        if (up && f.y === 0) { f.vy = 1.02; f.jumping = true; f.guard = false; }
      } else if (f.attack) f.vx *= .82;
      f.x += f.vx * dt;
      f.x = Math.max(.08, Math.min(.92, f.x));
      if (!f.attack) f.face = fighters[1 - idx].x >= f.x ? 1 : -1;
      f.vy -= 2.8 * dt; f.y += f.vy * dt;
      if (f.y < 0) { f.y = 0; f.vy = 0; f.jumping = false; }
      if (f.attack) {
        f.attack.time += dt;
        const [activeStart, activeEnd] = f.attack.active;
        const opponent = fighters[1 - idx];
        const distance = Math.abs(f.x - opponent.x);
        if (!f.hitThisAttack && f.attack.time >= activeStart && f.attack.time <= activeEnd &&
            distance < f.attack.range && opponent.y < .14 && Math.sign(opponent.x - f.x) === f.face) {
          landHit(f, opponent);
        }
        if (f.attack.time >= f.attack.duration) f.attack = null;
      }
      f.cooldown = Math.max(0, f.cooldown - dt);
      f.hurt = Math.max(0, f.hurt - dt);
      f.comboTimer -= dt;
      if (f.comboTimer <= 0) {
        const chainExpired = f.combo > 0;
        f.comboTimer = 0; f.combo = 0; f.comboDamage = 0;
        if (chainExpired || !f.attack) f.bufferedAction = null;
        if (Number(ui.comboOwner.dataset.player) === f.id) ui.comboBanner.classList.remove('visible');
      }
      if (f.bufferedAction && !f.attack && f.cooldown <= 0) {
        const nextAttack = f.bufferedAction;
        f.bufferedAction = null;
        if (f.combo > 0 && f.comboTimer > 0) attack(f, nextAttack);
      }
      f.anim += dt * (Math.abs(f.vx) > .01 ? 9 : 2.2);
      if (f.ko) f.vx *= .92;
    }
    // Keep the fighters from passing through one another.
    const gap = fighters[1].x - fighters[0].x;
    if (gap < .075) {
      const push = (.075 - gap) * .5;
      fighters[0].x -= push; fighters[1].x += push;
      fighters[0].x = Math.max(.06, fighters[0].x); fighters[1].x = Math.min(.94, fighters[1].x);
    }
    sparks.forEach(s => { s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 150 * dt; s.life -= dt; });
    sparks = sparks.filter(s => s.life > 0);
    if (shake > 0) shake -= dt;
    if (performance.now() - lastClock > 200) { updateHud(); lastClock = performance.now(); }
  }
  function runAI(cpu, player, dt) {
    if (!started || roundOver || cpu.ko) return;
    cpu.aiGuard = false;
    cpu.aiThink -= dt;
    const distance = player.x - cpu.x;
    cpu.face = distance >= 0 ? 1 : -1;
    if (cpu.aiThink <= 0) {
      const skill = cpu.aiSkill;
      cpu.aiThink = .13 / skill + Math.random() * (.22 / skill);
      cpu.aiGuard = Math.random() < Math.min(.38, .1 + skill * .08) && player.attack && Math.abs(distance) < .16;
      if (Math.abs(distance) > .13) {
        cpu.aiMove = Math.sign(distance) * (.72 + Math.random() * .3) * (1 + (skill - 1) * .22);
        if (Math.random() < .12 + skill * .04 && cpu.y === 0) cpu.vy = .9;
      } else {
        cpu.aiMove = 0;
        if (player.attack && Math.random() < .2 + skill * .08) cpu.aiGuard = true;
        else if (cpu.cooldown <= 0 && Math.random() < Math.min(.94, .48 + skill * .16)) {
          attack(cpu, Math.random() < Math.min(.55, .15 + skill * .11) ? 'special' : Math.random() < .5 ? 'kick' : 'punch');
        }
      }
    }
    if (Math.abs(distance) < .16 && player.attack && Math.random() < .035 * cpu.aiSkill) cpu.aiGuard = true;
  }
  function landHit(attacker, defender) {
    attacker.hitThisAttack = true;
    const blocked = defender.guard && defender.face === -attacker.face;
    const comboScale = 1 + Math.min(.3, attacker.combo * .05);
    const baseDamage = attacker.attack.damage * attacker.damageScale * comboScale;
    const damage = blocked ? Math.max(2, baseDamage * .22) : baseDamage;
    defender.hp = Math.max(0, defender.hp - damage);
    defender.hurt = .22; defender.vx = blocked ? attacker.face * .07 : attacker.face * attacker.attack.knock;
    if (!blocked && attacker.attack.kind !== 'punch') defender.vy = .31;
    defender.combo = 0; defender.comboDamage = 0; defender.comboTimer = 0; defender.bufferedAction = null;
    if (!blocked) {
      attacker.combo++; attacker.comboDamage += Math.round(damage); attacker.comboTimer = 1.25;
      ui.toast.textContent = attacker.combo > 1 ? `${attacker.combo} HIT COMBO` : attacker.attack.label;
      if (attacker.combo >= 2) {
        ui.comboCount.textContent = attacker.combo;
        ui.comboOwner.textContent = attacker.id === 0 ? 'PLAYER 1' : stages[round - 1].name.toUpperCase();
        ui.comboOwner.dataset.player = attacker.id;
        ui.comboDamage.textContent = `${Math.round(attacker.comboDamage)} DAMAGE`;
        ui.comboBanner.classList.toggle('player-two', attacker.id === 1);
        ui.comboBanner.classList.add('visible');
      }
      setTimeout(() => { if (!roundOver) ui.toast.textContent = ''; }, 650);
    } else {
      attacker.combo = 0; attacker.comboDamage = 0; attacker.comboTimer = 0; attacker.bufferedAction = null;
      if (Number(ui.comboOwner.dataset.player) === attacker.id) ui.comboBanner.classList.remove('visible');
      ui.toast.textContent = 'GUARD';
    }
    if (Number(ui.comboOwner.dataset.player) === defender.id) ui.comboBanner.classList.remove('visible');
    const px = (attacker.x + defender.x) / 2 * width, py = height * .62 - defender.y * height;
    for (let i = 0; i < (blocked ? 7 : 14); i++) {
      const angle = Math.random() * Math.PI * 2, speed = 70 + Math.random() * 250;
      sparks.push({ x: px, y: py, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, life: .18 + Math.random() * .22, max: .4, color: blocked ? '#fff3c4' : Math.random() < .5 ? '#ffdd8a' : '#ff5748', size: 2 + Math.random() * 4 });
    }
    shake = blocked ? .04 : attacker.attack.kind === 'special' ? .2 : .08;
    playSound(blocked ? 300 : attacker.attack.kind === 'special' ? 100 : 220, blocked ? .06 : .11);
    if (defender.hp <= 0) { defender.ko = true; defender.vx = attacker.face * .35; finishRound(attacker.id); }
    updateHud();
  }
  function finishRound(winner) {
    if (roundOver) return;
    roundOver = true;
    const finishedSerial = roundSerial;
    ui.toast.textContent = winner < 0 ? 'DRAW — RETRY' : winner === 0 ? 'ROUND CLEAR!' : `${stages[round - 1].name} WINS`;
    updateHud();
    setTimeout(() => {
      if (!started || finishedSerial !== roundSerial) return;
      if (winner === 0 && round >= 4) {
        ui.toast.textContent = 'CHAMPION OF THE IRON CLASH';
        setTimeout(() => {
          if (!started || finishedSerial !== roundSerial) return;
          started = false;
          ui.overlay.classList.remove('hidden');
          $('start-button').innerHTML = '다시 도전 <span>→</span>';
        }, 2200);
      } else if (winner === 0) {
        round++;
        ui.toast.textContent = '';
        resetRound();
        showCallout(`ROUND ${round}`, 'NEXT CHALLENGER');
      } else {
        ui.toast.textContent = '';
        resetRound();
        showCallout(`ROUND ${round}`, winner < 0 ? 'RETRY' : 'TRY AGAIN');
      }
    }, 1800);
  }

  function draw() {
    if (!width || !height) return;
    ctx.save();
    if (shake > 0) ctx.translate((Math.random() - .5) * shake * 60, (Math.random() - .5) * shake * 45);
    drawStage();
    fighters.forEach(drawFighter);
    drawSparks();
    ctx.restore();
  }
  function drawStage() {
    const sky = ctx.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, '#333943'); sky.addColorStop(.5, '#6c5749'); sky.addColorStop(.72, '#8b6347'); sky.addColorStop(1, '#2a2422');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, width, height);
    // Arena lights and industrial background
    for (let i = 0; i < 9; i++) {
      const x = width * (i / 8), y = height * (.13 + Math.sin(i * 3.6) * .025);
      ctx.fillStyle = '#e7b96a'; ctx.globalAlpha = .65;
      ctx.beginPath(); ctx.ellipse(x, y, width * .018, 3, 0, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = .16; ctx.fillRect(x - width * .005, y, width * .01, height * .45); ctx.globalAlpha = 1;
    }
    // Distant crowd silhouette
    ctx.fillStyle = '#17191c'; ctx.fillRect(0, height * .39, width, height * .2);
    for (let i = 0; i < 95; i++) {
      const x = (i / 95) * width + Math.sin(i * 8) * 6, y = height * (.39 + (i % 4) * .022);
      ctx.fillStyle = i % 5 === 0 ? '#695044' : '#202226';
      ctx.beginPath(); ctx.arc(x, y, Math.max(2, width * .003), 0, Math.PI * 2); ctx.fill();
      ctx.fillRect(x - 4, y + 2, 8, 17 + (i % 3) * 3);
    }
    // Back wall and banners
    ctx.fillStyle = '#28292b'; ctx.fillRect(0, height * .48, width, height * .11);
    for (let i = 0; i < 7; i++) {
      const x = width * (.08 + i * .14);
      ctx.fillStyle = i % 2 ? '#9c302a' : '#c69a4d';
      ctx.globalAlpha = .78; ctx.fillRect(x, height * .42, width * .048, height * .12); ctx.globalAlpha = 1;
      ctx.fillStyle = '#ede2cc'; ctx.font = `900 ${Math.max(10, width * .018)}px sans-serif`; ctx.textAlign = 'center'; ctx.fillText('鉄', x + width * .024, height * .49);
    }
    // Floor perspective
    const floorY = height * .63;
    const floor = ctx.createLinearGradient(0, floorY, 0, height);
    floor.addColorStop(0, '#615045'); floor.addColorStop(.42, '#473c37'); floor.addColorStop(1, '#211f20');
    ctx.fillStyle = floor; ctx.fillRect(0, floorY, width, height - floorY);
    ctx.strokeStyle = '#d2a56d24'; ctx.lineWidth = 1;
    for (let i = -8; i <= 8; i++) {
      ctx.beginPath(); ctx.moveTo(width / 2 + i * width * .09, floorY); ctx.lineTo(width / 2 + i * width * .3, height); ctx.stroke();
    }
    for (let j = 1; j < 7; j++) {
      const y = floorY + (height - floorY) * (j / 7) ** 1.7;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(width, y); ctx.stroke();
    }
    // Center ring mark
    ctx.strokeStyle = '#d9b47a3b'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(width / 2, height * .79, width * .2, height * .09, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(width / 2, floorY); ctx.lineTo(width / 2, height); ctx.stroke();
    const glow = ctx.createRadialGradient(width / 2, height * .64, 0, width / 2, height * .64, width * .52);
    glow.addColorStop(0, '#edae6030'); glow.addColorStop(1, '#edae6000'); ctx.fillStyle = glow; ctx.fillRect(0, floorY, width, height - floorY);
  }
  function drawFighter(f) {
    const x = f.x * width, ground = height * .78 - f.y * height * .56;
    const scale = Math.min(width / 1000, height / 620) * .92;
    const h = height * .29 * (f.crouch ? .72 : 1);
    const facing = f.face;
    const walk = Math.sin(f.anim) * Math.min(1, Math.abs(f.vx) * 3);
    const atk = f.attack ? Math.sin(Math.min(1, f.attack.time / f.attack.duration) * Math.PI) : 0;
    const hitPose = f.hurt > 0;
    // Ground shadow
    ctx.save(); ctx.globalAlpha = .32; ctx.fillStyle = '#070809'; ctx.beginPath();
    ctx.ellipse(x, height * .78 + 2, width * .045 * (1 - f.y), height * .014 * (1 - f.y), 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    ctx.save(); ctx.translate(x, ground); ctx.scale(scale, scale); ctx.scale(facing, 1);
    if (f.ko) { ctx.rotate(-.55 * facing); ctx.globalAlpha = .88; }
    const torsoY = -h * .57, headY = -h * .81, shoulderY = torsoY + 7, hipY = -h * .28;
    // Back leg and front leg, animated from hips
    const legSwing = walk * 17;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    drawLimb(-9, hipY, -12 + legSwing, -h * .1, -10 + legSwing * .65, 0, '#111820', 12);
    drawLimb(7, hipY, 11 - legSwing, -h * .09, 18 + legSwing * .55, 0, '#202832', 13);
    // Boots
    ctx.fillStyle = '#17191d'; roundRect(-19 + legSwing * .5, -8, 23, 10, 4); roundRect(8 + legSwing * .3, -8, 24, 10, 4);
    // Body silhouette
    ctx.fillStyle = hitPose ? '#ef4d41' : f.clothes;
    ctx.beginPath(); ctx.moveTo(-17, torsoY + 11); ctx.lineTo(-14, torsoY); ctx.lineTo(15, torsoY); ctx.lineTo(20, torsoY + 11); ctx.lineTo(14, hipY + 8); ctx.lineTo(-14, hipY + 8); ctx.closePath(); ctx.fill();
    // Chest panels
    if (f.outfit === 'gi') {
      ctx.fillStyle = '#c8c0b1';
      ctx.beginPath(); ctx.moveTo(-14, torsoY + 4); ctx.lineTo(-4, torsoY + 11); ctx.lineTo(-9, hipY + 5); ctx.lineTo(-17, hipY + 5); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#b7ad9c'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(-12, torsoY + 3); ctx.lineTo(9, hipY + 1); ctx.lineTo(16, hipY + 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(12, torsoY + 2); ctx.lineTo(-1, torsoY + 14); ctx.stroke();
    } else if (f.outfit === 'formal') {
      ctx.fillStyle = '#e0d8cc';
      ctx.beginPath(); ctx.moveTo(-5, torsoY + 2); ctx.lineTo(7, torsoY + 3); ctx.lineTo(9, hipY + 4); ctx.lineTo(-4, hipY + 4); ctx.closePath(); ctx.fill();
      ctx.fillStyle = f.accent;
      ctx.beginPath(); ctx.moveTo(-12, torsoY + 1); ctx.lineTo(-3, torsoY + 7); ctx.lineTo(-8, torsoY + 16); ctx.lineTo(-15, torsoY + 7); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(12, torsoY + 1); ctx.lineTo(4, torsoY + 7); ctx.lineTo(9, torsoY + 16); ctx.lineTo(16, torsoY + 7); ctx.closePath(); ctx.fill();
      ctx.fillStyle = f.id === 1 && round === 4 ? '#d43b36' : '#273d59';
      ctx.beginPath(); ctx.moveTo(0, torsoY + 9); ctx.lineTo(4, torsoY + 10); ctx.lineTo(6, hipY + 3); ctx.lineTo(1, hipY + 7); ctx.lineTo(-2, hipY + 3); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#e2bd72'; ctx.fillRect(-10, torsoY + 24, 3, 3);
    } else {
      ctx.fillStyle = f.accent;
      if (f.outfit === 'street') {
        ctx.beginPath(); ctx.moveTo(-14, torsoY + 5); ctx.lineTo(-4, torsoY + 13); ctx.lineTo(-9, hipY + 2); ctx.lineTo(-16, hipY + 3); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#ddd4c8'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(-3, torsoY + 8); ctx.lineTo(-5, hipY); ctx.moveTo(4, torsoY + 8); ctx.lineTo(6, hipY); ctx.stroke();
      } else {
        ctx.beginPath(); ctx.moveTo(-14, torsoY + 4); ctx.lineTo(-2, torsoY + 12); ctx.lineTo(-10, hipY + 3); ctx.lineTo(-17, hipY + 5); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#ffffff24'; ctx.fillRect(3, torsoY + 8, 3, hipY - torsoY - 5);
      }
    }
    ctx.fillStyle = '#ffffff17'; ctx.fillRect(-1, torsoY + 7, 3, hipY - torsoY - 3);
    // Belt
    ctx.fillStyle = '#101315'; ctx.fillRect(-14, hipY + 3, 29, 7);
    ctx.fillStyle = f.outfit === 'gi' ? '#a93a32' : '#bca05f'; ctx.fillRect(-2, hipY + 4, 6, 5);
    // Arms: guard/attack pose
    let foreX = 17, foreY = shoulderY + 5, fistX = 29, fistY = shoulderY + 5;
    if (f.guard) { foreX = 18; foreY = shoulderY - 15; fistX = 25; fistY = shoulderY - 24; }
    if (f.attack && ['punch','special'].includes(f.attack.kind)) {
      foreX = 20 + atk * (f.attack.kind === 'special' ? 43 : 28); foreY = shoulderY - atk * 5;
      fistX = foreX + 13; fistY = foreY - 1;
    }
    if (f.attack && f.attack.kind === 'kick') { foreX = 14 + atk * 5; foreY = shoulderY + 4; }
    drawLimb(-13, shoulderY, -24, shoulderY + 15, -19, shoulderY + 26, f.clothes, 10);
    drawLimb(-19, shoulderY + 26, -17, shoulderY + 31, -13, shoulderY + 29, f.skin, 9);
    drawLimb(13, shoulderY, foreX, foreY, fistX, fistY, f.clothes, 11);
    ctx.fillStyle = '#eee2d5'; ctx.beginPath(); ctx.arc(fistX, fistY, 7, 0, Math.PI * 2); ctx.fill();
    // Head and hair
    ctx.fillStyle = f.skin; ctx.beginPath(); ctx.ellipse(1, headY + 10, 13, 17, -.05, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = f.id === 0 ? '#161719' : f.hair || '#8b8980';
    ctx.beginPath(); ctx.moveTo(-13, headY + 7); ctx.lineTo(-14, headY - 5); ctx.lineTo(-5, headY - 12); ctx.lineTo(8, headY - 9); ctx.lineTo(15, headY - 2); ctx.lineTo(11, headY + 1); ctx.lineTo(1, headY - 5); ctx.lineTo(-7, headY + 3); ctx.closePath(); ctx.fill();
    if (f.outfit === 'gi') {
      ctx.fillStyle = f.accent; ctx.fillRect(-13, headY - 1, 26, 4);
      ctx.beginPath(); ctx.moveTo(11, headY); ctx.lineTo(25, headY + 7); ctx.lineTo(13, headY + 4); ctx.fill();
      if (f.id === 1) {
        ctx.fillStyle = '#62574a'; ctx.beginPath(); ctx.moveTo(-7, headY + 14); ctx.lineTo(9, headY + 14); ctx.lineTo(3, headY + 22); ctx.lineTo(-3, headY + 20); ctx.closePath(); ctx.fill();
      }
    } else if (f.outfit === 'formal') {
      ctx.strokeStyle = '#292725'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(-5, headY + 9, 5, 0, Math.PI * 2); ctx.arc(8, headY + 9, 5, 0, Math.PI * 2); ctx.moveTo(0, headY + 9); ctx.lineTo(3, headY + 9); ctx.stroke();
    } else if (f.outfit === 'street') {
      ctx.strokeStyle = '#17161c'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(0, headY + 7, 17, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
    }
    ctx.fillStyle = '#16191a'; ctx.fillRect(6, headY + 7, 6, 2);
    // Gloves and cuffs
    ctx.fillStyle = f.accent; ctx.beginPath(); ctx.arc(fistX, fistY, 7.5, 0, Math.PI * 2); ctx.fill();
    if (f.attack && f.attack.kind === 'kick' && atk > .3) {
      ctx.strokeStyle = f.accent; ctx.lineWidth = 14; ctx.beginPath(); ctx.moveTo(8, hipY); ctx.lineTo(23 + atk * 54, hipY - 15 - atk * 10); ctx.stroke();
      ctx.fillStyle = '#17191d'; roundRect(16 + atk * 52, hipY - 22 - atk * 10, 30, 14, 5);
    }
    if (f.guard) {
      ctx.strokeStyle = '#e7cf8a'; ctx.lineWidth = 2; ctx.globalAlpha = .5; ctx.beginPath(); ctx.arc(7, shoulderY - 7, 43, -1.2, 1.1); ctx.stroke(); ctx.globalAlpha = 1;
    }
    if (f.attack && f.attack.kind === 'special' && atk > .2) {
      ctx.globalAlpha = .32; ctx.fillStyle = '#ffd274'; ctx.beginPath(); ctx.ellipse(fistX + 7, fistY, 36 + atk * 15, 17, 0, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
    }
    ctx.restore();
    // Fighter nameplate
    ctx.save(); ctx.textAlign = 'center'; ctx.font = `700 ${Math.max(9, width * .012)}px 'Barlow Condensed', sans-serif`;
    ctx.fillStyle = '#fff9'; ctx.fillText(f.name, x, ground + height * .035); ctx.restore();
  }
  function drawLimb(x1,y1,x2,y2,x3,y3,color,size) {
    ctx.strokeStyle = color; ctx.lineWidth = size; ctx.beginPath(); ctx.moveTo(x1,y1); ctx.lineTo(x2,y2); ctx.lineTo(x3,y3); ctx.stroke();
  }
  function roundRect(x,y,w,h,r) {
    ctx.beginPath(); ctx.roundRect(x,y,w,h,r); ctx.fill();
  }
  function drawSparks() {
    sparks.forEach(s => {
      ctx.globalAlpha = Math.max(0, s.life / s.max); ctx.fillStyle = s.color;
      ctx.beginPath(); ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2); ctx.fill();
    }); ctx.globalAlpha = 1;
  }
  function frame(now) {
    const dt = Math.min(.033, (now - (last || now)) / 1000); last = now;
    update(dt); draw(); requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
