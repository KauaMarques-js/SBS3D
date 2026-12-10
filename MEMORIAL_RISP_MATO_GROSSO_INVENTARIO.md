# Inventário técnico do sistema de radiocomunicação RISP Mato Grosso

## Metadados do documento

```yaml
fonte: "MEMORIAL DESCRITIVO DO SISTEMA DE RADIOCOMUNICAÇÃO RISP MATO GROSSO"
referencia_1: "PR-002995"
edicao: "0100"
data: "2022-02-10"
preparado_por: "Engenharia de Sistemas"
fornecedor: "Teltronic S.A.U."
tecnologia: "TETRA / NEBULA"
faixa_tetra_mhz: "380-400"
classificacoes_encontradas: [MT, BT]
classificacao_AT_encontrada: false
```

## Regra de classificação

| Código | Significado no memorial | Aplicação |
|---|---|---|
| `MT` | ERB-MT — Estação Rádio Base de Médio Tráfego; modelo SBS | Componentes exclusivos ou instalados na ERB-MT/SBS |
| `BT` | ERB-BT — Estação Rádio Base de Baixo Tráfego; modelo MBS | Componentes exclusivos ou instalados na ERB-BT/MBS |
| `AT` | Não definido no memorial | Nenhum item foi identificado como AT |
| `COMUM` | Aplicável a mais de um tipo de ERB | Itens usados em MT e/ou BT |
| `SCN` | Estação Controladora Central | Equipamentos adicionais dos gabinetes SCN |
| `LINK_RADIO` | Elemento da rede de transporte por rádio | Equipamentos usados quando a ERB possui link de rádio |
| `NÃO_APLICÁVEL` | Não é peça exclusiva de MT, BT ou AT | Informação de sistema, acessório comum ou classificação não indicada |

## Resumo do sistema

- **Quantidade total de ERBs:** 90.
- **ERBs-MT:** 7 unidades, todas do tipo SBS.
- **ERBs-BT:** 83 unidades, todas do tipo MBS.
- **ERB-MT/SBS:** 2 portadoras e 8 canais lógicos de usuário: 1 canal de controle e 7 canais de voz.
- **ERB-BT/MBS:** 1 portadora e 4 canais lógicos de usuário: 1 canal de controle e 3 canais de voz. A MBS pode ser expandida para até 2 portadoras.
- **ASC:** 5 unidades previstas no escopo. O ASC é instalado em alguns ERB-MT/SBS ou em um SCN.
- **Faixa TETRA:** 380–400 MHz.
- **Largura de canal:** 25 kHz.
- **Tecnologia de acesso:** TDMA.
- **Rede de transporte:** MPLS direta, MPLS por link de rádio ou link de rádio em camada 2.

## Inventário de peças e especificações

### 1. Componentes exclusivos das ERB-MT / SBS

#### 1.1 Gabinete de intempérie 41U 19"

```yaml
id: gabinete_intemperie_41u_19
nome: "Gabinete de intempérie 41U 19 polegadas"
classificacao: MT
subclassificacao: SBS
codigo_teltronic: D480001
quantidade_no_projeto: "Não informada por ERB; associado às 7 ERB-MT"
```

**Função:** alojar os elementos da SBS em instalação externa. Inclui ar-condicionado acoplado à porta frontal e possibilidade de fechamento por cadeado.

**Especificações do gabinete:**

- Altura útil: 41U.
- Largura: 19 polegadas.
- Portas: dupla.
- Sistema de bloqueio nas portas dianteira e traseira com três pontos de fixação.
- Material: aço inoxidável AISI-430, espessura de 2 mm.
- Proteção: IP65.
- Tratamento: primer antioxidante IMP/90500-DRIZING e segunda camada de tinta epóxi RAL 7047 gofrada.
- Dimensões, altura × largura × comprimento: 2.082,4 × 650 × 680 mm.

**Ar-condicionado integrado:**

- Modelo: STULZ CVO20002208000.
- Capacidade de refrigeração: 2.100 W nas condições L35L35 e 1.750 W nas condições L35L50.
- Tensão nominal: 230 VAC, 50/60 Hz.
- Consumo: 1.200 W.
- Temperatura operacional: −20 °C a +55 °C; regulamento indicado no memorial: +25 °C / +45 °C.
- Proteção: IP54.
- Peso: 48 kg.
- Dimensões, altura × largura × comprimento: 999 × 409 × 286 mm.

#### 1.2 Sistema de alimentação PSI AC 3000 EM / PSIM 2000

```yaml
id: sistema_alimentacao_psi_ac3000_em_psim2000
nome: "Sistema de alimentação PSI AC 3000 EM com módulos PSIM 2000"
classificacao: MT
subclassificacao: SBS
codigos_teltronic:
  rack_e_modulo_controle: D485018
  modulo_potencia: D485019
```

**Função:** converter a alimentação de 100–250 VAC para 24 VDC necessários à NEBULA. O conjunto é modular e inclui rack, módulo de controle e um ou mais módulos de potência.

**Especificações funcionais:**

- Até 4 módulos PSIM 2000.
- Fendas não utilizadas fechadas com módulos cegos.
- Subsistema de distribuição.
- Módulo de controle Ethernet.
- Possibilidade de alimentação por bateria.

**Especificações elétricas:**

- Potência máxima do rack: 3.600 W, limitada pelo disjuntor das baterias.
- Potência máxima do PSIM 2000 em 220 VAC: 2.000 W a 45 °C, reduzindo linearmente para 1.700 W a 60 °C.
- Potência máxima do PSIM 2000 em 110 VAC: 1.000 W a 45 °C, reduzindo linearmente para 900 W a 60 °C.
- Entrada: 85–290 VAC, 45–66 Hz.
- Fator de potência: superior a 0,99 a 50% de carga ou mais.
- Saída: 21–29 VDC.
- Corrente máxima: 84 A entre 176–275 V.
- Eficiência: 89% a 220 V.

