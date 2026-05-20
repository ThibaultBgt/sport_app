import { supabase } from './supabase.js'

let currentUser = null
let currentProfile = null
let timerInterval = null

// Vérifier la session
async function init() {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session) {
    window.location.href = 'index.html'
    return
  }
  currentUser = session.user
  await loadProfile()
  await loadDailyQuests()
  await loadSideQuests()
  await loadRanking()
  await loadRaid()
}

// Charger le profil
async function loadProfile() {
  const { data } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', currentUser.id)
    .single()

  currentProfile = data
  updateProfileUI()
}

// Mettre à jour l'interface du profil
function updateProfileUI() {
  const p = currentProfile
  document.getElementById('player-name').textContent = p.username
  document.getElementById('username-display').textContent = p.username
  document.getElementById('player-level').textContent = `LVL ${p.level}`
  document.getElementById('xp-text').textContent = `${p.xp} / ${p.xp_to_next_level} XP`
  document.getElementById('stat-strength').textContent = p.strength
  document.getElementById('stat-agility').textContent = p.agility
  document.getElementById('stat-intelligence').textContent = p.intelligence
  document.getElementById('stat-endurance').textContent = p.endurance

  const percent = (p.xp / p.xp_to_next_level) * 100
  document.getElementById('xp-bar').style.width = `${percent}%`

  if (p.skill_points > 0) {
    document.getElementById('skill-points-box').classList.remove('hidden')
    document.getElementById('skill-points').textContent = p.skill_points
  } else {
    document.getElementById('skill-points-box').classList.add('hidden')
  }
}

// Charger les quêtes quotidiennes
async function loadDailyQuests() {
  const container = document.getElementById('daily-quests-list')
  container.innerHTML = ''

  if (!currentProfile.started_at || currentProfile.current_day === 0) {
    container.innerHTML = `
      <div class="start-box">
        <p>⚔️</p>
        <h3>Prêt à commencer ?</h3>
        <p>Lance ton aventure et relève tes premiers défis !</p>
        <button onclick="startAdventure()">🚀 Commencer l'aventure</button>
      </div>
    `
    return
  }

  const startedAt = new Date(currentProfile.started_at)
  const now = new Date()
  const dayMs = 24 * 60 * 60 * 1000
  const elapsed = now - startedAt
  const currentDayIndex = Math.floor(elapsed / dayMs)
  const dayNumber = currentProfile.current_day

  console.log('started_at:', currentProfile.started_at)
  console.log('elapsed heures:', elapsed / 3600000)
  console.log('currentDayIndex:', currentDayIndex)
  console.log('current_day:', dayNumber)

  const nextDayAt = new Date(startedAt.getTime() + dayMs)
  const timeLeft = nextDayAt - now
  
  console.log('nextDayAt:', nextDayAt)
  console.log('timeLeft heures:', timeLeft / 3600000)

  let { data: quests } = await supabase
    .from('daily_quests')
    .select('*, quest_templates(*)')
    .eq('user_id', currentUser.id)
    .eq('day_number', dayNumber)

  if (!quests || quests.length === 0) {
    await generateDailyQuests(dayNumber)
    const { data: newQuests } = await supabase
      .from('daily_quests')
      .select('*, quest_templates(*)')
      .eq('user_id', currentUser.id)
      .eq('day_number', dayNumber)
    quests = newQuests
  }

  const allCompleted = quests && quests.every(q => q.is_completed)

  if (allCompleted && timeLeft <= 0) {
    unlockNextDay()
  } else if (allCompleted && timeLeft > 0) {
    renderWaitingScreen(timeLeft, dayNumber)
  } else {
    renderDailyQuests(quests, timeLeft)
  }
}
// Démarrer l'aventure
window.startAdventure = async function() {
  await supabase.from('profiles').update({
    started_at: new Date().toISOString(),
    current_day: 1
  }).eq('id', currentUser.id)

  await loadProfile()
  await loadDailyQuests()
}

