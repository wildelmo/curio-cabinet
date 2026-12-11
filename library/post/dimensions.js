export const rail = 6.15;
export const rx = 15.2, rz = 10.7;
export const dial = [3.5, 19, 2.63];
export const moon = [11.7, 25, -2.7];
export const seal = [0, 1.35, 13.9];
export function pageY(x) {
  const k = Math.abs(x)/18;
  return 1.65 + 1.26*Math.sin(Math.PI*Math.sqrt(k)) + .2*k;
}
