// Lógica pura del módulo de Trivia (estado, normalización, ranking y vistas seguras).
// El servidor oculta `answer` a /pantalla y /jugador mientras la pregunta está abierta.

import { TRIVIA_TIMING, triviaDurationFor, triviaPointsFor } from '../public/js/shared.js';
import { TRIVIA_QUESTIONS } from '../public/js/trivia-data.js';

export const TRIVIA_PHASES = ['idle', 'question', 'revealed', 'podium'];

export function initialTrivia(durationSec = TRIVIA_TIMING.defaultSec, durationMode = 'auto') {
  const sec = clampDuration(durationSec);
  return {
    phase: 'idle',
    questionIndex: -1,
    durationMode: durationMode === 'fixed' ? 'fixed' : 'auto',
    durationSec: sec,
    startedAt: null,
    endsAt: null,
    played: [],
    answers: {},
    lastResult: null,
    scores: {},
  };
}

export function clampDuration(value) {
  const n = Math.trunc(Number(value));
  if (!Number.isFinite(n)) return TRIVIA_TIMING.defaultSec;
  return Math.min(TRIVIA_TIMING.maxSec, Math.max(TRIVIA_TIMING.minSec, n));
}

export function normalizeTrivia(raw) {
  const base = initialTrivia();
  if (!raw || typeof raw !== 'object') return base;
  const phase = TRIVIA_PHASES.includes(raw.phase) ? raw.phase : 'idle';
  const maxIdx = TRIVIA_QUESTIONS.length - 1;
  const questionIndex = Number.isInteger(raw.questionIndex) && raw.questionIndex >= -1 && raw.questionIndex <= maxIdx
    ? raw.questionIndex
    : -1;
  const played = Array.isArray(raw.played)
    ? [...new Set(raw.played.filter((i) => Number.isInteger(i) && i >= 0 && i <= maxIdx))].sort((a, b) => a - b)
    : [];
  const answers = {};
  if (raw.answers && typeof raw.answers === 'object') {
    for (const [key, entry] of Object.entries(raw.answers)) {
      if (!entry || !Number.isInteger(entry.choice) || entry.choice < 0 || entry.choice > 3) continue;
      answers[key] = {
        choice: entry.choice,
        at: Number.isFinite(entry.at) ? Math.trunc(entry.at) : 0,
        ...(Number.isFinite(entry.earned) ? { earned: Math.trunc(entry.earned) } : {}),
      };
    }
  }
  const scores = {};
  if (raw.scores && typeof raw.scores === 'object') {
    for (const [key, entry] of Object.entries(raw.scores)) {
      if (!entry || typeof entry !== 'object') continue;
      scores[key] = {
        points: Number.isFinite(entry.points) ? Math.max(0, Math.trunc(entry.points)) : 0,
        correct: Number.isFinite(entry.correct) ? Math.max(0, Math.trunc(entry.correct)) : 0,
        answered: Number.isFinite(entry.answered) ? Math.max(0, Math.trunc(entry.answered)) : 0,
      };
    }
  }
  const normalized = {
    phase,
    questionIndex,
    durationMode: raw.durationMode === 'fixed' ? 'fixed' : 'auto',
    durationSec: clampDuration(raw.durationSec),
    startedAt: Number.isFinite(raw.startedAt) ? Math.trunc(raw.startedAt) : null,
    endsAt: Number.isFinite(raw.endsAt) ? Math.trunc(raw.endsAt) : null,
    played,
    answers,
    lastResult: raw.lastResult && typeof raw.lastResult === 'object' ? raw.lastResult : null,
    scores,
  };
  if ((normalized.phase === 'question' || normalized.phase === 'revealed') && normalized.questionIndex < 0) {
    normalized.phase = 'idle';
  }
  return normalized;
}

export function triviaRanking(trivia, participants) {
  const byId = new Map(participants.map((p) => [String(p.id), p]));
  const rows = [];
  for (const [key, score] of Object.entries(trivia.scores || {})) {
    const person = byId.get(key);
    if (!person) continue;
    rows.push({
      id: person.id,
      name: person.name,
      points: score.points,
      correct: score.correct,
      answered: score.answered,
    });
  }
  rows.sort((a, b) => b.points - a.points || b.correct - a.correct || a.name.localeCompare(b.name, 'es'));
  return rows;
}

export function nextUnplayedIndex(trivia) {
  const played = new Set(trivia.played);
  const start = Math.max(0, trivia.questionIndex + 1);
  for (let i = start; i < TRIVIA_QUESTIONS.length; i++) {
    if (!played.has(i)) return i;
  }
  for (let i = 0; i < TRIVIA_QUESTIONS.length; i++) {
    if (!played.has(i)) return i;
  }
  return -1;
}