**Condições ambientais:**

- Operação: −25 °C a +65 °C.
- Armazenamento: −40 °C a +85 °C.
- Umidade: 5%–95%.

**Dimensões e peso:**

- Rack PSI AC 3000 EM: 482 × 89 × 370 mm; 11.200 g.
- Módulo PSIM informado na ficha: 109 × 41,5 × 327 mm; 1.900 g.

#### 1.3 BSR — Base Station Repeater TETRA

```yaml
id: bsr
nome: "Base Station Repeater TETRA"
classificacao: MT
subclassificacao: SBS
codigo_teltronic: D138P01
```

**Função:** unidade de rádio TETRA obrigatória da NEBULA. Opera em um par de radiofrequências com 4 canais físicos TETRA multiplexados no tempo.

**Módulos:**

- RPS — Repeater Power Supply, fonte de alimentação.
- RPA — Repeater Power Amplifier, amplificador de potência do transmissor.
- RTX — Repeater Transmitter, transmissor.
- RRX — Repeater Receiver, receptor.
- RCPU — Repeater Control Processing Unit, unidade de processamento de controle.

**Especificações:**

- Faixa de frequência: 380–400 MHz.
- Largura de canal: 25 kHz.
- TDMA: 4 canais físicos por distribuidor.
- Erro máximo de frequência: ±0,2 ppm; ±0,1 ppm para frequência superior a 520 MHz.
- Potência nominal: 40 W, +46 dBm.
- Potência de canal adjacente: menor que o máximo entre −60 dBc e −36 dBm, a 25 kHz.
- Sensibilidade estática: menor que −115 dBm, 3% BER.
- Sensibilidade estática com diversidade 2, típica: menor que −118 dBm, 3% BER.
- Tensão nominal: 27,4 VDC, faixa de 21,6–28 VDC.
- Consumo: máximo de 250 W; mínimo de 60 W.
- Ethernet: IEEE 802.3u, conforme grafia do memorial.
- Temperatura operacional: −20 °C a +55 °C.
- Umidade: 5%–75%, sem condensação.
- Dimensões, comprimento × altura × largura: 379 × 133 × 483 mm.
- Altura de rack: 3U em rack de 19 polegadas.
- Peso: 10.350 g; 11.000 g com RRX2.

#### 1.4 Rack MNI

```yaml
id: rack_mni_mt
nome: "Rack MNI"
classificacao: MT
subclassificacao: SBS
codigo_teltronic: D485001
```

**Função:** alojar, conectar e alimentar os módulos de comunicação e os Switches MNI.

- Composição: rack de 19 polegadas, 3U, e placa Backplane MNI.
- Backplane: centraliza as comunicações Ethernet entre módulos, switches, SNIs, gateways, placas de sincronização e elementos externos.
- Capacidade: até 10 comutadores; 8 fendas para SNIs, gateways e placas de sincronização; 2 fendas para comutadores.
- Tensão nominal: 26,4 VDC, faixa de 21,6–28 VDC.
- Consumo: 0 W.
- Temperatura operacional: −10 °C a +70 °C.
- Umidade: 5%–75%, sem condensação.
- Dimensões, comprimento × altura × largura: 370 × 132 × 483 mm.
- Altura: 3U.
- Peso: 4.650 g.

#### 1.5 MSYNC

```yaml
id: msync
nome: "Placa de sincronismo MSYNC"
classificacao: MT
subclassificacao: SBS
codigo_teltronic: PE485009
```

**Função:** fornecer sincronismo NMEA 0183, pulso PPS recuperado do GPS e clock de referência de 10 MHz.

- Sequência: NMEA 0183 V2.01.
- Clock: 10 MHz, estabilidade de 0,1 ppm.
- Sincronismo: PPS, 1 pulso por segundo.
- Possibilidade de saída redundante de sincronismo.
- Tensão nominal: 27,4 VDC, faixa de 21,6–28 VDC.
- Consumo: 15 W.
- Temperatura operacional: −10 °C a +60 °C.
- Umidade: 0%–90%, sem condensação.
- Dimensões, comprimento × altura × largura: 288 × 130 × 55 mm.
- Altura: 3U.
- Peso sem GPS: 280 g.
- Peso com GPS: 320 g.

#### 1.6 Switch MNI

```yaml
id: switch_mni_mt
nome: "Switch MNI"
classificacao: MT
subclassificacao: SBS
codigo_teltronic: PE48501C
```

- Comutação de camada 2 por endereços MAC.
- 16 portas Ethernet 10/100 Mbps.
- 2 portas Ethernet 10/100/1000 Mbps.
- IEEE 802.3: Ethernet 10 Mbps, autonegociação.
- IEEE 802.3u: Fast Ethernet 100 Mbps, autonegociação.
- IEEE 802.3x: full duplex.
- IEEE 802.1D: filtragem para endereços de grupo.
- IEEE 802.1p: QoS por prioridade.
- IEEE 802.1z: Gigabit.
- IEEE 802.1ab: descoberta de camada de enlace.
- CH_IN e CH_OUT para conexão de switches em cascata.
- MAINT1 e MAINT2: portas RJ45 frontais 10/100/1000 Mbps.
- Indicadores visuais de link e energia.
- Botão de reset.
- Montagem em rack Eurocard.
- Alimentação: 26,4 VDC, faixa de 21,6–28 VDC.
- Consumo: 15 W.
- Temperatura operacional: −10 °C a +60 °C.
- Umidade: 5%–75%, sem condensação.
- Dimensões, comprimento × altura × largura: 325 × 128 × 50 mm.
- Altura: 3U.
- Peso: 260 g.

