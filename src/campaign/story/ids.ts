import type { GameEventKey } from './voice';

export type MissionId = 'usa1' | 'chn1' | 'mec1' | 'usa2' | 'chn2' | 'mec2' | 'chn3' | 'usa3' | 'mec3' | 'usa4' | 'chn4' | 'mec4' | 'chn5' | 'usa5' | 'mec5' | 'red1';
export type CampaignId = 'usa' | 'chn' | 'mec' | 'joint';
export type SideId =
  | 'sm_wire' | 'sm_goatpath' | 'sm_longwalk' | 'sm_littlehawk' | 'sm_spotters' | 'sm_halo' | 'sm_cutline' | 'sm_ferryman' | 'sm_wetpowder' | 'sm_magpie' | 'sm_paymaster'
  | 'sm_dryfeet' | 'sm_letters' | 'sm_flightline' | 'sm_witness' | 'sm_tunnels' | 'sm_lamplighter' | 'sm_threeflags';
export type FactionId = 'aegis' | 'dominion' | 'militia';
export type EndingId = 'sunrise' | 'three_keys' | 'ashes' | 'epi_usa' | 'epi_chn' | 'epi_mec';
export const ORDER: MissionId[] = ['usa1', 'chn1', 'mec1', 'usa2', 'chn2', 'mec2', 'chn3', 'usa3', 'mec3', 'usa4', 'chn4', 'mec4', 'chn5', 'usa5', 'mec5', 'red1'];
export type Mood = 'calm' | 'urgent' | 'grim' | 'triumphant';
export type Ease = 'linear' | 'in' | 'out' | 'inOut';

export type Flag =
  | 'magpieContact' | 'ridgeSilenced' | 'ghosts' | 'ledger' | 'haloRescued' | 'dragonLived' | 'allyStood'
  | 'relayCut' | 'relayIntact' | 'ridgeScouted' | 'civiliansOut' | 'civiliansLost' | 'scoutsFreed' | 'scoutsMoved'
  | 'gunsSpotted' | 'haloFueled' | 'westShore' | 'causewaySaved' | 'saboteursCaught' | 'magpieSaved' | 'magpieDead' | 'paymasterDown'
  | 'brigadeSpared' | 'guestList' | 'damWest' | 'damEast' | 'suFreed' | 'cellTracked' | 'baoSafe' | 'gaoDefeated' | 'vossCaptured' | 'lanternRouted'
  | 'fordsMarked' | 'arsenalMapped' | 'aaBlind' | 'defectorSafe' | 'tunnelsReady' | 'codesStolen' | 'jointNet' | 'bridgeCut';
export type Cond = `${'' | '!'}${string}`;

export type Trigger =
  | 'intro' | 'start' | 'win' | 'lose' | 'idle-hint'
  | `objective:${string}:${'reveal' | 'done' | 'failed'}` | `event:${string}` | `timer:${number}` | `game:${GameEventKey}` | `ending:${EndingId}`;
