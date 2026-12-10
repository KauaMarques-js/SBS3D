import {
  ACTIVE_ENVIRONMENT,
  EnvironmentPreset,
  SiteTier,
  TIER_WORLD_OFFSETS,
  getCurrentEnvironment,
  getCurrentSiteTier,
} from '../presets/siteConfig';

export type EquipmentId = '01' | '02' | '03' | '04' | '05' | '06' | '07';

export interface EquipmentSubItem {
  title: string;
  text: string;
}

export interface TechnicalMetric {
  label: string;
  value: string;
}

export interface EquipmentViewAngle {
  key: 'front' | 'side' | 'detail';
  label: string;
  caption: string;
  /** Direção normalizada da câmera de estúdio em relação ao centro do equipamento */
  direction: [number, number, number];
  /** Multiplicador de distância em relação ao raio da bounding sphere */
  distanceFactor?: number;
}

export interface CameraPose {
  position: [number, number, number];
  target: [number, number, number];
  /** Deslocamento lateral do alvo na tela desktop para manter o equipamento fora do card direito */
  desktopScreenShift?: number;
  /** Deslocamento vertical do alvo no mobile para manter o equipamento acima do bottom-sheet */
  mobileScreenShift?: number;
}

export interface EquipmentSpec {
  id: EquipmentId;
  index: number;
  shortName: string;
  name: string;
  subtitle: string;
  description: string;
  detailedOverview: string;
  highlights: string[];
  technicalSpecs: TechnicalMetric[];
  subItems?: EquipmentSubItem[];
  integration: string;
  connectedTo: EquipmentId[];
  snapshotAngles: [EquipmentViewAngle, EquipmentViewAngle, EquipmentViewAngle];
  opensShelter: boolean;
  camera: CameraPose;
}

// Poses preservadas do preset original 'campo-aberto'
export const OPEN_FIELD_MENU_CAMERA_POSE: CameraPose = {
  position: [44.0, 34.0, 58.0],
  target: [-1.2, 29.0, 0.0],
};

export const OPEN_FIELD_HERO_CAMERA_POSE: CameraPose = {
  position: [40.0, 32.5, 54.0],
  target: [-1.4, 28.5, 0.0],
};

// Poses dedicadas ao preset 'rodovia-rural' (rodovia frontal + acesso da SBS + torre inteira com folga)
export const HIGHWAY_MENU_CAMERA_POSE: CameraPose = {
  position: [19.0, 34.5, 80.0],
  target: [-1.0, 29.0, 2.0],
};

export const HIGHWAY_HERO_CAMERA_POSE: CameraPose = {
  position: [16.0, 32.0, 76.0],
  target: [-1.2, 28.5, 2.0],
};

// Poses dedicadas ao preset 'rodovia-cr' (tudo alinhado para a frente da rodovia: SBS, Guarita, CR e torre inteira com folga)
export const CR_MENU_CAMERA_POSE: CameraPose = {
  position: [28.0, 35.5, 88.0],
  target: [6.5, 28.0, 1.0],
};

export const CR_HERO_CAMERA_POSE: CameraPose = {
  position: [24.0, 33.0, 84.0],
  target: [6.0, 27.5, 1.5],
};

// Poses dedicadas ao cenário MT (Bairro Metropolitano Menos Denso + CR + Avenida + Torre Remota)
export const MT_MENU_CAMERA_POSE: CameraPose = {
  position: [27.5, 36.5, 90.0],
  target: [4.0, 28.2, 0.5],
};

export const MT_HERO_CAMERA_POSE: CameraPose = {
  position: [23.5, 34.0, 85.0],
  target: [3.6, 27.6, 1.0],
};

// Poses dedicadas ao cenário AT (Centro Metropolitano Denso + 2 Torres Remotas + Container + CR 2F)
export const AT_MENU_CAMERA_POSE: CameraPose = {
  position: [29.0, 38.0, 92.0],
  target: [4.2, 29.0, -0.5],
};

export const AT_HERO_CAMERA_POSE: CameraPose = {
  position: [25.0, 35.2, 87.0],
  target: [3.8, 28.4, 0.4],
};

export function offsetCameraPose(pose: CameraPose, tier: SiteTier): CameraPose {
  const [ox, oy, oz] = TIER_WORLD_OFFSETS[tier];
  return {
    ...pose,
    position: [pose.position[0] + ox, pose.position[1] + oy, pose.position[2] + oz],
    target: [pose.target[0] + ox, pose.target[1] + oy, pose.target[2] + oz],
  };
}

