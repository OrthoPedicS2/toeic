// TOEIC Quiz Application Logic

// ================= STATE MANAGEMENT =================
let state = {
  sentences: [],          // Loaded from QUIZ_DATA
  categories: [],         // Extracted categories
  allTargetWords: [],     // All underlined vocabulary words (for quiz distractors)
  
  // User Progress (Persisted in LocalStorage)
  user: {
    doneSentences: [],    // Array of completed sentence IDs
    incorrectList: [],    // Array of { sentenceId, targetWord }
    stats: {
      totalSolved: 0,
      correctSolved: 0
    }
  },
  
  // Active Study Session State
  study: {
    currentCategory: 'all',
    sentenceIds: [],
    currentIndex: 0
  },
  
  // Active Quiz Session State
  quiz: {
    range: 'all',         // 'all', 'category', 'incorrect'
    selectedCategory: '',
    totalCount: 10,
    questionsQueue: [],   // Array of { sentence, targetWord, blankedText }
    currentIndex: 0,
    correctCount: 0,
    incorrectCount: 0,
    currentQuestionSolved: false
  }
};

// ================= INITIALIZATION =================
document.addEventListener('DOMContentLoaded', () => {
  initApp();
  setupEventListeners();
});

function initApp() {
  // 1. Load data from QUIZ_DATA (global variable in quiz_data.js)
  if (typeof QUIZ_DATA !== 'undefined') {
    state.sentences = QUIZ_DATA;
  } else {
    console.error("QUIZ_DATA is not defined. Make sure quiz_data.js is loaded.");
    state.sentences = [];
  }
  
  // 2. Load user state from LocalStorage
  loadUserState();
  
  // 3. Extract unique categories and all target words
  const cats = new Set();
  const words = new Set();
  state.sentences.forEach(s => {
    if (s.category && s.category !== 'Unknown') {
      cats.add(s.category);
    }
    if (s.underlines && s.underlines.length > 0) {
      s.underlines.forEach(w => words.add(w.trim()));
    }
  });
  state.categories = Array.from(cats).sort();
  state.allTargetWords = Array.from(words);
  
  // 4. Populate category selectors
  populateSelectors();
  
  // 5. Render Dashboard
  renderDashboard();
  
  // 6. Update global badges and headers
  updateGlobalStatsUI();
}

function loadUserState() {
  const savedUser = localStorage.getItem('toeic_voca_quiz_user');
  if (savedUser) {
    try {
      const parsed = JSON.parse(savedUser);
      state.user = {
        doneSentences: parsed.doneSentences || [],
        incorrectList: parsed.incorrectList || [],
        stats: parsed.stats || { totalSolved: 0, correctSolved: 0 }
      };
    } catch (e) {
      console.error("Error parsing user state from localStorage:", e);
    }
  }
}

function saveUserState() {
  localStorage.setItem('toeic_voca_quiz_user', JSON.stringify(state.user));
  updateGlobalStatsUI();
}

function updateGlobalStatsUI() {
  // Update badge count
  const badge = document.getElementById('incorrect-badge');
  badge.textContent = state.user.incorrectList.length;
  
  // Update header progress
  const total = state.sentences.length;
  const done = state.user.doneSentences.length;
  const progressPercent = total > 0 ? Math.round((done / total) * 100) : 0;
  document.getElementById('header-progress').textContent = `${progressPercent}%`;
  
  // Update header accuracy
  const totalSolved = state.user.stats.totalSolved;
  const correct = state.user.stats.correctSolved;
  const accuracyPercent = totalSolved > 0 ? Math.round((correct / totalSolved) * 100) : 0;
  document.getElementById('header-accuracy').textContent = `${accuracyPercent}%`;
  
  // Update setup screen incorrect count
  const setupIncorrectCount = document.getElementById('quiz-incorrect-count');
  if (setupIncorrectCount) {
    setupIncorrectCount.textContent = state.user.incorrectList.length;
  }
}