// Générer les quêtes du jour
async function generateDailyQuests(dayNumber) {
  const { data: templates } = await supabase
    .from('quest_templates')
    .select('*')
    .eq('category', 'daily')
    .eq('day_number', dayNumber)

  if (!templates || templates.length === 0) return

  const quests = templates.map(t => ({
    user_id: currentUser.id,
    quest_template_id: t.id,
    amount: t.base_amount,
    is_completed: false,
    quest_date: new Date().toISOString().split('T')[0],
    day_number: dayNumber,
    expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
  }))

  await supabase.from('daily_quests').insert(quests)
}

// Afficher les quêtes du jour
function renderDailyQuests(quests, timeLeft) {
  const container = document.getElementById('daily-quests-list')
  container.innerHTML = ''

  startTimer(timeLeft)

  quests.forEach(q => {
    const div = document.createElement('div')
    div.className = `quest-card ${q.is_completed ? 'completed' : ''}`
    div.innerHTML = `
      <div class="quest-info">
        <h4>${q.quest_templates.name}</h4>
        <p>${q.amount} ${q.quest_templates.unit}</p>
        <span class="muscle-tag">${q.quest_templates.muscle_zone}</span>
      </div>
      <div class="quest-right">
        <span class="xp-badge">+${q.quest_templates.xp_reward} XP</span>
        ${!q.is_completed
          ? `<button onclick="completeQuest('${q.id}', ${q.quest_templates.xp_reward})">✅ Terminer</button>`
          : '<span class="done">✓ Fait</span>'
        }
      </div>
    `
    container.appendChild(div)
  })
}

// Écran d'attente entre deux jours
function renderWaitingScreen(timeLeft, dayNumber) {
  const container = document.getElementById('daily-quests-list')

  if (timeLeft <= 0) {
    unlockNextDay()
    return
  }

  container.innerHTML = `
    <div class="waiting-box">
      <p><img src="https://mxvvynnaljmhzxrgsqzc.supabase.co/storage/v1/object/public/images/ui/trophy.png" style="width:80px;height:80px;object-fit:contain;" /></p>
      <h3>Jour ${dayNumber} complété !</h3>
      <p>Prochain défi dans :</p>
      <div id="waiting-timer" class="waiting-timer"></div>
    </div>
  `

  startWaitingTimer(timeLeft)
}

// Timer principal
function startTimer(timeLeft) {
  if (timerInterval) clearInterval(timerInterval)

  function update() {
    const el = document.getElementById('daily-timer')
    if (!el) return

    if (timeLeft <= 0) {
      el.textContent = '⏱ Terminé !'
      clearInterval(timerInterval)
      return
    }

    const h = Math.floor(timeLeft / 3600000)
    const m = Math.floor((timeLeft % 3600000) / 60000)
    const s = Math.floor((timeLeft % 60000) / 1000)
    el.textContent = `⏱ ${h}h ${m}m ${s}s`
    timeLeft -= 1000
  }

  update()
  timerInterval = setInterval(update, 1000)
}

// Timer d'attente
function startWaitingTimer(timeLeft) {
  if (timerInterval) clearInterval(timerInterval)

  function update() {
    const el = document.getElementById('waiting-timer')
    if (!el) {
      clearInterval(timerInterval)
      return
    }

    if (timeLeft <= 0) {
      clearInterval(timerInterval)
      unlockNextDay()
      return
    }

    const h = Math.floor(timeLeft / 3600000)
    const m = Math.floor((timeLeft % 3600000) / 60000)
    const s = Math.floor((timeLeft % 60000) / 1000)
    el.textContent = `${h}h ${m}m ${s}s`
    timeLeft -= 1000
  }

  update()
  timerInterval = setInterval(update, 1000)
}

// Débloquer le jour suivant
async function unlockNextDay() {
  const nextDay = currentProfile.current_day + 1

  await supabase.from('profiles').update({
    current_day: nextDay,
    day_streak: nextDay - 1
  }).eq('id', currentUser.id)

  await loadProfile()
  await loadDailyQuests()
}

// Terminer une quête
window.completeQuest = async function(questId, xpReward) {
  await supabase
    .from('daily_quests')
    .update({ is_completed: true, completed_at: new Date().toISOString() })
    .eq('id', questId)

  await supabase.from('quest_completions').insert({
    user_id: currentUser.id,
    quest_id: questId,
    quest_type: 'daily',
    xp_earned: xpReward,
    completed_at: new Date().toISOString()
  })

  await addXP(xpReward)
  await loadDailyQuests()
}

