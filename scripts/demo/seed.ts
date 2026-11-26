// Fills an empty TeslaMate schema with a year of made-up data for one car.
// Every place is a public landmark or an invented name around downtown Denver:
// no real home, address or route. Deterministic: the same seed gives the same data.
//
//   DATABASE_URL=postgres://teslamate@127.0.0.1:5433/teslamate node scripts/demo/seed.ts
import postgres from 'postgres';

const DATABASE_URL = process.env.DATABASE_URL;
if (!DATABASE_URL) throw new Error('Set DATABASE_URL to the admin connection of an empty TeslaMate schema');
const TZ = 'America/Denver';
const DAYS = Number(process.env.DEMO_DAYS ?? 365);
const sql = postgres(DATABASE_URL, { max: 2, onnotice: () => {} });

// ---------- helpers ----------
let seed = Number(process.env.DEMO_SEED ?? 20261126);
const rand = () => {
  seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const between = (a: number, b: number) => a + (b - a) * rand();
const chance = (p: number) => rand() < p;
const pick = <T>(xs: T[]) => xs[Math.floor(rand() * xs.length)];
const round = (x: number, d = 2) => Math.round(x * 10 ** d) / 10 ** d;
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

/** UTC wall-clock string for a `timestamp without time zone` column, as TeslaMate stores it. */
const ts = (ms: number) => new Date(ms).toISOString().replace('T', ' ').replace('Z', '');

const partsFmt = new Intl.DateTimeFormat('en-US', {
  timeZone: TZ, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', weekday: 'short'
});
function tzOffsetMs(ms: number) {
  const p = Object.fromEntries(partsFmt.formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - Math.floor(ms / 1000) * 1000;
}
/** Local time in TZ → epoch ms. */
function local(y: number, m: number, d: number, hours: number) {
  const guess = Date.UTC(y, m - 1, d) + hours * 3_600_000;
  return guess - tzOffsetMs(guess - tzOffsetMs(guess));
}

function haversineKm(a: Place, b: Place) {
  const R = 6371, toRad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * toRad, dLon = (b.lon - a.lon) * toRad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * toRad) * Math.cos(b.lat * toRad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

// ---------- the car and its world ----------
const CAPACITY_KWH = 75;
const EFFICIENCY = 0.146; // kWh per km of rated range, as TeslaMate stores it
const FULL_RATED_KM = CAPACITY_KWH / EFFICIENCY; // ≈ 514 km
const IDEAL_PER_RATED = 1.04;

type Place = {
  key: string; lat: number; lon: number; elevation: number; display: string; road: string; city: string;
  geofence?: { name: string; cost?: number }; addressId?: number; geofenceId?: number;
};
const places: Record<string, Place> = {
  home: { key: 'home', lat: 39.73655, lon: -104.98862, elevation: 1609, display: 'Civic Center Park, Denver', road: 'Bannock Street', city: 'Denver', geofence: { name: 'Home', cost: 0.13 } },
  office: { key: 'office', lat: 39.75285, lon: -104.99978, elevation: 1585, display: 'Union Station, Denver', road: 'Wynkoop Street', city: 'Denver', geofence: { name: 'Office' } },
  scDowntown: { key: 'scDowntown', lat: 39.74405, lon: -104.99204, elevation: 1597, display: 'Demo Supercharger, Denver', road: 'Champa Street', city: 'Denver', geofence: { name: 'Supercharger · Downtown', cost: 0.42 } },
  grocery: { key: 'grocery', lat: 39.71552, lon: -104.95303, elevation: 1621, display: 'Demo Market, Denver', road: 'East Alameda Avenue', city: 'Denver' },
  gym: { key: 'gym', lat: 39.72941, lon: -104.94152, elevation: 1626, display: 'Demo Fitness, Denver', road: 'East 6th Avenue', city: 'Denver' },
  park: { key: 'park', lat: 39.74752, lon: -104.95004, elevation: 1618, display: 'City Park, Denver', road: 'East 17th Avenue', city: 'Denver' },
  airport: { key: 'airport', lat: 39.84966, lon: -104.67368, elevation: 1655, display: 'Denver International Airport', road: 'Peña Boulevard', city: 'Denver' },
  boulder: { key: 'boulder', lat: 40.01499, lon: -105.27055, elevation: 1655, display: 'Pearl Street Mall, Boulder', road: 'Pearl Street', city: 'Boulder' },
  springs: { key: 'springs', lat: 38.83388, lon: -104.82136, elevation: 1839, display: 'Acacia Park, Colorado Springs', road: 'North Tejon Street', city: 'Colorado Springs' },
  scCastleRock: { key: 'scCastleRock', lat: 39.40146, lon: -104.86226, elevation: 1890, display: 'Demo Supercharger, Castle Rock', road: 'Founders Parkway', city: 'Castle Rock', geofence: { name: 'Supercharger · Castle Rock', cost: 0.42 } }
};

// ---------- rows ----------
const positions: any[] = [], drives: any[] = [], processes: any[] = [], charges: any[] = [], online: [number, number][] = [];
let positionId = 0, driveId = 0, processId = 0, chargeId = 0;

const state = { at: places.home, rated: FULL_RATED_KM * 0.8, odometer: 18_250, t: 0 };
const level = () => Math.round((state.rated / FULL_RATED_KM) * 100);

function outsideTemp(ms: number) {
  const d = new Date(ms);
  const doy = (ms - Date.UTC(d.getUTCFullYear(), 0, 1)) / 86_400_000;
  const localHour = (d.getUTCHours() + tzOffsetMs(ms) / 3_600_000 + 24) % 24;
  return round(10 + 13 * Math.sin((2 * Math.PI * (doy - 105)) / 365) + 6 * Math.sin((2 * Math.PI * (localHour - 9)) / 24) + between(-2, 2), 1);
}

function addPosition(ms: number, p: { lat: number; lon: number; elevation: number }, extra: Partial<Record<string, any>> = {}) {
  const temp = outsideTemp(ms);
  positions.push({
    id: ++positionId, date: ts(ms), latitude: round(p.lat, 6), longitude: round(p.lon, 6),
    speed: null, power: 0, odometer: round(state.odometer, 3),
    ideal_battery_range_km: round(state.rated * IDEAL_PER_RATED), rated_battery_range_km: round(state.rated),
    est_battery_range_km: round(state.rated * 0.9), battery_level: level(), usable_battery_level: level(),
    outside_temp: temp, inside_temp: round(clamp(temp + 8, 15, 30), 1), elevation: Math.round(p.elevation),
    is_climate_on: false, car_id: 1, drive_id: null, ...extra
  });
  return positionId;
}

function drive(to: Place, departMs: number) {
  const from = state.at;
  const straight = haversineKm(from, to);
  const distance = straight * between(1.2, 1.4);
  const highway = distance > 25;
  const avgKmh = highway ? between(80, 100) : between(28, 42);
  const durationS = (distance / avgKmh) * 3600 + 60;
  const temp = outsideTemp(departMs);
  const coldFactor = 1 + clamp((10 - temp) / 40, 0, 0.35);
  const kwh = distance * 0.152 * coldFactor * (highway ? 1.08 : 1) * between(0.92, 1.08);
  const ratedLost = kwh / EFFICIENCY;

  const id = ++driveId;
  const startRated = state.rated, startOdo = state.odometer;
  // A gentle bend so the route looks like a road, not a ruler line.
  const bend = between(-0.18, 0.18);
  const steps = Math.max(4, Math.round(durationS / 15));
  let speedMax = 0, powerMax = 0, powerMin = 0, ascent = 0, descent = 0, prevEl = from.elevation;
  let startPos = 0, endPos = 0;
  for (let i = 0; i <= steps; i++) {
    const f = i / steps;
    const t = departMs + f * durationS * 1000;
    const lat = from.lat + (to.lat - from.lat) * f + bend * (to.lon - from.lon) * Math.sin(Math.PI * f) * 0.3;
    const lon = from.lon + (to.lon - from.lon) * f - bend * (to.lat - from.lat) * Math.sin(Math.PI * f) * 0.3;
    const elevation = from.elevation + (to.elevation - from.elevation) * f + 25 * Math.sin(f * Math.PI * 3) * (highway ? 1 : 0.3);
    const envelope = Math.min(1, f * 12, (1 - f) * 12);
    const speed = i === 0 || i === steps ? 0 : Math.round(avgKmh * 1.2 * envelope * between(0.75, 1.15));
    const accel = i > 0 && i < steps * 0.1 ? 1 : i > steps * 0.9 ? -1 : between(-0.6, 0.6);
    const power = Math.round(speed * 0.16 + accel * (speed * 0.4) + between(-3, 3));
    state.rated = startRated - ratedLost * f;
    state.odometer = startOdo + distance * f;
    const pid = addPosition(t, { lat, lon, elevation }, { speed, power, drive_id: id, is_climate_on: Math.abs(temp - 20) > 6 });
    if (i === 0) startPos = pid;
    endPos = pid;
    speedMax = Math.max(speedMax, speed); powerMax = Math.max(powerMax, power); powerMin = Math.min(powerMin, power);
    if (elevation > prevEl) ascent += elevation - prevEl; else descent += prevEl - elevation;
    prevEl = elevation;
  }
  const endMs = departMs + durationS * 1000;
  drives.push({
    id, car_id: 1, start_date: ts(departMs), end_date: ts(endMs),
    outside_temp_avg: temp, inside_temp_avg: round(clamp(temp + 9, 18, 24), 1),
    speed_max: speedMax, power_max: powerMax, power_min: powerMin,
    start_ideal_range_km: round(startRated * IDEAL_PER_RATED), end_ideal_range_km: round(state.rated * IDEAL_PER_RATED),
    start_rated_range_km: round(startRated), end_rated_range_km: round(state.rated),
    start_km: round(startOdo, 3), end_km: round(state.odometer, 3), distance: round(distance, 3),
    duration_min: Math.round(durationS / 60),
    start_address_id: from.addressId, end_address_id: to.addressId,
    start_geofence_id: from.geofenceId ?? null, end_geofence_id: to.geofenceId ?? null,
    start_position_id: startPos, end_position_id: endPos,
    ascent: Math.round(ascent), descent: Math.round(descent)
  });
  online.push([departMs - 60_000, endMs + 10 * 60_000]);
  state.at = to;
  state.t = endMs;
  return endMs;
}

/** Charge at the current place from now until targetPct (or untilMs). Returns the end time. */
function charge(startMs: number, targetPct: number, untilMs = Infinity) {
  const place = state.at;
  const dc = place.key.startsWith('sc');
  const id = ++processId;
  const startRated = state.rated, startLevel = level();
  const posId = addPosition(startMs, place);
  const stepS = dc ? 30 : 60;
  let t = startMs, added = 0, temps = 0, n = 0;
  while (level() < targetPct && t < untilMs) {
    const soc = state.rated / FULL_RATED_KM;
    const kw = dc
      ? clamp(250 - Math.max(0, soc - 0.2) * 330, 25, 250) * between(0.95, 1.02)
      : (soc > 0.97 ? 3 : 7.6) * between(0.98, 1.01);
    const kwh = (kw * stepS) / 3600;
    added += kwh;
    state.rated = Math.min(FULL_RATED_KM, state.rated + kwh / EFFICIENCY);
    const temp = outsideTemp(t);
    temps += temp; n++;
    charges.push({
      id: ++chargeId, charging_process_id: id, date: ts(t),
      battery_level: level(), usable_battery_level: level(), charge_energy_added: round(added),
      charger_power: Math.round(kw), charger_voltage: dc ? Math.round(between(360, 400)) : Math.round(between(238, 242)),
      charger_actual_current: dc ? Math.round((kw * 1000) / 380) : 32, charger_pilot_current: dc ? null : 32,
      charger_phases: dc ? null : 1, fast_charger_present: dc,
      fast_charger_brand: dc ? 'Tesla' : null, fast_charger_type: dc ? 'Supercharger' : '<invalid>',
      conn_charge_cable: dc ? 'IEC' : 'SAE', ideal_battery_range_km: round(state.rated * IDEAL_PER_RATED),
      rated_battery_range_km: round(state.rated), outside_temp: temp,
      battery_heater_on: false, battery_heater: false, battery_heater_no_power: false, not_enough_power_to_heat: null
    });
    t += stepS * 1000;
  }
  addPosition(t, place);
  const used = added * (dc ? 1.03 : 1.1);
  const rate = place.geofence?.cost;
  // A few home sessions have no cost entered, as in real installs.
  const cost = rate == null || (place.key === 'home' && chance(0.08)) ? null : round((dc ? added : used) * rate);
  processes.push({
    id, car_id: 1, position_id: posId, address_id: place.addressId, geofence_id: place.geofenceId ?? null,
    start_date: ts(startMs), end_date: ts(t), duration_min: Math.round((t - startMs) / 60_000),
    charge_energy_added: round(added), charge_energy_used: round(used), cost,
    start_battery_level: startLevel, end_battery_level: level(),
    start_rated_range_km: round(startRated), end_rated_range_km: round(state.rated),
    start_ideal_range_km: round(startRated * IDEAL_PER_RATED), end_ideal_range_km: round(state.rated * IDEAL_PER_RATED),
    outside_temp_avg: n ? round(temps / n, 1) : null
  });
  online.push([startMs, t + 10 * 60_000]);
  state.t = t;
  return t;
}

// ---------- the year ----------
const now = Date.now();
const today = new Date(now - tzOffsetMs(now) * -1);
const startDay = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - DAYS));

type Leg = { to: string; hour: number };
function planDay(weekday: number): Leg[] {
  const errands = ['grocery', 'gym', 'park'];
  if (weekday >= 1 && weekday <= 5) {
    const legs: Leg[] = [];
    if (chance(0.85)) legs.push({ to: 'office', hour: between(7, 8.3) }, { to: 'home', hour: between(16.6, 18.4) });
    if (chance(0.3)) legs.push({ to: pick(errands), hour: between(18.8, 19.6) }, { to: 'home', hour: between(19.9, 20.8) });
    if (chance(0.03)) legs.unshift({ to: 'airport', hour: between(5.5, 6.5) }, { to: 'home', hour: 6.6 });
    return legs;
  }
  if (weekday === 6 && chance(0.25)) {
    return [{ to: 'springs', hour: between(8.5, 9.5) }, { to: 'scCastleRock', hour: between(15, 16) }, { to: 'home', hour: 16.2 }];
  }
  const legs: Leg[] = [];
  if (chance(0.35)) legs.push({ to: 'boulder', hour: between(10, 11) }, { to: 'home', hour: between(14, 16) });
  const n = Math.floor(between(1, 3));
  for (let i = 0; i < n; i++) legs.push({ to: pick(errands), hour: between(16.5, 17.5) + i }, { to: 'home', hour: between(17.6, 18) + i });
  if (chance(0.04)) legs.push({ to: 'scDowntown', hour: 19.5 }, { to: 'home', hour: 19.6 });
  return legs;
}

async function main() {
  const [{ n }] = await sql`SELECT count(*)::int AS n FROM cars`;
  if (n > 0) {
    console.log('Demo data already present; nothing to do.');
    return sql.end();
  }
  // Static rows first, so places carry their ids.
  let addressId = 0, geofenceId = 0;
  const addresses: any[] = [], geofences: any[] = [];
  const stamp = ts(startDay.getTime());
  for (const p of Object.values(places)) {
    p.addressId = ++addressId;
    addresses.push({
      id: p.addressId, display_name: p.display, latitude: p.lat, longitude: p.lon, name: p.display.split(',')[0],
      road: p.road, city: p.city, county: null, state: 'Colorado', country: 'United States',
      postcode: null, inserted_at: stamp, updated_at: stamp, osm_id: 900_000_000 + p.addressId, osm_type: 'way'
    });
    if (p.geofence) {
      p.geofenceId = ++geofenceId;
      geofences.push({
        id: p.geofenceId, name: p.geofence.name, latitude: p.lat, longitude: p.lon, radius: 60,
        cost_per_unit: p.geofence.cost ?? null, session_fee: null, billing_type: 'per_kwh', inserted_at: stamp, updated_at: stamp
      });
    }
  }

  state.t = startDay.getTime();
  addPosition(state.t, places.home);
  for (let day = 0; day <= DAYS; day++) {
    const d = new Date(startDay.getTime() + day * 86_400_000);
    const [y, m, dd] = [d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()];
    const weekday = d.getUTCDay();
    for (const leg of planDay(weekday)) {
      let depart = Math.max(local(y, m, dd, leg.hour), state.t + 5 * 60_000);
      if (depart > now - 30 * 60_000) break;
      const to = places[leg.to];
      if (to === state.at) continue;
      // Rarely needed, but never drive below 10%.
      if (level() < 20 && state.at.key === 'home') depart = charge(depart, 80) + 5 * 60_000;
      drive(to, depart);
      if (to.key.startsWith('sc') && level() < 70) charge(state.t + 2 * 60_000, Math.round(between(75, 85)), now);
      else if (to.key === 'springs') state.t += 0; // parked for the afternoon
    }
    // Plug in at home in the evening when it's worth it.
    if (state.at.key === 'home' && (level() < 72 || chance(0.15))) {
      const start = Math.max(state.t + 5 * 60_000, local(y, m, dd, 21));
      if (start < now - 10 * 60_000) charge(start, weekday === 0 ? 90 : 80, now);
    }
  }

  // States: online around activity, asleep in between; the newest has no end.
  online.sort((a, b) => a[0] - b[0]);
  const merged: [number, number][] = [];
  for (const iv of online) {
    const last = merged.at(-1);
    if (last && iv[0] <= last[1]) last[1] = Math.max(last[1], iv[1]);
    else merged.push([iv[0], iv[1]]);
  }
  const states: any[] = [];
  let cursor = startDay.getTime();
  for (const [a, b] of merged) {
    if (a > cursor) states.push({ state: chance(0.01) ? 'offline' : 'asleep', start: cursor, end: a });
    states.push({ state: 'online', start: a, end: Math.min(b, now) });
    cursor = Math.min(b, now);
  }
  if (cursor < now) states.push({ state: 'asleep', start: cursor, end: now });
  const stateRows = states.map((s, i) => ({
    id: i + 1, car_id: 1, state: s.state, start_date: ts(s.start), end_date: i === states.length - 1 ? null : ts(s.end)
  }));

  // Software updates every five or six weeks, applied overnight.
  const versions = ['2025.38.8', '2025.44.3', '2026.2.6', '2026.8.4', '2026.14.3', '2026.20.6', '2026.26.2', '2026.32.5', '2026.38.7', '2026.44.1'];
  const updates = versions.map((version, i) => {
    const start = startDay.getTime() + ((i + 0.5) * DAYS * 86_400_000) / versions.length + 9 * 3_600_000;
    return { id: i + 1, car_id: 1, version: `${version} abc${i}def`, start_date: ts(start), end_date: ts(start + 28 * 60_000) };
  });

  // Gentle battery ageing: the range the car reports at 100% falls about 2.5% over the year,
  // so the Battery page has a trend to show. Battery % is untouched.
  const t0 = startDay.getTime(), span = now - t0;
  const age = (date: string) => 1 - 0.025 * clamp((Date.parse(date.replace(' ', 'T') + 'Z') - t0) / span, 0, 1);
  const scale = (row: any, date: string, keys: string[]) => {
    const f = age(date);
    for (const k of keys) if (row[k] != null) row[k] = round(row[k] * f);
  };
  for (const r of positions) scale(r, r.date, ['ideal_battery_range_km', 'rated_battery_range_km', 'est_battery_range_km']);
  for (const r of charges) scale(r, r.date, ['ideal_battery_range_km', 'rated_battery_range_km']);
  for (const r of drives) scale(r, r.start_date, ['start_ideal_range_km', 'end_ideal_range_km', 'start_rated_range_km', 'end_rated_range_km']);
  for (const r of processes) scale(r, r.start_date, ['start_ideal_range_km', 'end_ideal_range_km', 'start_rated_range_km', 'end_rated_range_km']);

  await sql.begin(async (tx) => {
    const insert = async (table: string, rows: any[]) => {
      for (let i = 0; i < rows.length; i += 2000) await tx`INSERT INTO ${tx(table)} ${tx(rows.slice(i, i + 2000))}`;
    };
    await insert('settings', [{
      id: 1, inserted_at: stamp, updated_at: stamp, unit_of_length: 'mi', unit_of_temperature: 'F',
      preferred_range: 'rated', language: 'en', unit_of_pressure: 'psi', theme_mode: 'system'
    }]);
    await insert('car_settings', [{ id: 1 }]);
    await insert('cars', [{
      id: 1, eid: 1_000_000_001, vid: 2_000_000_001, vin: '5YJ3DEMO0PF000001', name: 'Demo Model 3',
      model: '3', trim_badging: 'P74D', marketing_name: 'Long Range AWD', efficiency: EFFICIENCY,
      exterior_color: 'DeepBlue', wheel_type: 'Pinwheel18', settings_id: 1, inserted_at: stamp, updated_at: stamp
    }]);
    await insert('addresses', addresses);
    await insert('geofences', geofences);
    // positions and drives point at each other: link them once both exist.
    await insert('positions', positions.map((p) => ({ ...p, drive_id: null })));
    await insert('drives', drives);
    await tx`UPDATE positions p SET drive_id = d.id FROM drives d
             WHERE p.id BETWEEN d.start_position_id AND d.end_position_id`;
    await insert('charging_processes', processes);
    await insert('charges', charges);
    await insert('states', stateRows);
    await insert('updates', updates);
    for (const [table, schema] of [['cars', 'public'], ['car_settings', 'public'], ['settings', 'public'], ['addresses', 'public'], ['geofences', 'public'], ['positions', 'public'], ['drives', 'public'], ['charging_processes', 'public'], ['charges', 'public'], ['states', 'public'], ['updates', 'public']]) {
      await tx.unsafe(`SELECT setval(pg_get_serial_sequence('${schema}.${table}', 'id'), (SELECT coalesce(max(id), 1) FROM ${schema}.${table}))`);
    }
  });

  console.log(`Demo data: ${drives.length} drives, ${processes.length} charging sessions, ${positions.length} positions, ${charges.length} charge samples.`);
  await sql.end();
}

main().catch(async (e) => {
  console.error(e);
  await sql.end();
  process.exit(1);
});