function populateSelectors() {
  // Study Category Select
  const studySelect = document.getElementById('study-category-select');
  studySelect.innerHTML = '<option value="all">전체 예문</option>';
  state.categories.forEach(cat => {
    const opt = document.createElement('option');
    opt.value = cat;
    opt.textContent = cat;
    studySelect.appendChild(opt);
  });
  
  // Quiz Category Select
  const quizSelect = document.getElementById('quiz-category-select');
  quizSelect.innerHTML = '';
  state.categories.forEach(cat => {
    const opt = document.createElement('option');
    opt.value = cat;
    opt.textContent = cat;
    quizSelect.appendChild(opt);
  });
}

// ================= NAVIGATION =================
function switchTab(tabId) {
  // Remove active classes
  document.querySelectorAll('.menu-item').forEach(btn => btn.classList.remove('active'));
  document.querySelectorAll('.tab-panel').forEach(panel => panel.classList.remove('active'));
  
  // Add active classes
  const targetMenuBtn = document.querySelector(`.menu-item[data-tab="${tabId}"]`);
  if (targetMenuBtn) targetMenuBtn.classList.add('active');
  
  const targetPanel = document.getElementById(`tab-${tabId}`);
  if (targetPanel) targetPanel.classList.add('active');
  
  // Page Title Update
  const titles = {
    dashboard: '📊 학습 대시보드',
    study: '📖 예문 학습 모드',
    quiz: '🧩 퀴즈 풀기 모드',
    notes: '📓 나만의 오답노트'
  };
  document.getElementById('page-title').textContent = titles[tabId] || '토익 퀴즈';
  
  // Tab change handlers
  if (tabId === 'dashboard') {
    renderDashboard();
  } else if (tabId === 'study') {
    initStudyTab();
  } else if (tabId === 'quiz') {
    initQuizTab();
  } else if (tabId === 'notes') {
    renderIncorrectNotes();
  }
}

// ================= 1. DASHBOARD PANEL =================
function renderDashboard() {
  const total = state.sentences.length;
  const done = state.user.doneSentences.length;
  const incorrectCount = state.user.incorrectList.length;
  const studyPercent = total > 0 ? Math.round((done / total) * 100) : 0;
  
  document.getElementById('total-sentences-val').textContent = total;
  document.getElementById('study-progress-val').textContent = `${done} / ${total}`;
  document.getElementById('study-percent').textContent = `${studyPercent}%`;
  document.getElementById('incorrect-words-val').textContent = incorrectCount;
  
  // Populate Categories Grid
  const grid = document.getElementById('dashboard-categories');
  grid.innerHTML = '';
  
  state.categories.forEach(cat => {
    // Count total sentences in this category
    const catSentences = state.sentences.filter(s => s.category === cat);
    const catTotal = catSentences.length;
    // Count done sentences in this category
    const catDone = catSentences.filter(s => state.user.doneSentences.includes(s.id)).length;
    
    const card = document.createElement('div');
    card.className = 'card glass category-pill-card';
    card.innerHTML = `
      <h4>${cat}</h4>
      <span>${catDone} / ${catTotal} 완료</span>
    `;
    card.addEventListener('click', () => {
      // Go to study tab with this category pre-selected
      state.study.currentCategory = cat;
      switchTab('study');
    });
    grid.appendChild(card);
  });
}

// ================= 2. STUDY MODE =================
function initStudyTab() {
  const studySelect = document.getElementById('study-category-select');
  studySelect.value = state.study.currentCategory;
  
  loadStudyList();
}

function loadStudyList() {
  const cat = state.study.currentCategory;
  
  // Filter sentences by category
  let filtered = [];
  if (cat === 'all') {
    filtered = state.sentences;
  } else {
    filtered = state.sentences.filter(s => s.category === cat);
  }
  
  state.study.sentenceIds = filtered.map(s => s.id);
  
  // Adjust index if out of bounds
  if (state.study.currentIndex >= state.study.sentenceIds.length) {
    state.study.currentIndex = 0;
  }
  
  // Build sidebar list
  const sidebarList = document.getElementById('study-sentence-list');
  sidebarList.innerHTML = '';
  
  filtered.forEach((s, idx) => {
    const btn = document.createElement('button');
    btn.className = `sentence-item ${idx === state.study.currentIndex ? 'active' : ''}`;
    
    // Status indicator
    const isDone = state.user.doneSentences.includes(s.id);
    btn.innerHTML = `${isDone ? '✅ ' : '📄 '} [P.${s.page}] ${s.english}`;
    
    btn.addEventListener('click', () => {
      state.study.currentIndex = idx;
      renderCurrentStudySentence();
      // Update active list style
      document.querySelectorAll('.sentence-item').forEach(item => item.classList.remove('active'));
      btn.classList.add('active');
    });
    sidebarList.appendChild(btn);
  });
  
  renderCurrentStudySentence();
}

