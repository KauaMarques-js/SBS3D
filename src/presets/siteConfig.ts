export type SiteTier = 'BT' | 'MT' | 'AT';
export type SecurityForce = 'SISPEN' | 'CBMT' | 'PM_CR';
export type RadioMode = 'TMO' | 'DMO' | 'REPEATER' | 'GATEWAY';
export type RadioModeFilter = 'ALL' | RadioMode;
export const RADIO_MODE_COLORS: Record<RadioMode, number> = {
  TMO: 0x00e5ff,
  DMO: 0xff9f1c,
  REPEATER: 0x22c55e,
  GATEWAY: 0xa855f7,
};
export type EnvironmentPreset = 'campo-aberto' | 'rodovia-rural' | 'rodovia-cr';

export interface SiteSceneConfig {
  tier: SiteTier;
  force: SecurityForce;
  showRFSignals: boolean;
  activeRadioMode: RadioModeFilter;
}

export const DEFAULT_FORCE_BY_TIER: Record<SiteTier, SecurityForce> = {
  BT: 'SISPEN', // Rodovia / Periurbano -> Unidade Prisional
  MT: 'CBMT',   // Bairro Metropolitano Menos Denso -> Corpo de Bombeiros
  AT: 'PM_CR',  // Centro Metropolitano Denso -> Comando Regional (2 andares)
};

/**
 * Topologia triangular unificada (os 3 mundos simultâneos encaixados no mesmo chunk sem sobreposição):
 * - BT: fundo-centro (0, 0, -235)
 * - MT: frente-esquerda (-195, 0, +155)
 * - AT: frente-direita (+195, 0, +155)
 */
export const TIER_WORLD_OFFSETS: Record<SiteTier, readonly [number, number, number]> = {
  BT: [0, 0, -235],
  MT: [-195, 0, 155],
  AT: [195, 0, 155],
};

export interface SecurityForceMeta {
  id: SecurityForce;
  shortBadge: string;
  label: string;
  vehicleLabel: string;
  accentHex: string;
}

export const SECURITY_FORCE_META: Record<SecurityForce, SecurityForceMeta> = {
  SISPEN: {
    id: 'SISPEN',
    shortBadge: 'SISPEN',
    label: 'Unidade Prisional',
    vehicleLabel: 'POLÍCIA PENAL',
    accentHex: '#64748b',
  },
  CBMT: {
    id: 'CBMT',
    shortBadge: 'CBMT',
    label: 'Corpo de Bombeiros',
    vehicleLabel: 'BOMBEIROS',
    accentHex: '#b91c1c',
  },
  PM_CR: {
    id: 'PM_CR',
    shortBadge: 'PMMT',
    label: 'PMMT',
    vehicleLabel: 'POLÍCIA',
    accentHex: '#2563eb',
  },
};

/**
 * Variante padrão inicial da Estação Rádio Base (SBS):
 * - 'BT': Baixo Tráfego (Rodovia / Campo Aberto + SISPEN por padrão)
 * - 'MT': Médio Tráfego (Bairro Metropolitano Menos Denso + CBMT por padrão)
 * - 'AT': Alto Tráfego (Centro Metropolitano Denso + PM_CR 2 pavimentos por padrão)
 */
export const ACTIVE_SITE_TIER: SiteTier = 'BT';

/**
 * Sub-preset externo para a variante BT (mantido 100% reversível):
 * - 'campo-aberto': cenário rural puro original
 * - 'rodovia-rural': rodovia asfaltada sobre campo aberto
 * - 'rodovia-cr': rodovia asfaltada + complexo de força de segurança adjacente
 */
export const ACTIVE_ENVIRONMENT: EnvironmentPreset = 'rodovia-cr';

const currentSceneConfig: SiteSceneConfig = {
  tier: ACTIVE_SITE_TIER,
  force: DEFAULT_FORCE_BY_TIER[ACTIVE_SITE_TIER],
  showRFSignals: true,
  activeRadioMode: 'ALL',
};
let currentEnvironment: EnvironmentPreset = ACTIVE_ENVIRONMENT;

export function getSceneConfig(): Readonly<SiteSceneConfig> {
  return { ...currentSceneConfig };
}

/**
 * Atualiza o contrato de cena orientado a dados:
 * - Se `tier` mudar sem `force` explícito, aplica automaticamente `DEFAULT_FORCE_BY_TIER[tier]`.
 * - Se `force` for informado explicitamente, permite sobrescrever de forma independente (ex.: BT + PM_CR).
 */
export function setSceneConfig(next: Partial<SiteSceneConfig>): SiteSceneConfig {
  if (next.tier && next.tier !== currentSceneConfig.tier) {
    currentSceneConfig.tier = next.tier;
    currentSceneConfig.force = next.force ?? DEFAULT_FORCE_BY_TIER[next.tier];
  } else if (next.force) {
    currentSceneConfig.force = next.force;
  }
  if (typeof next.showRFSignals === 'boolean') {
    currentSceneConfig.showRFSignals = next.showRFSignals;
  }
  if (next.activeRadioMode && ['ALL', 'TMO', 'DMO', 'REPEATER', 'GATEWAY'].includes(next.activeRadioMode)) {
    currentSceneConfig.activeRadioMode = next.activeRadioMode;
  }
  return { ...currentSceneConfig };
}