#### 1.7 SNI Ethernet

```yaml
id: sni_ethernet_mt
nome: "SNI Ethernet"
classificacao: MT
subclassificacao: SBS
codigo_teltronic: PE485004
```

**Função:** interligar o site SBS ao nó central quando existe conexão Ethernet entre a ERB e o nó de controle. É instalado no rack MNI, em qualquer slot de 1 a 8.

- Um SNI Ethernet pode vincular um nó de controle a uma ERB.
- Indicação visual do status do link.
- Botão de reinício.
- Tensão nominal: 27,6 VDC, faixa de 21,6–28 VDC.
- Consumo: 10 W.
- Ethernet: IEEE 802.3u, conforme grafia do memorial.
- Temperatura operacional: −10 °C a +60 °C.
- Umidade: 5%–75%, sem condensação.
- Dimensões, comprimento × altura × largura: 325 × 128 × 40 mm.
- Altura: 3U.
- Peso: 350 g.

#### 1.8 LSC SG

```yaml
id: lsc_sg_mt
nome: "Local Site Controller LSC SG"
classificacao: MT
subclassificacao: SBS
codigo_teltronic: D484326
opcional: true
```

**Função:** monitorar o link entre o SBS e o CNC. Quando o link é interrompido, assume o controle local do SBS e permite operação em modo fallback.

- Computador industrial baseado em plataforma NanoCOM, em placa Eurocard.
- Troca a quente.
- Indicadores visuais de alimentação e links Ethernet.
- Botão de reinício.
- Tensão nominal: 27,6 VDC, faixa de 21,6–28 VDC.
- Consumo: 15 W.
- Ethernet: IEEE 802.3u, conforme grafia do memorial.
- Link Ethernet SBS WAN: 65 Kbps–2 Mbps.
- Link Ethernet SBS LAN: 100 Kbps–2 Mbps, configurável por NMS.
- Temperatura operacional: −20 °C a +60 °C.
- Umidade: 10%–90%, sem condensação.
- Formato: Eurocard.
- Dimensões, comprimento × altura × largura: 325 × 128 × 80 mm.
- Altura: 3U; 16UP.
- Peso: 920 g.

#### 1.9 Multiacoplador

```yaml
id: multiacoplador_mt
nome: "Multiacoplador com suporte e controlador"
classificacao: MT
subclassificacao: SBS
suporte_codigo_teltronic: CBLCP11206
```

- Instalação: suporte de 2U com controlador monitorável via NMS Client por Ethernet.
- Faixa de frequência: 380–385 MHz.
- Ganho de recepção: 3 dB.
- Tensão nominal: 19–32 VDC.
- Temperatura operacional: −25 °C a +70 °C.
- Dois módulos RMC montados em bandeja de controle.
- Dimensões da bandeja, comprimento × altura × largura: 432 × 88 × 365 mm.
- Formato: 19 polegadas, 2U.
- Peso da bandeja: 3.200 g.
- Peso de cada módulo RMC: 3.000 g.

#### 1.10 Combinador de cavidades

```yaml
id: combinador_cavidades_mt
nome: "Combinador de cavidades de 2 canais"
classificacao: MT
subclassificacao: SBS
codigo_teltronic: CBLCP00263
```

- Função: combinar vários sinais de transmissão em um único cabo coaxial.
- Aplicação: combinação dos sinais dos dois BSR, correspondentes às 2 portadoras.
- Unidade: 3U.
- Composição: módulo de cavidade, isoladores duplos e cargas de alta potência.
- Faixa de frequência: 380–385 MHz.
- Número de canais: 2.

#### 1.11 PTS — Power & Temperature Sensor

```yaml
id: pts_mt
nome: "Power & Temperature Sensor"
classificacao: MT
subclassificacao: SBS
codigo_teltronic: D481014
```

**Função:** medir potência reversa, disparar alarme por potência reversa acima do limite e monitorar a temperatura interna por sonda externa. É instalado na parte traseira do gabinete.

- Indicador visual de alimentação.
- Indicador visual de alarme.
- Comutador DIP para configurar potência reversa e limites de temperatura.
- Tensão nominal: 27,4 VDC, faixa de 21,6–28 VDC.
- Consumo: 3 W.
- Temperatura operacional: −20 °C a +60 °C.
- Umidade: 0%–90%, sem condensação.
- Dimensões, comprimento × altura × largura: 40 × 44 × 483 mm.
- Altura: 1U.
- Peso: 1.145 g.

#### 1.12 IO-PLC

```yaml
id: io_plc_mt
nome: "IO-PLC"
classificacao: MT
subclassificacao: SBS
codigo_teltronic: D480026
```

- PLC industrial modular e compacto para trilho DIN.
- Atualização de configurações online.
- Ethernet 10/100 com autonegociação.
- 8 entradas digitais.
- 4 saídas digitais.
- Memória de dados: 8 kB NVRAM.
- Funções de controle e automação conforme IEC 61131-3.
- Relógio interno.
- LEDs para alimentação, estados de entrada/saída e link Ethernet.
- Botão de reset.
- Tensão de operação: 24 VDC, −15% / +20%.
- Consumo: até 10 W, além do consumo dos dispositivos conectados às saídas.
- Corrente máxima por saída: 0,5 A.
- Ethernet: IEEE 802.3u, conforme grafia do memorial.
- EMC: diretiva EMC 89/336/EEC; imunidade EN 61000-6-2; emissões EN 61000-6-4.
- Temperatura operacional: −25 °C a +55 °C.
- Umidade: 10%–95%, sem condensação.
- Dimensões, comprimento × largura × altura: 80 × 122 × 71,5 mm.
- Peso: 285 g.

