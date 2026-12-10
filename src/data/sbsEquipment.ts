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
      'Envia e recebe o sinal de rádio em todas as direções ao redor da torre. É ela quem faz a conversa chegar até os rádios das viaturas e das equipes em campo.',
    detailedOverview:
      'Instalada no ponto mais alto da torre para alcançar longe sem obstáculos, a Antena Omni funciona como a "voz e o ouvido" da estação. Na estação de Baixo Tráfego (BT), uma única antena faz tanto o envio quanto o recebimento das chamadas de rádio das viaturas em todas as direções (360°), protegida por um tubo resistente contra sol forte, chuva e vento.',
    highlights: [
      'Espalha o sinal de rádio em círculo completo (360°) ao redor de toda a região.',
      'Fica no ponto mais alto da torre para o sinal passar por cima de árvores, morros e prédios.',
      'Revestida em fibra de vidro resistente à chuva, poeira, vento e sol intenso.',
      'Conta com proteção contra raios (descarregador de gás) na entrada dos cabos.',
    ],
    technicalSpecs: [
      { label: 'Configuração BT', value: '1 Antena Omni TX/RX (380–430 MHz)' },
      { label: 'Modelo Memorial', value: 'SCLLC356-HTBLDF (Teltronic / RISP)' },
      { label: 'Cobertura', value: 'Omnidirecional 360° no plano horizontal' },
      { label: 'Proteção contra Raios', value: 'Descarregador de gás (YSPNBN950706C0001)' },
      { label: 'Cabeamento BT', value: 'Cabo coaxial 1/2" (206008) + remendo 2 m' },
      { label: 'Posição na Torre', value: 'Topo da torre com suportes galvanizados' },
    ],
    integration:
      'Fica no alto da torre (06) e desce por um cabo blindado até o Rádio da estação (03), levando e trazendo a voz das equipes.',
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
        label: 'Perspectiva 3/4',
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
      'É o painel interno que mantém a estação ligada, protegida e conectada à central. Se faltar luz na rua, o nobreak e as baterias seguram tudo funcionando sem cortes.',
    detailedOverview:
      'Dentro do gabinete compacto da estação de Baixo Tráfego (BT), o Rack Interno organiza os equipamentos que garantem energia limpa e comunicação estável. Ele protege a estação contra quedas e picos de energia, conecta a torre à rede do sistema por meio do roteador e mantém duas baterias prontas para assumir instantaneamente se acabar a energia da rua.',
    highlights: [
      'Nobreak externo de 1 kVA que impede qualquer queda ou reinício quando falta energia.',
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
      { title: 'NOBREAK E BATERIAS', text: 'Mantém a estação funcionando na hora, sem interrupção, quando falta luz.' },
    ],
    integration:
      'Fica protegido dentro do Gabinete Outdoor (04), alimentando o Rádio da estação (03) e recebendo os dados do Rádio Enlace (05).',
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
        label: 'Perspectiva 3/4',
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
    shortName: 'Rádio / ERB BT',
    name: 'RÁDIO / ERB BT (MBS)',
    subtitle: 'APARELHO DE RÁDIO DA TORRE — BAIXO TRÁFEGO',
    description:
      'É o "cérebro do rádio" nesta estação. Ele recebe a voz de uma viatura, trata o sinal e envia de volta para que toda a equipe na região consiga se falar com clareza.',
    detailedOverview:
      'Na estação de Baixo Tráfego (BT), o rádio Teltronic MBS fica preso diretamente na própria torre, em uma caixa selada feita para aguentar sol e chuva sem precisar de ar-condicionado. Ele trabalha com 1 canal principal (portadora), suficiente para atender até 3 conversas de voz ao mesmo tempo mais 1 canal de controle — ideal para rodovias, unidades rurais e regiões com menor volume de chamadas.',
    highlights: [
      'Permite até 3 conversas de voz simultâneas mais 1 canal exclusivo de controle.',
      'Montado do lado de fora da torre em caixa blindada contra chuva e poeira (IP66).',
      'Resfria sozinho pelas aletas laterais de alumínio, sem precisar de ventilador ou ar-condicionado.',
      'Funciona 24 horas por dia com baixo consumo de energia.',
    ],
    technicalSpecs: [
      { label: 'Modelo Memorial', value: 'MBS Teltronic TETRA (D148P01O01O17L)' },
      { label: 'Capacidade', value: '1 portadora (3 canais de voz + 1 controle)' },
      { label: 'Potência de Saída', value: '10 W (faixa 380–400 MHz)' },
      { label: 'Proteção Climática', value: 'IP66 — operação outdoor sem ar-condicionado' },
      { label: 'Montagem BT', value: 'Fixado na torre (06), abaixo do Enlace (05)' },
      { label: 'Operação', value: 'Contínua 24/7 com resfriamento passivo' },
    ],
    integration:
      'Preso na lateral da torre (06), recebe energia e rede do Gabinete Outdoor (04) e manda o sinal direto para a Antena Omni (01) no topo.',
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
        caption: 'Aletas laterais que dissipam o calor naturalmente, dispensando ar-condicionado.',
        direction: [1.0, 0.06, 0.14],
        distanceFactor: 2.35,
      },
      {
        key: 'detail',
        label: 'Perspectiva 3/4',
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
      'É o armário metálico trancado que protege o nobreak, as baterias e o roteador contra chuva, poeira, calor e acesso não autorizado. Com a porta aberta, clique no Rack Interno (02) para ver dentro.',
    detailedOverview:
      'Como a estação de Baixo Tráfego (BT) é mais enxuta, não precisa de um container gigante: tudo cabe neste armário industrial compacto fixado em uma plataforma elevada na torre. Ele possui borracha de vedação, fechadura reforçada e entradas de ar protegidas contra chuva, mantendo os equipamentos seguros mesmo em áreas isoladas.',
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
      'Preso na plataforma lateral da torre (06), guarda o Rack Interno (02) e envia energia e dados pelos cabos até o Rádio (03).',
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
        label: 'Perspectiva 3/4',
        caption: 'Visão externa completa com pingadeira contra chuva e porta articulada.',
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
      'Cria uma "ponte invisível pelo ar" que liga esta torre a outra torre distante. Assim, as mensagens e chamadas viajam de uma cidade ou região para outra mesmo onde não existe cabo de fibra.',
    detailedOverview:
      'Diferente da Antena Omni (que fala com as viaturas em volta), o Rádio Enlace usa uma antena parabólica apontada com precisão para outra torre no horizonte. É ele quem conecta esta estação ao restante da rede de segurança pública, garantindo que uma viatura em uma rodovia consiga falar com o comando central a dezenas de quilômetros de distância.',
    highlights: [
      'Liga uma torre diretamente à outra pelo ar, sem depender de cabos enterrados na estrada.',
      'Funciona em longas distâncias com sinal focado e estável, mesmo sob chuva.',
      'Inclui sincronizador GPS (cnPulse) para evitar interferências entre torres vizinhas.',
      'Protegido por supressor de surto contra descargas elétricas e raios.',
    ],
    technicalSpecs: [
      { label: 'Unidade Rádio (ODU)', value: 'PTP 450i (YCBMC050045B001B) — até 200 km' },
      { label: 'Antena Parabólica', value: '4,9–6,25 GHz, 60 a 120 cm (YALGPA-5800)' },
      { label: 'Sincronismo GPS', value: 'cnPulse (YCBMC000000L066B)' },
      { label: 'Proteção de Surto', value: 'Supressor Gigabit (YCBMC000000L033A)' },
      { label: 'Alimentação', value: 'Injetor PoE dedicado (YCBMC000065L002C)' },
      { label: 'Função na Rede', value: 'Interligação ponto a ponto entre torres' },
    ],
    integration:
      'Preso no terço superior da torre (06) e apontado para a torre vizinha; envia os dados direto para o equipamento de rede dentro do Rack Interno (02).',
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
    subtitle: 'ESTRUTURA QUE ELEVA AS ANTENAS PARA LONGE',
    description:
      'Sustenta as antenas bem alto para que o sinal de rádio passe por cima de árvores, morros e prédios, alcançando viaturas a grandes distâncias.',
    detailedOverview:
      'Quanto mais alta a antena, mais longe o rádio alcança. A Torre de Transmissão é uma estrutura de aço firme e resistente ao vento, pintada em branco e vermelho/laranja com luz no topo para alertar aeronaves. Ela também leva os cabos de forma organizada até o alto, oferece escada segura para manutenção e tem para-raios no topo para proteger toda a estação durante tempestades.',
    highlights: [
      'Eleva as antenas acima de obstáculos para aumentar muito a área de cobertura.',
      'Pintura alternada e luz de aviso no topo para segurança aérea (balizamento).',
      'Escada interna com proteção e plataformas de descanso para técnicos fazerem manutenção.',
      'Para-raios no topo e aterramento nos cabos coaxiais para proteger contra tempestades.',
    ],
    technicalSpecs: [
      { label: 'Tipo Estrutural', value: 'Torre autoportante treliçada de 4 faces' },
      { label: 'Sinalização Aérea', value: 'Módulos laranja/branco + balizador LED' },
      { label: 'Cabos na Torre (BT)', value: 'Cabo coaxial 1/2" (206008) + kit aterramento' },
      { label: 'Proteção contra Raios', value: 'Para-raios no topo + descarregador de gás' },
      { label: 'Acesso Técnico', value: 'Escada marinheiro com gaiola e plataformas' },
      { label: 'Fundação', value: 'Base de concreto armado com chumbadores' },
    ],
    integration:
      'Sustenta a Antena Omni (01), o Rádio Enlace (05), o Rádio da estação (03) e o Gabinete (04), guiando todos os cabos com segurança.',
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
        label: 'Perspectiva 3/4',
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
      'Guarda 6 baterias grandes que mantêm toda a estação — incluindo os rádios e o ar-condicionado — funcionando por várias horas mesmo quando acaba a energia elétrica na rua.',
    detailedOverview:
      'Em bairros e centros urbanos, a comunicação das forças de segurança não pode parar nem por um segundo durante um apagão. Por isso, esta caixa metálica externa fica ao lado do Gabinete 41U na mesma base de concreto e abriga 6 baterias estacionárias de alta capacidade. Quando a luz da rua cai, elas entram em ação automaticamente sem interromper nenhuma chamada.',
    highlights: [
      'Abriga 6 baterias estacionárias de alta capacidade (12V / 180Ah cada).',
      'Mantém rádios, rede e até o ar-condicionado ligados quando falta luz na rua.',
      'Caixa metálica externa resistente à chuva e ao calor, com porta trancada por cadeado.',
      'Ligada por baixo, por cabo protegido, diretamente ao sistema de energia do gabinete ao lado.',
    ],
    technicalSpecs: [
      { label: 'Modelo Memorial', value: 'Caixa de Intempérie (276879) — ERB-MT/SBS' },
      { label: 'Banco de Baterias', value: '6× 12 VDC — 180 Ah (YNRD12NDT180 / 60 kg)' },
      { label: 'Dimensões da Caixa', value: '1.000 × 603,5 × 700 mm' },
      { label: 'Instalação', value: 'Base de concreto ao lado do Gabinete 41U (04)' },
      { label: 'Alimentação DC', value: 'Barramento 24 VDC para o PSI AC 3000 EM' },
      { label: 'Faixa Térmica', value: '−40 °C a +50 °C com fecho para cadeado' },
    ],
    integration:
      'Fica ao lado do Gabinete 41U (04) e manda energia de emergência em 24V direto para o sistema de alimentação dentro do Rack 19" (02).',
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
        label: 'Perspectiva 3/4',
        caption: 'Detalhe das duas fileiras de baterias estacionárias conectadas em série/paralelo.',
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
          'Conjunto ampliado com 4 antenas no topo da torre para dar conta de muitas viaturas falando ao mesmo tempo em áreas centrais cheias de prédios.',
        detailedOverview:
          'No cenário de Alto Tráfego (AT — expansão conceitual da estação MT para grandes centros urbanos), a torre usa 4 antenas omnidirecionais no topo. Ter várias antenas trabalhando juntas ajuda a "ouvir" rádios portáteis e viaturas mesmo entre prédios altos, ruas movimentadas e dezenas de chamadas simultâneas.',
        highlights: [
          '4 antenas no topo da torre para reforçar o sinal em regiões densas com muitos prédios.',
          'Recepção múltipla que melhora a clareza da voz mesmo quando a viatura está longe ou entre edifícios.',
          'Cobertura completa em 360° preparada para alta demanda de chamadas ao mesmo tempo.',
          'Protegidas contra raios com descarregadores de gás e cabos coaxiais grossos de baixa perda.',
        ],
        technicalSpecs: [
          { label: 'Configuração AT', value: '4 Antenas Omni 360° (expansão da ERB-MT)' },
          { label: 'Nota de Projeto', value: 'Cenário AT é expansão conceitual (Memorial define BT e MT)' },
          { label: 'Modelo Base', value: 'SCLLC356-HTBLDF (380–430 MHz)' },
          { label: 'Proteção contra Raios', value: 'Descarregadores de gás (YSPNBN950706C0001)' },
          { label: 'Cabeamento', value: 'Cabos coaxiais 7/8" (266007) + remendo 2 m (208929)' },
          { label: 'Posição na Torre', value: 'Topo da torre com 4 braços afastadores' },
        ],
        integration:
          'Ficam no topo da torre (06) e descem por cabos blindados de baixa perda até o Combinador/Multiacoplador do Rack 19" (02) e o Rádio BSR TETRA (03).',
        camera: offsetCameraPose(found.camera, tier),
      };
    }

    return {
      ...found,
      shortName: '3 Antenas Omni',
      name: '3 ANTENAS OMNI (1 ENVIO + 2 RECEPÇÃO)',
      subtitle: 'SINAL REFORÇADO 360° — MÉDIO TRÁFEGO',
      description:
        'Conjunto com 3 antenas no topo da torre: 1 envia a voz para as viaturas e 2 "ouvem" ao mesmo tempo para captar melhor quem está longe ou atrás de construções.',
      detailedOverview:
        'Na estação de Médio Tráfego (ERB-MT / SBS do Memorial RISP), a torre usa 3 antenas omnidirecionais trabalhando em equipe: uma transmite o sinal para a região e duas recebem o sinal das viaturas (chamado de diversidade de recepção). Na prática, isso evita chiados e cortes de voz quando policiais ou bombeiros falam de áreas mais distantes ou cercadas por casas e prédios.',
      highlights: [
        '1 antena dedicada para enviar o sinal e 2 antenas para ouvir melhor as viaturas.',
        'Reduz falhas e chiados quando a equipe está longe ou atrás de obstáculos.',
        'Cobertura em 360° pensada para bairros e regiões metropolitanas.',
        'Protegida contra raios por descarregadores de gás e cabos coaxiais 7/8" de baixa perda.',
      ],
      technicalSpecs: [
        { label: 'Configuração MT', value: '3 Antenas Omni (1 TX + 2 RX com diversidade)' },
        { label: 'Modelo Memorial', value: 'SCLLC356-HTBLDF (380–430 MHz)' },
        { label: 'Proteção contra Raios', value: '3× Descarregador de gás (YSPNBN950706C0001)' },
        { label: 'Cabeamento MT', value: 'Cabos coaxiais 7/8" (266007) + remendo 2 m (208929)' },
        { label: 'Aterramento', value: 'Kits de aterramento coaxial (206107 / 206108)' },
        { label: 'Posição na Torre', value: 'Topo da torre com suportes galvanizados' },
      ],
      integration:
        'Ficam no topo da torre (06) e descem por cabos grossos blindados até o Combinador/Multiacoplador do Rack 19" (02) e o Rádio BSR TETRA (03).',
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
        'É o "painel de comando" interno da estação. Ele distribui energia com segurança, liga a torre à rede, acerta o relógio por GPS e mantém as equipes falando localmente mesmo se a conexão com a central cair.',
      detailedOverview:
        'Dentro do Gabinete 41U das estações de Médio e Alto Tráfego (padrão ERB-MT / SBS do Memorial RISP), o Rack 19" reúne todos os equipamentos que mantêm o rádio funcionando sem falhas: sistema de energia 24V com inversores para sustentar até o ar-condicionado na falta de luz, placa de sincronismo por GPS, controle de contingência local (LSC/ASC), divisor de sinais das antenas e sensores que avisam a central sobre temperatura ou qualquer defeito.',
      highlights: [
        'Sistema de energia 24V com inversores que mantêm tudo — até o ar-condicionado — ligado sem luz na rua.',
        'Modo contingência (LSC/ASC): se cair o link com a central, as viaturas da região continuam se falando.',
        'Sincronismo por GPS (MSYNC) que mantém todos os rádios afinados no mesmo tempo.',
        'Sensores inteligentes (PTS e IO-PLC) que vigiam temperatura, energia e saúde das antenas 24h.',
      ],
      technicalSpecs: [
        { label: 'Energia Principal', value: 'PSI AC 3000 EM (24 VDC) + Autotrafo 1500 VA' },
        { label: 'Inversores 24V', value: '3500 W (D000805 p/ AC) + 400 W (YMWL-TS-400-224B)' },
        { label: 'Rede & Sincronismo', value: 'Rack/Switch MNI + SNI + Router 750GR3 + MSYNC (PE485009)' },
        { label: 'Modo Contingência', value: 'LSC SG (D484326) / ASC SG (D484726) — operação local' },
        { label: 'Divisão de RF', value: 'Combinador 2 canais (CBLCP00263) + Multiacoplador (CBLCP11206)' },
        { label: 'Monitoramento', value: 'Sensores PTS (D481014) + módulo IO-PLC (D480026)' },
      ],
      subItems: [
        {
          title: 'ENERGIA E INVERSORES',
          text: 'Converte a energia da rua e das 6 baterias para alimentar os rádios e até o ar-condicionado na falta de luz.',
        },
        {
          title: 'REDE E RELÓGIO GPS',
          text: 'Conecta a estação à central (MNI e roteador) e sincroniza o sinal por satélite (MSYNC).',
        },
        {
          title: 'MODO DE EMERGÊNCIA (CONTINGÊNCIA)',
          text: 'Mesmo se a ligação com a central cair, mantém as viaturas do bairro falando entre si.',
        },
        {
          title: 'DIVISOR DE ANTENAS E SENSORES',
          text: 'Organiza o sinal que vai para as antenas no topo e monitora temperatura e alarmes automaticamente.',
        },
      ],
      integration:
        'Fica dentro do Gabinete 41U (04), recebe energia de reserva da Caixa de Baterias (07) e trabalha junto com o Rádio BSR TETRA (03) e o Rádio Enlace (05).',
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
        'É o "coração do rádio" nas estações urbanas. Mais potente que o modelo rural, permite até 7 conversas de voz ao mesmo tempo com alta qualidade e segurança criptografada.',
      detailedOverview:
        'Nas estações de Médio e Alto Tráfego (padrão ERB-MT / SBS do Memorial RISP), o rádio principal é o BSR TETRA da Teltronic, instalado dentro do Gabinete 41U climatizado. Com 40W de potência e 2 portadoras de rádio, ele suporta até 7 conversas simultâneas de voz mais 1 canal de controle — atendendo com folga múltiplas viaturas e equipes em ocorrência ao mesmo tempo.',
      highlights: [
        'Suporta até 7 conversas de voz simultâneas mais 1 canal de controle (mais que o dobro do BT).',
        'Potência 4 vezes maior (40 W) para penetrar melhor em áreas urbanas com construções.',
        'Fica protegido dentro do gabinete com ar-condicionado para trabalhar 24h sem superaquecer.',
        'Construção em módulos encaixáveis: se uma peça falhar, a troca é rápida.',
      ],
      technicalSpecs: [
        { label: 'Modelo Memorial', value: 'BSR TETRA Teltronic NEBULA (D138P01 — 3U)' },
        { label: 'Capacidade', value: '2 portadoras (7 canais de voz + 1 controle)' },
        { label: 'Potência de Saída', value: '40 W por portadora (380–400 MHz)' },
        { label: 'Módulos Internos', value: 'RPS, RPA, RTX, RRX e RCPU em bastidor 19"' },
        { label: 'Alimentação', value: '24 VDC fornecidos pelo PSI AC 3000 EM' },
        { label: 'Instalação', value: 'Interior climatizado do Gabinete 41U (04)' },
      ],
      integration:
        'Instalado dentro do Gabinete 41U (04), recebe energia e rede do Rack 19" (02) e envia o sinal pelas antenas Omni (01) no topo da torre.',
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
      subtitle: 'ARMÁRIO BLINDADO COM AR-CONDICIONADO — MT / AT',
      description:
        'Armário grande, vedado e com ar-condicionado na própria porta para proteger todos os equipamentos de rádio do calor, da chuva e da poeira. Com a porta aberta, clique no Rack (02), no Rádio (03) ou na Caixa de Baterias (07).',
      detailedOverview:
        'Como as estações urbanas (MT e AT) têm equipamentos mais potentes que geram mais calor, elas usam um Gabinete de Intempérie 41U montado sobre uma base de concreto ao pé da torre. Ele traz um ar-condicionado industrial STULZ embutido direto na porta frontal, fechadura reforçada de 3 pontos e vedação total contra água e poeira (IP65), mantendo a temperatura ideal 24 horas por dia.',
      highlights: [
        'Ar-condicionado industrial (STULZ) integrado na porta para evitar superaquecimento.',
        'Estrutura vedada contra chuva forte e poeira (IP65) com fechadura de 3 pontos.',
        'Instalado sobre base de concreto junto à Caixa de Baterias (07) ao lado da torre.',
        'Abra a porta para explorar por dentro o Rack 19" (02) e o Rádio BSR TETRA (03).',
      ],
      technicalSpecs: [
        { label: 'Modelo Memorial', value: 'Gabinete de Intempérie 41U 19" (D480001)' },
        { label: 'Climatização', value: 'Ar-condicionado STULZ (CVO20002208000) na porta' },
        { label: 'Proteção Física', value: 'IP65, cor cinza RAL 7047, fecho 3 pontos' },
        { label: 'Base Civil', value: 'Betonilha de concreto ao pé da torre (06)' },
        { label: 'Conteúdo Interno', value: 'Rack 19" (02) + Rádio BSR TETRA (03)' },
        { label: 'Autonomia Externa', value: 'Integrado à Caixa de Baterias 6× 12V (07)' },
      ],
      integration:
        'Fica na base de concreto ao lado da torre (06) e da Caixa de Baterias (07); guarda o Rack 19" (02) e o Rádio BSR TETRA (03) sob clima controlado.',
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
      subtitle: 'DUAS PONTES DE SINAL ENTRE TORRES — REDUNDÂNCIA',
      description:
        'Usa duas antenas parabólicas apontadas para torres diferentes. Se uma rota tiver qualquer problema, a outra mantém a estação conectada à rede sem parar.',
      detailedOverview:
        'No centro urbano de Alto Tráfego (AT), perder a ligação com a rede não é uma opção. Por isso, a torre conta com dois enlaces de rádio independentes apontados para outras torres do sistema (como BT e MT), criando um anel de comunicação: se um caminho falhar, o tráfego continua fluindo pelo outro automaticamente.',
      highlights: [
        'Duas pontes invisíveis de alta velocidade ligando esta torre a outras duas estações.',
        'Garante continuidade: se um caminho falhar, o segundo mantém a cidade conectada.',
        'Usa sincronismo GPS (cnPulse) e protetores contra surtos elétricos nas duas antenas.',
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
        { label: 'Sinalização Aérea', value: 'Módulos laranja/branco + balizador LED' },
        { label: 'Cabos na Torre (MT/AT)', value: 'Cabos coaxiais 7/8" (266007) + kit aterramento' },
        { label: 'Proteção contra Raios', value: 'Para-raios no topo + descarregadores de gás' },
        { label: 'Acesso Técnico', value: 'Escada marinheiro com gaiola e plataformas' },
        { label: 'Fundação', value: 'Base de concreto armado + betonilha dos gabinetes' },
      ],
      integration:
        'Sustenta as Antenas Omni (01) e o Rádio Enlace (05) no alto, guiando os cabos grossos blindados até o Gabinete 41U (04) na base.',
      camera: offsetCameraPose(found.camera, tier),
    };
  }

  return {
    ...found,
    camera: offsetCameraPose(found.camera, tier),
  };
}
