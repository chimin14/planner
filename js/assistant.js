// assistant.js — the planner's assistant.
// For now it runs fully on your device with simple rules (no internet, no account).
// It turns your onboarding answers into a plan and answers questions about your data.
// Later it can be connected to a real AI model (see README).

// Goals you can pick during onboarding. Each one suggests some habits.
const GOAL_OPTIONS = [
  { text: 'Lose weight in a healthy way', area: 'health', habits: ['🚶‍♀️ Walk 20 minutes', '🥤 No sugary drinks'] },
  { text: 'Eat better meals', area: 'health', habits: ['🥗 Eat a fruit or vegetable'] },
  { text: 'Drink more water', area: 'health', habits: [] },
  { text: 'Sleep better', area: 'health', habits: ['📵 Phone away at 23:00'] },
  { text: 'Pray all 5 prayers on time', area: 'rituals', habits: [] },
  { text: 'Read Quran every day', area: 'rituals', habits: ['📖 Read 1 page of Quran'] },
  { text: 'A self-care routine', area: 'rituals', habits: ['🧴 Skincare morning and night'] },
  { text: 'Pass my exams with great grades', area: 'habits', habits: ['📚 Study 45 minutes'] },
  { text: 'Learn a new skill', area: 'habits', habits: ['🎯 Practice my skill 20 minutes'] },
  { text: 'Finish an online course', area: 'habits', habits: ['💻 One lesson of my course'] },
  { text: 'Read 12 books', area: 'habits', habits: ['📕 Read 10 pages'] },
  { text: 'Save money', area: 'habits', habits: ['💸 Write down what I spend'] },
];

const HABIT_OPTIONS = [
  '🚶‍♀️ Walk 20 minutes', '🧘‍♀️ Stretch 10 minutes', '📕 Read 10 pages', '📖 Read 1 page of Quran',
  '📚 Study 45 minutes', '🧴 Skincare morning and night', '📵 Phone away at 23:00', '🥗 Eat a fruit or vegetable',
  '✍️ Journal 3 lines', '🌬️ Breathe 5 minutes', '🛏️ Make my bed', '🗣️ Learn 5 new words',
];

// Words in the wishes text that add extra goals and habits
const WISH_KEYWORDS = [
  { words: ['sleep', 'tired', 'rest'], goal: 'Sleep better', habit: '📵 Phone away at 23:00' },
  { words: ['exam', 'study', 'university', 'school', 'grade'], goal: 'Pass my exams with great grades', habit: '📚 Study 45 minutes' },
  { words: ['weight', 'fit', 'healthy', 'health', 'body', 'gym'], goal: 'Lose weight in a healthy way', habit: '🚶‍♀️ Walk 20 minutes' },
  { words: ['pray', 'prayer', 'quran', 'deen', 'faith', 'allah'], goal: 'Pray all 5 prayers on time', habit: '📖 Read 1 page of Quran' },
  { words: ['stress', 'anxious', 'anxiety', 'calm', 'peace', 'overwhelm'], goal: 'Feel calmer every day', habit: '🌬️ Breathe 5 minutes' },
  { words: ['read', 'book'], goal: 'Read 12 books', habit: '📕 Read 10 pages' },
  { words: ['money', 'save', 'saving'], goal: 'Save money', habit: '💸 Write down what I spend' },
  { words: ['skin', 'self-care', 'selfcare', 'beauty'], goal: 'A self-care routine', habit: '🧴 Skincare morning and night' },
  { words: ['skill', 'learn', 'course', 'language'], goal: 'Learn a new skill', habit: '🎯 Practice my skill 20 minutes' },
];

const AFFIRMATIONS = [
  'Small steps every day become a big life.',
  'You don\'t have to be perfect, only consistent.',
  'Rest is part of the plan, not a break from it.',
  'Today is a fresh page. Write it gently.',
  'You are the author, and the greatest project of your life.',
  'Progress, not pressure.',
  'Be proud of how far you have come.',
];