#### 1.13 Router Board 750GR3

```yaml
id: router_board_750gr3_mt
nome: "Router Board 750GR3"
classificacao: MT
subclassificacao: SBS
codigo_teltronic: 151522
opcional: true
```

**Função:** conectividade Ethernet opcional. Pode operar como switch Ethernet geral ou realizar conectividade via MPLS, encapsulando tráfego de camada 2 sobre IP/MPLS.

- Adaptador de alimentação AC/12 VDC incluído.
- 1 canal L2 sobre L3.
- Roteamento IPv4 e entre VLANs.
- IEEE 802.1p: QoS, COS e TOS/DiffServ.
- IEEE 802.1Q: VLAN tagging.
- IEEE 802.3: Ethernet 10 Mbps.
- IEEE 802.3u: Fast Ethernet 100 Mbps.
- IEEE 802.3ab: Gigabit Ethernet 1000 Mbps.
- IEEE 802.3x: full duplex com controle de fluxo.
- Túneis EoIP.
- Alimentação: +12 VDC, faixa de 8–30 VDC, por DC Jack.
- Consumo: 10 W.
- Temperatura operacional: −40 °C a +60 °C.
- Proteção: IP20.
- Sem ventiladores.
- Dimensões: 113 × 89 × 28 mm.

#### 1.14 Caixa de intempérie com baterias

```yaml
id: caixa_intemperie_baterias_mt
nome: "Caixa de intempérie com baterias"
classificacao: MT
subclassificacao: SBS
codigos_teltronic:
  caixa: 276879
  bateria: YNRD12NDT180
quantidade_baterias: 6
```

**Função:** fornecer autonomia ao site ERB-MT durante interrupções da alimentação AC.

- Caixa outdoor instalada ao lado do gabinete SBS.
- Baterias fornecidas: 6.
- Modelo indicado na descrição: 12NDT100S NARADA.
- Modelo/código indicado no cabeçalho: 12NDT180.
- Tampa preparada para cadeado.
- Saída de cabo inferior.
- Instalação em betonilha.
- Tensão nominal por bateria: 12 VDC.
- Capacidade por bateria 12NDT180: 180 Ah, taxa de 10 horas, até 1,80 V/célula a 25 °C.
- Temperatura operacional da bateria: −40 °C a +50 °C.
- Dimensões da caixa: 1.000 × 603,5 × 700 mm.
- Peso por bateria: 60 kg.

> O memorial apresenta divergência entre os modelos `12NDT100S` e `12NDT180`. Ambos foram preservados para conferência no cadastro.

#### 1.15 Conjunto inversor 24 V / 3500 W

```yaml
id: inversor_24v_3500w_mt
nome: "Conjunto inversor 24 V / 3500 W"
classificacao: MT
subclassificacao: SBS
codigo_teltronic: D000805
```

**Função:** alimentar o ar-condicionado em AC a partir do barramento de 24 VDC e das baterias durante falta de energia. Possui entrada AC, entrada DC, saída AC e bypass AC.

- Proteção de entrada: polaridade reversa, subtensão e sobretensão.
- Proteção de saída: curto-circuito, sobrecarga, sobretemperatura e sobretensão.
- Transferência inversor → rede: 8–10 ms.
- Transferência rede AC → inversor: 16–50 ms.
- Eficiência: 91%.
- Entrada AC: 200/220/230/240 VAC ±12,5%.
- Frequência de entrada: 47–57 / 53–63 Hz.
- Entrada DC: 24 V, faixa de 20,0–32,0 VDC.
- Saída: 200/220/230/240 VAC ±3%.
- Potência: 3.500 W.
- Frequência: 50/60 Hz ±0,1%.
- Forma de onda: senoidal pura.
- THD: menor que 3%.
- Temperatura operacional: −20 °C a +60 °C.
- Umidade: máxima de 90%, sem condensação.
- Dimensões: 283 × 128 × 496 mm.
- Peso: 10 kg.

#### 1.16 Conjunto inversor 24 V / 400 W

```yaml
id: inversor_24v_400w_mt
nome: "Conjunto inversor 24 V / 400 W"
classificacao: MT
subclassificacao: SBS
codigo_teltronic: YMWL-TS-400-224B
aplicacao: "ERB-MT com link de rádio"
```

- Função: fornecer AC limpa ao link de rádio, reduzindo efeitos de transitórios e harmônicos do ar-condicionado.
- Proteções: sobretemperatura, curto-circuito de saída e sobrecorrente de saída.
- Eficiência: 87,5%.
- Entrada: 24 VDC, faixa de 21–30 VDC.
- Saída selecionável: 200/220/230/240 VAC.
- Potência: 400 W.
- Frequência selecionável: 50/60 Hz ±0,1%.
- Forma de onda: senoidal pura.
- THD: menor que 3%.
- Temperatura operacional: −10 °C a +40 °C.
- Umidade: 20%–90%, sem condensação.
- Dimensões: 205 × 158 × 67 mm.
- Peso: 1,73 kg.

#### 1.17 Autotransformador 110/220 V

```yaml
id: autotransformador_110_220v_mt
nome: "Autotransformador 110/220 V"
classificacao: MT
subclassificacao: SBS
codigo_teltronic: YMMGAUTRF1500VA
aplicacao: "ERB-MT com rede elétrica de 110–127 V"
```

