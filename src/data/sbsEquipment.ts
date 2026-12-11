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
    subtitle: 'SINAL DE RÁDIO EM 360° — BAIXO TRÁFEGO',
    description:
      'Transmite e recebe o sinal de rádio das viaturas em todas as direções ao redor da torre.',
    detailedOverview:
      'Na estação de baixo tráfego (BT), uma antena cobre todas as direções. A capa de fibra de vidro protege a antena do tempo.',
    highlights: [
      'Espalha o sinal de rádio em círculo completo (360°) ao redor de toda a região.',
      'Fica no ponto mais alto da torre para o sinal passar por cima de árvores, morros e prédios.',
      'Revestida em fibra de vidro resistente à chuva, poeira, vento e sol intenso.',
      'Conta com proteção contra raios (descarregador de gás) na entrada dos cabos.',
    ],
    technicalSpecs: [
      { label: 'Configuração BT', value: '1 Antena Omni TX/RX (380–430 MHz)' },
      { label: 'Modelo de referência', value: 'SCLLC356-HTBLDF (Teltronic / RISP)' },
      { label: 'Cobertura', value: 'Omnidirecional 360° no plano horizontal' },
      { label: 'Proteção contra Raios', value: 'Descarregador de gás (YSPNBN950706C0001)' },
      { label: 'Cabeamento BT', value: 'Cabo coaxial 1/2" (206008) + remendo 2 m' },
      { label: 'Posição na Torre', value: 'Topo da torre com suportes galvanizados' },
    ],
    integration:
      'Um cabo liga a antena no alto da torre (06) ao rádio da estação (03).',
    connectedTo: ['06', '03'],
    snapshotAngles: [
      {
        key: 'front',
        label: 'Vista Frontal',
        caption: 'Antena omnidirecional no topo da torre com suportes metálicos e cabos protegidos.',
        direction: [0.0, 0.08, 1.0],
        distanceFactor: 2.35,
      },
      {
        key: 'side',
        label: 'Vista Lateral',
        caption: 'Perfil lateral mostrando o corpo em fibra de vidro e a fixação afastada da torre.',
        direction: [1.0, 0.1, 0.12],
        distanceFactor: 2.35,
      },
      {
        key: 'detail',
        label: 'Vista em ângulo',
        caption: 'Detalhe do afastamento da estrutura e da saída vedada do cabo de sinal.',
        direction: [0.72, 0.34, 0.72],
        distanceFactor: 2.25,
      },
    ],
    opensShelter: false,
    camera: {
      position: [11.8, 46.8, 12.6],
      target: [1.8, 45.4, 0.0],
      desktopScreenShift: 0.16,
      mobileScreenShift: 0.15,
    },
  },
  {
    id: '02',
    index: 1,
    shortName: 'Rack Interno',
    name: 'RACK INTERNO',
    subtitle: 'ENERGIA, REDE E BATERIAS — DENTRO DO GABINETE',
    description:
      'Reúne a proteção elétrica, o roteador e a alimentação de reserva da estação. Em caso de queda de energia, o nobreak passa a usar as baterias.',
    detailedOverview:
      'O rack organiza os aparelhos dentro do armário. O roteador liga a estação à rede, e o nobreak usa as duas baterias assim que falta energia.',
    highlights: [
      'O nobreak de 1 kVA usa as baterias durante uma queda de energia.',
      'Duas baterias estacionárias de 12V 100Ah que mantêm a estação no ar durante apagões.',
      'Roteador interno que liga a estação à rede estadual de comunicação.',
      'Transformador e disjuntores dedicados para proteger os equipamentos contra surtos.',
    ],
    technicalSpecs: [
      { label: 'Nobreak (UPS BT)', value: 'Outdoor Online UPS 1 kVA (YESTOUTDOORUPS1KVA)' },
      { label: 'Baterias BT', value: '2× 12V / 100Ah (0 ms de comutação)' },
      { label: 'Transformador', value: '220/220V — 630 VA (YPYXPD-630)' },
      { label: 'Roteador de Rede', value: 'Router Board 750GR3 (151522)' },
      { label: 'Proteção Elétrica', value: 'Disjuntores em trilho DIN + aterramento' },
      { label: 'Instalação', value: 'Interior do Gabinete Outdoor BT (04)' },
    ],
    subItems: [
      { title: 'PROTEÇÃO DE ENERGIA', text: 'Disjuntores e transformador que evitam danos por queda ou pico de luz.' },
      { title: 'CONEXÃO DE REDE', text: 'Roteador que leva o sinal da estação até a central de comando.' },
      { title: 'NOBREAK E BATERIAS', text: 'Mantém a estação funcionando na hora, sem interrupção, durante uma queda de energia.' },
    ],
    integration:
      'O rack fica dentro do Gabinete Outdoor (04). Alimenta o rádio (03) e recebe os dados da ligação entre torres (05).',
    connectedTo: ['04', '03', '05'],
    snapshotAngles: [
      {
        key: 'front',
        label: 'Vista Frontal',
        caption: 'Organização interna com proteção elétrica no topo, roteador ao centro e baterias na base.',
        direction: [0.0, 0.04, 1.0],
        distanceFactor: 2.35,
      },
      {
        key: 'side',
        label: 'Vista Lateral',
        caption: 'Estrutura metálica interna com prateleiras reforçadas e passagem organizada dos cabos.',
        direction: [0.96, 0.08, 0.3],
        distanceFactor: 2.4,
      },
      {
        key: 'detail',
        label: 'Vista em ângulo',
        caption: 'Detalhe das conexões de energia, disjuntores e baterias de emergência.',
        direction: [-0.58, 0.24, 0.82],
        distanceFactor: 2.3,
      },
    ],
    opensShelter: true,
    camera: {
      position: [-5.55, 8.78, 0.55],
      target: [-2.85, 8.62, 0.0],
      desktopScreenShift: 0.17,
      mobileScreenShift: 0.14,
    },
  },
  {
    id: '03',
    index: 2,
    shortName: 'Rádio da estação BT',
    name: 'RÁDIO DA ESTAÇÃO BT (MBS)',
    subtitle: 'RÁDIO DA ESTAÇÃO DE BAIXO TRÁFEGO',
    description:
      'Processa as chamadas das equipes e usa a antena da torre para transmitir e receber o sinal.',
    detailedOverview:
      'O rádio Teltronic MBS fica preso à torre em uma caixa para uso ao ar livre. Atende até três conversas ao mesmo tempo e usa um canal separado para controlar as chamadas.',
    highlights: [
      'Permite até 3 conversas de voz simultâneas mais 1 canal exclusivo de controle.',
      'Montado do lado de fora da torre em caixa blindada contra chuva e poeira (IP66).',
      'Resfria sozinho pelas aletas laterais de alumínio, sem precisar de ventilador ou ar-condicionado.',
      'Funciona 24 horas por dia com baixo consumo de energia.',
    ],
    technicalSpecs: [
      { label: 'Modelo de referência', value: 'MBS Teltronic TETRA (D148P01O01O17L)' },
      { label: 'Capacidade', value: '1 portadora (3 canais de voz + 1 controle)' },
      { label: 'Potência de Saída', value: '10 W (faixa 380–400 MHz)' },
      { label: 'Proteção Climática', value: 'IP66 — uso ao ar livre sem ar-condicionado' },
      { label: 'Montagem BT', value: 'Fixado na torre (06), abaixo do Enlace (05)' },
      { label: 'Operação', value: 'Contínua 24/7 com resfriamento passivo' },
    ],
    integration:
      'Recebe energia e rede do gabinete (04) e se liga à Antena Omni (01).',
    connectedTo: ['02', '04', '01'],
    snapshotAngles: [
      {
        key: 'front',
        label: 'Vista Frontal',
        caption: 'Frente do módulo de rádio Teltronic preparado para uso externo na torre.',
        direction: [0.0, 0.04, 1.0],
        distanceFactor: 2.3,
      },
      {
        key: 'side',
        label: 'Vista Lateral',
        caption: 'As peças laterais ajudam a liberar o calor sem ar-condicionado.',
        direction: [1.0, 0.06, 0.14],
        distanceFactor: 2.35,
      },
      {
        key: 'detail',
        label: 'Vista em ângulo',
        caption: 'Vista geral da caixa selada e das entradas vedadas de cabos na parte inferior.',
        direction: [0.66, 0.22, 0.78],
        distanceFactor: 2.3,
      },
    ],
    opensShelter: false,
    camera: {
      position: [4.95, 33.95, 1.65],
      target: [1.92, 33.82, 0.28],
      desktopScreenShift: 0.17,
      mobileScreenShift: 0.14,
    },
  },
  {
    id: '04',
    index: 3,
    shortName: 'Gabinete Outdoor',
    name: 'GABINETE OUTDOOR',
    subtitle: 'ARMÁRIO DE PROTEÇÃO — BAIXO TRÁFEGO',
    description:
      'Protege o nobreak, as baterias e o roteador da chuva, da poeira e do acesso indevido.',
    detailedOverview:
      'O armário compacto da estação de baixo tráfego (BT) fica numa plataforma da torre. A vedação protege contra chuva, e as entradas protegidas de ar ajudam a controlar o calor.',
    highlights: [
      'Armário compacto e trancado, feito sob medida para estações de Baixo Tráfego.',
      'Protege os equipamentos contra chuva, poeira, insetos e vandalismo.',
      'Instalado elevado na torre para maior segurança e facilidade de manutenção.',
      'Basta clicar para abrir a porta e inspecionar o Rack Interno (02).',
    ],
    technicalSpecs: [
      { label: 'Tipo / Porte', value: 'Gabinete Outdoor Compacto — ERB-BT (MBS)' },
      { label: 'Instalação', value: 'Plataforma metálica elevada na torre (06)' },
      { label: 'Proteção Física', value: 'Chapa metálica vedada + fechadura industrial' },
      { label: 'Ventilação', value: 'Venezianas protegidas + pingadeira superior' },
      { label: 'Entrada Elétrica', value: 'Eletroduto blindado vindo do padrão rural' },
      { label: 'Conteúdo Interno', value: 'Rack Interno (02): UPS 1 kVA, baterias e roteador' },
    ],
    integration:
      'Guarda o Rack Interno (02). Pelos cabos passam a energia e os dados que chegam ao rádio (03).',
    connectedTo: ['02', '03', '06'],
    snapshotAngles: [
      {
        key: 'front',
        label: 'Vista Frontal',
        caption: 'Porta frontal do armário metálico com vedação, ventilação e fechadura.',
        direction: [0.0, 0.06, 1.0],
        distanceFactor: 2.35,
      },
      {
        key: 'side',
        label: 'Vista Lateral',
        caption: 'Perfil lateral do gabinete apoiado sobre a estrutura de suporte.',
        direction: [1.0, 0.1, 0.16],
        distanceFactor: 2.35,
      },
      {
        key: 'detail',
        label: 'Vista em ângulo',
        caption: 'Vista da porta e da proteção contra chuva.',
        direction: [-0.68, 0.26, 0.78],
        distanceFactor: 2.35,
      },
    ],
    opensShelter: true,
    camera: {
      position: [-7.4, 9.1, 1.35],
      target: [-2.85, 8.6, -0.05],
      desktopScreenShift: 0.16,
      mobileScreenShift: 0.15,
    },
  },
  {
    id: '05',
    index: 4,
    shortName: 'Rádio Enlace',
    name: 'RÁDIO ENLACE',
    subtitle: 'PONTE DE SINAL ENTRE UMA TORRE E OUTRA',
    description:
      'Estabelece uma ligação de rádio entre duas torres. O enlace transporta chamadas e dados da rede.',
    detailedOverview:
      'A antena parabólica aponta para outra torre, ao contrário da antena que atende às viaturas ao redor. Essa ligação ajuda a levar as chamadas até a central.',
    highlights: [
      'Liga uma torre diretamente à outra pelo ar, sem depender de cabos enterrados na estrada.',
      'A parabólica concentra o sinal na direção da outra torre.',
      'Inclui sincronizador GPS (cnPulse) para evitar interferências entre torres vizinhas.',
      'Protegido por supressor de surto contra descargas elétricas e raios.',
    ],
    technicalSpecs: [
      { label: 'Unidade Rádio (ODU)', value: 'PTP 450i (YCBMC050045B001B) — até 200 km' },
      { label: 'Antena Parabólica', value: '4,9–6,25 GHz, 60 a 120 cm (YALGPA-5800)' },
      { label: 'Sincronismo GPS', value: 'cnPulse (YCBMC000000L066B)' },
      { label: 'Proteção de Surto', value: 'Supressor Gigabit (YCBMC000000L033A)' },
      { label: 'Alimentação', value: 'Injetor PoE dedicado (YCBMC000065L002C)' },
      { label: 'Função na Rede', value: 'Ligação direta entre duas torres' },
    ],
    integration:
      'A parabólica fica na torre (06) e se liga ao equipamento de rede do rack (02).',
    connectedTo: ['06', '02'],
    snapshotAngles: [
      {
        key: 'front',
        label: 'Vista Frontal',
        caption: 'Prato parabólico que concentra o sinal em direção à outra torre no horizonte.',
        direction: [1.0, 0.08, 0.14],
        distanceFactor: 2.25,
      },
      {
        key: 'side',
        label: 'Vista Lateral',
        caption: 'Perfil lateral mostrando o prato, o transmissor traseiro e o suporte na torre.',
        direction: [0.06, 0.1, 1.0],
        distanceFactor: 2.3,
      },
      {
        key: 'detail',
        label: 'Traseira / Ajuste',
        caption: 'Parte traseira onde ficam o rádio PTP 450i e os ajustes finos de mira.',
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
    subtitle: 'ESTRUTURA QUE SUSTENTA AS ANTENAS',
    description:
      'Sustenta as antenas acima de árvores e prédios para ajudar o sinal a chegar mais longe.',
    detailedOverview:
      'A estrutura de aço tem escada e plataformas para manutenção. A pintura e a luz ajudam a sinalizar a torre para aeronaves, e o para-raios ajuda a proteger a estação.',
    highlights: [
      'Eleva as antenas acima de obstáculos para aumentar muito a área de cobertura.',
      'Pintura alternada e luz de aviso no topo para segurança aérea (balizamento).',
      'Escada interna com proteção e plataformas de descanso para técnicos fazerem manutenção.',
      'Para-raios no topo e aterramento nos cabos coaxiais para proteger contra tempestades.',
    ],
    technicalSpecs: [
      { label: 'Tipo Estrutural', value: 'Torre autoportante treliçada de 4 faces' },
      { label: 'Sinalização Aérea', value: 'Módulos laranja/branco + luz de aviso para aeronaves' },
      { label: 'Cabos na Torre (BT)', value: 'Cabo coaxial 1/2" (206008) + kit aterramento' },
      { label: 'Proteção contra Raios', value: 'Para-raios no topo + descarregador de gás' },
      { label: 'Acesso Técnico', value: 'Escada marinheiro com gaiola e plataformas' },
      { label: 'Fundação', value: 'Base de concreto armado com chumbadores' },
    ],
    integration:
      'Sustenta a Antena Omni (01), o Rádio Enlace (05), o rádio da estação (03) e o gabinete (04).',
    connectedTo: ['01', '05', '04'],
    snapshotAngles: [
      {
        key: 'front',
        label: 'Vista Frontal',
        caption: 'Torre completa com pintura de sinalização aérea, plataformas e luz no topo.',
        direction: [0.0, 0.06, 1.0],
        distanceFactor: 2.35,
      },
      {
        key: 'side',
        label: 'Vista Lateral',
        caption: 'Escada de manutenção com proteção e caminho organizado dos cabos.',
        direction: [1.0, 0.08, 0.12],
        distanceFactor: 2.35,
      },
      {
        key: 'detail',
        label: 'Vista em ângulo',
        caption: 'Estrutura treliçada em aço ancorada sobre a base de concreto.',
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
    subtitle: 'RESERVA DE ENERGIA PARA QUEDAS DE LUZ — MT / AT',
    description:
      'Abriga seis baterias que fornecem energia de reserva durante uma interrupção no fornecimento elétrico.',
    detailedOverview:
      'As baterias entram em ação quando a rede elétrica falha. A autonomia depende do consumo dos equipamentos.',
    highlights: [
      'Abriga 6 baterias estacionárias de alta capacidade (12V / 180Ah cada).',
      'Mantém rádios, rede e até o ar-condicionado ligados durante uma queda de energia na rua.',
      'Caixa metálica externa resistente à chuva e ao calor, com porta trancada por cadeado.',
      'Ligada por baixo, por cabo protegido, diretamente ao sistema de energia do gabinete ao lado.',
    ],
    technicalSpecs: [
      { label: 'Modelo de referência', value: 'Caixa de Intempérie (276879) — estação MT' },
      { label: 'Banco de Baterias', value: '6× 12 VDC — 180 Ah (YNRD12NDT180 / 60 kg)' },
      { label: 'Dimensões da Caixa', value: '1.000 × 603,5 × 700 mm' },
      { label: 'Instalação', value: 'Base de concreto ao lado do Gabinete 41U (04)' },
      { label: 'Alimentação DC', value: 'Barramento 24 VDC para o PSI AC 3000 EM' },
      { label: 'Faixa Térmica', value: '−40 °C a +50 °C com fecho para cadeado' },
    ],
    integration:
      'A caixa fica ao lado do gabinete (04) e fornece energia de reserva ao rack (02).',
    connectedTo: ['04', '02'],
    snapshotAngles: [
      {
        key: 'front',
        label: 'Vista Frontal',
        caption: 'Caixa externa com porta aberta mostrando as 6 baterias de reserva.',
        direction: [0.0, 0.14, 1.0],
        distanceFactor: 2.3,
      },
      {
        key: 'side',
        label: 'Vista Lateral',
        caption: 'Perfil compacto com tampa inclinada para escoar água da chuva.',
        direction: [1.0, 0.18, 0.18],
        distanceFactor: 2.35,
      },
      {
        key: 'detail',
        label: 'Vista em ângulo',
        caption: 'Duas fileiras de baterias ligadas entre si.',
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

  const isAT = tier === 'AT';

  // Adapta textos acessíveis, ficha técnica do Memorial RISP e poses de câmera para MT e AT
  if (id === '01') {
    if (isAT) {
      return {
        ...found,
        shortName: '4 Antenas Omni',
        name: '4 ANTENAS OMNI — ALTO TRÁFEGO',
        subtitle: 'COBERTURA REFORÇADA 360° — EXPANSÃO URBANA',
        description:
          'Quatro antenas ajudam a torre a enviar e receber chamadas em todas as direções na estação de alto tráfego.',
        detailedOverview:
          'O cenário AT mostra uma expansão da estação para locais com maior demanda de chamadas. O conjunto usa quatro antenas no alto da torre.',
        highlights: [
          '4 antenas no topo da torre para reforçar o sinal em regiões densas com muitos prédios.',
          'Recepção múltipla que melhora a clareza da voz mesmo quando a viatura está longe ou entre edifícios.',
          'As antenas cobrem a região em todas as direções.',
          'Protegidas contra raios com descarregadores de gás e cabos coaxiais grossos de baixa perda.',
        ],
        technicalSpecs: [
          { label: 'Configuração AT', value: '4 Antenas Omni 360° (expansão da estação MT)' },
          { label: 'Nota de Projeto', value: 'AT é um exemplo de expansão dos cenários BT e MT' },
          { label: 'Modelo Base', value: 'SCLLC356-HTBLDF (380–430 MHz)' },
          { label: 'Proteção contra Raios', value: 'Descarregadores de gás (YSPNBN950706C0001)' },
          { label: 'Cabeamento', value: 'Cabos coaxiais 7/8" (266007) + remendo 2 m (208929)' },
          { label: 'Posição na Torre', value: 'Topo da torre com 4 braços afastadores' },
        ],
        integration:
          'Os cabos ligam as antenas ao rack (02) e ao rádio (03).',
        camera: offsetCameraPose(found.camera, tier),
      };
    }

    return {
      ...found,
      shortName: '3 Antenas Omni',
      name: '3 ANTENAS OMNI (1 ENVIO + 2 RECEPÇÃO)',
      subtitle: 'SINAL REFORÇADO 360° — MÉDIO TRÁFEGO',
      description:
        'Uma antena transmite e duas recebem. A recepção por duas antenas ajuda a manter a qualidade das chamadas quando o sinal chega fraco.',
      detailedOverview:
        'Na estação de médio tráfego (MT), o rádio recebe a mesma chamada por duas antenas. Isso ajuda a reduzir falhas de áudio perto de construções.',
      highlights: [
        '1 antena dedicada para enviar o sinal e 2 antenas para ouvir melhor as viaturas.',
        'Reduz falhas e chiados quando a equipe está longe ou atrás de obstáculos.',
        'Cobertura em 360° pensada para bairros e regiões metropolitanas.',
        'Protegida contra raios por descarregadores de gás e cabos coaxiais 7/8" de baixa perda.',
      ],
      technicalSpecs: [
        { label: 'Configuração MT', value: '3 Antenas Omni (1 TX + 2 RX com diversidade)' },
        { label: 'Modelo de referência', value: 'SCLLC356-HTBLDF (380–430 MHz)' },
        { label: 'Proteção contra Raios', value: '3× Descarregador de gás (YSPNBN950706C0001)' },
        { label: 'Cabeamento MT', value: 'Cabos coaxiais 7/8" (266007) + remendo 2 m (208929)' },
        { label: 'Aterramento', value: 'Kits de aterramento coaxial (206107 / 206108)' },
        { label: 'Posição na Torre', value: 'Topo da torre com suportes galvanizados' },
      ],
      integration:
        'Os cabos ligam as antenas ao rack (02) e ao rádio (03).',
      camera: offsetCameraPose(found.camera, tier),
    };
  }

  if (id === '02') {
    return {
      ...found,
      shortName: 'Rack 19" 41U',
      name: 'RACK INTERNO 19" (ENERGIA, REDE E CONTINGÊNCIA)',
      subtitle: 'CENTRAL DE CONTROLE — DENTRO DO GABINETE 41U',
      description:
        'Distribui energia e conecta o rádio à rede. Ajuda a manter a comunicação local se a conexão com a central cair.',
      detailedOverview:
        'O Rack 19" reúne fontes de energia, aparelhos de rede e sensores. O GPS ajusta o relógio da estação, e as baterias fornecem energia de reserva.',
      highlights: [
        'Sistema de energia 24V com inversores que mantêm tudo — até o ar-condicionado — ligado sem luz na rua.',
        'Se a ligação com a central cair, o rádio pode manter as conversas locais.',
        'O GPS sincroniza o horário dos equipamentos.',
        'Os sensores acompanham a temperatura, a energia e o funcionamento das antenas.',
      ],
      technicalSpecs: [
        { label: 'Energia Principal', value: 'PSI AC 3000 EM (24 VDC) + Autotrafo 1500 VA' },
        { label: 'Inversores 24V', value: '3500 W (D000805 p/ AC) + 400 W (YMWL-TS-400-224B)' },
        { label: 'Rede & Sincronismo', value: 'Rack/Switch MNI + SNI + Router 750GR3 + MSYNC (PE485009)' },
        { label: 'Modo Contingência', value: 'LSC SG (D484326) / ASC SG (D484726) — operação local' },
        { label: 'Divisão do sinal de rádio', value: 'Combinador 2 canais (CBLCP00263) + Multiacoplador (CBLCP11206)' },
        { label: 'Monitoramento', value: 'Sensores PTS (D481014) + módulo IO-PLC (D480026)' },
      ],
      subItems: [
        {
          title: 'ENERGIA E INVERSORES',
          text: 'Converte a energia da rua e das 6 baterias para alimentar os rádios e até o ar-condicionado na falta de luz.',
        },
        {
          title: 'REDE E RELÓGIO GPS',
          text: 'Conecta a estação à central e sincroniza o horário dos rádios pelo GPS.',
        },
        {
          title: 'COMUNICAÇÃO EM EMERGÊNCIAS',
          text: 'Mesmo se a ligação com a central cair, mantém as viaturas do bairro falando entre si.',
        },
        {
          title: 'DIVISOR DE ANTENAS E SENSORES',
          text: 'Organiza o sinal que vai para as antenas no topo e monitora temperatura e alarmes automaticamente.',
        },
      ],
      integration:
        'Fica no gabinete (04), recebe energia da Caixa de Baterias (07) e trabalha com o rádio (03) e a ligação entre torres (05).',
      connectedTo: ['04', '03', '07', '05'],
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
      shortName: isAT ? 'Rádio BSR TETRA AT' : 'Rádio BSR TETRA MT',
      name: isAT ? 'RÁDIO BSR TETRA — ALTO TRÁFEGO' : 'RÁDIO BSR TETRA — MÉDIO TRÁFEGO',
      subtitle: 'APARELHO PRINCIPAL DE RÁDIO — DENTRO DO GABINETE 41U',
      description:
        'Cuida das chamadas de rádio nas estações urbanas e atende até sete conversas de voz ao mesmo tempo.',
      detailedOverview:
        'O Rádio BSR TETRA fica no armário com ar-condicionado. Também usa um canal separado para organizar as chamadas.',
      highlights: [
        'Suporta até 7 conversas de voz simultâneas mais 1 canal de controle (mais que o dobro do BT).',
        'O rádio urbano tem potência de 40 W por portadora.',
        'Fica protegido dentro do gabinete com ar-condicionado para trabalhar 24h sem superaquecer.',
        'Construção em módulos encaixáveis: se uma peça falhar, a troca é rápida.',
      ],
      technicalSpecs: [
        { label: 'Modelo de referência', value: 'BSR TETRA Teltronic NEBULA (D138P01 — 3U)' },
        { label: 'Capacidade', value: '2 portadoras (7 canais de voz + 1 controle)' },
        { label: 'Potência de Saída', value: '40 W por portadora (380–400 MHz)' },
        { label: 'Módulos Internos', value: 'RPS, RPA, RTX, RRX e RCPU em bastidor 19"' },
        { label: 'Alimentação', value: '24 VDC fornecidos pelo PSI AC 3000 EM' },
        { label: 'Instalação', value: 'Interior climatizado do Gabinete 41U (04)' },
      ],
      integration:
        'Recebe energia e rede do rack (02) e envia e recebe conversas pelas antenas (01).',
      connectedTo: ['02', '04', '01'],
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
    return {
      ...found,
      shortName: 'Gabinete 41U + Ar',
      name: isAT ? 'GABINETE 41U CLIMATIZADO (AT)' : 'GABINETE 41U CLIMATIZADO (MT)',
      subtitle: 'ARMÁRIO COM AR-CONDICIONADO — MT / AT',
      description:
        'Abriga o rádio e o rack. O ar-condicionado na porta controla a temperatura interna.',
      detailedOverview:
        'O gabinete dos cenários MT e AT fica ao pé da torre e protege os aparelhos do tempo. Abra a porta para ver o rack (02) e o rádio (03).',
      highlights: [
        'Ar-condicionado industrial (STULZ) integrado na porta para evitar superaquecimento.',
        'Estrutura vedada contra chuva forte e poeira (IP65) com fechadura de 3 pontos.',
        'Instalado sobre base de concreto junto à Caixa de Baterias (07) ao lado da torre.',
        'Abra a porta para explorar por dentro o Rack 19" (02) e o Rádio BSR TETRA (03).',
      ],
      technicalSpecs: [
        { label: 'Modelo de referência', value: 'Gabinete de Intempérie 41U 19" (D480001)' },
        { label: 'Climatização', value: 'Ar-condicionado STULZ (CVO20002208000) na porta' },
        { label: 'Proteção Física', value: 'IP65, cor cinza RAL 7047, fecho 3 pontos' },
        { label: 'Base Civil', value: 'Betonilha de concreto ao pé da torre (06)' },
        { label: 'Conteúdo Interno', value: 'Rack 19" (02) + Rádio BSR TETRA (03)' },
        { label: 'Autonomia Externa', value: 'Integrado à Caixa de Baterias 6× 12V (07)' },
      ],
      integration:
        'O gabinete guarda o rack (02) e o rádio (03). A caixa de baterias (07) fica ao lado.',
      connectedTo: ['02', '03', '07', '06'],
      camera: offsetCameraPose(
        {
          position: [-6.15, 1.95, 5.65],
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
      shortName: 'Duplo Rádio Enlace',
      name: 'DUPLO RÁDIO ENLACE',
      subtitle: 'DUAS LIGAÇÕES ENTRE TORRES',
      description:
        'Liga a torre a duas outras estações. Se uma ligação falhar, a outra oferece um caminho alternativo.',
      detailedOverview:
        'Na estação de alto tráfego (AT), duas parabólicas apontam para torres diferentes, BT e MT. Cada ligação leva chamadas e dados pela rede.',
      highlights: [
        'Duas parabólicas ligam a estação a outras torres.',
        'A segunda ligação serve de alternativa se a primeira falhar.',
        'O GPS sincroniza os relógios dos rádios. As duas antenas têm proteção elétrica.',
        'Ideal para grandes centros com dezenas de viaturas operando simultaneamente.',
      ],
      technicalSpecs: [
        { label: 'Configuração AT', value: '2× Enlace ponto a ponto redundante (anel)' },
        { label: 'Unidade Rádio (ODU)', value: '2× PTP 450i (YCBMC050045B001B)' },
        { label: 'Antenas Parabólicas', value: '2× 4,9–6,25 GHz (YALGPA-5800)' },
        { label: 'Sincronismo GPS', value: 'cnPulse (YCBMC000000L066B)' },
        { label: 'Proteção de Surto', value: 'Supressores Gigabit (YCBMC000000L033A)' },
        { label: 'Nota de Projeto', value: 'Expansão conceitual AT baseada no link MT' },
      ],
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

  if (id === '06') {
    return {
      ...found,
      technicalSpecs: [
        { label: 'Tipo Estrutural', value: 'Torre autoportante treliçada de 4 faces' },
        { label: 'Sinalização Aérea', value: 'Módulos laranja/branco + luz de aviso para aeronaves' },
        { label: 'Cabos na Torre (MT/AT)', value: 'Cabos coaxiais 7/8" (266007) + kit aterramento' },
        { label: 'Proteção contra Raios', value: 'Para-raios no topo + descarregadores de gás' },
        { label: 'Acesso Técnico', value: 'Escada marinheiro com gaiola e plataformas' },
        { label: 'Fundação', value: 'Base de concreto armado + base dos gabinetes' },
      ],
      integration:
        'A torre sustenta as antenas (01 e 05). Os cabos descem até o gabinete (04).',
      camera: offsetCameraPose(found.camera, tier),
    };
  }

  return {
    ...found,
    camera: offsetCameraPose(found.camera, tier),
  };
}
