import type { BuildingType, UnitKind } from '../../sim/config';
import type { Cond, Flag, FactionId } from './ids';

export type Pt = [number, number];
export interface ObjectiveSpec {
  tier: 'primary' | 'secondary' | 'bonus'; text: string; at?: Pt; after?: number; hidden?: boolean;
  pred: 'reach' | 'reachAll' | 'destroy' | 'capture' | 'hold' | 'escort' | 'escortN' | 'sabotage' | 'defuse' | 'intercept' | 'protect' | 'within' | 'losses' | 'noAlarm'
    | 'survive' | 'built' | 'builtAll' | 'hqDown' | 'allyStands' | 'earn' | 'race' | 'restraint' | 'custom';
  args: (number | string | Pt[] | string[])[]; limit?: number; 
  when?: Cond[];                                                
}
export type At = Pt | string; 
export interface ForceSpec { kind: UnitKind; n: number; at: At; tag?: string }
export interface BuildingSpec { type: BuildingType; at: At; tag?: string }
export interface Effects {
  flags?: Flag[];
  startMoney?: number;
  bonusUnits?: ForceSpec[];                                     
  enemyStartPenalty?: { tag?: string; kind?: UnitKind; n?: number; hp?: number }[]; 
  enemyExtra?: ForceSpec[];                                     
  enemyMoney?: { side: number; delta: number }[];               
  enemyWakeDelay?: { side: number; secs: number }[];            
  wavesDelayedBy?: number;                                      
  enemyAlertStart?: boolean;                                    
  revealArea?: (string | { at: Pt; r: number })[];             
  extraUnlock?: { units?: UnitKind[]; buildings?: BuildingType[]; upgrades?: string[]; powers?: string[] };
  heroStartRank?: number;
  supplyDrop?: { at: number; money?: number; units?: { kind: UnitKind; n: number }[]; where: string | Pt };
  allyHelp?: { kind: UnitKind; n: number; at: number; from: string | Pt; to: string | Pt }[]; 
  alertTolerance?: number;                                      
  timerSlack?: number;                                          
  bonusBuildings?: BuildingSpec[];                              
  objectiveSkipped?: (number | string)[];                       
  pointOwned?: Pt[];                                            
  extraObjective?: ObjectiveSpec;
}