- Função: elevar a rede de 110–127 V para 220 V, tensão necessária ao inversor e ao ar-condicionado.
- Tipo: autotransformador reversível.
- Entrada nominal: 110 V.
- Saída nominal: 220 V.
- Potência: 1,5 kVA.
- Frequência: 50/60 Hz.
- Classe: I.
- Temperatura operacional máxima: +55 °C.
- Proteção: IP20.
- Dimensões: 126 × 174 × 110 mm.
- Peso: 7,5 kg.

#### 1.18 ASC SG — Area Switching Controller

```yaml
id: asc_sg_mt
nome: "Area Switching Controller ASC SG"
classificacao: MT
subclassificacao: SBS
codigo_teltronic: D484726
quantidade_no_projeto: 5
opcional_no_equipamento: true
```

**Função:** assumir o controle de um subconjunto de SBS quando a comunicação com o CNC e seu redundante é perdida, mantendo o serviço na área configurada. É instalado em um slot do Rack MNI.

- Computador industrial NanoCOM em cartão Eurocard.
- Troca a quente.
- Indicadores visuais de alimentação e status do link.
- Botão de reset.
- Link com a LAN Ethernet do SCN: 100 Mbps.
- Alimentação: 26,4 VDC, faixa de 21,6–28 VDC.
- Consumo: 15 W.
- Ethernet: IEEE 802.3u, conforme grafia do memorial.
- Temperatura operacional: −20 °C a +60 °C.
- Umidade: 10%–75%, sem condensação.
- Dimensões, comprimento × altura × largura: 325 × 128 × 80 mm.
- Altura: 3U.
- Peso: 920 g.

### 2. Componentes exclusivos das ERB-BT / MBS

#### 2.1 MBS — Mast-Mounted Base Station

```yaml
id: mbs
nome: "Mast-Mounted Base Station"
classificacao: BT
subclassificacao: MBS
codigo_teltronic: D148P01O01O17L
quantidade_no_projeto: 83
```

- Estação rádio base para instalação outdoor em mastro, torre ou parede.
- Opera em um par de radiofrequências com 4 canais físicos TETRA multiplexados no tempo.
- Faixa: 380–400 MHz.
- Opção de alimentação AC.
- Opção LSC para operação local em modo fallback.
- Switch Ethernet interno.
- Largura de canal: 25 kHz.
- TDMA: 4 canais físicos por distribuidor.
- Erro máximo de frequência: ±0,2 ppm; ±0,1 ppm para frequência superior a 520 MHz.
- Potência nominal no conector da antena: 10 W.
- Potência de canal adjacente: menor que o máximo entre −60 dBc e −36 dBm, a 25 kHz.
- Sensibilidade estática: menor que −115 dBm, 3% BER.
- Sensibilidade estática com diversidade 2, típica: menor que −118 dBm, 3% BER.
- Alimentação DC: 24 VDC, faixa de 21,6–31,2 VDC.
- Alimentação AC opcional: 110/220 VAC, faixa de 90–264 VAC, 50/60 Hz.
- Consumo máximo: 167 W em DC; 201 W em AC.
- Consumo mínimo: 56 W em DC; 71 W em AC.
- Ethernet: IEEE 802.3af.
- Temperatura operacional: −30 °C a +60 °C.
- Umidade: 5%–95%, sem condensação.
- Proteção: IP66.
- Dimensões da caixa MBS, comprimento × altura × largura: 680 × 370 × 278 mm.
- Peso da caixa MBS Unit: 33,4 kg.
- Peso da unidade MBS: 7 kg, incluindo braçadeiras e parafusos.
- Projeto mecânico antivandalismo.

#### 2.2 Outdoor Online UPS

```yaml
id: outdoor_online_ups_bt
nome: "Outdoor Online UPS 1 kVA"
classificacao: BT
subclassificacao: MBS
codigo_teltronic: YESTOUTDOORUPS1KVA
quantidade_baterias: 2
modelo_baterias: "12NDT100S NARADA, 100 Ah"
```

**Função:** alimentar a MBS durante interrupções da rede AC. É instalada ao ar livre e contém duas baterias internas.

- Eficiência: ≥90%.
- Transferência rede → bypass: ≤4 ms.
- Transferência rede → bateria: 0 ms.
- Proteções: curto-circuito, sobrecarga, sobretemperatura, baixa tensão da bateria, sobretensão/subtensão de saída e falha dos ventiladores.
- Painel com LEDs de operação.
- Monitoramento remoto por SNMP via Ethernet.
- Saídas de alarme por contato seco via relé.
- Porta serial RS232.
- Potência nominal: 1 kVA.
- Entrada AC: 140–300 VAC em carga completa; 110–140 VAC em meia carga; 45/55 Hz entre fase e neutro.
- Entrada de bateria: 24 V, com 2 baterias de 12 V em série, entre 65 e 100 Ah.
- Saída selecionável: 208/220/230/240 VAC.
- Fator de potência: 0,8.
- Distorção da forma de onda: ≤2% em carga resistiva; ≤5% em carga não linear.
- Temperatura operacional: −10 °C a +45 °C.
- Umidade: 0%–95%, sem condensação.
- Proteção: IP55.
- Dimensões, comprimento × altura × largura: 332 × 965 × 550 mm.
- Peso sem baterias: 60 kg.
- Peso com duas baterias: 122 kg.

#### 2.3 Transformador 220/220 V

```yaml
id: transformador_220_220v_bt
nome: "Transformador 220/220 V"
classificacao: BT
subclassificacao: MBS
codigo_teltronic: YPYXPD-630
```

