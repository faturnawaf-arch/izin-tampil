// ================= STATE =================
let mode = 'pvp'; // 'pvp' atau 'ai'
let players = [
  { name: 'Pemain 1', score: 0 },
  { name: 'Pemain 2', score: 0 },
];
let currentPlayer = 0;
let questionsAnswered = 0;
let QUESTIONS_PER_TURN = 5;
let usedQuestions = [];
let currentQuestion = null;
let timer = null;
let timeLeft = 0;
const TIME_LIMIT = 15; // detik per soal
let gameQuestions = [];

// ================= NAVIGASI =================
function showMenu() {
  stopTimer();
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  document.getElementById('menu').classList.add('active');
}

function showRoulette() {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  document.getElementById('roulette').classList.add('active');
}

// ================= ROULETTE =================
let spinDeg = 0;
function spinWheel() {
  const wheel = document.getElementById('wheel');
  spinDeg += 720 + Math.random() * 720;
  wheel.style.transform = `rotate(${spinDeg}deg)`;
  const factBox = document.getElementById('factBox');
  factBox.textContent = 'Memutar... 🎡';
  setTimeout(() => {
    const fact = FUN_FACTS[Math.floor(Math.random() * FUN_FACTS.length)];
    factBox.textContent = fact;
  }, 2500);
}

// ================= START BATTLE =================
function startBattle(selectedMode) {
  mode = selectedMode;
  players = [
    { name: 'Pemain 1', score: 0 },
    { name: selectedMode === 'ai' ? '🤖 AI' : 'Pemain 2', score: 0 },
  ];
  currentPlayer = 0;
  questionsAnswered = 0;
  usedQuestions = [];

  // Ambil 10 soal acak (5 per pemain)
  gameQuestions = [...QUESTIONS].sort(() => Math.random() - 0.5).slice(0, 10);

  document.getElementById('p1Name').textContent = players[0].name;
  document.getElementById('p2Name').textContent = players[1].name;
  document.getElementById('p1Score').textContent = '0';
  document.getElementById('p2Score').textContent = '0';

  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  document.getElementById('battle').classList.add('active');

  nextQuestion();
}

// ================= GILIRAN & SOAL =================
function nextQuestion() {
  // Cek apakah giliran udah 5 soal → ganti pemain
  if (questionsAnswered >= QUESTIONS_PER_TURN && currentPlayer === 0) {
    currentPlayer = 1;
    questionsAnswered = 0;
  } else if (questionsAnswered >= QUESTIONS_PER_TURN && currentPlayer === 1) {
    // selesai 2 giliran
    endBattle();
    return;
  }

  // Ambil soal berikutnya
  currentQuestion = gameQuestions.shift();
  if (!currentQuestion) { endBattle(); return; }

  // Update UI
  document.getElementById('turnLabel').textContent =
    `Giliran: ${players[currentPlayer].name}`;
  document.getElementById('progressLabel').textContent =
    `Soal ${questionsAnswered + 1} / ${QUESTIONS_PER_TURN}`;
  document.getElementById('qCategory').textContent = currentQuestion.cat;
  document.getElementById('qText').textContent = currentQuestion.q;
  document.getElementById('feedback').className = 'feedback';
  document.getElementById('feedback').textContent = '';

  // Highlight pemain aktif
  document.getElementById('p1Box').classList.toggle('active', currentPlayer === 0);
  document.getElementById('p2Box').classList.toggle('active', currentPlayer === 1);

  // Reset input
  const input = document.getElementById('answerInput');
  input.value = '';
  input.disabled = false;
  input.focus();

  startTimer();

  // Kalau mode AI dan giliran AI → jawab otomatis
  if (mode === 'ai' && currentPlayer === 1) {
    setTimeout(() => {
      if (!currentQuestion) return;
      input.disabled = true;
      const correct = currentQuestion.a[0];
      // AI punya peluang 70% jawab benar
      const isCorrect = Math.random() < 0.7;
      if (isCorrect) {
        submitAnswer(correct);
      } else {
        submitAnswer('salah');
      }
    }, 1500 + Math.random() * 2000);
  }
}

