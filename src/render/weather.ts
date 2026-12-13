import type { SimClient } from '../client/client';
import { SHARED } from './materials';
import type { Stage } from './stage';

export type WeatherMode = 'off' | 'rain' | 'dust' | 'dynamic';

const smoothstep = (edge0: number, edge1: number, value: number) => {
  const x = Math.max(0, Math.min(1, (value - edge0) / (edge1 - edge0)));
  return x * x * (3 - 2 * x);
};

export class Weather {
  private rain = 0;
  private dust = 0;
  private windX = 0.55;
  private windZ = 0.3;
  private dustyBiome = false;
  private phase = 0;

  constructor(private stage: Stage, client: SimClient, private mode: WeatherMode = 'dynamic') {
    const phase = client.seed * 0.731;
    this.phase = phase;
    this.windX = Math.cos(phase);
    this.windZ = Math.sin(phase);
    this.dustyBiome = client.biome === 'desert';
  }

  update(time: number, dt: number) {
    let targetRain = 0, targetDust = 0;
    if (this.mode === 'rain') targetRain = 0.78;
    else if (this.mode === 'dust') targetDust = 0.72;
    else if (this.mode === 'dynamic') {
      const phase = time / 115 + this.phase;
      const pulse = smoothstep(0.2, 0.88, 0.5 + 0.5 * Math.sin(phase) * Math.cos(phase * 0.37 + 1.7));
      targetDust = this.dustyBiome ? pulse * 0.72 : 0;
      targetRain = this.dustyBiome ? 0 : pulse * 0.68;
    }

    const blend = 1 - Math.exp(-dt * 0.7);
    this.rain += (targetRain - this.rain) * blend;
    this.dust += (targetDust - this.dust) * blend;
    const weather = Math.max(this.rain, this.dust);
    const windPhase = time * 0.008, windAngle = Math.atan2(this.windZ, this.windX) + Math.sin(windPhase) * 0.15;
    SHARED.uRain.value = this.rain;
    SHARED.uDust.value = this.dust;
    SHARED.uWet.value = this.rain * 0.82;
    SHARED.uWind.value.set(Math.cos(windAngle), 0, Math.sin(windAngle)).multiplyScalar(0.45 + weather * 2.2);
    this.stage.setWeather(this.rain, this.dust);
  }
}