**Função:** criar neutro referenciado à terra quando a rede disponível é 220 V entre fases, permitindo alimentar a UPS fase-neutro. Relação de transformação 1:1.

- Tipo: transformador reversível.
- Entrada nominal selecionável: 230/400/460 V; selecionado: 230 V.
- Saída nominal selecionável: 115/230 V; selecionado: 230 V.
- Potência: 630 VA.
- Frequência: 50/60 Hz.
- Classe: B.
- Proteção: IP20.
- Dimensões: 156 × 162 × 136 mm.
- Peso: 7,8 kg.

#### 2.4 Router Board 750GR3

```yaml
id: router_board_750gr3_bt
nome: "Router Board 750GR3"
classificacao: BT
subclassificacao: MBS
codigo_teltronic: 151522
referencia_especificacao: "Mesmas especificações da seção 1.13"
```

O memorial repete o código e remete às especificações da seção 6.1.13. Para cadastro, usar os mesmos campos do `router_board_750gr3_mt`, alterando apenas a classificação para `BT`.

### 3. Componentes dos SCN

Os itens desta seção são equipamentos adicionais instalados nos gabinetes SCN durante a expansão. O memorial não os classifica como MT, BT ou AT.

#### 3.1 SNI IP NODE

```yaml
id: sni_ip_node
nome: "SNI IP NODE"
classificacao: SCN
classificacao_erb: NÃO_APLICÁVEL
codigo_teltronic: D480124
```

**Função:** encapsular e transportar tráfego Ethernet de camada 2 através de redes IP/MPLS de camada 3, usando túneis Ethernet sobre IP entre o SNI IP NODE e o Router Board da ERB.

- 6 canais L2 sobre L3.
- No modo ponto a ponto: até 6 zonas SBS ou MBS, uma por canal.
- No modo multiponto: até 96 zonas MBS, 16 por canal, ou 48 zonas SBS, 8 por canal.
- Roteamento IPv4 e entre VLANs.
- IEEE 802.1p: QoS.
- IEEE 802.1p: COS e TOS/DiffServ.
- IEEE 802.1Q: VLAN tagging.
- IEEE 802.3: Ethernet 10 Mbps.
- IEEE 802.3u: Fast Ethernet 100 Mbps.
- IEEE 802.3ab: Gigabit Ethernet 1000 Mbps.
- IEEE 802.3x: full duplex com controle de fluxo.
- Túneis EoIP.
- Tensão nominal: +24 VDC, faixa de 9–30 VDC.
- Consumo: 30 W.
- 2 interfaces Gigabit Ethernet 10/100/1000 Mbps por canal; até 12 portas.
- Largura de banda WAN por canal: 128 Kbps; mais 256 Kbps se SBS/MBS possuir LSC.
- Temperatura operacional: −30 °C a +70 °C.
- Umidade: 0%–70%, sem condensação.
- Sem ventiladores.
- Dimensões, comprimento × altura × largura: 45 × 420 × 35 mm.
- Peso: 4,3 kg.

#### 3.2 Switch 10 SG

```yaml
id: switch_10_sg
nome: "Switch 10 SG"
classificacao: SCN
classificacao_erb: NÃO_APLICÁVEL
codigo_teltronic: D480129
```

- Função: fornecer conectividade Ethernet entre SNI IP NODE e rede de transporte.
- Instalação: adaptador de trilho DIN na parte traseira do gabinete.
- Comutador gerenciado.
- Comutação de camada 2 por endereços MAC.
- 10 portas Ethernet.
- IEEE 802.1Q: VLAN e GVRP.
- IEEE 802.1p: COS e TOS/DiffServ.
- IEEE 802.3: Ethernet 10 Mbps.
- IEEE 802.3u: Fast Ethernet 100 Mbps.
- IEEE 802.3ab: Gigabit Ethernet 1000 Mbps.
- IEEE 802.3x: full duplex com controle de fluxo.
- IEEE 802.1x: controle de acesso por porta.
- UL 60950.
- Porta RS232 RJ45 para gerenciamento.
- Indicador visual de status do link.
- Alimentação: 24 VDC, faixa de 12–48 VDC.
- Consumo: 11,5 W.
- Ethernet: IEEE 802.3u, x, ab.
- Temperatura operacional: −40 °C a +70 °C.
- Umidade: 5%–95%, sem condensação.
- Dimensões, comprimento × altura × largura: 119 × 137 × 96 mm.
- Peso: 900 g.

#### 3.3 Rack MNI do SCN

```yaml
id: rack_mni_scn
nome: "Rack MNI"
classificacao: SCN
classificacao_erb: NÃO_APLICÁVEL
codigo_teltronic: D485001
referencia_especificacao: "Seção 1.4"
```

O memorial remete às especificações do Rack MNI da seção 6.1.4.

#### 3.4 Switch MNI do SCN

```yaml
id: switch_mni_scn
nome: "Switch MNI"
classificacao: SCN
classificacao_erb: NÃO_APLICÁVEL
codigo_teltronic: PE48501C
referencia_especificacao: "Seção 1.6"
```

O memorial remete às especificações do Switch MNI da seção 6.1.6.

### 4. Sistemas radiantes e interconexões

Estes itens podem ser aplicados às ERB-MT, ERB-BT ou a ambas, conforme indicado em cada registro. Não existe classificação AT no memorial.

#### 4.1 Descarregador de gás

```yaml
id: descarregador_gas
nome: "Descarregador de gás / protetor de surto coaxial"
classificacao: COMUM
classificacao_erb: MT_BT
codigo_teltronic: YSPNBN950706C0001
modelo_referenciado: BN950706C0001
```