// Ajouter XP et gérer la montée de niveau
async function addXP(amount) {
  let newXP = currentProfile.xp + amount
  let newLevel = currentProfile.level
  let newXPToNext = currentProfile.xp_to_next_level
  let newSkillPoints = currentProfile.skill_points

  while (newXP >= newXPToNext) {
    newXP -= newXPToNext
    newLevel++
    newXPToNext = Math.floor(newXPToNext * 1.5)
    newSkillPoints += 3
    showLevelUp(newLevel)
  }

  await supabase.from('profiles').update({
    xp: newXP,
    level: newLevel,
    xp_to_next_level: newXPToNext,
    skill_points: newSkillPoints
  }).eq('id', currentUser.id)

  await loadProfile()
  await loadRanking()
}

// Animation level up
function showLevelUp(level) {
  const div = document.createElement('div')
  div.className = 'levelup-popup'
  div.textContent = `⬆️ LEVEL UP ! Niveau ${level} !`
  document.body.appendChild(div)
  setTimeout(() => div.remove(), 3000)
}

// Ajouter un point de stat
window.addStat = async function(stat) {
  if (currentProfile.skill_points <= 0) return

  await supabase.from('profiles').update({
    [stat]: currentProfile[stat] + 1,
    skill_points: currentProfile.skill_points - 1
  }).eq('id', currentUser.id)

  await loadProfile()
}

// ===== QUETES ANNEXES =====
let currentZone = null
let currentZoneLevel = null
let workoutExercises = []
let workoutIndex = 0
let workoutTimerInterval = null
let workoutSeconds = 0

async function loadSideQuests() {
  const container = document.getElementById('zones-grid')
  if (!container) return
  container.innerHTML = ''

  const { data: zones } = await supabase
    .from('muscle_zones')
    .select('*')
    .order('name')

  if (!zones || zones.length === 0) {
    container.innerHTML = '<p class="empty">Aucune zone disponible.</p>'
    return
  }

  zones.forEach(zone => {
    const div = document.createElement('div')
    div.className = 'zone-card'
    div.onclick = () => showLevels(zone)
    div.innerHTML = `
      <div class="zone-img-wrapper">
        ${zone.image_url
          ? `<img src="${zone.image_url}" alt="${zone.name}" />`
          : `<div class="zone-placeholder">💪</div>`
        }
      </div>
      <p>${zone.name}</p>
    `
    container.appendChild(div)
  })
}

window.showLevels = async function(zone) {
  currentZone = zone

  document.getElementById('view-zones').classList.add('hidden')
  document.getElementById('view-levels').classList.remove('hidden')
  document.getElementById('view-workout').classList.add('hidden')
  document.getElementById('zone-title').textContent = zone.name

  const imgContainer = document.getElementById('zone-image-container')
  imgContainer.innerHTML = zone.image_url
    ? `<img src="${zone.image_url}" alt="${zone.name}" class="zone-banner" />`
    : ''

  const { data: levels } = await supabase
    .from('zone_levels')
    .select('*')
    .eq('zone_id', zone.id)
    .order('level_number')

  const container = document.getElementById('levels-list')
  container.innerHTML = ''

  levels.forEach(level => {
    const unlocked = currentProfile.level >= level.min_player_level
    const exercises = level.exercises
    const div = document.createElement('div')
    div.className = `level-card ${unlocked ? 'unlocked' : 'locked'}`
    div.innerHTML = `
      <div class="level-info">
        <h4>${unlocked ? '⭐' : '🔒'} Niveau ${level.level_number}</h4>
        <p>${exercises.length} exercices • +${level.xp_reward} XP</p>
        ${!unlocked ? `<p class="lock-msg">Niveau joueur ${level.min_player_level} requis</p>` : ''}
      </div>
      ${unlocked ? `<button onclick="startWorkout('${level.id}')">▶ Démarrer</button>` : ''}
    `
    container.appendChild(div)
  })
}

window.showZones = function() {
  document.getElementById('view-zones').classList.remove('hidden')
  document.getElementById('view-levels').classList.add('hidden')
  document.getElementById('view-workout').classList.add('hidden')
  stopWorkoutTimer()
}