function affirmationOfTheDay() {
  const day = Math.floor(Date.now() / 86400000);
  return AFFIRMATIONS[day % AFFIRMATIONS.length];
}

// Turns onboarding answers into a plan: { goals, habits, rhythm, focus, message }
function buildPlan(answers) {
  const goals = [...answers.goals];
  const habits = [...answers.habits];
  const wishes = (answers.wishes || '').toLowerCase();

  // Read the wishes and add matching goals and habits
  for (const k of WISH_KEYWORDS) {
    if (k.words.some((w) => wishes.includes(w))) {
      if (!goals.includes(k.goal)) goals.push(k.goal);
      if (!habits.includes(k.habit)) habits.push(k.habit);
    }
  }
  // Each picked goal suggests its own habits
  for (const g of goals) {
    const option = GOAL_OPTIONS.find((o) => o.text === g);
    if (option) option.habits.forEach((h) => { if (!habits.includes(h)) habits.push(h); });
  }
  if (goals.length === 0) goals.push('Build a calm, healthy routine');
  if (habits.length === 0) habits.push('🚶‍♀️ Walk 20 minutes', '✍️ Journal 3 lines');

  // A simple daily rhythm
  const rhythm = {
    Morning: [answers.prayers ? '🌅 Fajr, then a calm start' : '🌅 A calm start, no phone for 15 minutes', '💧 A big glass of water'],
    Afternoon: [answers.prayers ? '🕌 Dhuhr and Asr breaks' : '☀️ A short walk after lunch', '🍎 A healthy snack'],
    Evening: [answers.prayers ? '🌙 Maghrib and Isha' : '🌙 Wind down', '✍️ Tick off today and rest'],
  };
  const studyHabit = habits.find((h) => /study|lesson|skill|read/i.test(h));
  if (studyHabit) rhythm.Afternoon.splice(1, 0, studyHabit);

  const name = answers.name ? `, ${answers.name}` : '';
  return {
    goals: goals.slice(0, 8),
    habits: habits.slice(0, 7),
    rhythm,
    focus: goals.slice(0, 2),
    message: `Here is your plan${name}. I picked ${Math.min(habits.length, 7)} small habits to support ${goals.length === 1 ? 'your goal' : 'your ' + Math.min(goals.length, 8) + ' goals'}. Start gently: focus on the first two goals this month.`,
  };
}