function renderCurrentStudySentence() {
  if (state.study.sentenceIds.length === 0) {
    // Show empty state
    return;
  }
  
  const sentenceId = state.study.sentenceIds[state.study.currentIndex];
  const sentence = state.sentences.find(s => s.id === sentenceId);
  
  if (!sentence) return;
  
  // Unflip the card first
  document.getElementById('study-flip-card').classList.remove('flipped');
  
  // Update page labels
  document.getElementById('study-tag-category').textContent = sentence.category;
  document.getElementById('study-tag-page').textContent = `Page ${sentence.page}`;
  
  // Highlight underlines in English sentence
  let engText = sentence.english;
  sentence.underlines.forEach(u => {
    // Escape regex characters
    const escaped = u.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&');
    const regex = new RegExp('\\b' + escaped + '\\b', 'gi');
    
    if (regex.test(engText)) {
      engText = engText.replace(regex, `<span class="highlight">${u}</span>`);
    } else {
      // Fallback if boundary check fails
      const directRegex = new RegExp(escaped, 'gi');
      engText = engText.replace(directRegex, `<span class="highlight">${u}</span>`);
    }
  });
  document.getElementById('study-english-text').innerHTML = engText;
  
  // Set Korean translation (split by / and joined by <br> for neat line breaks)
  const korHtml = sentence.korean.split('/').map(part => part.trim()).filter(part => part).join('<br>');
  document.getElementById('study-korean-text').innerHTML = korHtml;
  
  // Set target word list details
  const wordDetails = document.getElementById('study-word-meanings');
  if (sentence.underlines && sentence.underlines.length > 0) {
    wordDetails.innerHTML = `<strong>주요 어휘:</strong> ${sentence.underlines.join(', ')}`;
  } else {
    wordDetails.innerHTML = '';
  }
  
  // Update study completed checkbox
  const check = document.getElementById('study-done-check');
  check.checked = state.user.doneSentences.includes(sentence.id);
  
  // Highlight sidebar item
  const items = document.querySelectorAll('.sentence-item');
  items.forEach((item, idx) => {
    if (idx === state.study.currentIndex) {
      item.classList.add('active');
      // Scroll sidebar into view
      item.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    } else {
      item.classList.remove('active');
    }
  });
}

function handleDoneCheck(isChecked) {
  const sentenceId = state.study.sentenceIds[state.study.currentIndex];
  
  if (isChecked) {
    if (!state.user.doneSentences.includes(sentenceId)) {
      state.user.doneSentences.push(sentenceId);
    }
  } else {
    state.user.doneSentences = state.user.doneSentences.filter(id => id !== sentenceId);
  }
  
  saveUserState();
  
  // Update current list item icon
  const activeBtn = document.querySelector('.sentence-item.active');
  if (activeBtn) {
    const sentence = state.sentences.find(s => s.id === sentenceId);
    activeBtn.innerHTML = `${isChecked ? '✅ ' : '📄 '} [P.${sentence.page}] ${sentence.english}`;
  }
}