export function scoreTriviaQuestion(trivia, participants, now) {
  const idx = trivia.questionIndex;
  const q = TRIVIA_QUESTIONS[idx];
  if (!q) return { grants: [], result: null };
  const byId = new Map(participants.map((p) => [String(p.id), p]));
  const durationMs = Math.max(1000, (trivia.endsAt && trivia.startedAt ? trivia.endsAt - trivia.startedAt : trivia.durationSec * 1000));
  const counts = [0, 0, 0, 0];
  const grants = [];
  const winners = [];
  let total = 0;

  for (const [key, entry] of Object.entries(trivia.answers)) {
    const person = byId.get(key);
    if (!person) continue;
    total += 1;
    counts[entry.choice] += 1;
    const score = (trivia.scores[key] ??= { points: 0, correct: 0, answered: 0 });
    score.answered += 1;
    if (entry.choice === q.answer) {
      const elapsed = Math.max(0, entry.at - (trivia.startedAt ?? entry.at));
      const pts = triviaPointsFor(elapsed, durationMs);
      entry.earned = pts;
      score.points += pts;
      score.correct += 1;
      grants.push({ participantId: person.id, delta: pts });
      winners.push({ id: person.id, name: person.name, points: pts, ms: elapsed });
    } else {
      entry.earned = 0;
    }
  }

  winners.sort((a, b) => b.points - a.points || a.ms - b.ms || a.name.localeCompare(b.name, 'es'));
  if (!trivia.played.includes(idx)) {
    trivia.played = [...trivia.played, idx].sort((a, b) => a - b);
  }
  const result = {
    questionIndex: idx,
    questionId: q.id,
    answer: q.answer,
    counts,
    total,
    correctCount: winners.length,
    top: winners.slice(0, 5),
    revealedAt: now,
  };
  trivia.lastResult = result;
  trivia.phase = 'revealed';
  trivia.endsAt = now;
  return { grants, result, question: q };
}

function serializeQuestion(q, includeAnswer) {
  if (!q) return null;
  return {
    id: q.id,
    course: q.course,
    difficulty: q.difficulty,
    prompt: q.prompt,
    options: q.options,
    ...(includeAnswer ? { answer: q.answer } : {}),
  };
}

export function triviaPublicView(trivia, participants, { control = false } = {}) {
  const q = trivia.questionIndex >= 0 ? TRIVIA_QUESTIONS[trivia.questionIndex] : null;
  const includeAnswer = control || trivia.phase === 'revealed';
  const ranking = triviaRanking(trivia, participants);
  return {
    phase: trivia.phase,
    questionIndex: trivia.questionIndex,
    totalQuestions: TRIVIA_QUESTIONS.length,
    durationMode: trivia.durationMode ?? 'auto',
    durationSec: trivia.durationSec,
    activeDurationSec: q ? (trivia.durationMode === 'fixed' ? trivia.durationSec : triviaDurationFor(q.difficulty)) : trivia.durationSec,
    startedAt: trivia.startedAt,
    endsAt: trivia.endsAt,
    played: trivia.played,
    answeredCount: Object.keys(trivia.answers).length,
    question: serializeQuestion(q, includeAnswer),
    lastResult: trivia.phase === 'revealed' ? trivia.lastResult : null,
    ranking: control ? ranking : ranking.slice(0, 10),
    ...(control ? { questions: TRIVIA_QUESTIONS } : {}),
  };
}

export function triviaPlayerView(trivia, participantId, participants) {
  const key = String(participantId);
  const q = trivia.questionIndex >= 0 ? TRIVIA_QUESTIONS[trivia.questionIndex] : null;
  const revealed = trivia.phase === 'revealed';
  const rawAnswer = trivia.answers[key];
  const myAnswer = rawAnswer
    ? {
        choice: rawAnswer.choice,
        at: rawAnswer.at,
        ...(revealed && q ? { correct: rawAnswer.choice === q.answer, earned: rawAnswer.earned ?? 0 } : {}),
      }
    : null;
  const ranking = triviaRanking(trivia, participants);
  const rankIdx = ranking.findIndex((row) => row.id === participantId);
  const score = trivia.scores[key] ?? { points: 0, correct: 0, answered: 0 };
  return {
    phase: trivia.phase,
    questionIndex: trivia.questionIndex,
    totalQuestions: TRIVIA_QUESTIONS.length,
    durationMode: trivia.durationMode ?? 'auto',
    durationSec: trivia.durationSec,
    activeDurationSec: q ? (trivia.durationMode === 'fixed' ? trivia.durationSec : triviaDurationFor(q.difficulty)) : trivia.durationSec,
    startedAt: trivia.startedAt,
    endsAt: trivia.endsAt,
    answeredCount: Object.keys(trivia.answers).length,
    question: serializeQuestion(q, revealed),
    myAnswer,
    myScore: { ...score, rank: rankIdx >= 0 ? rankIdx + 1 : null },
    lastResult: revealed && trivia.lastResult ? {
      counts: trivia.lastResult.counts,
      total: trivia.lastResult.total,
      correctCount: trivia.lastResult.correctCount,
    } : null,
    ranking: trivia.phase === 'podium' ? ranking.slice(0, 5) : [],
  };
}
