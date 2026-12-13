import type { Difficulty } from '../../sim/config';

export interface DifficultyMods {
  id: 'easy' | 'normal' | 'hard'; name: string; desc: string;
  enemyHp: number; enemyDmg: number; enemyIncome: number;  
  playerStartMoney: number;                              
  waveSize: number;                                      
  alertTolerance: number;                                
  timerSlack: number;                                    
  ai: Record<Difficulty, Difficulty>;                    
  scoreMult: number;
}
export const DIFFICULTY: DifficultyMods[] = [
  { id: 'easy', name: 'Recruit', desc: 'Weaker, poorer enemies, more money and longer clocks. For learning the ropes or just enjoying the story.',
    enemyHp: 0.8, enemyDmg: 0.8, enemyIncome: 0.75, playerStartMoney: 1.3, waveSize: 0.7, alertTolerance: 1.5, timerSlack: 1.3, ai: { easy: 'easy', medium: 'easy', hard: 'medium' }, scoreMult: 0.75 },
  { id: 'normal', name: 'Regular', desc: 'The campaign as designed. Mistakes hurt, but you can recover from them.',
    enemyHp: 1, enemyDmg: 1, enemyIncome: 1, playerStartMoney: 1, waveSize: 1, alertTolerance: 1, timerSlack: 1, ai: { easy: 'easy', medium: 'medium', hard: 'hard' }, scoreMult: 1 },
  { id: 'hard', name: 'Veteran', desc: 'Tougher, richer enemies, bigger waves, tight clocks and twitchy sentries. Every loss counts.',
    enemyHp: 1.2, enemyDmg: 1.15, enemyIncome: 1.25, playerStartMoney: 0.85, waveSize: 1.35, alertTolerance: 0.75, timerSlack: 0.85, ai: { easy: 'medium', medium: 'hard', hard: 'hard' }, scoreMult: 1.5 },
];