export function getMenuCameraPose(
  tier: SiteTier = getCurrentSiteTier(),
  envPreset: EnvironmentPreset = getCurrentEnvironment()
): CameraPose {
  const base =
    tier === 'MT'
      ? MT_MENU_CAMERA_POSE
      : tier === 'AT'
        ? AT_MENU_CAMERA_POSE
        : envPreset === 'rodovia-cr'
          ? CR_MENU_CAMERA_POSE
          : envPreset === 'rodovia-rural'
            ? HIGHWAY_MENU_CAMERA_POSE
            : OPEN_FIELD_MENU_CAMERA_POSE;
  return offsetCameraPose(base, tier);
}

export function getHeroCameraPose(
  tier: SiteTier = getCurrentSiteTier(),
  envPreset: EnvironmentPreset = getCurrentEnvironment()
): CameraPose {
  const base =
    tier === 'MT'
      ? MT_HERO_CAMERA_POSE
      : tier === 'AT'
        ? AT_HERO_CAMERA_POSE
        : envPreset === 'rodovia-cr'
          ? CR_HERO_CAMERA_POSE
          : envPreset === 'rodovia-rural'
            ? HIGHWAY_HERO_CAMERA_POSE
            : OPEN_FIELD_HERO_CAMERA_POSE;
  return offsetCameraPose(base, tier);
}

export const MENU_CAMERA_POSE: CameraPose = getMenuCameraPose('BT', ACTIVE_ENVIRONMENT);

export const MENU_CAMERA_FOV = 52;
export const HERO_CAMERA_FOV = 44;

export const HERO_CAMERA_POSE: CameraPose = getHeroCameraPose('BT', ACTIVE_ENVIRONMENT);

