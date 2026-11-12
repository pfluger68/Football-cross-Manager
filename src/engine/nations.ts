/**
 * SELECCIONES NACIONALES
 * Confederaciones, fuerza relativa de cada país y nombres de los torneos.
 */
export type Confed = 'europe' | 'samerica' | 'north' | 'asia' | 'africa';

export interface NationInfo {
  code: string;
  confed: Confed;
  /** fuerza relativa (0.7 = débil, 1.0 = potencia) */
  strength: number;
}

export const NATION_LIST: NationInfo[] = [
  // Europa
  { code: 'FR', confed: 'europe', strength: 1.0 }, { code: 'ES', confed: 'europe', strength: 0.99 }, { code: 'GB', confed: 'europe', strength: 0.97 },
  { code: 'DE', confed: 'europe', strength: 0.96 }, { code: 'PT', confed: 'europe', strength: 0.95 }, { code: 'IT', confed: 'europe', strength: 0.94 },
  { code: 'NL', confed: 'europe', strength: 0.93 }, { code: 'BE', confed: 'europe', strength: 0.91 }, { code: 'HR', confed: 'europe', strength: 0.89 },
  { code: 'DK', confed: 'europe', strength: 0.86 }, { code: 'CH', confed: 'europe', strength: 0.86 }, { code: 'RS', confed: 'europe', strength: 0.84 },
  { code: 'PL', confed: 'europe', strength: 0.84 }, { code: 'AT', confed: 'europe', strength: 0.84 }, { code: 'SE', confed: 'europe', strength: 0.83 },
  { code: 'UA', confed: 'europe', strength: 0.82 },
  // Sudamérica
  { code: 'AR', confed: 'samerica', strength: 1.0 }, { code: 'BR', confed: 'samerica', strength: 0.99 }, { code: 'UY', confed: 'samerica', strength: 0.92 },
  { code: 'CO', confed: 'samerica', strength: 0.9 }, { code: 'EC', confed: 'samerica', strength: 0.85 }, { code: 'CL', confed: 'samerica', strength: 0.84 },
  { code: 'PY', confed: 'samerica', strength: 0.83 }, { code: 'PE', confed: 'samerica', strength: 0.82 }, { code: 'VE', confed: 'samerica', strength: 0.79 },
  { code: 'BO', confed: 'samerica', strength: 0.75 },
  // Norte y Centroamérica
  { code: 'US', confed: 'north', strength: 0.87 }, { code: 'MX', confed: 'north', strength: 0.87 }, { code: 'CA', confed: 'north', strength: 0.82 },
  { code: 'CR', confed: 'north', strength: 0.79 }, { code: 'PA', confed: 'north', strength: 0.77 }, { code: 'JM', confed: 'north', strength: 0.76 },
  { code: 'HN', confed: 'north', strength: 0.74 }, { code: 'SV', confed: 'north', strength: 0.72 },
  // Asia (y Oceanía)
  { code: 'JP', confed: 'asia', strength: 0.88 }, { code: 'KR', confed: 'asia', strength: 0.86 }, { code: 'IR', confed: 'asia', strength: 0.83 },
  { code: 'AU', confed: 'asia', strength: 0.83 }, { code: 'SA', confed: 'asia', strength: 0.8 }, { code: 'QA', confed: 'asia', strength: 0.78 },
  { code: 'UZ', confed: 'asia', strength: 0.77 }, { code: 'CN', confed: 'asia', strength: 0.75 },
  // África
  { code: 'MA', confed: 'africa', strength: 0.91 }, { code: 'SN', confed: 'africa', strength: 0.89 }, { code: 'NG', confed: 'africa', strength: 0.86 },
  { code: 'EG', confed: 'africa', strength: 0.84 }, { code: 'CI', confed: 'africa', strength: 0.84 }, { code: 'CM', confed: 'africa', strength: 0.83 },
  { code: 'DZ', confed: 'africa', strength: 0.83 }, { code: 'GH', confed: 'africa', strength: 0.82 },
];

export const NATION_BY_CODE = new Map(NATION_LIST.map((n) => [n.code, n]));

/** Cupos por confederación en la Copa del Mundo de Naciones (32 selecciones). */
export const WORLD_QUOTAS: Record<Confed, number> = { europe: 13, samerica: 6, north: 3, asia: 5, africa: 5 };