// Answers a question using the data saved in the app.
// It uses helper functions from app.js (dateKey, daysAgo, prayerDone...).
function assistantAnswer(question) {
  const q = question.toLowerCase();
  const s = data.settings;

  if (/weight|kg|kilo/.test(q)) {
    const w = sortedWeights();
    if (w.length === 0) return 'You have not saved a weight yet. Add one in Health ⚖️ and I will follow your progress.';
    const first = w[0], last = w[w.length - 1];
    const diff = (last.kg - first.kg).toFixed(1);
    let text = `Your latest weight is ${last.kg} kg (${last.date}).`;
    if (w.length > 1) text += `\nSince ${first.date} you changed by ${diff > 0 ? '+' : ''}${diff} kg.`;
    if (s.weightGoal) text += `\nYou are ${Math.abs(last.kg - s.weightGoal).toFixed(1)} kg from your goal of ${s.weightGoal} kg.`;
    return text + '\nRemember: slow and steady is the healthy way 💗';
  }

  if (/water|drink/.test(q)) {
    let total = 0;
    for (let i = 0; i < 7; i++) total += data.water[dateKey(daysAgo(i))] || 0;
    const today = data.water[dateKey()] || 0;
    return `Today: ${today} of ${s.waterGoal} glasses.\nLast 7 days: ${(total / 7).toFixed(1)} glasses a day on average.` +
      (today < s.waterGoal ? `\nTry one more glass now 💧` : `\nGoal reached today, well done!`);
  }

  if (/pray|salah|salat|fajr|isha|ritual/.test(q)) {
    let done = 0;
    for (let i = 0; i < 7; i++) done += PRAYER_NAMES.filter((p) => prayerDone(dateKey(daysAgo(i)), p)).length;
    const next = nextPrayer();
    return `This week you marked ${done} of 35 prayers.\nYour streak: ${prayerStreak()} full days.\nNext: ${PRAYER_LABELS[next.name]} at ${timeText(next.time)} 🌙`;
  }

  if (/habit|streak/.test(q)) {
    if (data.habits.length === 0) return 'You have no habits yet. Add some in the Habits tab 🌱';
    const lines = data.habits.map((h) => `${h.name}: ${habitStreak(h.id)} day streak`);
    const best = data.habits.reduce((a, b) => (habitStreak(b.id) > habitStreak(a.id) ? b : a));
    return lines.join('\n') + `\n\nYour strongest habit is "${best.name}". Keep it going!`;
  }

  if (/goal/.test(q)) {
    if (data.goals.length === 0) return 'You have no goals yet. Add one in the Habits tab 🎯';
    const open = data.goals.filter((g) => !g.done);
    return `You have ${open.length} open goals:\n` + open.map((g) => '• ' + g.text).join('\n') +
      `\n\nFocus this month: ${open.slice(0, 2).map((g) => g.text).join(' and ') || 'all done! 🎉'}`;
  }

  if (/week|review|summary|how am i|how did i/.test(q)) {
    return weeklyReview();
  }

  if (/plan|today|day|schedule/.test(q)) {
    const plan = data.plan;
    const left = data.habits.filter((h) => !habitDone(h.id)).map((h) => h.name);
    let text = `Here is your day ✨\n`;
    if (plan && plan.rhythm) {
      for (const part in plan.rhythm) text += `\n${part}: ${plan.rhythm[part].join(', ')}`;
    }
    if (left.length) text += `\n\nStill to do today: ${left.join(', ')}.`;
    const next = nextPrayer();
    text += `\nNext prayer: ${PRAYER_LABELS[next.name]} at ${timeText(next.time)}.`;
    return text;
  }

  if (/sad|tired|stress|motivat|can't|cant|hard/.test(q)) {
    return `${affirmationOfTheDay()}\n\nPick just one tiny thing from your list today. That is enough 💗`;
  }

  if (/new plan|redo|start again|restart/.test(q)) {
    return 'You can create a new plan any time in Settings → "Redo my plan". Your saved history stays.';
  }

  return 'I can help with: your week, your weight, water, prayers, habits, goals or your plan for today. Try one of the buttons below 💫';
}

function weeklyReview() {
  let prayers = 0, water = 0, habitsDone = 0;
  for (let i = 0; i < 7; i++) {
    const k = dateKey(daysAgo(i));
    prayers += PRAYER_NAMES.filter((p) => prayerDone(k, p)).length;
    water += data.water[k] || 0;
    habitsDone += (data.habitLog[k] || []).length;
  }
  const possibleHabits = data.habits.length * 7 || 1;
  const habitPct = Math.round((habitsDone / possibleHabits) * 100);
  let text = `Your last 7 days 🌸\n\n🕌 Prayers: ${prayers}/35\n💧 Water: ${(water / 7).toFixed(1)} glasses a day\n🌱 Habits: ${habitPct}% done`;
  const tips = [];
  if (prayers < 28) tips.push('turn on prayer reminders and aim for one more prayer on time each day');
  if (water / 7 < data.settings.waterGoal) tips.push('keep a bottle next to you to reach your water goal');
  if (habitPct < 60) tips.push('focus on only your 2 easiest habits this week');
  text += tips.length ? `\n\nNext week, try to ${tips.slice(0, 2).join(', and ')}.` : '\n\nAmazing week. Keep this rhythm! 🎉';
  return text;
}
