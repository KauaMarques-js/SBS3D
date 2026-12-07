export type EquipmentId = '01' | '02' | '03' | '04' | '05' | '06';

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

export const MENU_CAMERA_POSE: CameraPose = {
  position: [28.0, 20.0, 36.5],
  target: [-1.2, 18.2, 0.0],
};

export const MENU_CAMERA_FOV = 52;
export const HERO_CAMERA_FOV = 44;

export const OVERVIEW_POSE: CameraPose = {
  position: [19.5, 13.8, 25.5],
  target: [-1.8, 13.0, 0.0],
};

export const HERO_CAMERA_POSE: CameraPose = OVERVIEW_POSE;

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
      position: [7.8, 39.8, 8.4],
      target: [1.9, 39.0, 0.0],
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
      { label: 'Instalação', value: 'Interior climatizado do Gabinete (04)' },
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
      position: [-5.85, 1.52, 2.55],
      target: [-6.35, 1.3, -0.02],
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
      'No padrão BT (Baixo Tráfego), o módulo Rádio / ERB BT Teltronic é montado externamente ao lado do gabinete outdoor sobre suporte metálico dedicado. Construído em chassi industrial IP65 de alta dissipação térmica, realiza modulação, amplificação, recepção e controle dos canais de rádio em campo aberto, conectando-se diretamente ao Gabinete (energia e link) e aos cabos coaxiais que sobem pela torre até a Antena Omni.',
    highlights: [
      'Chassi metálico outdoor IP65 cinza-claro montado em suporte metálico dedicado sobre a base de concreto.',
      'Aletas verticais extrudadas nas duas laterais para dissipação térmica passiva em operação contínua 24/7.',
      'Prensa-cabos inferiores vedados para alimentação DC, fibra óptica/dados e 2 jumpers coaxiais RF.',
      'Acesso direto pelo lado externo no padrão BT, interligado ao Gabinete (04) e ao esteiramento da torre (06).',
    ],
    technicalSpecs: [
      { label: 'Fabricante / Modelo', value: 'Teltronic — Módulo Outdoor ERB BT' },
      { label: 'Função Principal', value: 'Transmissão, recepção e controle RF' },
      { label: 'Refrigeração', value: 'Aletas laterais de dissipação térmica' },
      { label: 'Montagem BT', value: 'Suporte metálico externo ao lado do 04' },
      { label: 'Portas Inferiores', value: 'DC PWR, 2× RF Coax, Fibra / Ethernet' },
      { label: 'Operação', value: 'Contínua 24/7 em campo aberto (IP65)' },
    ],
    integration:
      'Montado externamente ao lado do Gabinete Outdoor (04), alimentado pelo Rack Interno (02) e ligado por cabos coaxiais enxutos que sobem pela torre (06) até a Antena Omni (01).',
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
      position: [-4.15, 1.62, 2.65],
      target: [-4.65, 1.48, 0.04],
      desktopScreenShift: 0.17,
      mobileScreenShift: 0.14,
    },
  },
  {
    id: '04',
    index: 3,
    shortName: 'Gabinete Outdoor',
    name: 'GABINETE INTERNO',
    subtitle: 'GABINETE OUTDOOR COMPACTO — PADRÃO BT',
    description:
      'Acomoda os principais equipamentos eletrônicos responsáveis pelo processamento, controle e distribuição dos sinais. Com a porta aberta, clique no Rack Interno (02) para inspecioná-lo.',
    detailedOverview:
      'No padrão BT (Baixo Tráfego), o Gabinete Outdoor Compacto substitui o abrigo de grande porte por um armário metálico industrial (~1,88m) vedado e apoiado sobre pedestal elevado de concreto. Equipado com venezianas de ventilação, borracha de vedação perimetral, fechadura industrial e alimentação subterrânea vinda do padrão de entrada rural, protege o Rack Interno (disjuntores, link e baterias) contra chuva, poeira e calor em campo aberto.',
    highlights: [
      'Armário metálico outdoor industrial cinza-claro (~1,88m) sobre pedestal elevado de concreto no pátio britado.',
      'Porta frontal articulada com borracha de vedação, fechadura industrial e abertura suave para inspeção.',
      'Venezianas frontais e laterais de ventilação passiva + pingadeira superior contra chuva.',
      'Recebe alimentação subterrânea do padrão rural e interliga energia DC e dados ao módulo Teltronic (03) ao lado.',
    ],
    technicalSpecs: [
      { label: 'Tipo / Porte', value: 'Gabinete Outdoor Compacto — Padrão BT' },
      { label: 'Fundação', value: 'Pedestal elevado em concreto armado' },
      { label: 'Proteção Física', value: 'Chapa metálica IP55 + vedação e fechadura' },
      { label: 'Ventilação', value: 'Venezianas frontais e laterais + pingadeira' },
      { label: 'Entrada Elétrica', value: 'Eletroduto subterrâneo do padrão rural' },
      { label: 'Conteúdo Interno', value: 'Rack Interno 19" (02) com baterias e QDC' },
    ],
    integration:
      'Instalado sobre pedestal de concreto ao lado da torre (06), abriga o Rack Interno (02) e interliga energia protegida e dados ao módulo Rádio / ERB BT (03) montado ao lado.',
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
      position: [-5.35, 1.92, 4.35],
      target: [-6.15, 1.28, 0.0],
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
      position: [6.2, 29.4, 4.9],
      target: [2.25, 28.65, 0.28],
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
      'Estrutura metálica treliçada em 10 seções alternadas (laranja-sinalização e branco fosco) com chapas de ligação.',
      'Chumbada em bloco de concreto armado com 4 sapatas estruturais, chapas de base e 16 chumbadores.',
      'Escada marinheiro central com degraus e gaiola guarda-corpo, além de 3 plataformas de descanso em grade metálica.',
      'Esteiramento vertical e horizontal conduzindo 6 cabos coaxiais presos por abraçadeiras + para-raios Franklin e balizador.',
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
      position: [24.0, 20.5, 29.5],
      target: [0.0, 18.5, 0.0],
      desktopScreenShift: 0.16,
      mobileScreenShift: 0.14,
    },
  },
] as const;

export function getEquipmentById(id: EquipmentId): EquipmentSpec {
  const found = SBS_EQUIPMENT.find((item) => item.id === id);
  if (!found) {
    throw new Error(`Equipamento SBS desconhecido: ${id}`);
  }
  return found;
}
