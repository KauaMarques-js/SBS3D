import * as THREE from 'three';

// Geometry and faceplates adapted from the supplied Nebula cabinet visualizer.
export function buildNebulaCabinetModel() {
  const matCabinetShell = new THREE.MeshStandardMaterial({
    color: 0xcfd4d9,
    roughness: 0.55,
    metalness: 0.22
  });

  const matCabinetInterior = new THREE.MeshStandardMaterial({
    color: 0x9aa2ab,
    roughness: 0.6,
    metalness: 0.35
  });

  const matPlinth = new THREE.MeshStandardMaterial({
    color: 0x2b313a,
    roughness: 0.65,
    metalness: 0.35
  });

  const matSteelRail = new THREE.MeshStandardMaterial({
    color: 0xb0b7c0,
    roughness: 0.32,
    metalness: 0.82
  });

  const matDarkMetal = new THREE.MeshStandardMaterial({
    color: 0x1f242c,
    roughness: 0.48,
    metalness: 0.55
  });

  const matRubber = new THREE.MeshStandardMaterial({
    color: 0x15181d,
    roughness: 0.92,
    metalness: 0.05
  });

  const matPanelGray = new THREE.MeshStandardMaterial({
    color: 0xd5d8dc,
    roughness: 0.48,
    metalness: 0.28
  });

  const matHandleGray = new THREE.MeshStandardMaterial({
    color: 0xc2c6cc,
    roughness: 0.4,
    metalness: 0.5
  });

  const matBrassScrew = new THREE.MeshStandardMaterial({
    color: 0xd4a84f,
    roughness: 0.28,
    metalness: 0.88
  });

  const matSilverScrew = new THREE.MeshStandardMaterial({
    color: 0xdbe0e6,
    roughness: 0.25,
    metalness: 0.9
  });

  const matInverterBlue = new THREE.MeshStandardMaterial({
    color: 0x16385b,
    roughness: 0.34,
    metalness: 0.72
  });

  const matInverterBezel = new THREE.MeshStandardMaterial({
    color: 0x182638,
    roughness: 0.55,
    metalness: 0.3
  });

  // Animated collections
  
  const blinkingLeds: Array<{ mesh: THREE.Mesh; speed: number; phase: number }> = [];

  // =========================================================================
  // 3. PROCEDURAL CANVAS TEXTURE GENERATORS
  // =========================================================================
  function createCanvasTexture(width: number, height: number, drawFn: (ctx: CanvasRenderingContext2D, w: number, h: number) => void) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (ctx) drawFn(ctx, width, height);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }

  // 3.1 PSI AC 3000 EM Top Strip
  const texPsiStrip = createCanvasTexture(1024, 96, (ctx, w, h) => {
    ctx.fillStyle = '#d3d5cf';
    ctx.fillRect(0, 0, w, h);

    // Left control inset
    ctx.fillStyle = '#e4e6e0';
    ctx.fillRect(10, 8, 220, h - 16);
    ctx.strokeStyle = '#9aa0a6';
    ctx.lineWidth = 2;
    ctx.strokeRect(10, 8, 220, h - 16);

    // Small circular jacks
    ctx.fillStyle = '#18181b';
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(46 + i * 32, h * 0.58, 9, 0, Math.PI * 2);
      ctx.fill();
    }
    // Tiny LEDs
    ['#22c55e', '#f59e0b', '#22c55e'].forEach((c, idx) => {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.arc(165 + idx * 16, h * 0.42, 4.5, 0, Math.PI * 2);
      ctx.fill();
    });

    // Text PSI AC 3000 EM
    ctx.fillStyle = '#1f2937';
    ctx.font = 'bold 26px Inter, sans-serif';
    ctx.fillText('PSI AC 3000 EM', 265, h * 0.62);

    // Subtle divider line
    ctx.fillStyle = '#8b929a';
    ctx.fillRect(0, h - 4, w, 4);
  });

  // 3.2 NEBULA / TETRA Brand Header Panel (1U)
  const texBrandHeader = createCanvasTexture(1024, 128, (ctx, w, h) => {
    ctx.fillStyle = '#d4d7db';
    ctx.fillRect(0, 0, w, h);

    // Subtle top/bottom bevel
    ctx.fillStyle = '#e5e7eb';
    ctx.fillRect(0, 0, w, 4);
    ctx.fillStyle = '#9ca3af';
    ctx.fillRect(0, h - 4, w, 4);

    // LEFT LOGO: Stylized blue Teltronic globe/orbit oval
    ctx.save();
    ctx.translate(95, h / 2);
    ctx.strokeStyle = '#3b82f6';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.ellipse(0, 0, 32, 20, -0.15, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#1d4ed8';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(0, 0, 20, 12, 0.25, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#2563eb';
    ctx.font = 'italic bold 13px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('TELTRONIC', 0, 5);
    ctx.restore();

    // CENTER LOGO: NEBULA with blue orbital swoosh
    ctx.save();
    ctx.translate(w / 2, h / 2);
    // Blue orbital swoosh behind text
    ctx.strokeStyle = '#2563eb';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(0, 4, 72, 22, -0.32, 0.15, Math.PI * 1.85);
    ctx.stroke();

    ctx.strokeStyle = '#60a5fa';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(4, 0, 82, 14, -0.22, 0.4, Math.PI * 1.5);
    ctx.stroke();

    ctx.fillStyle = '#0f294a';
    ctx.font = 'italic 800 38px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('NEBULA', 0, 12);
    ctx.restore();

    // RIGHT LOGO: TETRA in blue bold italic with underline swoosh
    ctx.save();
    ctx.translate(w - 125, h / 2);
    ctx.strokeStyle = '#3b82f6';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(0, 2, 54, 18, -0.1, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#1d4ed8';
    ctx.font = 'italic 800 26px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('TETRA', 0, 9);

    // Underline swoosh
    ctx.strokeStyle = '#1e40af';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(-42, 18);
    ctx.quadraticCurveTo(0, 26, 46, 14);
    ctx.stroke();
    ctx.restore();
  });

  // 3.3 Blank Panel Texture (with subtle tiny blue corner mark)
  const texBlankPanel = createCanvasTexture(1024, 160, (ctx, w, h) => {
    ctx.fillStyle = '#d3d6da';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#e5e7eb';
    ctx.fillRect(0, 0, w, 3);
    ctx.fillStyle = '#9ca3af';
    ctx.fillRect(0, h - 3, w, 3);

    // Tiny blue logo mark bottom-right
    ctx.fillStyle = '#3b82f6';
    ctx.beginPath();
    ctx.ellipse(w - 58, h - 18, 8, 4, -0.2, 0, Math.PI * 2);
    ctx.fill();
  });

  // 3.4 BSR Chassis Faceplate Texture
  function createBsrTexture(ipAddress: string) {
    return createCanvasTexture(1024, 340, (ctx, w, h) => {
      ctx.fillStyle = '#cfd3d7';
      ctx.fillRect(0, 0, w, h);

      // Module vertical seams
      const seams = [118, 535, 650, 775, 905];
      ctx.strokeStyle = '#6b7280';
      ctx.lineWidth = 3;
      seams.forEach(x => {
        ctx.beginPath();
        ctx.moveTo(x, 6);
        ctx.lineTo(x, h - 6);
        ctx.stroke();
      });

      // Top & bottom metallic rails
      ctx.fillStyle = '#b9bfc7';
      ctx.fillRect(0, 0, w, 12);
      ctx.fillRect(0, h - 14, w, 14);

      // Module 1 (Left Power Supply): labels & rocker switch frame
      ctx.fillStyle = '#1f2937';
      ctx.font = 'bold 14px Inter, sans-serif';
      ctx.fillText('PS', 22, h - 28);
      ctx.fillStyle = '#111827';
      ctx.fillRect(36, h - 98, 42, 62);
      ctx.fillStyle = '#374151';
      ctx.fillRect(42, h - 92, 30, 50);

      // Module 2 (Wide BSR / PA Module)
      ctx.fillStyle = '#111827';
      ctx.font = '800 32px Inter, sans-serif';
      ctx.fillText('BSR', 200, 68);

      // Horizontal black cooling louvers
      ctx.fillStyle = '#14171c';
      for (let i = 0; i < 10; i++) {
        ctx.fillRect(280, 95 + i * 21, 108, 12);
      }

      // Small labels on narrow modules (RTX, RX, BSCPU)
      const modLabels = [
        { x: 545, name: 'RTX' },
        { x: 660, name: 'RX' },
        { x: 785, name: 'MC' },
        { x: 915, name: 'BSCPU' }
      ];
      ctx.fillStyle = '#374151';
      ctx.font = 'bold 13px Inter, sans-serif';
      modLabels.forEach(m => {
        ctx.fillText(m.name, m.x + 8, h - 26);
        // Micro silk-screen text lines next to LEDs
        ctx.fillStyle = '#4b5563';
        for (let r = 0; r < 6; r++) {
          ctx.fillRect(m.x + 28, 86 + r * 20, 42, 3);
        }
        ctx.fillStyle = '#374151';
      });

      // White IP sticker on top-right
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(w - 118, 22, 98, 26);
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1;
      ctx.strokeRect(w - 118, 22, 98, 26);
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 12px monospace';
      ctx.fillText(ipAddress, w - 112, 39);
    });
  }

  // 3.5 Node Ethernet / Switch Chassis Texture
  const texSwitchChassis = createCanvasTexture(1024, 340, (ctx, w, h) => {
    ctx.fillStyle = '#cfd3d7';
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = '#b9bfc7';
    ctx.fillRect(0, 0, w, 12);
    ctx.fillRect(0, h - 14, w, 14);

    const bladeCount = 9;
    const bladeW = (w - 40) / bladeCount;
    const ips = [
      '172.20.0.110', '172.20.0.111', '172.20.0.112',
      '', '172.16.101.1', '172.20.0.114', '172.20.0.115',
      '', ''
    ];

    for (let i = 0; i < bladeCount; i++) {
      const bx = 20 + i * bladeW;
      ctx.strokeStyle = '#6b7280';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(bx, 12, bladeW, h - 26);

      // White IP tag at top
      if (ips[i]) {
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(bx + 8, 20, bladeW - 16, 22);
        ctx.fillStyle = '#0f172a';
        ctx.font = 'bold 10px monospace';
        ctx.fillText(ips[i], bx + 11, 35);
      }

      if (i === 3) {
        // Central louvered vent blade
        ctx.fillStyle = '#14171c';
        for (let v = 0; v < 12; v++) {
          ctx.fillRect(bx + 14, 58 + v * 19, bladeW - 28, 10);
        }
      } else if (i === 4) {
        // Controller blade with blue DB9/VGA port & USB ports
        ctx.fillStyle = '#1d4ed8';
        ctx.fillRect(bx + 26, 130, 32, 66);
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(bx + 32, 138, 20, 50);
        // USB ports
        ctx.fillStyle = '#1f2937';
        ctx.fillRect(bx + 28, 224, 24, 14);
        ctx.fillRect(bx + 28, 246, 24, 14);
      } else {
        // Ethernet blade with RJ45 port at bottom
        ctx.fillStyle = '#111827';
        ctx.fillRect(bx + bladeW * 0.25, h - 102, bladeW * 0.5, 52);
        ctx.strokeStyle = '#64748b';
        ctx.lineWidth = 2;
        ctx.strokeRect(bx + bladeW * 0.25, h - 102, bladeW * 0.5, 52);

        // Tiny vertical label
        ctx.save();
        ctx.translate(bx + 18, h - 30);
        ctx.rotate(-Math.PI / 2);
        ctx.fillStyle = '#374151';
        ctx.font = 'bold 10px Inter, sans-serif';
        ctx.fillText('NODE ETHERNET', 0, 0);
        ctx.restore();
      }
    }
  });

  // 3.6 Inverter Top Texture (COT branding + aluminum ribs)
  const texInverterTop = createCanvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#16385b';
    ctx.fillRect(0, 0, w, h);

    // Subtle metallic extrusion stripes
    for (let x = 0; x < w; x += 18) {
      ctx.fillStyle = x % 36 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.14)';
      ctx.fillRect(x, 0, 9, h);
    }

    // Silver center band
    ctx.fillStyle = 'rgba(226, 232, 240, 0.14)';
    ctx.fillRect(w * 0.28, 0, w * 0.44, h);

    // COT Silver Branding
    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.rotate(Math.PI / 2);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '800 54px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('COT', 0, 10);
    ctx.font = '600 18px Inter, sans-serif';
    ctx.fillStyle = '#94a3b8';
    ctx.fillText('DC / AC POWER INVERTER', 0, 38);
    ctx.restore();
  });

  // 3.7 Rear Air Conditioner Front Face Texture (Digital Display + Badge)
  const texAcFront = createCanvasTexture(512, 1024, (ctx, w, h) => {
    ctx.fillStyle = '#cfd4d9';
    ctx.fillRect(0, 0, w, h);

    // Outer panel seam
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 4;
    ctx.strokeRect(14, 14, w - 28, h - 28);

    // Top Badge: CLIMA TETRA / AC-UNIT
    ctx.fillStyle = '#0f294a';
    ctx.fillRect(42, 42, w - 84, 62);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(42, 98, w - 84, 6);

    ctx.fillStyle = '#f8fafc';
    ctx.font = '800 24px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('CLIMA TETRA • AC-UNIT', w / 2, 80);

    // Digital Temperature Controller Bezel (Center)
    const cx = w / 2 - 115;
    const cy = 445;
    ctx.fillStyle = '#111827';
    ctx.fillRect(cx, cy, 230, 96);
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 4;
    ctx.strokeRect(cx, cy, 230, 96);

    // Digital readout "22.5°C"
    ctx.fillStyle = '#22c55e';
    ctx.font = 'bold 48px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('22.5°C', w / 2 - 12, cy + 62);

    // Status LED on controller
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(cx + 202, cy + 28, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#22c55e';
    ctx.beginPath();
    ctx.arc(cx + 202, cy + 56, 7, 0, Math.PI * 2);
    ctx.fill();

    // Technical spec sticker at bottom
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(48, h - 84, 175, 44);
    ctx.fillStyle = '#334155';
    ctx.font = 'bold 12px monospace';
    ctx.textAlign = 'left';
    ctx.fillText('COOLING: 1500W', 58, h - 64);
    ctx.fillText('230V AC • IP55', 58, h - 48);
  });

  // =========================================================================
  // 4. HELPER BUILDERS (FANS, SCREWS, HANDLES, LEDS)
  // =========================================================================
  function createAxialFan(radius: number, depth = 0.025) {
    const fanGroup = new THREE.Group();

    // Outer dark cylindrical shroud
    const shroudGeo = new THREE.CylinderGeometry(radius, radius, depth, 24, 1, true);
    const shroud = new THREE.Mesh(shroudGeo, matDarkMetal);
    shroud.rotation.x = Math.PI / 2;
    fanGroup.add(shroud);

    // Dark backing
    const backGeo = new THREE.CircleGeometry(radius * 0.98, 24);
    const back = new THREE.Mesh(backGeo, matRubber);
    back.position.z = -depth * 0.4;
    fanGroup.add(back);

    // Spinning Rotor (Hub + 7 Blades)
    const rotor = new THREE.Group();
    const hubGeo = new THREE.CylinderGeometry(radius * 0.34, radius * 0.34, depth * 0.6, 16);
    const hub = new THREE.Mesh(hubGeo, matDarkMetal);
    hub.rotation.x = Math.PI / 2;
    rotor.add(hub);

    const bladeGeo = new THREE.BoxGeometry(radius * 0.62, radius * 0.22, 0.004);
    for (let i = 0; i < 7; i++) {
      const angle = (i / 7) * Math.PI * 2;
      const blade = new THREE.Mesh(bladeGeo, matDarkMetal);
      blade.position.set(Math.cos(angle) * radius * 0.55, Math.sin(angle) * radius * 0.55, 0);
      blade.rotation.z = angle;
      blade.rotation.x = 0.45;
      rotor.add(blade);
    }
    rotor.position.z = 0.002;
    fanGroup.add(rotor);


    // Protective front ring
    const ringGeo = new THREE.TorusGeometry(radius * 0.92, radius * 0.06, 8, 24);
    const ring = new THREE.Mesh(ringGeo, matDarkMetal);
    ring.position.z = depth * 0.48;
    fanGroup.add(ring);

    return fanGroup;
  }

  function addRackScrews(parent: THREE.Group, width: number, height: number, zOffset: number, countPerSide = 2) {
    const screwGeo = new THREE.CylinderGeometry(0.005, 0.005, 0.006, 6);
    const xPos = width / 2 - 0.012;
    for (let side of [-1, 1]) {
      for (let i = 0; i < countPerSide; i++) {
        const t = countPerSide === 1 ? 0 : (i / (countPerSide - 1) - 0.5);
        const yPos = t * (height - 0.02);
        const screw = new THREE.Mesh(screwGeo, matSilverScrew);
        screw.rotation.x = Math.PI / 2;
        screw.position.set(side * xPos, yPos, zOffset);
        parent.add(screw);
      }
    }
  }

  function addUHandles(parent: THREE.Group, width: number, height: number, zOffset: number) {
    const handleDepth = 0.028;
    const barThick = 0.009;
    const hLen = height * 0.78;
    for (let side of [-1, 1]) {
      const hx = side * (width / 2 - 0.016);
      const hGroup = new THREE.Group();
      const vertical = new THREE.Mesh(
        new THREE.BoxGeometry(barThick, hLen, barThick),
        matHandleGray
      );
      vertical.position.z = handleDepth;
      hGroup.add(vertical);

      const topLeg = new THREE.Mesh(
        new THREE.BoxGeometry(barThick, barThick, handleDepth),
        matHandleGray
      );
      topLeg.position.set(0, hLen / 2 - barThick / 2, handleDepth / 2);
      hGroup.add(topLeg);

      const botLeg = new THREE.Mesh(
        new THREE.BoxGeometry(barThick, barThick, handleDepth),
        matHandleGray
      );
      botLeg.position.set(0, -hLen / 2 + barThick / 2, handleDepth / 2);
      hGroup.add(botLeg);

      hGroup.position.set(hx, 0, zOffset);
      parent.add(hGroup);
    }
  }

  function addLed(parent: THREE.Group, x: number, y: number, z: number, colorHex: number, blink = false) {
    const mat = new THREE.MeshStandardMaterial({
      color: colorHex,
      emissive: colorHex,
      emissiveIntensity: 1.6,
      roughness: 0.2
    });
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.0032, 8, 8), mat);
    led.position.set(x, y, z);
    parent.add(led);
    if (blink) {
      blinkingLeds.push({
        mesh: led,
        phase: Math.random() * Math.PI * 2,
        speed: 2.0 + Math.random() * 4.5
      });
    }
  }

  // =========================================================================
  // 5. CABINET SHELL, PLINTH & 19-INCH RAILS
  // =========================================================================
  const cabinet = new THREE.Group();
  

  const W = 0.85;
  const H = 2.05;
  const D = 0.90;
  const PLINTH_H = 0.12;
  const WALL_T = 0.035;

  // 5.1 Dark Gray Plinth
  const plinth = new THREE.Mesh(
    new THREE.BoxGeometry(W + 0.02, PLINTH_H, D + 0.02),
    matPlinth
  );
  plinth.position.y = PLINTH_H / 2;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  cabinet.add(plinth);

  const bodyBaseY = PLINTH_H;

  // 5.2 Cabinet Walls (Left, Right, Top Roof, Bottom Floor)
  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(WALL_T, H, D), matCabinetShell);
  leftWall.position.set(-W / 2 + WALL_T / 2, bodyBaseY + H / 2, 0);
  leftWall.castShadow = true;
  leftWall.receiveShadow = true;
  cabinet.add(leftWall);

  const rightWall = new THREE.Mesh(new THREE.BoxGeometry(WALL_T, H, D), matCabinetShell);
  rightWall.position.set(W / 2 - WALL_T / 2, bodyBaseY + H / 2, 0);
  rightWall.castShadow = true;
  rightWall.receiveShadow = true;
  cabinet.add(rightWall);

  // Roof with slight outdoor rain overhang
  const roof = new THREE.Mesh(new THREE.BoxGeometry(W + 0.03, 0.045, D + 0.04), matCabinetShell);
  roof.position.set(0, bodyBaseY + H + 0.02, 0);
  roof.castShadow = true;
  roof.receiveShadow = true;
  cabinet.add(roof);

  const bottomFloor = new THREE.Mesh(new THREE.BoxGeometry(W - WALL_T * 2, 0.03, D), matCabinetInterior);
  bottomFloor.position.set(0, bodyBaseY + 0.015, 0);
  bottomFloor.receiveShadow = true;
  cabinet.add(bottomFloor);

  // Front & Rear Structural Top/Bottom Frame Headers
  const frontTopFrame = new THREE.Mesh(new THREE.BoxGeometry(W, 0.045, 0.04), matCabinetShell);
  frontTopFrame.position.set(0, bodyBaseY + H - 0.0225, D / 2 - 0.02);
  cabinet.add(frontTopFrame);

  const rearTopFrame = new THREE.Mesh(new THREE.BoxGeometry(W, 0.045, 0.04), matCabinetShell);
  rearTopFrame.position.set(0, bodyBaseY + H - 0.0225, -D / 2 + 0.02);
  cabinet.add(rearTopFrame);

  // 5.3 Internal 19-Inch Slotted Vertical Mounting Rails
  const RACK_W = 0.483; // 19 inches
  const RACK_Z = 0.35;  // Front face of rack equipment
  const railH = H - 0.08;

  for (let side of [-1, 1]) {
    const railGroup = new THREE.Group();
    const railBar = new THREE.Mesh(
      new THREE.BoxGeometry(0.036, railH, 0.016),
      matSteelRail
    );
    railGroup.add(railBar);

    // Side flange with oval cable slots
    const sideFlange = new THREE.Mesh(
      new THREE.BoxGeometry(0.012, railH, 0.065),
      matSteelRail
    );
    sideFlange.position.set(side * 0.022, 0, -0.026);
    railGroup.add(sideFlange);

    // Dark oval cable cutouts along side flange
    for (let s = 0; s < 12; s++) {
      const slot = new THREE.Mesh(
        new THREE.BoxGeometry(0.014, 0.045, 0.022),
        matDarkMetal
      );
      slot.position.set(side * 0.022, -railH / 2 + 0.12 + s * 0.155, -0.028);
      railGroup.add(slot);
    }

    railGroup.position.set(side * (RACK_W / 2 + 0.008), bodyBaseY + H / 2, RACK_Z - 0.008);
    cabinet.add(railGroup);

    // Rear mounting rails
    const rearRail = new THREE.Mesh(
      new THREE.BoxGeometry(0.03, railH, 0.014),
      matSteelRail
    );
    rearRail.position.set(side * (RACK_W / 2 + 0.008), bodyBaseY + H / 2, -0.32);
    cabinet.add(rearRail);
  }

  // =========================================================================
  // 6. RACK INTERIOR MODULES (TOP TO BOTTOM)
  // =========================================================================
  const rackGroup = new THREE.Group();
  const erbGroup = new THREE.Group();

  let cursorY = bodyBaseY + H - 0.055; // Start near top

  function placeUnit(height: number, builderFn: (unit: THREE.Group, height: number) => void, target = rackGroup) {
    const centerY = cursorY - height / 2;
    const unit = new THREE.Group();
    unit.position.set(0, centerY, RACK_Z);
    builderFn(unit, height);
    target.add(unit);
    cursorY -= (height + 0.003); // 3mm gap between units
    return unit;
  }

  // 6.1 PSI AC 3000 EM Top Strip
  placeUnit(0.038, (u, h) => {
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(RACK_W, h, 0.34),
      [matCabinetInterior, matCabinetInterior, matCabinetInterior, matCabinetInterior,
       new THREE.MeshStandardMaterial({ map: texPsiStrip, roughness: 0.45, metalness: 0.2 }),
       matDarkMetal]
    );
    box.position.z = -0.17;
    u.add(box);
  });

  // 6.2 Fan Tray (1.5U) with left power panel and three dual-fan modules
  placeUnit(0.068, (u, h) => {
    const chassis = new THREE.Mesh(
      new THREE.BoxGeometry(RACK_W, h, 0.36),
      matDarkMetal
    );
    chassis.position.z = -0.18;
    u.add(chassis);

    // Left control/power module
    const leftPanel = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, h - 0.004, 0.012),
      matPanelGray
    );
    leftPanel.position.set(-RACK_W / 2 + 0.058, 0, 0.002);
    u.add(leftPanel);

    const moduleWidth = (RACK_W - 0.116) / 3;
    for (let i = 0; i < 3; i++) {
      const x = -RACK_W / 2 + 0.116 + (i + 0.5) * moduleWidth;
      const plate = new THREE.Mesh(
        new THREE.BoxGeometry(moduleWidth - 0.004, h - 0.006, 0.006),
        matSteelRail
      );
      plate.position.set(x, 0, 0.001);
      u.add(plate);

      for (const offset of [-0.026, 0.026]) {
        const fan = createAxialFan(0.021, 0.018);
        fan.position.set(x + offset, 0, 0.005);
        u.add(fan);
      }
    }
    addRackScrews(u, RACK_W, h, 0.007, 1);
  });

  // 6.3 Brand Header Panel (1U — Teltronic / NEBULA / TETRA)
  placeUnit(0.054, (u, h) => {
    const panel = new THREE.Mesh(
      new THREE.BoxGeometry(RACK_W, h, 0.012),
      [matPanelGray, matPanelGray, matPanelGray, matPanelGray,
       new THREE.MeshStandardMaterial({ map: texBrandHeader, roughness: 0.42, metalness: 0.2 }),
       matCabinetInterior]
    );
    panel.position.z = -0.006;
    u.add(panel);
    addRackScrews(u, RACK_W, h, 0.004, 2);
  });

  // 6.4 Upper Blank Panels (1U, 2U, 2U)
  [0.045, 0.092, 0.092].forEach(bh => {
    placeUnit(bh, (u, h) => {
      const panel = new THREE.Mesh(
        new THREE.BoxGeometry(RACK_W, h, 0.012),
        [matPanelGray, matPanelGray, matPanelGray, matPanelGray,
         new THREE.MeshStandardMaterial({ map: texBlankPanel, roughness: 0.48, metalness: 0.25 }),
         matCabinetInterior]
      );
      panel.position.z = -0.006;
      u.add(panel);
      addRackScrews(u, RACK_W, h, 0.004, 2);
    });
  });

  // 6.5 BSR Chassis #1 & #2 (Stacked 3U Subracks)
  ['172.16.101.2', '172.16.120.2'].forEach((ip, idx) => {
    placeUnit(0.155, (u, h) => {
      const texBsr = createBsrTexture(ip);
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(RACK_W, h, 0.44),
        [matCabinetInterior, matCabinetInterior, matCabinetInterior, matCabinetInterior,
         new THREE.MeshStandardMaterial({ map: texBsr, roughness: 0.45, metalness: 0.25 }),
         matDarkMetal]
      );
      body.position.z = -0.22;
      body.castShadow = true;
      u.add(body);

      // U-shaped pull handles on both sides
      addUHandles(u, RACK_W, h, 0.002);

      // Tiny brass/gold captive screws along top and bottom
      const brassGeo = new THREE.CylinderGeometry(0.0032, 0.0032, 0.006, 8);
      for (let s = 0; s < 7; s++) {
        const sx = -RACK_W * 0.42 + s * (RACK_W * 0.84 / 6);
        for (let sy of [h / 2 - 0.006, -h / 2 + 0.006]) {
          const screw = new THREE.Mesh(brassGeo, matBrassScrew);
          screw.rotation.x = Math.PI / 2;
          screw.position.set(sx, sy, 0.004);
          u.add(screw);
        }
      }

      // Glowing green & amber LEDs
      addLed(u, -0.195, 0.032, 0.004, 0x22c55e, false);
      addLed(u, -0.195, 0.018, 0.004, 0xf59e0b, idx === 0);
      addLed(u, -0.025, 0.035, 0.004, 0x22c55e, false);

      // RF / Control module vertical LED rows
      const ledCols = [0.032, 0.088, 0.145, 0.196];
      ledCols.forEach((lx, ci) => {
        for (let r = 0; r < 4; r++) {
          const isAmber = (ci === 3 && r === 2) || (ci === 0 && r === 3);
          addLed(u, lx, 0.035 - r * 0.014, 0.004, isAmber ? 0xf59e0b : 0x22c55e, r === 1 || ci === 3);
        }
      });
    }, erbGroup);
  });

  // 6.6 Node Ethernet / Switch Chassis (3U)
  placeUnit(0.155, (u, h) => {
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(RACK_W, h, 0.42),
      [matCabinetInterior, matCabinetInterior, matCabinetInterior, matCabinetInterior,
       new THREE.MeshStandardMaterial({ map: texSwitchChassis, roughness: 0.45, metalness: 0.28 }),
       matDarkMetal]
    );
    body.position.z = -0.21;
    body.castShadow = true;
    u.add(body);

    addUHandles(u, RACK_W, h, 0.002);

    // Blinking Ethernet activity LEDs across blades
    for (let b = 0; b < 9; b++) {
      if (b === 3) continue; // Vent blade
      const bx = -RACK_W * 0.41 + b * (RACK_W * 0.82 / 8);
      for (let r = 0; r < 4; r++) {
        const col = r % 2 === 0 ? 0x22c55e : 0xfacc15;
        addLed(u, bx, 0.025 - r * 0.012, 0.004, col, true);
      }
    }
  });

  // 6.7 Open Power Shelf (Inverter Bay)
  placeUnit(0.32, (u, h) => {
    // Recessed metal shelf at bottom of bay
    const shelfPlate = new THREE.Mesh(
      new THREE.BoxGeometry(RACK_W - 0.01, 0.012, 0.56),
      matSteelRail
    );
    shelfPlate.position.set(0, -h / 2 + 0.006, -0.28);
    shelfPlate.receiveShadow = true;
    u.add(shelfPlate);

    // Side lips of the shelf
    for (let side of [-1, 1]) {
      const lip = new THREE.Mesh(
        new THREE.BoxGeometry(0.014, 0.065, 0.56),
        matSteelRail
      );
      lip.position.set(side * (RACK_W / 2 - 0.007), -h / 2 + 0.032, -0.28);
      u.add(lip);
    }
    addRackScrews(u, RACK_W, 0.06, 0.004, 2);

    // LEFT SIDE: 3-Pole DIN Circuit Breaker Block
    const breakerGroup = new THREE.Group();
    const breakerBody = new THREE.Mesh(
      new THREE.BoxGeometry(0.085, 0.075, 0.09),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.5, metalness: 0.1 })
    );
    breakerGroup.add(breakerBody);

    // 3 toggle switches
    for (let p = -1; p <= 1; p++) {
      const toggle = new THREE.Mesh(
        new THREE.BoxGeometry(0.016, 0.018, 0.024),
        matDarkMetal
      );
      toggle.position.set(p * 0.024, 0.015, 0.048);
      breakerGroup.add(toggle);
    }
    breakerGroup.position.set(-0.155, -h / 2 + 0.05, -0.14);
    u.add(breakerGroup);

    // Thick Red & Black DC Power Cables curving from breaker into rear of rack
    const redMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.55 });
    const blkMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.65 });

    const redCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.14, -h / 2 + 0.05, -0.10),
      new THREE.Vector3(-0.18, -h / 2 + 0.02, -0.04),
      new THREE.Vector3(-0.21, -h / 2 + 0.12, -0.22),
      new THREE.Vector3(-0.20, h / 2 + 0.02, -0.35)
    ]);
    const redCable = new THREE.Mesh(new THREE.TubeGeometry(redCurve, 24, 0.0085, 10, false), redMat);
    u.add(redCable);

    const blkCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.17, -h / 2 + 0.05, -0.10),
      new THREE.Vector3(-0.20, -h / 2 + 0.03, -0.06),
      new THREE.Vector3(-0.22, -h / 2 + 0.14, -0.24),
      new THREE.Vector3(-0.22, h / 2 + 0.02, -0.37)
    ]);
    const blkCable = new THREE.Mesh(new THREE.TubeGeometry(blkCurve, 24, 0.0085, 10, false), blkMat);
    u.add(blkCable);

    // CENTER-RIGHT: Large Dark Metallic Blue Extruded-Aluminum Power Inverter (COT)
    const invW = 0.255;
    const invH = 0.115;
    const invD = 0.44;
    const invGroup = new THREE.Group();

    const invBody = new THREE.Mesh(
      new THREE.BoxGeometry(invW, invH, invD),
      [matInverterBlue, matInverterBlue,
       new THREE.MeshStandardMaterial({ map: texInverterTop, roughness: 0.35, metalness: 0.65 }),
       matInverterBlue, matInverterBezel, matInverterBezel]
    );
    invBody.castShadow = true;
    invGroup.add(invBody);

    // Two large circular black cooling fans recessed into front face
    for (let fx of [-0.062, 0.062]) {
      const invFan = createAxialFan(0.042, 0.02);
      invFan.position.set(fx, -0.004, invD / 2 + 0.002);
      invGroup.add(invFan);
    }

    invGroup.position.set(0.065, -h / 2 + invH / 2 + 0.012, -0.25);
    u.add(invGroup);
  });

  // 6.8 Lower Blank Panels (2U, 1U, 1U, 2U, 1.5U)
  [0.092, 0.048, 0.048, 0.092, 0.072].forEach((bh, idx) => {
    placeUnit(bh, (u, h) => {
      const panel = new THREE.Mesh(
        new THREE.BoxGeometry(RACK_W, h, 0.012),
        [matPanelGray, matPanelGray, matPanelGray, matPanelGray,
         new THREE.MeshStandardMaterial({ map: texBlankPanel, roughness: 0.48, metalness: 0.25 }),
         matCabinetInterior]
      );
      panel.position.z = -0.006;
      u.add(panel);
      addRackScrews(u, RACK_W, h, 0.004, 2);

      // Small white tag on bottom-left of first lower blank panel
      if (idx === 0) {
        const tag = new THREE.Mesh(
          new THREE.PlaneGeometry(0.045, 0.014),
          new THREE.MeshBasicMaterial({ color: 0xf8fafc })
        );
        tag.position.set(-RACK_W / 2 + 0.048, -h / 2 + 0.016, 0.002);
        u.add(tag);
      }
    });
  });

  // =========================================================================
  // 7. REAR INTERIOR (BACKPLANES, BUSBARS & VERTICAL CABLE BUNDLE)
  // =========================================================================
  const rearInterior = new THREE.Group();
  cabinet.add(rearInterior);

  // Vertical Copper/Steel Power Busbar on rear-left
  const busbar = new THREE.Mesh(
    new THREE.BoxGeometry(0.022, 1.65, 0.008),
    new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.35, metalness: 0.85 })
  );
  busbar.position.set(-0.29, bodyBaseY + 1.02, -0.26);
  rearInterior.add(busbar);

  // Vertical Cable Management Bundle (Red, Black, Blue, Gray)
  const bundleColors = [0xdc2626, 0x111827, 0x2563eb, 0x64748b, 0x1d4ed8];
  bundleColors.forEach((col, i) => {
    const cCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.28 + (i % 2) * 0.015, bodyBaseY + 0.12, -0.24 - i * 0.012),
      new THREE.Vector3(0.29 + (i % 3) * 0.01, bodyBaseY + 0.85, -0.25 - i * 0.01),
      new THREE.Vector3(0.27, bodyBaseY + 1.55, -0.23 - i * 0.012),
      new THREE.Vector3(0.18, bodyBaseY + 1.88, -0.20)
    ]);
    const cable = new THREE.Mesh(
      new THREE.TubeGeometry(cCurve, 28, 0.007, 8, false),
      new THREE.MeshStandardMaterial({ color: col, roughness: 0.6 })
    );
    rearInterior.add(cable);
  });

  // =========================================================================
  // 8. FRONT DOOR (HINGED LEFT, DEFAULT OPEN 105°)
  // =========================================================================
  const frontDoorPivot = new THREE.Group();
  frontDoorPivot.position.set(-W / 2, bodyBaseY + H / 2, D / 2);
  cabinet.add(frontDoorPivot);

  const doorThick = 0.032;
  const frontDoorLeaf = new THREE.Mesh(
    new THREE.BoxGeometry(W, H, doorThick),
    matCabinetShell
  );
  frontDoorLeaf.position.set(W / 2, 0, doorThick / 2);
  frontDoorLeaf.castShadow = true;
  frontDoorLeaf.receiveShadow = true;
  frontDoorPivot.add(frontDoorLeaf);

  // Rubber weather gasket on inner perimeter of front door
  const gasketTop = new THREE.Mesh(new THREE.BoxGeometry(W - 0.04, 0.016, 0.012), matRubber);
  gasketTop.position.set(W / 2, H / 2 - 0.02, -0.004);
  frontDoorPivot.add(gasketTop);

  const gasketBot = gasketTop.clone();
  gasketBot.position.y = -H / 2 + 0.02;
  frontDoorPivot.add(gasketBot);

  const gasketLeft = new THREE.Mesh(new THREE.BoxGeometry(0.016, H - 0.04, 0.012), matRubber);
  gasketLeft.position.set(0.02, 0, -0.004);
  frontDoorPivot.add(gasketLeft);

  const gasketRight = gasketLeft.clone();
  gasketRight.position.x = W - 0.02;
  frontDoorPivot.add(gasketRight);

  // 3 Metal Hinges along left edge
  [-0.72, 0, 0.72].forEach(hy => {
    const hinge = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.065, 0.028), matSteelRail);
    hinge.position.set(0.006, hy, 0.004);
    frontDoorPivot.add(hinge);
  });

  // Green/Yellow Ground Wire near middle hinge
  const gndCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.01, 0.14, -0.02),
    new THREE.Vector3(0.045, 0.11, -0.04),
    new THREE.Vector3(0.08, 0.08, -0.005)
  ]);
  const gndWire = new THREE.Mesh(
    new THREE.TubeGeometry(gndCurve, 12, 0.0045, 8, false),
    new THREE.MeshStandardMaterial({ color: 0x84cc16, roughness: 0.5 })
  );
  frontDoorPivot.add(gndWire);

  // Right-side Swing Handle & Lock
  const frontHandle = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.16, 0.028), matDarkMetal);
  frontHandle.position.set(W - 0.06, -0.05, doorThick + 0.014);
  frontDoorPivot.add(frontHandle);

  // =========================================================================
  // 9. REAR DOOR WITH MOUNTED INDUSTRIAL AIR CONDITIONER (HVAC)
  // =========================================================================
  const rearDoorPivot = new THREE.Group();
  rearDoorPivot.position.set(W / 2, bodyBaseY + H / 2, -D / 2);
  cabinet.add(rearDoorPivot);

  const rearDoorLeaf = new THREE.Mesh(
    new THREE.BoxGeometry(W, H, doorThick),
    matCabinetShell
  );
  rearDoorLeaf.position.set(-W / 2, 0, -doorThick / 2);
  rearDoorLeaf.castShadow = true;
  rearDoorLeaf.receiveShadow = true;
  rearDoorPivot.add(rearDoorLeaf);

  // Rear Door Handle
  const rearHandle = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.16, 0.028), matDarkMetal);
  rearHandle.position.set(-W + 0.06, -0.05, -doorThick - 0.014);
  rearDoorPivot.add(rearHandle);

  // Rear Door Hinges
  [-0.72, 0, 0.72].forEach(hy => {
    const hinge = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.065, 0.028), matSteelRail);
    hinge.position.set(-0.006, hy, -0.004);
    rearDoorPivot.add(hinge);
  });

  // INDUSTRIAL CABINET AIR CONDITIONER (HVAC) mounted on exterior of rear door
  const acW = 0.46;
  const acH = 1.06;
  const acD = 0.24;
  const acGroup = new THREE.Group();
  acGroup.position.set(-W / 2, 0.08, -doorThick - acD / 2);
  rearDoorPivot.add(acGroup);

  // Main AC Housing (back face -Z uses texAcFront)
  const acHousing = new THREE.Mesh(
    new THREE.BoxGeometry(acW, acH, acD),
    [matCabinetShell, matCabinetShell, matCabinetShell, matCabinetShell,
     matCabinetShell,
     new THREE.MeshStandardMaterial({ map: texAcFront, roughness: 0.45, metalness: 0.22 })]
  );
  acHousing.castShadow = true;
  acHousing.receiveShadow = true;
  acGroup.add(acHousing);

  // Upper & Lower Louvered Intake/Exhaust Vents on AC exterior (-Z)
  function addAcLouvers(centerY: number, ventH: number) {
    const recess = new THREE.Mesh(
      new THREE.BoxGeometry(acW - 0.08, ventH, 0.015),
      matDarkMetal
    );
    recess.position.set(0, centerY, -acD / 2 - 0.002);
    acGroup.add(recess);

    const slatCount = 8;
    for (let i = 0; i < slatCount; i++) {
      const sy = centerY - ventH / 2 + 0.02 + (i / (slatCount - 1)) * (ventH - 0.04);
      const slat = new THREE.Mesh(
        new THREE.BoxGeometry(acW - 0.09, 0.012, 0.022),
        matCabinetShell
      );
      slat.position.set(0, sy, -acD / 2 - 0.006);
      slat.rotation.x = 0.35;
      acGroup.add(slat);
    }
  }
  addAcLouvers(0.24, 0.25);  // Upper exhaust vent
  addAcLouvers(-0.24, 0.26); // Lower intake vent

  // Internal circulation vents on inside of rear door (+Z side of rear door)
  for (let vy of [0.32, -0.18]) {
    const innerVent = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.16, 0.015),
      matDarkMetal
    );
    innerVent.position.set(-W / 2, vy, 0.006);
    rearDoorPivot.add(innerVent);
  }


  return { cabinet, rackGroup, erbGroup, frontDoorPivot, rearDoorPivot, blinkingLeds };
}