// ================= TIMER =================
function startTimer() {
  stopTimer();
  timeLeft = TIME_LIMIT;
  const fill = document.getElementById('timerFill');
  fill.style.width = '100%';

  timer = setInterval(() => {
    timeLeft -= 0.1;
    const pct = Math.max(0, (timeLeft / TIME_LIMIT) * 100);
    fill.style.width = pct + '%';

    if (timeLeft <= 0) {
      stopTimer();
      if (document.getElementById('answerInput').disabled) return;
      submitAnswer('', true); // timeout
    }
  }, 100);
}

function stopTimer() {
  if (timer) { clearInterval(timer); timer = null; }
}

// ================= LEVENSHTEIN DISTANCE =================
function levenshtein(a, b) {
  a = a.toLowerCase().trim();
  b = b.toLowerCase().trim();
  const m = a.length, n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
    }
  }
  return dp[m][n];
}

function similarity(a, b) {
  a = a.toLowerCase().trim();
  b = b.toLowerCase().trim();
  const maxLen = Math.max(a.length, b.length);
  if (maxLen === 0) return 1;
  const dist = levenshtein(a, b);
  return 1 - dist / maxLen;
}

// ================= SUBMIT JAWABAN =================
function submitAnswer(forcedAnswer = null, isTimeout = false) {
  if (document.getElementById('answerInput').disabled) return;
  stopTimer();

  const input = document.getElementById('answerInput');
  const userAnswer = forcedAnswer !== null ? forcedAnswer : input.value;
  input.disabled = true;

  const aliases = currentQuestion.a;
  let bestSim = 0;
  let matchedAlias = aliases[0];

  aliases.forEach(alias => {
    const sim = similarity(userAnswer, alias);
    if (sim > bestSim) { bestSim = sim; matchedAlias = alias; }
  });

  const baseScore = 100;
  const timeBonus = Math.max(0, Math.round((timeLeft / TIME_LIMIT) * 50));
  const finalScore = (baseScore + timeBonus) * bestSim;

  const feedback = document.getElementById('feedback');

  if (isTimeout) {
    feedback.className = 'feedback wrong';
    feedback.textContent = `⏰ Waktu habis! Jawaban benar: ${matchedAlias}`;
    // kalau mode AI dan giliran AI, waktu habis = 0
  } else if (bestSim < 0.5) {
    feedback.className = 'feedback wrong';
    feedback.textContent =
      `❌ Salah. Jawaban benar: ${matchedAlias} (kemiripan ${(bestSim * 100).toFixed(0)}%)`;
    // skor 0
  } else if (bestSim === 1) {
    players[currentPlayer].score += Math.round(finalScore);
    updateScoreUI();
    feedback.className = 'feedback correct';
    feedback.textContent =
      `✅ Benar! +${Math.round(finalScore)} poin (bonus waktu: ${timeBonus})`;
  } else {
    players[currentPlayer].score += Math.round(finalScore);
    updateScoreUI();
    feedback.className = 'feedback info';
    feedback.textContent =
      `⚠️ Hampir benar! "${userAnswer}" mirip "${matchedAlias}" (${(bestSim * 100).toFixed(0)}%). +${Math.round(finalScore)} poin.`;
  }

  questionsAnswered++;

  // Lanjut ke soal berikutnya setelah 2 detik
  setTimeout(() => {
    if (currentPlayer === 1 && questionsAnswered >= QUESTIONS_PER_TURN) {
      endBattle();
    } else {
      nextQuestion();
    }
  }, 2000);
}

function updateScoreUI() {
  document.getElementById('p1Score').textContent = players[0].score;
  document.getElementById('p2Score').textContent = players[1].score;
}

// ================= END BATTLE =================
function endBattle() {
  stopTimer();
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  document.getElementById('result').classList.add('active');

  let resultText = '';
  if (players[0].score > players[1].score) {
    resultText = `🏆 ${players[0].name} menang!`;
  } else if (players[1].score > players[0].score) {
    resultText = `🏆 ${players[1].name} menang!`;
  } else {
    resultText = '🤝 Seri!';
  }

  document.getElementById('resultBox').innerHTML = `
    <div>${resultText}</div>
    <div>${players[0].name}: <b>${players[0].score}</b></div>
    <div>${players[1].name}: <b>${players[1].score}</b></div>
    <button onclick="showMenu()">Main Lagi</button>
  `;
}

// ================= ENTER =================
document.addEventListener('keydown', e => {
  if (e.key === 'Enter' && document.getElementById('battle').classList.contains('active')) {
    const input = document.getElementById('answerInput');
    if (!input.disabled) submitAnswer();
  }
});