- Protege contra surtos de raios que chegam pelo condutor central do cabo coaxial.
- Descarrega o surto para a terra por meio do gás interno.
- Aplicação: sistemas radiantes de ERB-MT e/ou ERB-BT.
- Demais características dimensionais e elétricas: não informadas no memorial.

#### 4.2 Antena omnidirecional TX/RX

```yaml
id: antena_omnidirecional_tetra
nome: "Antena omnidirecional TETRA TX/RX"
classificacao: COMUM
classificacao_erb: MT_BT
codigo_teltronic: SCLLC356-HTBLDF(D00-TC)
```

- ERB-BT/MBS: 1 antena omnidirecional para TX e RX.
- ERB-MT/SBS: 1 antena para TX e 2 antenas para RX, para diversidade de recepção.
- Faixa de frequência: 380–430 MHz.
- Conector: 7/16 DIN fêmea.
- Ganho nominal: 6 dBd, 8,1 dBi.
- Polarização: vertical.
- Padrão: omnidirecional.
- Temperatura operacional: −40 °C a +60 °C.
- Dimensões, comprimento/altura × largura: 2.540–3.302 × 89 mm.
- Peso: 9,99–13,62 kg.

#### 4.3 Kit de ligação à terra

```yaml
id: kit_ligacao_terra
nome: "Kit de ligação à terra para cabo coaxial"
classificacao: COMUM
classificacao_erb: MT_BT
codigos_teltronic:
  - 206107
  - 206108
```

- Protege contra surtos de raios que chegam pela blindagem/condutor externo do cabo coaxial.
- Os dois códigos são mantidos conforme o memorial.
- O memorial descreve ambos como kit de conexão de terra de cabo flexível 7/8 polegada em alumínio.

#### 4.4 Cabo de remendo 2 m, 1/2", com conectores 7/16 macho

```yaml
id: cabo_remendo_2m_1_2_conector_7_16
nome: "Cabo de remendo 2 m, 1/2 polegada, superflexível, conectores 7/16 macho"
classificacao: MT
classificacao_erb: MT
codigo_teltronic: 208929
```

- Função: conectar o cabo coaxial semirrígido de 7/8 polegada às antenas.
- Comprimento: 2 m.
- Cabo coaxial superflexível: 1/2 polegada.
- Conectores: 7/16 macho em ambas as extremidades.
- Aplicação indicada: ERB-MT/SBS.

> O título do item menciona conectores 7/8 macho, enquanto a descrição e a ilustração mencionam conectores 7/16 macho. A descrição detalhada foi preservada no cadastro.

#### 4.5 Cabo de remendo 2 m, 1/2", com conectores N macho

```yaml
id: cabo_remendo_2m_1_2_conector_n
nome: "Cabo de remendo 2 m, 1/2 polegada, superflexível, conectores N macho"
classificacao: BT
classificacao_erb: BT
codigo_teltronic: 208931
```

- Função: conectar o cabo coaxial semirrígido de 1/2 polegada à ERB-BT/MBS.
- Comprimento: 2 m.
- Cabo coaxial superflexível: 1/2 polegada.
- Conectores: N macho em ambas as extremidades.
- Aplicação: ERB-BT/MBS.

#### 4.6 Cabo coaxial 7/8" semirrígido

```yaml
id: cabo_coaxial_7_8_semirrigido
nome: "Cabo coaxial 7/8 polegada semirrígido"
classificacao: MT
classificacao_erb: MT
codigo_teltronic: 266007
```

- Aplicação: RF TETRA em ERB-MT/SBS.
- Tipo: coaxial semirrígido.
- Diâmetro nominal: 7/8 polegada.
- Demais características: não informadas no memorial.

#### 4.7 Cabo coaxial 1/2" semirrígido

```yaml
id: cabo_coaxial_1_2_semirrigido
nome: "Cabo coaxial 1/2 polegada semirrígido"
classificacao: BT
classificacao_erb: BT
codigo_teltronic: 206008
```

- Aplicação: RF TETRA em ERB-BT/MBS.
- Tipo: coaxial semirrígido.
- Diâmetro nominal: 1/2 polegada.
- Demais características: não informadas no memorial.

### 5. Hardware dos links de rádio

Os componentes desta seção pertencem à rede de transporte e são usados somente nas ERBs que possuem link de rádio. A classificação MT ou BT depende do site onde o link é instalado.

#### 5.1 Antena parabólica

```yaml
id: antena_parabolica_link_radio
nome: "Antena parabólica de link de rádio"
classificacao: LINK_RADIO
classificacao_erb: MT_BT
codigo_teltronic: YALGPA-5800-xx-xx-DP_FULL
```

- Faixa de frequência: 4,9–6,25 GHz.
- Polarização: dupla, vertical e horizontal.
- Conector: N fêmea.
- Modelos e ganhos:
  - PA-5800-29-06-DP: 29 dBi; 60 cm de diâmetro; peso 4,1 kg; diâmetro indicado na ficha: 695 mm.
  - PA-5800-32-09-DP: 32 dBi; 90 cm de diâmetro; peso 8,0 kg; diâmetro indicado na ficha: 995 mm.
  - PA-5800-35-12-DP: 35 dBi; 1,2 m de diâmetro; peso 19,5 kg; diâmetro indicado na ficha: 1.280 mm.

#### 5.2 Unidade de rádio ODU PTP 450i

```yaml
id: odu_ptp_450i
nome: "Unidade de rádio PTP 450i de link de rádio"
classificacao: LINK_RADIO
classificacao_erb: MT_BT
codigo_teltronic: YCBMC050045B001B
modelo: C050045B001B
```