export const SBS_EQUIPMENT: readonly EquipmentSpec[] = [
  {
    id: '01',
    index: 0,
    shortName: 'Antena Omni',
    name: 'ANTENA OMNI',
    subtitle: 'TOPO DA TORRE — IRRADIAÇÃO 360°',
    description:
      'Distribui sinal de rádio em 360 graus no plano horizontal. Responsável por irradiar e receber os sinais de rádio, assegurando a comunicação com outros terminais.',
    detailedOverview:
      'A Antena Omnidirecional colinear é instalada no ponto mais alto da torre para maximizar a linha de visada e eliminar sombras de cobertura ao redor da Estação Rádio Base. Sua haste externa em fibra de vidro protege os elementos irradiantes internos contra vento, radiação UV e descargas atmosféricas, garantindo comunicação uniforme com rádios portáteis, viaturas e terminais fixos em todas as direções.',
    highlights: [
      'Cobertura circular horizontal de 360° com ganho uniforme em todo o entorno da estação.',
      'Radome cilíndrico em fibra de vidro de alta resistência mecânica e proteção contra intempéries.',
      'Suportes afastadores em aço galvanizado com abraçadeiras duplas para isolar a antena da estrutura metálica.',
      'Conector coaxial RF de baixa perda com bota de vedação e loop de gotejamento ligado ao esteiramento.',
    ],
    technicalSpecs: [
      { label: 'Padrão de Irradiação', value: 'Omnidirecional 360° (horizontal)' },
      { label: 'Posição na SBS', value: 'Topo / braços laterais superiores' },
      { label: 'Invólucro', value: 'Fibra de vidro branca com proteção UV' },
      { label: 'Fixação', value: 'Suportes galvanizados + abraçadeiras' },
      { label: 'Interface RF', value: 'Conector coaxial 7-16 DIN / N vedado' },
      { label: 'Função Crítica', value: 'Transmissão e recepção com terminais' },
    ],
    integration:
      'Fixada no topo da torre (06) por suportes galvanizados com abraçadeiras e conectada via cabo coaxial RF que desce pelo esteiramento até o Rádio / ERB BT (03).',
    connectedTo: ['06', '03'],
    snapshotAngles: [
      {
        key: 'front',
        label: 'Vista Frontal',
        caption: 'Conjunto simétrico de hastes omnidirecionais com afastadores horizontais galvanizados e cabos jumpers.',
        direction: [0.0, 0.08, 1.0],
        distanceFactor: 2.35,
      },
      {
        key: 'side',
        label: 'Vista Lateral',
        caption: 'Perfil lateral destacando o alinhamento vertical da haste em fibra de vidro, abraçadeiras e conector inferior.',
        direction: [1.0, 0.1, 0.12],
        distanceFactor: 2.35,
      },
      {
        key: 'detail',
        label: 'Perspectiva 3/4',
        caption: 'Ângulo tridimensional evidenciando o afastamento da treliça e o loop de vedação do cabo RF.',
        direction: [0.72, 0.34, 0.72],
        distanceFactor: 2.25,
      },
    ],
    opensShelter: false,
    camera: {
      position: [9.0, 56.0, 9.8],
      target: [2.2, 55.0, 0.0],
      desktopScreenShift: 0.16,
      mobileScreenShift: 0.15,
    },
  },
  {
    id: '02',
    index: 1,
    shortName: 'Rack Interno',
    name: 'RACK INTERNO',
    subtitle: 'EQUIPAMENTOS DE SUPORTE — INTERIOR DO ABRIGO',
    description:
      'Estrutura interna 19" responsável pela proteção elétrica, interconexão de rede e autonomia energética da Estação Rádio Base.',
    detailedOverview:
      'O Rack Interno padrão 19 polegadas concentra toda a infraestrutura de sustentação elétrica e lógica da SBS. Organizado em três níveis funcionais de fácil manutenção, protege os circuitos contra surtos e curtos-circuitos, gerencia o tráfego de dados vindo do Rádio Enlace e assegura operação contínua mesmo diante de falhas na rede elétrica comercial através do banco de baterias estacionárias.',
    highlights: [
      'Estrutura metálica 19" com perfis perfurados e barramento dedicado de aterramento em cobre.',
      'Quadro de distribuição superior com trilho DIN, disjuntores individuais identificados e proteção de circuitos.',
      'Unidade intermediária de Link com patch panel, portas Ethernet/fibra, patch cords e LEDs de diagnóstico.',
      'Banco inferior de baterias estacionárias interligadas por barramentos de cobre/chumbo e cabeamento DC dimensionado.',
    ],
    technicalSpecs: [
      { label: 'Padrão Mecânico', value: 'Bastidor telecom 19" perfurado' },
      { label: 'Proteção Elétrica', value: 'Quadro QDC com trilho DIN e disjuntores' },
      { label: 'Conectividade', value: 'Switch / Roteador de Link + Patch Panel' },
      { label: 'Autonomia', value: 'Banco de baterias estacionárias 48V DC' },
      { label: 'Aterramento', value: 'Barramento lateral em cobre contínuo' },
      { label: 'Instalação', value: 'Interior do Gabinete Outdoor (04) — ventilação passiva' },
    ],
    subItems: [
      { title: 'DISJUNTORES', text: 'Proteção elétrica dos circuitos de energia e equipamentos ativos.' },
      { title: 'LINK', text: 'Conexão com a rede do sistema e roteamento de dados do backhaul.' },
      { title: 'BATERIA', text: 'Autonomia energética imediata em caso de queda da rede elétrica.' },
    ],
    integration:
      'Alojado no interior do Gabinete / Abrigo Técnico (04); protege eletricamente toda a estação, mantém autonomia via banco de baterias e interliga o Rádio Enlace (05) ao Rádio / ERB BT (03).',
    connectedTo: ['04', '03', '05'],
    snapshotAngles: [
      {
        key: 'front',
        label: 'Vista Frontal',
        caption: 'Disposição vertical dos 3 subsistemas: Disjuntores no topo, Link de rede ao centro e Banco de Baterias na base.',
        direction: [0.0, 0.04, 1.0],
        distanceFactor: 2.35,
      },
      {
        key: 'side',
        label: 'Vista Lateral',
        caption: 'Profundidade estrutural do gabinete 19", prateleiras reforçadas e roteamento lateral do cabeamento.',
        direction: [0.96, 0.08, 0.3],
        distanceFactor: 2.4,
      },
      {
        key: 'detail',
        label: 'Perspectiva 3/4',
        caption: 'Visão em perspectiva evidenciando barramentos de cobre, patch cords e trilho DIN frontal.',
        direction: [-0.58, 0.24, 0.82],
        distanceFactor: 2.3,
      },
    ],
    opensShelter: true,
    camera: {
      position: [-6.25, 8.78, 0.55],
      target: [-3.55, 8.62, 0.0],
      desktopScreenShift: 0.17,
      mobileScreenShift: 0.14,
    },
  },
  {
    id: '03',
    index: 2,
    shortName: 'Rádio / ERB BT',
    name: 'RÁDIO / ERB BT',
    subtitle: 'MÓDULO OUTDOOR DE TRANSMISSÃO E RECEPÇÃO — TELTRONIC',
    description:
      'Responsável pela transmissão e recepção de sinais de rádio, garantindo a cobertura e conectividade da rede.',
    detailedOverview:
      'No padrão BT (Baixo Tráfego), o módulo Rádio / ERB BT Teltronic é montado no alto da face leste (+X) da torre (06), de lado e logo abaixo do Rádio Enlace (05). Construído em chassi industrial IP65 de alta dissipação térmica, realiza modulação, amplificação, recepção e controle dos canais de rádio em campo aberto, recebendo energia DC e fibra pelo esteiramento desde o Gabinete (04) e ligando-se por jumpers coaxiais curtos ao topo da torre.',
    highlights: [
      'Chassi metálico outdoor IP65 cinza-claro fixado de lado no alto da face leste (+X) da torre, logo abaixo do Rádio Enlace (05).',
      'Aletas verticais extrudadas nas duas laterais para dissipação térmica passiva em operação contínua 24/7.',
      'Prensa-cabos inferiores vedados para alimentação DC, fibra óptica/dados e 2 jumpers coaxiais RF.',
      'Integração enxuta no alto da torre (06), interligado pelo esteiramento vertical ao Gabinete (04).',
    ],
    technicalSpecs: [
      { label: 'Fabricante / Modelo', value: 'Teltronic — Módulo Outdoor ERB BT' },
      { label: 'Função Principal', value: 'Transmissão, recepção e controle RF' },
      { label: 'Refrigeração', value: 'Aletas laterais de dissipação térmica' },
      { label: 'Montagem BT', value: 'Suporte lateral (+X) na torre, abaixo de (05)' },
      { label: 'Portas Inferiores', value: 'DC PWR, 2× RF Coax, Fibra / Ethernet' },
      { label: 'Operação', value: 'Contínua 24/7 em campo aberto (IP65)' },
    ],
    integration:
      'Fixado de lado na treliça superior leste (+X) da torre (06) logo abaixo do Rádio Enlace (05), recebe alimentação DC e fibra óptica do Gabinete Outdoor (04) pelo esteiramento e envia o sinal RF por jumpers coaxiais até a Antena Omni (01).',
    connectedTo: ['02', '04', '01'],
    snapshotAngles: [
      {
        key: 'front',
        label: 'Vista Frontal',
        caption: 'Painel frontal Teltronic com identificação técnica, venezianas superiores e legenda das portas inferiores.',
        direction: [0.0, 0.04, 1.0],
        distanceFactor: 2.3,
      },
      {
        key: 'side',
        label: 'Vista Lateral',
        caption: 'Perfil lateral destacando o conjunto de aletas verticais de dissipação térmica, suporte H-frame e fechos.',
        direction: [1.0, 0.06, 0.14],
        distanceFactor: 2.35,
      },
      {
        key: 'detail',
        label: 'Perspectiva 3/4',
        caption: 'Vista tridimensional mostrando o chassi outdoor no pedestal metálico e a saída dos jumpers RF/DC/fibra.',
        direction: [0.66, 0.22, 0.78],
        distanceFactor: 2.3,
      },
    ],
    opensShelter: false,
    camera: {
      position: [5.6, 33.95, 1.65],
      target: [2.56, 33.82, 0.28],
      desktopScreenShift: 0.17,
      mobileScreenShift: 0.14,
    },
  },
  {
    id: '04',
    index: 3,
    shortName: 'Gabinete Outdoor',
    name: 'GABINETE OUTDOOR',
    subtitle: 'GABINETE OUTDOOR — PADRÃO BT',
    description:
      'Acomoda os principais equipamentos eletrônicos responsáveis pelo processamento, controle e distribuição dos sinais. Com a porta aberta, clique no Rack Interno (02) para inspecioná-lo.',
    detailedOverview:
      'No padrão BT (Baixo Tráfego), o Gabinete Outdoor Compacto substitui o abrigo de grande porte por um armário metálico industrial (~1,88m) vedado e apoiado de lado em plataforma metálica elevada fixada no exterior oeste (-X) da torre. Equipado com venezianas de ventilação, borracha de vedação perimetral, fechadura industrial e alimentação vinda do padrão de entrada rural, protege o Rack Interno (disjuntores, link e baterias) contra chuva, poeira e calor em campo aberto.',
    highlights: [
      'Armário metálico outdoor industrial cinza-claro (~1,88m) montado de lado em plataforma metálica elevada no exterior oeste (-X) da torre.',
      'Porta frontal articulada com borracha de vedação, fechadura industrial e abertura suave para inspeção.',
      'Venezianas frontais e laterais de ventilação passiva + pingadeira superior contra chuva.',
      'Recebe alimentação protegida do padrão rural e sobe energia DC e fibra óptica pelo esteiramento até a ERB (03).',
    ],
    technicalSpecs: [
      { label: 'Tipo / Porte', value: 'Gabinete Outdoor Compacto — Padrão BT' },
      { label: 'Fundação', value: 'Plataforma metálica elevada na torre (06)' },
      { label: 'Proteção Física', value: 'Chapa metálica IP55 + vedação e fechadura' },
      { label: 'Ventilação', value: 'Venezianas frontais e laterais + pingadeira' },
      { label: 'Entrada Elétrica', value: 'Eletroduto blindado do padrão rural' },
      { label: 'Conteúdo Interno', value: 'Rack Interno 19" (02) com baterias e QDC' },
    ],
    integration:
      'Instalado de lado sobre plataforma metálica elevada no exterior oeste (-X) da torre (06), abriga o Rack Interno (02) e envia energia protegida e fibra pelo esteiramento vertical até o módulo Rádio / ERB BT (03) abaixo do Rádio Enlace (05).',
    connectedTo: ['02', '03', '06'],
    snapshotAngles: [
      {
        key: 'front',
        label: 'Vista Frontal',
        caption: 'Porta frontal do gabinete outdoor compacto com venezianas, placa técnica, vedação e fechadura industrial.',
        direction: [0.0, 0.06, 1.0],
        distanceFactor: 2.35,
      },
      {
        key: 'side',
        label: 'Vista Lateral',
        caption: 'Perfil lateral mostrando a profundidade do gabinete, veneziana superior e apoio sobre o pedestal de concreto.',
        direction: [1.0, 0.1, 0.16],
        distanceFactor: 2.35,
      },
      {
        key: 'detail',
        label: 'Perspectiva 3/4',
        caption: 'Visão externa completa do gabinete outdoor BT com pingadeira superior e porta levemente entreaberta.',
        direction: [-0.68, 0.26, 0.78],
        distanceFactor: 2.35,
      },
    ],
    opensShelter: true,
    camera: {
      position: [-8.1, 9.1, 1.35],
      target: [-3.55, 8.6, -0.05],
      desktopScreenShift: 0.16,
      mobileScreenShift: 0.15,
    },
  },
  {
    id: '05',
    index: 4,
    shortName: 'Rádio Enlace',
    name: 'RÁDIO ENLACE',
    subtitle: 'TRANSMISSÃO DE ERB PARA ERB — TERÇO SUPERIOR',
    description:
      'Responsável por irradiar e receber os sinais de ERB para ERB, assegurando a comunicação ponto a ponto com outras unidades da rede.',
    detailedOverview:
      'A antena parabólica de Rádio Enlace (micro-ondas ponto a ponto) interliga esta Estação Rádio Base a outra estação remota no horizonte sem depender de cabos terrestres. Seu refletor parabólico côncavo metálico concentra o sinal no alimentador central (feed horn) sustentado por três hastes tripé, enquanto o conjunto traseiro (ODU + ajuste fino de azimute e elevação) garante alinhamento milimétrico e máxima estabilidade de backhaul.',
    highlights: [
      'Antena parabólica direcional de alta precisão alinhada visualmente com a torre ERB remota no horizonte.',
      'Refletor parabólico côncavo em alumínio fosco com alimentador central (feed horn) e 3 hastes tripé.',
      'Unidade transceptora traseira (ODU) acoplada diretamente atrás do refletor parabólico para minimizar perdas.',
      'Suporte lateral afastado da treliça com fusos roscados de ajuste fino de azimute e elevação.',
    ],
    technicalSpecs: [
      { label: 'Tipo de Enlace', value: 'Micro-ondas ponto a ponto (ERB ↔ ERB)' },
      { label: 'Refletor', value: 'Parabólico côncavo metálico + feed horn' },
      { label: 'Unidade Ativa', value: 'Transceptor ODU acoplado na traseira' },
      { label: 'Alinhamento', value: 'Ajuste fino mecânico (azimute e elevação)' },
      { label: 'Montagem', value: 'Mastro lateral no terço superior da torre' },
      { label: 'Conexão', value: 'Guia de onda / cabo ao Link do Rack (02)' },
    ],
    integration:
      'Fixada na lateral alta da torre (06) com ajuste fino de azimute/elevação voltado para a estação remota no horizonte; conduz os dados de backhaul pelo guia de onda até o Link no Rack Interno (02).',
    connectedTo: ['06', '02'],
    snapshotAngles: [
      {
        key: 'front',
        label: 'Vista Frontal',
        caption: 'Refletor parabólico côncavo em alumínio com alimentador central (feed horn) e 3 hastes tripé.',
        direction: [1.0, 0.08, 0.14],
        distanceFactor: 2.25,
      },
      {
        key: 'side',
        label: 'Vista Lateral',
        caption: 'Perfil lateral mostrando a profundidade côncava da parábola, o alimentador frontal, a caixa ODU e o mastro afastador.',
        direction: [0.06, 0.1, 1.0],
        distanceFactor: 2.3,
      },
      {
        key: 'detail',
        label: 'Traseira / Ajuste',
        caption: 'Detalhe posterior do refletor metálico, unidade ODU, abraçadeiras do mastro e hastes de azimute/elevação.',
        direction: [-0.85, 0.26, 0.56],
        distanceFactor: 2.3,
      },
    ],
    opensShelter: false,
    camera: {
      position: [6.8, 41.0, 5.4],
      target: [2.6, 40.2, 0.28],
      desktopScreenShift: 0.16,
      mobileScreenShift: 0.15,
    },
  },
  {
    id: '06',
    index: 5,
    shortName: 'Torre de Transmissão',
    name: 'TORRE DE TRANSMISSÃO',
    subtitle: 'ESTRUTURA AUTOPORTANTE TRELIÇADA EM AÇO',
    description:
      'Garante a altura necessária para cobertura de sinal em longas distâncias, maximizando o alcance e a qualidade da rede.',
    detailedOverview:
      'A Torre Autoportante Treliçada em aço estrutural eleva as antenas acima de relevo, árvores e edificações para garantir alcance máximo de rádio e visada limpa para o enlace ponto a ponto. Pintada em módulos alternados de laranja-sinalização e branco conforme normas de balizamento aeronáutico, integra escada marinheiro com gaiola de proteção, plataformas intermediárias de descanso em grade industrial, esteiramento completo de cabos coaxiais e sistema de para-raios no ápice.',
    highlights: [
      'Estrutura metálica treliçada em 12 seções alternadas (laranja-sinalização e branco fosco) com chapas de ligação.',
      'Chumbada em bloco de concreto armado com 4 sapatas estruturais, chapas de base e 16 chumbadores.',
      'Escada marinheiro central com degraus e gaiola guarda-corpo, além de 3 plataformas de descanso em grade metálica.',
      'Esteiramento vertical e horizontal conduzindo 2 cabos coaxiais presos por abraçadeiras + para-raios Franklin e balizador.',
    ],
    technicalSpecs: [
      { label: 'Tipo Estrutural', value: 'Torre autoportante treliçada de 4 faces' },
      { label: 'Sinalização', value: 'Módulos laranja/branco + balizador LED' },
      { label: 'Acesso Técnico', value: 'Escada marinheiro com gaiola e plataformas' },
      { label: 'Infra de Cabos', value: 'Esteiramento vertical + ponte horizontal' },
      { label: 'Proteção SPDA', value: 'Para-raios Franklin no ápice + aterramento' },
      { label: 'Fundação', value: 'Bloco e sapatas em concreto armado' },
    ],
    integration:
      'Chumbada no bloco de concreto com sapatas estruturais; sustenta a escada marinheiro, o esteiramento vertical de cabos coaxiais, a Antena Omni (01) e o Rádio Enlace (05).',
    connectedTo: ['01', '05', '04'],
    snapshotAngles: [
      {
        key: 'front',
        label: 'Vista Frontal',
        caption: 'Elevação completa da treliça autoportante com seções alternadas laranja/branco, plataformas e balizador no topo.',
        direction: [0.0, 0.06, 1.0],
        distanceFactor: 2.35,
      },
      {
        key: 'side',
        label: 'Vista Lateral',
        caption: 'Perfil lateral destacando a escada marinheiro com gaiola, o feixe coaxial e a saída do esteiramento horizontal.',
        direction: [1.0, 0.08, 0.12],
        distanceFactor: 2.35,
      },
      {
        key: 'detail',
        label: 'Perspectiva 3/4',
        caption: 'Perspectiva arquitetônica evidenciando as 4 faces treliçadas, plataformas em grade industrial e fundação em concreto.',
        direction: [0.7, 0.36, 0.72],
        distanceFactor: 2.25,
      },
    ],
    opensShelter: false,
    camera: {
      position: [40.0, 33.0, 52.0],
      target: [0.0, 29.5, 0.0],
      desktopScreenShift: 0.16,
      mobileScreenShift: 0.14,
    },
  },
  {
    id: '07',
    index: 6,
    shortName: 'Caixa de Baterias',
    name: 'CAIXA DE BATERIAS (6× 12V)',
    subtitle: 'CAIXA DE INTEMPÉRIE COM BATERIAS (CÓD. 276879) — MT / AT',
    description:
      'Caixa outdoor instalada ao lado do Gabinete 41U na betonilha de concreto, abrigando 6 baterias estacionárias 12V 180Ah para autonomia do site ERB-MT/AT.',
    detailedOverview:
      'Conforme o Memorial RISP Mato Grosso (item 1.14), a Caixa de Intempérie com Baterias é instalada sobre a betonilha ao lado do Gabinete 41U (04). Possui porta frontal com fecho para cadeado, saída de cabo inferior interligada ao barramento de 24 VDC do sistema PSI AC 3000 EM e aloja 6 baterias de 12 VDC / 180 Ah.',
    highlights: [
      '6 baterias estacionárias de 12 VDC / 180 Ah organizadas em duas fileiras com bornes acessíveis.',
      'Caixa outdoor metálica (1.000 × 603,5 × 700 mm) sobre betonilha ao lado do Gabinete 41U.',
      'Porta frontal articulada com fecho preparado para cadeado e vedação contra intempéries.',
      'Eletroduto inferior blindado levando alimentação de autonomia ao Rack 19" (02).',
    ],
    technicalSpecs: [
      { label: 'Código Teltronic', value: '276879 (Caixa) / YNRD12NDT180' },
      { label: 'Banco de Baterias', value: '6× 12 VDC — 180 Ah (60 kg/unid.)' },
      { label: 'Dimensões da Caixa', value: '1.000 × 603,5 × 700 mm' },
      { label: 'Instalação', value: 'Betonilha ao lado do Gabinete 41U (04)' },
      { label: 'Interligação', value: 'Saída inferior DC 24 V para o PSI AC 3000 EM' },
      { label: 'Operação', value: '−40 °C a +50 °C com fecho para cadeado' },
    ],
    integration:
      'Instalada na mesma betonilha ao lado do Gabinete de Intempérie 41U (04), fornece autonomia contínua em 24 VDC ao sistema de alimentação PSI AC 3000 EM do Rack 19" (02) durante falhas da rede AC.',
    connectedTo: ['04', '02'],
    snapshotAngles: [
      {
        key: 'front',
        label: 'Vista Frontal',
        caption: 'Caixa de intempérie com porta entreaberta exibindo o banco de 6 baterias 12V 180Ah.',
        direction: [0.0, 0.14, 1.0],
        distanceFactor: 2.3,
      },
      {
        key: 'side',
        label: 'Vista Lateral',
        caption: 'Perfil lateral mostrando altura reduzida (~700 mm), tampa inclinada e saída inferior.',
        direction: [1.0, 0.18, 0.18],
        distanceFactor: 2.35,
      },
      {
        key: 'detail',
        label: 'Perspectiva 3/4',
        caption: 'Detalhe interno das duas fileiras de baterias estacionárias com bornes positivo/negativo.',
        direction: [0.64, 0.36, 0.78],
        distanceFactor: 2.25,
      },
    ],
    opensShelter: true,
    camera: {
      position: [-7.25, 1.45, 3.1],
      target: [-7.25, 0.78, 0.0],
      desktopScreenShift: 0.17,
      mobileScreenShift: 0.14,
    },
  },
] as const;

