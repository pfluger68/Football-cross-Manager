import type { Rng } from './rng';

// Todos los nombres de jugadores y clubes son INVENTADOS (combinaciones de
// sílabas) para evitar problemas legales con nombres reales.

interface NamePool {
  first: string[];
  syllA: string[];
  syllB: string[];
  syllC: string[];
}

const LATIN: NamePool = {
  first: ['Mateo', 'Thiago', 'Lautaro', 'Bruno', 'Facundo', 'Joaquín', 'Santino', 'Tomás', 'Valentín', 'Nicolás', 'Agustín', 'Franco', 'Ramiro', 'Gael', 'Benjamín', 'Emiliano', 'Lisandro', 'Ezequiel', 'Iván', 'Dante', 'Ciro', 'Bautista', 'Elías', 'Matías', 'Leandro', 'Gonzalo', 'Rodrigo', 'Federico', 'Maximo', 'Alan'],
  syllA: ['Al', 'Bel', 'Car', 'Dor', 'Es', 'Fer', 'Gal', 'Ib', 'Lor', 'Mar', 'Nav', 'Or', 'Pal', 'Quin', 'Ros', 'Sal', 'Tor', 'Val', 'Zam', 'Ber', 'Cal', 'Mon', 'Ped', 'Ru'],
  syllB: ['ba', 'ce', 'di', 'go', 'la', 'me', 'ni', 'ra', 'te', 'va', 'za', 'ri', 'lo', 'de', 'ca', 'si'],
  syllC: ['nez', 'rez', 'tti', 'llo', 'rio', 'ndo', 'ras', 'cia', 'ldi', 'nco', 'zar', 'mos', 'ña', 'via', 'dez', 'ral'],
};

const BRAZIL: NamePool = {
  first: ['Caio', 'Davi', 'Enzo', 'Igor', 'João', 'Lucas', 'Murilo', 'Renan', 'Vitor', 'Wesley', 'Yuri', 'Otávio', 'Rafinha', 'Heitor', 'Breno', 'Danilo'],
  syllA: ['Ara', 'Bom', 'Cam', 'Fer', 'Gui', 'Ita', 'Mac', 'Pe', 'Sou', 'Tei', 'Vie', 'Bar'],
  syllB: ['ra', 'ma', 'lhe', 'nho', 'ti', 'cu', 'xa', 'za'],
  syllC: ['ndo', 'ção', 'nha', 'ro', 'es', 'ira', 'do', 'lo'],
};

const EURO: NamePool = {
  first: ['Luca', 'Marco', 'Jonas', 'Niklas', 'Hugo', 'Théo', 'Adrien', 'Lars', 'Sven', 'Milan', 'Pieter', 'Rui', 'Diogo', 'Kasper', 'Emil', 'Jakub', 'Oskar', 'Aleksa', 'Stefan', 'Ilya', 'Noah', 'Finn', 'Jack', 'Harry', 'Owen', 'Callum'],
  syllA: ['Ber', 'Dan', 'Eck', 'Hol', 'Kro', 'Lin', 'Mor', 'Ost', 'Rei', 'Sch', 'Van', 'Wil', 'Bro', 'Hal', 'Kov', 'Pet', 'Dra', 'Mil'],
  syllB: ['en', 'ar', 'el', 'ov', 'an', 'er', 'is', 'om', 'ak', 'in'],
  syllC: ['berg', 'mann', 'sen', 'ić', 'ski', 'ton', 'ley', 'ard', 'ink', 'stra', 'ov', 'rot'],
};

const AFRICA: NamePool = {
  first: ['Kwame', 'Moussa', 'Ibrahima', 'Seydou', 'Yaw', 'Kofi', 'Samuel', 'Youssef', 'Amadou', 'Cheikh', 'Tidiane', 'Bakary'],
  syllA: ['Ba', 'Di', 'Ko', 'Ma', 'Ndi', 'Ou', 'Sa', 'To', 'Ke', 'Ya'],
  syllB: ['ka', 'ma', 'ra', 'ne', 'bo', 'si', 'lu', 'do'],
  syllC: ['ye', 'té', 'ra', 'ko', 'ssa', 'mba', 'go', 'llo'],
};

const EAST_ASIA: NamePool = {
  first: ['Haruto', 'Kenta', 'Ren', 'Sota', 'Yuto', 'Daiki', 'Min-jun', 'Ji-ho', 'Seo-jun', 'Hyun', 'Wei', 'Jun', 'Hao', 'Tae-yang'],
  syllA: ['Ka', 'Ta', 'Na', 'Mi', 'Yo', 'Ha', 'Ki', 'Pa', 'Jo', 'Li', 'Su', 'Ko'],
  syllB: ['mu', 'ra', 'shi', 'no', 'ka', 'eon', 'ang', 'wo'],
  syllC: ['moto', 'gawa', 'mura', 'saki', 'ng', 'k', 'n', 'ra'],
};

const ARAB: NamePool = {
  first: ['Omar', 'Karim', 'Youssef', 'Hamza', 'Bilal', 'Tarek', 'Nabil', 'Riyad', 'Salem', 'Faisal', 'Ali', 'Reza', 'Amir', 'Mehdi'],
  syllA: ['Al', 'Ben', 'El', 'Ham', 'Ka', 'Ma', 'Sa', 'Ta', 'Za', 'Ra'],
  syllB: ['ha', 'la', 'di', 'mi', 'su', 'ra'],
  syllC: ['ri', 'di', 'mi', 'ani', 'oui', 'zadeh', 'ssi', 'ri'],
};