// ================= 3. QUIZ MODE =================
function initQuizTab() {
  // Show Setup, Hide Active/Summary
  document.getElementById('quiz-setup').style.display = 'block';
  document.getElementById('quiz-active').style.display = 'none';
  document.getElementById('quiz-summary').style.display = 'none';
  
  // Update setup states
  const startBtn = document.getElementById('start-quiz-btn');
  const incorrectRadio = document.querySelector('input[name="quiz-range"][value="incorrect"]');
  const incorrectLabel = document.getElementById('quiz-range-incorrect-label');
  
  const noteCount = state.user.incorrectList.length;
  document.getElementById('quiz-incorrect-count').textContent = noteCount;
  
  if (noteCount === 0) {
    incorrectRadio.disabled = true;
    incorrectLabel.style.opacity = '0.5';
    // If incorrect was selected, revert to all
    if (incorrectRadio.checked) {
      document.querySelector('input[name="quiz-range"][value="all"]').checked = true;
    }
  } else {
    incorrectRadio.disabled = false;
    incorrectLabel.style.opacity = '1';
  }
  
  toggleQuizCategoryGroup();
}

function toggleQuizCategoryGroup() {
  const range = document.querySelector('input[name="quiz-range"]:checked').value;
  const group = document.getElementById('quiz-category-select-group');
  if (range === 'category') {
    group.style.display = 'block';
  } else {
    group.style.display = 'none';
  }
}

function buildQuizQueue() {
  const range = document.querySelector('input[name="quiz-range"]:checked').value;
  const countSelect = document.getElementById('quiz-count-select').value;
  
  let candidates = [];
  
  if (range === 'all') {
    // All sentences that have underlined words
    candidates = state.sentences.filter(s => s.underlines && s.underlines.length > 0);
  } else if (range === 'category') {
    const cat = document.getElementById('quiz-category-select').value;
    candidates = state.sentences.filter(s => s.category === cat && s.underlines && s.underlines.length > 0);
  } else if (range === 'incorrect') {
    // For incorrect, we construct questions directly from the incorrect list
    state.user.incorrectList.forEach(item => {
      const sentenceObj = state.sentences.find(s => s.id === item.sentenceId);
      if (sentenceObj) {
        candidates.push({
          ...sentenceObj,
          quizTarget: item.targetWord // Specific target word
        });
      }
    });
  }
  
  // Shuffle candidate list
  shuffleArray(candidates);
  
  // Build queue of { sentence, targetWord, blankedText }
  // A sentence might have multiple underlined words.
  // If it's not incorrect mode, we generate a question for EACH underlined word in the sentence (up to the size limit)
  let queue = [];
  
  candidates.forEach(c => {
    if (range === 'incorrect') {
      // Incorrect mode already specifies the quizTarget
      const blanked = getBlankedSentence(c.english, c.quizTarget);
      queue.push({
        sentence: c,
        targetWord: c.quizTarget,
        blankedText: blanked
      });
    } else {
      // Standard mode: add a question for each underline in the sentence
      c.underlines.forEach(u => {
        const blanked = getBlankedSentence(c.english, u);
        queue.push({
          sentence: c,
          targetWord: u,
          blankedText: blanked
        });
      });
    }
  });
  
  // Shuffle the final queue so multiple words from the same sentence don't necessarily appear consecutively
  shuffleArray(queue);
  
  // Cap the size
  if (countSelect !== 'all') {
    const limit = parseInt(countSelect, 10);
    queue = queue.slice(0, limit);
  }
  
  state.quiz.questionsQueue = queue;
  state.quiz.totalCount = queue.length;
  state.quiz.currentIndex = 0;
  state.quiz.correctCount = 0;
  state.quiz.incorrectCount = 0;
}

function getBlankedSentence(sentence, targetWord) {
  // Replace targetWord with HTML span, ensuring case insensitivity and word boundaries
  const escaped = targetWord.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&');
  const regex = new RegExp('\\b' + escaped + '\\b', 'gi');
  
  if (regex.test(sentence)) {
    return sentence.replace(regex, '<span class="blank">[ _____ ]</span>');
  } else {
    // direct fallback if word boundaries aren't matching
    const directRegex = new RegExp(escaped, 'gi');
    return sentence.replace(directRegex, '<span class="blank">[ _____ ]</span>');
  }
}

function startQuiz() {
  buildQuizQueue();
  
  if (state.quiz.questionsQueue.length === 0) {
    alert("퀴즈 출제 가능한 예문이 없습니다!");
    return;
  }
  
  // Toggle Views
  document.getElementById('quiz-setup').style.display = 'none';
  document.getElementById('quiz-active').style.display = 'block';
  document.getElementById('quiz-summary').style.display = 'none';
  
  renderQuizQuestion();
}