export function getEquipmentById(
  id: EquipmentId,
  tier: SiteTier = getCurrentSiteTier()
): EquipmentSpec {
  const found = SBS_EQUIPMENT.find((item) => item.id === id);
  if (!found) {
    throw new Error(`Equipamento SBS desconhecido: ${id}`);
  }

  if (tier === 'BT') {
    return {
      ...found,
      camera: offsetCameraPose(found.camera, 'BT'),
    };
  }

  // Adapta poses de câmera, subtítulos e abertura do Gabinete 41U para variantes urbanas MT e AT
  if (id === '02') {
    return {
      ...found,
      shortName: 'Rack 19" 41U',
      name: 'RACK 19" — PSI / MNI / RF',
      subtitle: 'PSI AC 3000 EM + RACK MNI / SWITCH / MSYNC + COMBINADOR RF',
      description:
        'Bastidor 19" interno do Gabinete 41U reunindo as peças principais do Memorial RISP: sistema de alimentação PSI AC 3000 EM (24VDC), Rack MNI com Switch/MSYNC/SNI e Combinador de cavidades RF.',
      camera: offsetCameraPose(
        {
          position: [-5.65, 1.48, 3.15],
          target: [-5.65, 1.32, 0.0],
          desktopScreenShift: 0.17,
          mobileScreenShift: 0.14,
        },
        tier
      ),
    };
  }

  if (id === '03') {
    return {
      ...found,
      shortName: tier === 'AT' ? 'BSR TETRA AT' : 'BSR TETRA MT',
      name: tier === 'AT' ? 'BSR TETRA — AT' : 'BSR TETRA — MT',
      subtitle: 'BASE STATION REPEATER TETRA (D138P01) — INTERIOR DO GABINETE 41U',
      description:
        'Unidade de rádio TETRA obrigatória da NEBULA (3U em rack 19"), com módulos RPS, RPA, RTX, RRX e RCPU instalada dentro do Gabinete de Intempérie 41U.',
      opensShelter: true,
      camera: offsetCameraPose(
        {
          position: [-5.65, 1.8, 2.7],
          target: [-5.65, 1.76, 0.01],
          desktopScreenShift: 0.17,
          mobileScreenShift: 0.14,
        },
        tier
      ),
    };
  }

  if (id === '04') {
    const isAT = tier === 'AT';
    return {
      ...found,
      shortName: isAT ? 'Gabinete 41U + Baterias' : 'Gabinete 41U + Baterias',
      name: isAT ? 'GABINETE 41U + CAIXA DE BATERIAS (AT)' : 'GABINETE 41U + CAIXA DE BATERIAS (MT)',
      subtitle: isAT
        ? 'GABINETE DE INTEMPÉRIE 41U (D480001) + CAIXA 6× BATERIAS (AT)'
        : 'GABINETE DE INTEMPÉRIE 41U (D480001) + CAIXA 6× BATERIAS (MT)',
      description:
        'Conjunto SBS conforme Memorial RISP: Gabinete de Intempérie 41U 19" com ar-condicionado STULZ na porta frontal e Caixa de Intempérie com 6 baterias 12V 180Ah ao lado na betonilha. Com as portas abertas, clique no Rack 19" (02), na BSR TETRA (03) ou na Caixa de Baterias (07).',
      connectedTo: ['02', '03', '07', '06'],
      camera: offsetCameraPose(
        {
          position: [-4.6, 2.05, 5.7],
          target: [-6.35, 1.2, 0.0],
          desktopScreenShift: 0.16,
          mobileScreenShift: 0.15,
        },
        tier
      ),
    };
  }

  if (id === '05') {
    if (tier === 'MT') {
      return {
        ...found,
        camera: offsetCameraPose(
          {
            position: [7.0, 41.0, 5.6],
            target: [2.6, 40.2, 0.28],
            desktopScreenShift: 0.16,
            mobileScreenShift: 0.15,
          },
          tier
        ),
      };
    }
    return {
      ...found,
      subtitle: 'DUPLO ENLACE MICRO-ONDAS — REDE URBANA REDUNDANTE',
      camera: offsetCameraPose(
        {
          position: [-8.0, 41.8, 6.2],
          target: [-2.4, 40.75, 0.0],
          desktopScreenShift: 0.16,
          mobileScreenShift: 0.15,
        },
        tier
      ),
    };
  }

  if (id === '01' && tier === 'MT') {
    return {
      ...found,
      shortName: '3 Antenas Omni',
      name: 'ANTENAS OMNI (1 TX + 2 RX)',
      subtitle: 'SISTEMA RADIANTE 380–430 MHz — MÉDIO TRÁFEGO (SBS)',
      camera: offsetCameraPose(found.camera, tier),
    };
  }

  if (id === '01' && tier === 'AT') {
    return {
      ...found,
      shortName: '4 Antenas Omni',
      name: '4 ANTENAS OMNI — ALTO TRÁFEGO',
      subtitle: 'EXPANSÃO MT COM 4 ANTENAS OMNIDIRECIONAIS 360°',
      camera: offsetCameraPose(found.camera, tier),
    };
  }

  return {
    ...found,
    camera: offsetCameraPose(found.camera, tier),
  };
}