const NATION_POOLS: Record<string, NamePool> = {
  SE: EURO, CH: EURO, AT: EURO, UA: EURO, US: EURO, CA: EURO, JM: EURO, AU: EURO, UZ: EURO,
  EC: LATIN, PE: LATIN, VE: LATIN, BO: LATIN, CR: LATIN, PA: LATIN, HN: LATIN, SV: LATIN,
  JP: EAST_ASIA, KR: EAST_ASIA, CN: EAST_ASIA,
  SA: ARAB, QA: ARAB, IR: ARAB, EG: ARAB, DZ: ARAB, TN: ARAB,
  CM: AFRICA, ML: AFRICA, ZA: AFRICA,
  AR: LATIN, UY: LATIN, ES: LATIN, CO: LATIN, MX: LATIN, CL: LATIN, PY: LATIN, IT: EURO,
  BR: BRAZIL, PT: BRAZIL,
  FR: EURO, DE: EURO, NL: EURO, GB: EURO, BE: EURO, HR: EURO, RS: EURO, PL: EURO, DK: EURO,
  SN: AFRICA, CI: AFRICA, GH: AFRICA, NG: AFRICA, MA: AFRICA,
};

export const NATIONS = Object.keys(NATION_POOLS);

/** Nacionalidades con pesos (más jugadores latinos y europeos). */
const NATION_WEIGHTS: [string, number][] = [
  ['AR', 14], ['BR', 12], ['ES', 10], ['UY', 5], ['CO', 5], ['MX', 4], ['CL', 3], ['PY', 2],
  ['IT', 6], ['FR', 7], ['DE', 6], ['NL', 4], ['GB', 6], ['PT', 5], ['BE', 3], ['HR', 2], ['RS', 2], ['PL', 2], ['DK', 2],
  ['SN', 3], ['CI', 2], ['GH', 2], ['NG', 3], ['MA', 2],
  // selecciones menos frecuentes en las ligas
  ['SE', 1], ['CH', 1], ['AT', 1], ['UA', 1], ['EC', 2], ['PE', 1], ['VE', 1], ['BO', 0.5],
  ['US', 2], ['CA', 1], ['JM', 0.5], ['CR', 1], ['PA', 0.5], ['HN', 0.5], ['SV', 0.5],
  ['JP', 1.5], ['KR', 1.5], ['CN', 0.5], ['AU', 1], ['SA', 0.5], ['QA', 0.5], ['IR', 1], ['UZ', 0.5],
  ['EG', 1], ['DZ', 1], ['TN', 0.5], ['CM', 1.5], ['ML', 1], ['ZA', 0.5],
];

export function randomNation(rng: Rng, preferred?: string): string {
  if (preferred && rng.chance(0.55)) return preferred;
  const idx = rng.weighted(NATION_WEIGHTS.map((n) => n[1]));
  return NATION_WEIGHTS[idx][0];
}

export function randomName(rng: Rng, nation: string): { firstName: string; lastName: string } {
  const pool = NATION_POOLS[nation] ?? LATIN;
  const firstName = rng.pick(pool.first);
  let lastName = rng.pick(pool.syllA);
  if (rng.chance(0.6)) lastName += rng.pick(pool.syllB);
  lastName += rng.pick(pool.syllC);
  // Primera letra mayúscula y resto minúscula
  lastName = lastName.charAt(0).toUpperCase() + lastName.slice(1).toLowerCase();
  return { firstName, lastName };
}

// ------------------------------------------------------------------ Clubes

const CLUB_PREFIX = ['Atlético', 'Deportivo', 'Real', 'Sporting', 'Unión', 'Racing', 'Club', 'Juventud', 'Estrella', 'Inter', 'Dinamo', 'Olímpico', 'Academia', 'Rayo', 'Centauros', 'Halcones'];
const CLUB_PLACE_A = ['Valle', 'Monte', 'Puerto', 'Río', 'Costa', 'Sierra', 'Bahía', 'Campo', 'Villa', 'Nueva', 'Alto', 'San'];
const CLUB_PLACE_B = ['Dorado', 'Verde', 'Azul', 'del Sur', 'del Norte', 'Claro', 'Grande', 'Real', 'Hermoso', 'Viejo', 'Rojo', 'Blanco', 'Bravo', 'Fuerte', 'Lindo', 'Esperanza'];

export const CLUB_COLORS: [string, string][] = [
  ['#e63946', '#ffffff'], ['#1d4ed8', '#ffffff'], ['#16a34a', '#ffffff'], ['#f59e0b', '#111827'],
  ['#7c3aed', '#ffffff'], ['#111827', '#ffffff'], ['#0ea5e9', '#ffffff'], ['#dc2626', '#1f2937'],
  ['#fde047', '#1e3a8a'], ['#ec4899', '#111827'], ['#14b8a6', '#0f172a'], ['#ea580c', '#ffffff'],
  ['#65a30d', '#fef08a'], ['#475569', '#f8fafc'], ['#be123c', '#fde68a'], ['#0f766e', '#ffffff'],
];

export function randomClubName(rng: Rng, used: Set<string>): string {
  for (let i = 0; i < 50; i++) {
    const name = `${rng.pick(CLUB_PREFIX)} ${rng.pick(CLUB_PLACE_A)} ${rng.pick(CLUB_PLACE_B)}`;
    if (!used.has(name)) {
      used.add(name);
      return name;
    }
  }
  const fallback = `Club ${used.size + 1}`;
  used.add(fallback);
  return fallback;
}

export function shortName(name: string): string {
  const words = name.split(' ').filter((w) => w.length > 2 && w[0] === w[0].toUpperCase());
  const letters = words.map((w) => w[0]).join('');
  return (letters.length >= 3 ? letters.slice(0, 3) : (name.replace(/\s/g, '').slice(0, 3))).toUpperCase();
}