function renderQuizQuestion() {
  state.quiz.currentQuestionSolved = false;
  
  const q = state.quiz.questionsQueue[state.quiz.currentIndex];
  
  // Meta tags
  document.getElementById('quiz-tag-category').textContent = q.sentence.category;
  document.getElementById('quiz-tag-page').textContent = `Page ${q.sentence.page}`;
  
  // Progress Bar
  const progressPercent = ((state.quiz.currentIndex + 1) / state.quiz.totalCount) * 100;
  document.getElementById('quiz-progress-bar').style.width = `${progressPercent}%`;
  document.getElementById('quiz-current-idx').textContent = state.quiz.currentIndex + 1;
  document.getElementById('quiz-total-count').textContent = state.quiz.totalCount;
  
  // English sentence with blank
  document.getElementById('quiz-english-text').innerHTML = q.blankedText;
  
  // Hide commentary
  document.getElementById('quiz-commentary').style.display = 'none';
  
  // Generate choices
  const choices = generateChoices(q.targetWord);
  
  // Render choices
  const container = document.getElementById('quiz-choices-container');
  container.innerHTML = '';
  
  choices.forEach(c => {
    const btn = document.createElement('button');
    btn.className = 'choice-btn';
    btn.innerHTML = `<span class="bullet">⚪</span> ${c}`;
    btn.addEventListener('click', () => handleChoiceSelect(btn, c, q.targetWord));
    container.appendChild(btn);
  });
}

function generateChoices(correctAnswer) {
  // Correct answer is one choice
  const choices = [correctAnswer];
  
  // Select 3 unique distractors from the global pool
  // Filter out any target words that match the correct answer case-insensitively
  const potentialDistractors = state.allTargetWords.filter(w => w.toLowerCase() !== correctAnswer.toLowerCase());
  
  shuffleArray(potentialDistractors);
  
  let added = 0;
  for (let i = 0; i < potentialDistractors.length; i++) {
    const w = potentialDistractors[i];
    // Avoid duplicates
    if (!choices.includes(w) && added < 3) {
      choices.push(w);
      added++;
    }
  }
  
  // If we don't have enough distractors (shouldn't happen with 184 sentences), pad with fallbacks
  while (choices.length < 4) {
    choices.push(`voca_${choices.length}`);
  }
  
  // Shuffle the choices so correct answer position is random
  shuffleArray(choices);
  
  return choices;
}

function handleChoiceSelect(selectedBtn, chosenValue, correctValue) {
  if (state.quiz.currentQuestionSolved) return;
  state.quiz.currentQuestionSolved = true;
  
  const q = state.quiz.questionsQueue[state.quiz.currentIndex];
  const isCorrect = chosenValue.toLowerCase() === correctValue.toLowerCase();
  
  // Update state stats
  state.user.stats.totalSolved++;
  if (isCorrect) {
    state.quiz.correctCount++;
    state.user.stats.correctSolved++;
    
    selectedBtn.classList.add('correct');
    selectedBtn.querySelector('.bullet').textContent = '✅';
  } else {
    state.quiz.incorrectCount++;
    
    selectedBtn.classList.add('incorrect');
    selectedBtn.querySelector('.bullet').textContent = '❌';
    
    // Highlight correct answer in green
    document.querySelectorAll('.choice-btn').forEach(btn => {
      const text = btn.textContent.replace('⚪', '').trim();
      if (text.toLowerCase() === correctValue.toLowerCase()) {
        btn.classList.add('correct');
        btn.querySelector('.bullet').textContent = '✅';
      }
    });
    
    // Add to incorrect notes list (avoid duplicate)
    const exists = state.user.incorrectList.some(item => item.sentenceId === q.sentence.id && item.targetWord.toLowerCase() === q.targetWord.toLowerCase());
    if (!exists) {
      state.user.incorrectList.push({
        sentenceId: q.sentence.id,
        targetWord: q.targetWord
      });
    }
  }
  
  // Disable all choice buttons
  document.querySelectorAll('.choice-btn').forEach(btn => btn.classList.add('disabled'));
  
  saveUserState();
  
  // Display Commentary
  showCommentary(isCorrect, q);
}

