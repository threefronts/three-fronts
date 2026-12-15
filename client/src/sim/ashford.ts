// Shared by the map sculpt and the Ashford missions; no imports so either side can load first.
type P = [number, number];
export const ASHFORD_RIVER: P[] = [[-10, 200], [60, 168], [120, 134], [180, 100], [240, 64], [300, 30], [350, -10]];
export const ASHFORD_BRIDGE = { a: [127, 100] as P, b: [153, 145] as P, hw: 4, gap: [0.2, 0.8] as P };
export const ASHFORD = { station: [206, 228] as P, farm: [76, 302] as P, camp: [330, 276] as P, home: [92, 40] as P };
export const ASHFORD_ROADS: P[][] = [[[127, 100], [104, 58], [90, 20], [86, -10]], [[153, 145], [190, 200], [206, 226], [290, 244], [380, 250], [458, 252]], [[214, 240], [290, 268], [326, 276]], [[206, 226], [232, 290], [262, 370], [290, 458]]];
export const ASHFORD_TRACK: P[] = [[176, 180], [120, 232], [84, 292]];
// North of the river = the friendly bank in the Ashford missions.
export const northOfRiver = (x: number, z: number) => z < 200 - (x + 10) * (210 / 360) - 2;
