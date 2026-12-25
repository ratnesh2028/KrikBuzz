import { classifyQuestion, FALLBACK_ANSWER } from './askIntent.js';
import { answerFromData } from './answerData.js';
import { MATCH_ID } from '../sim/simulator.js';

export function createAskService({ db, groq, simulator }) {
  async function ask(question) {
    const classified = await classifyQuestion(question, groq);
    if (classified.intent === 'unsupported') return FALLBACK_ANSWER;
    const { cycle } = simulator.getState();
    const balls = await db.collection('balls')
      .find({ matchId: MATCH_ID, cycle })
      .sort({ seq: 1 })
      .toArray();
    return answerFromData(classified.intent, classified.player, balls);
  }
  return { ask };
}
