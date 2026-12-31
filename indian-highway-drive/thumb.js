import { clamp } from "./route.js";

// Each touch starts at neutral. A little slack on each axis lets an
// ordinary steering correction follow the natural arc of a thumb.
export function thumbInput(dx, dy, width) {
  const span = clamp(width * 0.15, 46, 64);
  const turn = clamp((Math.abs(dx) - 5) / (span - 5), 0, 1);
  const steering = Math.sign(dx) * turn * (0.6 + 0.4 * turn);
  const slack = 12 + 6 * turn;
  const pedal = Math.sign(-dy) * clamp((Math.abs(dy) - slack) / (46 - slack), 0, 1);
  return { steering, pedal };
}

// The cruise throttle gradually backs off near 76 km/h. It never steers
// or brakes for traffic. A push still allows full highway speed.
export function thumbPedals(speed, pedal) {
  if (pedal < 0) return { gas: 0, brake: -pedal };
  const cruise = clamp((80 - speed * 3.6) / 29, 0, 0.48);
  return { gas: cruise + (1 - cruise) * pedal, brake: 0 };
}