window.startWorkout = async function(levelId) {
  const { data: level } = await supabase
    .from('zone_levels')
    .select('*')
    .eq('id', levelId)
    .single()

  currentZoneLevel = level
  workoutExercises = level.exercises
  workoutIndex = 0
  workoutSeconds = 0

  document.getElementById('view-zones').classList.add('hidden')
  document.getElementById('view-levels').classList.add('hidden')
  document.getElementById('view-workout').classList.remove('hidden')

  renderExercise()
  startWorkoutTimer()
}

function renderExercise() {
  const exercise = workoutExercises[workoutIndex]
  const total = workoutExercises.length

  document.getElementById('workout-step').textContent = `Étape ${workoutIndex + 1}/${total}`

  const container = document.getElementById('workout-exercise')
  container.innerHTML = `
    ${exercise.image_url
      ? `<img src="${exercise.image_url}" alt="${exercise.name}" class="exercise-img" />`
      : `<div class="exercise-placeholder">💪</div>`
    }
    <h3>${exercise.name}</h3>
    <p>${exercise.description}</p>
  `

  const btn = document.getElementById('workout-next-btn')
  if (workoutIndex === total - 1) {
    btn.textContent = '🏆 Terminer la séance'
  } else {
    btn.textContent = '✅ Valider cette étape'
  }
}

window.nextExercise = async function() {
  if (workoutIndex < workoutExercises.length - 1) {
    workoutIndex++
    renderExercise()
  } else {
    stopWorkoutTimer()
    await completeSideQuest(currentZoneLevel.id, currentZoneLevel.xp_reward)
    showRecap()
  }
}

function showRecap() {
  const m = Math.floor(workoutSeconds / 60).toString().padStart(2, '0')
  const s = (workoutSeconds % 60).toString().padStart(2, '0')

  document.getElementById('recap-time').textContent = `${m}:${s}`
  document.getElementById('recap-exercises').textContent = workoutExercises.length
  document.getElementById('recap-xp').textContent = `+${currentZoneLevel.xp_reward} XP`

  document.getElementById('workout-main').classList.add('hidden')
  document.getElementById('workout-recap').classList.remove('hidden')
}

window.backToLevels = function() {
  document.getElementById('workout-main').classList.remove('hidden')
  document.getElementById('workout-recap').classList.add('hidden')
  showLevels(currentZone)
}

function startWorkoutTimer() {
  stopWorkoutTimer()
  workoutSeconds = 0
  workoutTimerInterval = setInterval(() => {
    workoutSeconds++
    const m = Math.floor(workoutSeconds / 60).toString().padStart(2, '0')
    const s = (workoutSeconds % 60).toString().padStart(2, '0')
    const el = document.getElementById('workout-timer')
    if (el) el.textContent = `⏱ ${m}:${s}`
  }, 1000)
}

function stopWorkoutTimer() {
  if (workoutTimerInterval) {
    clearInterval(workoutTimerInterval)
    workoutTimerInterval = null
  }
}

window.completeSideQuest = async function(questId, xpReward) {
  await supabase.from('quest_completions').insert({
    user_id: currentUser.id,
    quest_id: questId,
    quest_type: 'side',
    xp_earned: xpReward,
    completed_at: new Date().toISOString()
  })
  await addXP(xpReward)
}

// ===== SYSTÈME DE RAID =====
let currentBoss = null
let playerHP = 0
let playerMaxHP = 0
let bossHP = 0
let bossMaxHP = 0
let combatTurn = 0
let isDefending = false
let combatXP = 0