export function getCurrentSiteTier(): SiteTier {
  return currentSceneConfig.tier;
}

export function setCurrentSiteTier(tier: SiteTier): void {
  setSceneConfig({ tier });
}

export function getCurrentSecurityForce(): SecurityForce {
  return currentSceneConfig.force;
}

export function setCurrentSecurityForce(force: SecurityForce): void {
  currentSceneConfig.force = force;
}

export function isRFSignalsEnabled(): boolean {
  return currentSceneConfig.showRFSignals;
}

export function getCurrentEnvironment(): EnvironmentPreset {
  return currentEnvironment;
}

export function setCurrentEnvironment(env: EnvironmentPreset): void {
  currentEnvironment = env;
}

export function hasRuralHighway(env: EnvironmentPreset = currentEnvironment): boolean {
  return env === 'rodovia-rural' || env === 'rodovia-cr';
}

export function hasComandoRegional(env: EnvironmentPreset = currentEnvironment): boolean {
  return env === 'rodovia-cr';
}

export interface CompoundBounds {
  xMin: number;
  xMax: number;
  zMin: number;
  zMax: number;
}

export interface SiteTierConfig {
  tier: SiteTier;
  label: string;
  shortTag: string;
  compoundBounds: CompoundBounds;
  gateXMin: number;
  gateXMax: number;
  coaxCableCount: number;
  bridgeHeight: number;
  bridgeEndX: number;
  useRuralPowerStandard: boolean;
  hasConcreteGateApron: boolean;
  shelterKind: 'outdoor-cabinet' | 'container';
  /** Quantidade de condensadoras de ar-condicionado no abrigo (MT: 1, AT: 2 redundantes) */
  shelterAcUnits: 0 | 1 | 2;
  /** Se o Rádio / ERB BT (03) fica montado externamente ao lado do gabinete (BT) */
  externalTeltronic: boolean;
  /** Quantidade de parabólicas de Rádio Enlace (05) montadas na torre (BT/MT: 1, AT: 2) */
  parabolicCount: 1 | 2;
  /** Antenas setoriais adicionais no topo da torre (AT) */
  hasSectorAntennas: boolean;
  /** Pavimentos da sede (BT/MT: 1, AT: 2) */
  crFloors: 1 | 2;
  /** Raio de cobertura RF exibido e monitorado para conexão dinâmica com VTRs */
  rfCoverageRadius: number;
}

export const SITE_TIER_CONFIGS: Record<SiteTier, SiteTierConfig> = {
  BT: {
    tier: 'BT',
    label: 'ERB BT — Baixo Tráfego (Rodovia / Campo Aberto)',
    shortTag: 'ERB BT',
    compoundBounds: {
      xMin: -8.6,
      xMax: 5.2,
      zMin: -5.4,
      zMax: 5.4,
    },
    gateXMin: -3.8,
    gateXMax: -1.0,
    coaxCableCount: 2,
    bridgeHeight: 1.98,
    bridgeEndX: -4.65,
    useRuralPowerStandard: true,
    hasConcreteGateApron: false,
    shelterKind: 'outdoor-cabinet',
    shelterAcUnits: 0,
    externalTeltronic: true,
    parabolicCount: 1,
    hasSectorAntennas: false,
    crFloors: 1,
    rfCoverageRadius: 68,
  },
  MT: {
    tier: 'MT',
    label: 'ERB MT — Médio Tráfego (SBS / Memorial RISP)',
    shortTag: 'ERB MT',
    compoundBounds: {
      xMin: -12.6,
      xMax: 5.4,
      zMin: -6.6,
      zMax: 6.6,
    },
    gateXMin: -4.4,
    gateXMax: -1.0,
    coaxCableCount: 3,
    bridgeHeight: 2.15,
    bridgeEndX: -5.05,
    useRuralPowerStandard: false,
    hasConcreteGateApron: true,
    shelterKind: 'outdoor-cabinet',
    shelterAcUnits: 1,
    externalTeltronic: false,
    parabolicCount: 1,
    hasSectorAntennas: false,
    crFloors: 1,
    rfCoverageRadius: 58,
  },
  AT: {
    tier: 'AT',
    label: 'ERB AT — Alto Tráfego (MT Expandido / 4 Antenas)',
    shortTag: 'ERB AT',
    compoundBounds: {
      xMin: -12.6,
      xMax: 5.4,
      zMin: -6.6,
      zMax: 6.6,
    },
    gateXMin: -4.4,
    gateXMax: -1.0,
    coaxCableCount: 4,
    bridgeHeight: 2.15,
    bridgeEndX: -5.05,
    useRuralPowerStandard: false,
    hasConcreteGateApron: true,
    shelterKind: 'outdoor-cabinet',
    shelterAcUnits: 1,
    externalTeltronic: false,
    parabolicCount: 2,
    hasSectorAntennas: false,
    crFloors: 2,
    rfCoverageRadius: 64,
  },
};

export function getActiveSiteConfig(tier: SiteTier = currentSceneConfig.tier): SiteTierConfig {
  return SITE_TIER_CONFIGS[tier];
}