function showCommentary(isCorrect, q) {
  const commentary = document.getElementById('quiz-commentary');
  const indicator = document.getElementById('quiz-result-indicator');
  const icon = document.getElementById('quiz-result-icon');
  const title = document.getElementById('quiz-result-title');
  
  if (isCorrect) {
    commentary.className = 'card glass commentary-panel correct-border';
    indicator.className = 'result-indicator correct';
    icon.textContent = '✅';
    title.textContent = '정답입니다!';
  } else {
    commentary.className = 'card glass commentary-panel incorrect-border';
    indicator.className = 'result-indicator incorrect';
    icon.textContent = '❌';
    title.textContent = '오답입니다!';
  }
  
  // Underline target word in full English sentence
  let fullEng = q.sentence.english;
  const escaped = q.targetWord.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&');
  const regex = new RegExp('\\b' + escaped + '\\b', 'gi');
  
  if (regex.test(fullEng)) {
    fullEng = fullEng.replace(regex, `<strong class="text-blue">${q.targetWord}</strong>`);
  } else {
    const directRegex = new RegExp(escaped, 'gi');
    fullEng = fullEng.replace(directRegex, `<strong class="text-blue">${q.targetWord}</strong>`);
  }
  
  // Set Korean translation (split by / and joined by <br> for neat line breaks)
  const korHtml = q.sentence.korean.split('/').map(part => part.trim()).filter(part => part).join('<br>');
  document.getElementById('quiz-full-korean').innerHTML = korHtml;
  
  commentary.style.display = 'block';
  
  // Scroll commentary into view smoothly
  commentary.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function handleNextQuizQuestion() {
  state.quiz.currentIndex++;
  
  if (state.quiz.currentIndex < state.quiz.totalCount) {
    renderQuizQuestion();
  } else {
    showQuizSummary();
  }
}

function showQuizSummary() {
  document.getElementById('quiz-active').style.display = 'none';
  document.getElementById('quiz-summary').style.display = 'block';
  
  const correct = state.quiz.correctCount;
  const incorrect = state.quiz.incorrectCount;
  const total = state.quiz.totalCount;
  const accuracy = total > 0 ? Math.round((correct / total) * 100) : 0;
  
  document.getElementById('summary-correct').textContent = correct;
  document.getElementById('summary-incorrect').textContent = incorrect;
  document.getElementById('summary-accuracy').textContent = `${accuracy}%`;
}

// ================= 4. INCORRECT NOTES PANEL =================
function renderIncorrectNotes() {
  const container = document.getElementById('incorrect-notes-container');
  const emptyState = document.getElementById('notes-empty-state');
  const quizNotesBtn = document.getElementById('btn-quiz-incorrect');
  
  const notes = state.user.incorrectList;
  
  if (notes.length === 0) {
    emptyState.style.display = 'block';
    container.innerHTML = '';
    quizNotesBtn.style.display = 'none';
    return;
  }
  
  emptyState.style.display = 'none';
  quizNotesBtn.style.display = 'inline-flex';
  
  container.innerHTML = '';
  
  notes.forEach((item, index) => {
    const sentence = state.sentences.find(s => s.id === item.sentenceId);
    if (!sentence) return;
    
    // Highlight the incorrect word in the english sentence
    let engText = sentence.english;
    const escaped = item.targetWord.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&');
    const regex = new RegExp('\\b' + escaped + '\\b', 'gi');
    
    if (regex.test(engText)) {
      engText = engText.replace(regex, `<span class="incorrect-word-highlight">${item.targetWord}</span>`);
    } else {
      const directRegex = new RegExp(escaped, 'gi');
      engText = engText.replace(directRegex, `<span class="incorrect-word-highlight">${item.targetWord}</span>`);
    }
    
    const card = document.createElement('div');
    card.className = 'card glass note-item';
    card.innerHTML = `
      <div class="note-header">
        <div class="quiz-meta">
          <span class="tag">${sentence.category}</span>
          <span class="page-num">Page ${sentence.page}</span>
        </div>
        <button class="note-btn-remove" onclick="removeIncorrectNote(${index})">🗑️ 삭제</button>
      </div>
      <div class="note-body">
        <p class="note-eng">${engText}</p>
        <p class="note-kor">${sentence.korean.split('/').map(part => part.trim()).filter(part => part).join('<br>')}</p>
      </div>
    `;
    container.appendChild(card);
  });
}

function removeIncorrectNote(index) {
  state.user.incorrectList.splice(index, 1);
  saveUserState();
  renderIncorrectNotes();
}

function clearAllIncorrectNotes() {
  if (confirm("오답노트의 모든 단어를 지우시겠습니까?")) {
    state.user.incorrectList = [];
    saveUserState();
    renderIncorrectNotes();
  }
}

function startIncorrectQuizDirectly() {
  // Switch to quiz tab and select incorrect range
  switchTab('quiz');
  
  // Programmatically check incorrect radio and trigger start
  document.querySelector('input[name="quiz-range"][value="incorrect"]').checked = true;
  toggleQuizCategoryGroup();
  startQuiz();
}

// ================= UTILS =================
function shuffleArray(array) {
  for (let i = array.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [array[i], array[j]] = [array[j], array[i]];
  }
}

// ================= EVENT LISTENERS =================
function setupEventListeners() {
  // Sidebar Tabs switching
  document.querySelectorAll('.menu-item').forEach(btn => {
    btn.addEventListener('click', () => {
      const tabId = btn.getAttribute('data-tab');
      switchTab(tabId);
    });
  });
  
  // Theme Toggle Button
  const themeBtn = document.getElementById('theme-btn');
  themeBtn.addEventListener('click', () => {
    document.body.classList.toggle('light-theme');
    document.body.classList.toggle('dark-theme');
    const isLight = document.body.classList.contains('light-theme');
    themeBtn.textContent = isLight ? '☀️' : '🌙';
  });
  
  // --- Study Panel ---
  const studyCategorySelect = document.getElementById('study-category-select');
  studyCategorySelect.addEventListener('change', (e) => {
    state.study.currentCategory = e.target.value;
    state.study.currentIndex = 0;
    loadStudyList();
  });
  
  // Flash card Flip
  const flipCard = document.getElementById('study-flip-card');
  flipCard.addEventListener('click', () => {
    flipCard.classList.toggle('flipped');
  });
  
  // Study Next/Prev Buttons
  document.getElementById('study-prev-btn').addEventListener('click', () => {
    if (state.study.sentenceIds.length === 0) return;
    state.study.currentIndex = (state.study.currentIndex - 1 + state.study.sentenceIds.length) % state.study.sentenceIds.length;
    renderCurrentStudySentence();
  });
  
  document.getElementById('study-next-btn').addEventListener('click', () => {
    if (state.study.sentenceIds.length === 0) return;
    state.study.currentIndex = (state.study.currentIndex + 1) % state.study.sentenceIds.length;
    renderCurrentStudySentence();
  });
  
  // Study checkbox completed
  document.getElementById('study-done-check').addEventListener('change', (e) => {
    handleDoneCheck(e.target.checked);
  });
  
  // --- Quiz Panel ---
  // Radio button change toggle category selection group
  document.querySelectorAll('input[name="quiz-range"]').forEach(radio => {
    radio.addEventListener('change', () => {
      toggleQuizCategoryGroup();
    });
  });
  
  // Start Quiz
  document.getElementById('start-quiz-btn').addEventListener('click', () => {
    startQuiz();
  });
  
  // Next Quiz Question
  document.getElementById('quiz-next-btn').addEventListener('click', () => {
    handleNextQuizQuestion();
  });
  
  // Retry Quiz
  document.getElementById('quiz-retry-btn').addEventListener('click', () => {
    startQuiz();
  });
  
  // --- Incorrect Note Panel ---
  document.getElementById('btn-clear-incorrect').addEventListener('click', () => {
    clearAllIncorrectNotes();
  });
  
  document.getElementById('btn-quiz-incorrect').addEventListener('click', () => {
    startIncorrectQuizDirectly();
  });
}
