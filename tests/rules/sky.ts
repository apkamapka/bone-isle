import { ok, section } from "../kit.ts";
import { MAPS, type WorldKey } from "../../src/content/maps.ts";
import {
  DAY_S, WEATHER_S, daylight, forceWeather, hourOf, setSkyClock, sinceLightning, skyOver,
} from "../../src/systems/sky.ts";

section("the day", () => {
  ok(DAY_S === 3600 && hourOf(0) === 0 && hourOf(1800) === 12 && hourOf(5400) === 12, "it lasts a real hour");
  ok(daylight(12) === 1 && daylight(0) === 0 && daylight(23) === 0, "light at noon, dark at midnight");
  ok(daylight(6) === 0.5 && daylight(20) === 0.5, "half and half at dawn and at dusk");
  let climbs = true;
  for (let h = 0; h < 12; h += 0.1) climbs &&= daylight(h + 0.1) >= daylight(h) && daylight(24 - h) <= daylight(23.9 - h) + 1e-9;
  ok(climbs, "it only gets lighter until noon, and only darker after");
  ok(skyOver("cave", 1800).cave && skyOver("cave", 1800).light === 0, "no sun shines underground");
  setSkyClock(() => 1800);
  ok(skyOver("town").light === 1, "everybody reads the same clock");
  setSkyClock(null);
});

section("the weather", () => {
  const maps = Object.keys(MAPS) as WorldKey[];
  for (const key of maps) {
    const shares = Object.values(MAPS[key].sky?.weather ?? {});
    ok(shares.every((n) => n > 0) && shares.reduce((a, b) => a + b, 0) <= 1, `${key}: the shares add up`);
  }
  const wants = MAPS.isle.sky!.weather!;
  const seen = new Map<string, number>();
  const spells = 4000;
  for (let i = 0; i < spells; i++) {
    const s = skyOver("isle", (i + 0.5) * WEATHER_S);
    seen.set(s.weather ?? "clear", (seen.get(s.weather ?? "clear") ?? 0) + 1 / spells);
  }
  for (const [kind, share] of Object.entries(wants)) {
    ok(Math.abs((seen.get(kind) ?? 0) - share) < 0.04, `${kind} takes its share of the time (${seen.get(kind)?.toFixed(2)})`);
  }
  const wet = Array.from({ length: 200 }, (_, i) => i).find((i) => skyOver("isle", (i + 0.5) * WEATHER_S).weather === "rain")!;
  const much = (at: number): number => skyOver("isle", wet * WEATHER_S + at).much;
  ok(much(0) === 0 && much(10) > 0 && much(10) < 1 && much(WEATHER_S / 2) === 1 && much(WEATHER_S - 1) < 0.1, "it comes and goes slowly");
  ok(JSON.stringify(skyOver("isle", 12345)) === JSON.stringify(skyOver("isle", 12345)), "the same moment has the same weather");
  forceWeather("storm");
  let bolts = 0;
  let last = Infinity;
  for (let t = 1000; t < 1200; t += 0.1) {
    const since = sinceLightning("isle", t);
    if (since < last) bolts++;
    last = since;
  }
  ok(bolts > 10 && bolts < 40, `a storm throws lightning now and then (${bolts} in 200 s)`);
  forceWeather("rain");
  ok(sinceLightning("isle", 1000) === Infinity, "rain does not");
  forceWeather(undefined);
});
