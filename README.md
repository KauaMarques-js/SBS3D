# SBS3D

Visualizador 3D interativo da **Estação Rádio Base (SBS / ERB)** construído com **Three.js (WebGL PBR)**, **GSAP**, **TypeScript** e **Vite**.

## Recursos Principais
- **Menu Inicial cinematográfico** com câmera aérea suave e transição de zoom GSAP (`position`, `target` e `FOV`) até a estação.
- **Interface limpa e focada em UX/IHC:** sem pins fixos ou legendas permanentes, com micro-dica efêmera adaptada a mouse/toque, onda de descoberta 3D e tooltip compacto no desktop.
- **6 equipamentos interativos clicáveis em 3D:**
  1. `01` Antena Omni
  2. `02` Rack Interno (Disjuntores, Link e Baterias)
  3. `03` Rádio / ERB BT (Teltronic)
  4. `04` Gabinete / Abrigo Técnico (com animação de cutaway GSAP)
  5. `05` Rádio Enlace (Antena Parabólica)
  6. `06` Torre de Transmissão
- **Ficha Técnica Expandida ("Saiba mais"):** vistas 3D de estúdio sob demanda (Frontal, Lateral e Perspectiva/Traseira), fotos reais de campo (SESP-MT), especificações técnicas e navegação direta entre equipamentos conectados.

## Executar Localmente

```bash
npm install
npm run dev
```

## Build de Produção

```bash
npm run build
```