async function loadRaid() {
  const container = document.getElementById('bosses-list')
  if (!container) return
  container.innerHTML = ''

  const { data: bosses } = await supabase
    .from('bosses')
    .select('*')
    .order('min_level')

  bosses.forEach(boss => {
    const unlocked = currentProfile.level >= boss.min_level
    const div = document.createElement('div')
    div.className = `boss-card ${unlocked ? 'unlocked' : 'locked'}`
    div.innerHTML = `
      <div class="boss-card-img">${boss.image_url ? `<img src="${boss.image_url}" />` : '👹'}</div>
      <div class="boss-card-info">
        <h4>${boss.name}</h4>
        <p>${boss.description}</p>
        <div class="boss-stats">
  <span><img src="https://mxvvynnaljmhzxrgsqzc.supabase.co/storage/v1/object/public/images/ui/heart-drop.png" class="stat-icon" /> ${boss.hp} HP</span>
  <span><img src="https://mxvvynnaljmhzxrgsqzc.supabase.co/storage/v1/object/public/images/ui/perpendicular-rings.png" class="stat-icon" /> ${boss.attack} ATK</span>
  <span><img src="https://mxvvynnaljmhzxrgsqzc.supabase.co/storage/v1/object/public/images/ui/spikes-half.png" class="stat-icon" /> ${boss.xp_reward} XP</span>
</div>
${!unlocked ? `<p class="lock-msg"><img src="https://mxvvynnaljmhzxrgsqzc.supabase.co/storage/v1/object/public/images/ui/dial-padlock.png" class="stat-icon" /> Niveau ${boss.min_level} requis</p>` : ''}
      </div>
      ${unlocked ? `<button onclick="startRaid('${boss.id}')"><img src="https://mxvvynnaljmhzxrgsqzc.supabase.co/storage/v1/object/public/images/ui/scalpel-strike.png" class="btn-icon" /> Combattre</button>` : `<img src="https://mxvvynnaljmhzxrgsqzc.supabase.co/storage/v1/object/public/images/ui/dial-padlock.png" class="lock-icon-img" />`}
    `
    container.appendChild(div)
  })
}

window.showBosses = function() {
  document.getElementById('view-bosses').classList.remove('hidden')
  document.getElementById('view-combat').classList.add('hidden')
  document.getElementById('view-result').classList.add('hidden')
}

window.startRaid = async function(bossId) {
  const { data: boss } = await supabase
    .from('bosses')
    .select('*')
    .eq('id', bossId)
    .single()

  currentBoss = boss

  const p = currentProfile
  playerMaxHP = 100 + (p.level * 10) + (p.endurance * 5)
  playerHP = playerMaxHP
  bossMaxHP = boss.hp
  bossHP = boss.hp
  combatTurn = 1
  isDefending = false
  combatXP = 0

  document.getElementById('view-bosses').classList.add('hidden')
  document.getElementById('view-combat').classList.remove('hidden')
  document.getElementById('view-result').classList.add('hidden')

  document.getElementById('combat-boss-name').textContent = boss.name
  document.getElementById('combat-boss-img').innerHTML = boss.image_url
    ? `<img src="${boss.image_url}" />`
    : '👹'

  const logEl = document.getElementById('combat-log')
  if (logEl) logEl.innerHTML = ''

  document.getElementById('combat-actions').style.pointerEvents = 'auto'
  updateCombatUI()
  addLog(`⚔️ Le combat commence contre ${boss.name} !`, 'system')
}

window.combatAction = async function(action) {
  document.getElementById('combat-actions').style.pointerEvents = 'none'

  const p = currentProfile
  let playerDamage = 0
  let logMsg = ''
  isDefending = false

  if (action === 'attack') {
    playerDamage = (p.strength * 2) + Math.floor(Math.random() * 10) + 1
    logMsg = `⚔️ Tu attaques pour ${playerDamage} dégâts !`
  } else if (action === 'defense') {
    isDefending = true
    logMsg = `🛡️ Tu te mets en position défensive !`
  } else if (action === 'skill') {
    playerDamage = p.intelligence * 3 + Math.floor(Math.random() * 15)
    logMsg = `✨ Compétence ! Tu infliges ${playerDamage} dégâts magiques !`
  } else if (action === 'dodge') {
    const dodgeChance = p.agility * 2
    const roll = Math.floor(Math.random() * 100)
    if (roll < dodgeChance) {
      logMsg = `💨 Tu esquives l'attaque du boss !`
      isDefending = true
    } else {
      logMsg = `💨 Tu tentes d'esquiver mais échoues !`
    }
  }

  bossHP = Math.max(0, bossHP - playerDamage)
  addLog(logMsg, 'player')

  if (bossHP <= 0) {
    await endCombat('victory')
    return
  }

  await new Promise(r => setTimeout(r, 800))

  let bossDamage = currentBoss.attack + Math.floor(Math.random() * 10)
  if (isDefending) {
    const reduction = p.endurance * 2
    bossDamage = Math.max(1, bossDamage - reduction)
    addLog(`👹 Le boss attaque pour ${bossDamage} dégâts (réduits) !`, 'boss')
  } else {
    addLog(`👹 Le boss attaque pour ${bossDamage} dégâts !`, 'boss')
  }

  playerHP = Math.max(0, playerHP - bossDamage)
  combatTurn++

  updateCombatUI()

  if (playerHP <= 0) {
    await endCombat('defeat')
    return
  }

  document.getElementById('combat-actions').style.pointerEvents = 'auto'
}

