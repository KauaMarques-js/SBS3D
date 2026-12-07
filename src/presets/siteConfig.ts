export type SiteTier = 'BT' | 'MT' | 'AT';

/**
 * Variante ativa da Estação Rádio Base (SBS):
 * - 'BT': Baixo Tráfego (gabinete outdoor compacto + módulo Teltronic externo + pátio rural enxuto)
 * - 'MT': Médio Tráfego (container abrigo + pátio amplo preservados em variants/mt)
 * - 'AT': Alto Tráfego (expansão futura baseada em container + banco ampliado)
 */
export const ACTIVE_SITE_TIER: SiteTier = 'BT';

export interface CompoundBounds {
  xMin: number;
  xMax: number;
  zMin: number;
  zMax: number;
}

export interface SiteTierConfig {
  tier: SiteTier;
  label: string;
  compoundBounds: CompoundBounds;
  gateXMin: number;
  gateXMax: number;
  coaxCableCount: number;
  bridgeHeight: number;
  bridgeEndX: number;
  useRuralPowerStandard: boolean;
  hasConcreteGateApron: boolean;
  shelterKind: 'outdoor-cabinet' | 'container';
  /** Se o Rádio / ERB BT (03) fica montado externamente ao lado do gabinete (BT) */
  externalTeltronic: boolean;
}

export const SITE_TIER_CONFIGS: Record<SiteTier, SiteTierConfig> = {
  BT: {
    tier: 'BT',
    label: 'ERB BT — Baixo Tráfego (Campo Aberto)',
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
    externalTeltronic: true,
  },
  MT: {
    tier: 'MT',
    label: 'ERB MT — Médio Tráfego (Abrigo Container)',
    compoundBounds: {
      xMin: -14.6,
      xMax: 9.8,
      zMin: -9.2,
      zMax: 9.2,
    },
    gateXMin: -4.6,
    gateXMax: 0.2,
    coaxCableCount: 6,
    bridgeHeight: 2.58,
    bridgeEndX: -4.55,
    useRuralPowerStandard: false,
    hasConcreteGateApron: true,
    shelterKind: 'container',
    externalTeltronic: false,
  },
  AT: {
    tier: 'AT',
    label: 'ERB AT — Alto Tráfego (Abrigo Container)',
    compoundBounds: {
      xMin: -14.6,
      xMax: 9.8,
      zMin: -9.2,
      zMax: 9.2,
    },
    gateXMin: -4.6,
    gateXMax: 0.2,
    coaxCableCount: 6,
    bridgeHeight: 2.58,
    bridgeEndX: -4.55,
    useRuralPowerStandard: false,
    hasConcreteGateApron: true,
    shelterKind: 'container',
    externalTeltronic: false,
  },
};

export function getActiveSiteConfig(tier: SiteTier = ACTIVE_SITE_TIER): SiteTierConfig {
  return SITE_TIER_CONFIGS[tier];
}