- Ethernet: 100/1000BaseT, full duplex, autonegociação, compatível com 802.3.
- Protocolos: IPv4, IPv6, UDP, TCP/IP, ICMP, Telnet, SNMP, HTTP e FTP.
- Faixa de frequência: 4.900–5.925 MHz.
- Espaçamento entre canais: configurável em incrementos de 2,5 MHz.
- Tipo: 5 GHz, conectorizado.
- Conexão de antena: 50 ohm, tipo N.
- Camada física: 2×2 MIMO OFDM.
- Potência máxima de transmissão: +27 dBm de saída combinada; +25 dBm para 3 GHz.
- Faixa máxima de implantação: até 200 km, dependendo da configuração.
- Alimentação: 48–59 VDC, compatível com 802.3at.
- Consumo: 15 W típico; 19 W máximo.
- Temperatura operacional: −40 °C a +60 °C.
- Umidade: 0%–100%, com condensação.
- Proteção: IP67/IP66.
- Dimensões: 260 × 134 × 64 mm.
- Peso: 2 kg.

#### 5.3 Injetor de alimentação

```yaml
id: injetor_alimentacao_link_radio
nome: "Injetor de alimentação do link de rádio"
classificacao: LINK_RADIO
classificacao_erb: MT_BT
codigo_teltronic: YCBMC000065L002C
modelo: C000065L002C
```

- Interface ODU: RJ45 para cabo Cat5e ao ODU.
- Interface LAN: RJ45 para cabo Cat5e à rede.
- Entrada: alimentação AC.
- Tensão de entrada: 100–240 VAC, 47–63 Hz.
- Tensão de saída: 58 V, +2 V/−0 V.
- Corrente de saída DC: 1,7 A.
- Temperatura operacional: −40 °C a +60 °C.
- Umidade: 0%–95%, sem condensação.
- Não é à prova d'água; uso interno.
- Dimensões: 250 × 40 × 80 mm.
- Peso: 0,864 kg.

#### 5.4 Supressor de surto Gigabit Ethernet

```yaml
id: supressor_surto_gigabit_ethernet
nome: "Supressor de surto Gigabit Ethernet"
classificacao: LINK_RADIO
classificacao_erb: MT_BT
codigo_teltronic: YCBMC000000L033A
modelo: C000000L033A
```

- Instalação: no cabo PoE que alimenta a ODU PTP 450i.
- Proteção: linha a linha e linha a terra.
- Conectores: 2 × RJ45.
- Montagem: poste ou parede.
- Tensão nominal: 56 V.
- Temperatura operacional: −40 °C a +60 °C.
- Umidade: 0%–100%, com condensação.
- Proteção: IP54.
- Dimensões: 118 × 87,5 × 46,5 mm.
- Peso: 0,16 kg.

#### 5.5 Sincronizador de link de rádio cnPulse

```yaml
id: sincronizador_link_radio_cnpulse
nome: "Sincronizador de link de rádio cnPulse"
classificacao: LINK_RADIO
classificacao_erb: MT_BT
codigo_teltronic: YCBMC000000L066B
modelo: C000000L066B
```

**Função:** sincronizar via GPS o início e o fim das transmissões do link de rádio, reduzindo autointerferência e aumentando a eficiência espectral.

- Interface: 1 PPS e dados de localização GPS TX, serial 8/N/1 a 9.600 bps.
- Montagem: suporte de ângulo reto para poste.
- Alimentação: 44–59 VDC na porta de entrada PoE, porta 3.
- Consumo: 2,4 W típico; 4 W máximo.
- Portas:
  - Porta 1 AUX: RJ45 blindado de 8 pinos; saída AUX.
  - Porta 2 PoE + CambiumSYNC ODU: RJ45 blindado de 8 pinos; saída PoE + CambiumSYNC + dados.
  - Porta 3 PoE + CambiumSYNC PIDU: RJ45 blindado de 8 pinos; entrada PoE + dados.
- Temperatura operacional: −40 °C a +85 °C.
- Umidade: 0%–95%, sem condensação.
- Proteção: IP67.
- Dimensões: 168 × 90 × 100 mm.
- Peso: 0,42 kg.

## Itens classificados como AT

```yaml
classificacao: AT
quantidade_de_itens_identificados: 0
observacao: "O memorial usa somente ERB-MT (médio tráfego) e ERB-BT (baixo tráfego). Não há ERB-AT, equipamento AT ou definição de AT no documento."
```

## Observações para importação no programa

1. Use `MT` para os componentes exclusivos da SBS e para os itens radiantes/cabos explicitamente associados à ERB-MT.
2. Use `BT` para os componentes exclusivos da MBS e para os itens radiantes/cabos explicitamente associados à ERB-BT.
3. Use `COMUM` para itens que servem a MT e BT sem especificação de quantidade por tipo.
4. Use `SCN` para equipamentos instalados nos gabinetes da Estação Controladora Central.
5. Use `LINK_RADIO` para equipamentos da rede de transporte por rádio. O campo `classificacao_erb` indica se o link pode estar em MT, BT ou ambos.
6. Não crie registros AT com base neste memorial, porque essa categoria não foi definida na fonte.
7. O material miúdo, acessórios e alguns elementos de conexão não foram especificados no memorial.
8. Foram preservadas duas divergências da fonte: o modelo da bateria da caixa de intempérie e o tipo de conector do cabo de remendo de 2 m destinado à ERB-MT.

## Fonte

Memorial Descritivo do Sistema de Radiocomunicação RISP Mato Grosso, Teltronic S.A.U., edição 0100, 10 de fevereiro de 2022, páginas 6–45.
