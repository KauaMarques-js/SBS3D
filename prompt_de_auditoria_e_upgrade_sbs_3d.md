# Guia de Instalação e Prompt de Auditoria — SBS 3D

## 1. Instalação das Skills no Projeto

Execute os comandos abaixo no terminal, dentro da pasta raiz do projeto:

```bash
npx skills add https://github.com/greensock/gsap-skills
npx --yes img2threejs@latest install
npx --yes img2threejs@latest doctor
```

* Confirme na saída do `doctor` se o seu agente aparece como `managed`.
* Salve as imagens de referência (o infográfico das 6 partes da SBS e as fotos reais da torre, container e cabeamento) dentro de uma pasta `refs/` na raiz do projeto.

---

## 2. Prompt de Auditoria, Organização, UX e Upgrade Realista

```markdown
Atue como Arquiteto de Software Front-End, Engenheiro Gráfico 3D (Three.js / WebGL PBR) e Designer de UX para Interfaces Espaciais. Utilize obrigatoriamente as skills instaladas `img2threejs` e `gsap-skills` para auditar, reorganizar e elevar o nível de realismo e experiência do usuário do visualizador 3D da Estação Rádio Base (SBS).

## Contexto e Referências
Analise o código atual do projeto e todas as imagens da pasta `refs/` (infográfico das 6 partes da SBS e fotos reais da torre, container/abrigo e cabeamento). Mantenha a concepção de **estação completa montada em campo aberto**, mas eleve drasticamente a fidelidade geométrica, os materiais PBR, a organização do código e a fluidez de UX — com **tela 100% limpa, sem legendas fixas**.

---

## Fase 1 — Auditoria Obrigatória (antes de codar)
Entregue um diagnóstico direto e objetivo cobrindo 5 frentes:
1. **Arquitetura e Organização de Código:** identificar arquivos monolíticos, acoplamento entre cena 3D, dados técnicos e UI, duplicação de materiais/geometrias e falta de modularização.
2. **UX e Interação Espacial:** apontar pontos de fricção na navegação de câmera, dificuldade de descobrir itens clicáveis (principalmente os internos do abrigo), conflitos entre mouse/toque e animações, e qualquer poluição visual (pins, labels, barras fixas).
3. **Fidelidade Geométrica:** onde cada um dos 6 equipamentos está simplificado demais ou fora de proporção em relação às fotos de `refs/`.
4. **Realismo de Materiais e Iluminação:** superfícies com aspecto plástico, liso ou artificial (terreno, aço, concreto, container, vegetação e céu).
5. **Performance:** excesso de draw calls, ausência de `InstancedMesh`, resolução de sombras e uso de memória de GPU.

---

## Fase 2 — Requisitos de Upgrade (Execução)

### A. Organização e Arquitetura Limpa (Modularização)
Elimine qualquer arquivo monolítico ("god file"). Estruture o projeto de forma clara, tipada e escalável (se estiver em HTML único, migre para estrutura modular com Vite + TypeScript; se já estiver em Vite/React Three Fiber, siga a separação equivalente):

src/
├── main.ts                     # Bootstrap enxuto da aplicação
├── data/
│   └── sbsEquipment.ts         # Fonte única da verdade: textos do infográfico, IDs, poses de câmera e alvos
├── core/
│   ├── SceneManager.ts         # Renderer, câmera, iluminação, sky, fog, loop e resize
│   ├── CameraController.ts     # OrbitControls + transições GSAP canceláveis
│   └── InteractionManager.ts   # Raycasting, hover, clique e estados de seleção
├── materials/
│   └── pbrLibrary.ts           # Texturas procedurais em Canvas (albedo, roughness, bump) e materiais reutilizáveis
├── models/
│   ├── index.ts                # Montagem integrada da SBS respeitando encaixes reais
│   ├── AntenaOmni.ts           # 01 - Antena Omni
│   ├── RackInterno.ts          # 02 - Rack Interno (disjuntores, link, baterias)
│   ├── RadioErbTeltronic.ts    # 03 - Rádio / ERB BT (Teltronic)
│   ├── GabineteAbrigo.ts       # 04 - Container / Abrigo Técnico com cutaway animado
│   ├── RadioEnlace.ts          # 05 - Antena Parabólica / Rádio Enlace
│   └── TorreTransmissao.ts     # 06 - Torre treliçada, escada, esteiramento e cabos
├── environment/
│   ├── TerrainAndYard.ts       # Campo aberto, relevo distante, base de concreto, brita, alambrado e rede elétrica
│   └── Vegetation.ts           # Grama, mato alto e árvores com InstancedMesh + vento sutil
└── ui/
    └── EquipmentModal.ts       # Card técnico minimalista e animações de entrada/saída

* Reutilize materiais e geometrias compartilhadas via `pbrLibrary.ts` para economizar VRAM e manter o código limpo.
* Separe os dados descritivos (textos do infográfico e coordenadas de câmera) da lógica de renderização 3D.

---

### B. UX Imersiva e Interface 100% Limpa (Zero Legendas na Tela)
* **Tela Inicial Limpa:** **REMOVA COMPLETAMENTE** todos os pins numerados flutuantes (`01` a `06`), legendas fixas, títulos permanentes, barras inferiores de navegação, botões persistentes e textos de instrução sobre o canvas. A tela inicial deve exibir **apenas a cena 3D em tela cheia (100vw x 100vh)**.
* **Descoberta Natural (Affordance Silenciosa):**
  * Como não há legendas na tela, o próprio 3D deve comunicar interatividade: ao passar o mouse sobre qualquer um dos 6 equipamentos, mude o cursor para `pointer` e aplique um realce sutil e elegante no objeto (rim/emissive suave sem aparência neon artificial).
  * No **Gabinete/Abrigo (04)**, deixe a grade/porta levemente entreaberta com iluminação técnica interna sutil vazando para fora, sinalizando visualmente que há equipamentos lá dentro para inspecionar.
* **Fluxo de Clique e Inspeção:**
  * **Somente ao clicar diretamente no equipamento 3D** a câmera desliza suavemente para o enquadramento ideal daquela peça e exibe um card técnico minimalista e discreto.
  * **Posicionamento inteligente do card:** o enquadramento da câmera deve deslocar o equipamento levemente para um lado da tela enquanto o card abre no lado oposto, **nunca cobrindo a peça inspecionada**.
  * **Hierarquia visual e legibilidade do card:** alto contraste, tipografia limpa, badge discreto com o número (`01`–`06`), nome do equipamento, subtítulo, lista/descrição exata conforme o infográfico da SBS e botão de fechar (`X`).
  * **Saída sem fricção:** clicar no `X`, apertar `ESC` ou clicar fora (céu/terreno) fecha o card, fecha suavemente o cutaway do abrigo (se estiver aberto) e retorna a câmera para a visão panorâmica.
* **Inspeção dos Equipamentos Internos (02 e 03):**
  * Clicar no **Gabinete / Abrigo (04)** anima a abertura da parede/porta lateral (cutaway suave via GSAP), acende a luz interna e enquadra o interior de modo que o **Rack Interno (02)** e o **Rádio / ERB BT Teltronic (03)** fiquem imediatamente visíveis e clicáveis sem obstrução de paredes ou ângulos presos.
  * Ao clicar no `02` ou no `03`, a câmera dá close preciso no equipamento escolhido mantendo o abrigo aberto.
* **Ergonomia de Câmera e Responsividade:**
  * `OrbitControls` com `enableDamping`, limite inferior para nunca atravessar o solo e limites de distância/zoom confortáveis.
  * **O usuário sempre tem prioridade:** se o usuário arrastar ou der zoom com o mouse/toque durante um voo de câmera GSAP, cancele o tween imediatamente sem "brigar" com o controle.
  * Funcione bem tanto em desktop quanto em telas menores/touch (card adaptado para bottom-sheet compacto no mobile e clique/arraste diferenciados por limiar de movimento para não abrir card ao girar a câmera).
  * Exiba um fade-in limpo e rápido apenas durante a inicialização da cena, desaparecendo por completo assim que o primeiro frame renderizar.

---

### C. Fotorrealismo nos 6 Equipamentos (usar `img2threejs`)
Recrie ou refine cada equipamento com microdetalhes fiéis às fotos reais e mapas procedurais (`map`, `roughnessMap`, `bumpMap`/`normalMap`) para eliminar qualquer superfície lisa:
1. **01 — Antena Omni:** topo/braço lateral superior da torre, haste cilíndrica em fibra de vidro branca levemente desgastada, suportes galvanizados com abraçadeiras, conector coaxial e cabo RF descendo ao esteiramento.
2. **02 — Rack Interno:** estrutura com perfis perfurados, trilho DIN com disjuntores detalhados (alavancas azuis/pretas), equipamento de link de rede com patch cords e LEDs discretos, e banco de baterias estacionárias na base com barramentos e cabos vermelho/preto.
3. **03 — Rádio / ERB BT (Teltronic):** chassi metálico industrial cinza-claro com aletas de dissipação, fechos laterais, prensa-cabos e conectores inferiores (energia, RF e fibra) e marca fiel `teltronic` com ícone azul.
4. **04 — Gabinete / Abrigo Técnico:** container metálico corrugado bege-oliva com leve intemperismo (sujeira sutil na base, marcas de chuva/oxidação leve), grade metálica de segurança articulada na entrada, luminária blindada acima da porta, degrau de concreto e janela de passagem (boot) recebendo o feixe de cabos coaxiais.
5. **05 — Rádio Enlace:** antena parabólica micro-ondas com radome frontal branco, estrutura traseira com mecanismo de ajuste de azimute/elevação fixada na lateral alta da torre e guia de onda acoplado, alinhada visualmente para uma torre distante no horizonte.
6. **06 — Torre de Transmissão:** torre autoportante treliçada em aço (seções alternadas em laranja-sinalização/oxidado e branco desgastado, fiéis às fotos reais), cantoneiras, diagonais com chapas de ligação, plataformas intermediárias de descanso, escada marinheiro central com guarda-corpo, esteiramento vertical com feixe denso de cabos coaxiais pretos presos por abraçadeiras descendo em curva natural até o esteiramento horizontal que entra no abrigo, além de para-raios e balizamento no topo.

---

### D. Cenário em Campo Aberto Realista e Imersivo
* **Iluminação PBR e Atmosfera:** `ACESFilmicToneMapping`, sol direcional quente com `PCFSoftShadowMap` bem ajustado (shadow frustum focado na estação para sombras nítidas sem serrilhado), céu físico realista (`Sky` shader ou domo atmosférico integrado ao `FogExp2` do horizonte) e environment map (`PMREMGenerator`) para reflexos metálicos convincentes.
* **Terreno e Entorno:** relevo natural suave com colinas/morros distantes, base de concreto com mureta, brita cinza no perímetro, cercado de alambrado com mourões e concertina metálica, e poste de entrada de energia com cabos aéreos.
* **Vegetação Otimizada:** tufos irregulares de capim/mato alto ao redor da base e do container (como na foto real), arbustos e árvores espalhados pelo campo aberto com `InstancedMesh` e movimento sutil de vento, mantendo 60 FPS estáveis.

---

### E. Animações Cinematográficas (usar `gsap-skills`)
* Use `gsap` com easing fluido (`power3.inOut`) para voos de câmera (`camera.position` e `controls.target`), abertura/fechamento do abrigo técnico e transição do card técnico.
* Garanta limpeza de tweens ativos e ausência de memory leaks ao trocar rapidamente entre equipamentos.

---

## Fase 3 — Self-Audit Obrigatório Pós-Implementação
Antes de encerrar, valide e reporte brevemente:
1. O projeto compila/roda limpo sem erros ou warnings críticos no console.
2. Não restou **nenhum** pin, legenda fixa ou botão permanente poluindo a tela inicial.
3. Clicar em cada um dos 6 equipamentos (incluindo `02` e `03` dentro do abrigo `04`) funciona com câmera bem enquadrada, card legível sem tampar o modelo e retorno suave ao fechar.
4. O arraste do mouse/toque não abre cards acidentalmente e interrompe voos de câmera com naturalidade.
```