function updateCombatUI() {
  document.getElementById('combat-boss-hp').textContent = `❤️ ${bossHP}/${bossMaxHP}`
  document.getElementById('player-hp-display').textContent = playerHP
  document.getElementById('combat-turn').textContent = combatTurn

  const bossPercent = (bossHP / bossMaxHP) * 100
  document.getElementById('boss-hp-bar').style.width = `${bossPercent}%`

  const playerPercent = (playerHP / playerMaxHP) * 100
  document.getElementById('player-hp-bar').style.width = `${playerPercent}%`
}

function addLog(msg, type) {
  const log = document.getElementById('combat-log')
  const div = document.createElement('div')
  div.className = `log-entry log-${type}`
  div.textContent = msg
  log.appendChild(div)
  log.scrollTop = log.scrollHeight
}

async function endCombat(result) {
  const xpEarned = result === 'victory' ? currentBoss.xp_reward : Math.floor(currentBoss.xp_reward * 0.1)

  await supabase.from('raid_logs').insert({
    user_id: currentUser.id,
    boss_id: currentBoss.id,
    result: result,
    turns: combatTurn,
    xp_earned: xpEarned
  })

  if (xpEarned > 0) await addXP(xpEarned)

  document.getElementById('view-combat').classList.add('hidden')
  document.getElementById('view-result').classList.remove('hidden')

  const isVictory = result === 'victory'
  document.getElementById('result-icon').textContent = isVictory ? '🏆' : '💀'
  document.getElementById('result-title').textContent = isVictory ? 'Victoire !' : 'Défaite...'
  document.getElementById('result-desc').textContent = isVictory
    ? `Tu as vaincu ${currentBoss.name} !`
    : `${currentBoss.name} t'a mis KO...`
  document.getElementById('result-turns').textContent = combatTurn
  document.getElementById('result-xp').textContent = `+${xpEarned} XP`
}

// ===== CLASSEMENT =====
async function loadRanking() {
  const { data: players } = await supabase
    .from('profiles')
    .select('username, level, xp')
    .order('level', { ascending: false })
    .order('xp', { ascending: false })
    .limit(20)

  const container = document.getElementById('ranking-list')
  container.innerHTML = ''

  if (!players || players.length === 0) {
    container.innerHTML = '<p class="empty">Aucun chasseur classé pour l\'instant.</p>'
    return
  }

  const medals = ['🥇', '🥈', '🥉']
  const topClass = ['top1', 'top2', 'top3']

  players.forEach((p, i) => {
    const div = document.createElement('div')
    div.className = `ranking-card ${i < 3 ? topClass[i] : ''}`
    div.innerHTML = `
      <span class="rank-number">${i < 3 ? medals[i] : `#${i + 1}`}</span>
      <div class="rank-info">
        <h4>${p.username}</h4>
        <p>${p.xp} XP total</p>
      </div>
      <span class="rank-level">LVL ${p.level}</span>
    `
    container.appendChild(div)
  })
}

// ===== NAVIGATION =====
window.showSection = function(section) {
  document.querySelectorAll('.section').forEach(s => s.classList.remove('active'))
  document.querySelectorAll('.nav-item').forEach(b => b.classList.remove('active'))
  document.getElementById(`section-${section}`).classList.add('active')
  event.target.closest('.nav-item').classList.add('active')
}

// Déconnexion
window.logout = async function() {
  await supabase.auth.signOut()
  window.location.href = 'index.html'
}

init()