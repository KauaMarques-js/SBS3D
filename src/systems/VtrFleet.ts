import * as THREE from 'three';
import { PBRLibrary } from '../materials/pbrLibrary';
import { RadioMode, SecurityForce } from '../presets/siteConfig';

type VtrRole = 'TMO' | 'DMO_PAIR' | 'REPEATER_HUB' | 'REPEATER_END' | 'GATEWAY_HUB' | 'GATEWAY_END';

export interface VtrSpec {
  readonly id: string;
  readonly force: SecurityForce;
  readonly radioMode: RadioMode;
  readonly role: VtrRole;
  readonly pairGroupId: string;
}

export interface VtrAgent extends VtrSpec {
  readonly position: THREE.Vector3;
  readonly roofHeight: number;
  readonly meshRoot: THREE.Object3D;
}

export function createVtrFleet(
  pbr: PBRLibrary,
  specs: readonly VtrSpec[],
  worldOffset: readonly [number, number, number] = [0, 0, 0]
) {
  const group = new THREE.Group();
  const disposables: Array<{ dispose(): void }> = [];
  const trackGeo = <T extends THREE.BufferGeometry>(item: T): T => {
    disposables.push(item);
    return item;
  };
  const trackMat = <T extends THREE.Material>(item: T): T => {
    disposables.push(item);
    return item;
  };
  const carCabinMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0x1e2630, roughness: 0.24, metalness: 0.25, envMapIntensity: 0.65,
  }));

  const vtrBodyGeo = trackGeo(new THREE.BoxGeometry(1.9, 0.64, 4.72));
  const vtrCabinGeo = trackGeo(new THREE.BoxGeometry(1.76, 0.62, 2.02));
  const vtrBedGeo = trackGeo(new THREE.BoxGeometry(1.68, 0.08, 1.5));
  const vtrWheelGeo = trackGeo(new THREE.CylinderGeometry(0.35, 0.35, 0.24, 8));
  vtrWheelGeo.rotateZ(Math.PI / 2);
  const vtrBarGeo = trackGeo(new THREE.BoxGeometry(0.5, 0.12, 0.24));
  const vtrShadowGeo = trackGeo(new THREE.PlaneGeometry(2.75, 5.4));
  vtrShadowGeo.rotateX(-Math.PI / 2);

  const tireMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1d2126, roughness: 0.9, metalness: 0.04 })
  );

  const buildMaterials = (force: SecurityForce) => {
    // Skin da VTR vinculada automaticamente à força ativa (SISPEN / CBMT / PM_CR)
    const vtrSkin =
      force === 'SISPEN'
        ? {
          side: pbr.sispenVtrSide,
          front: pbr.sispenVtrFront,
          rear: pbr.sispenVtrRear,
          roofHex: 0x24282e,
          rightBarColor: 0x2563eb,
          rightBarEmissive: 0x2578ff,
        }
        : force === 'CBMT'
          ? {
            side: pbr.cbmtVtrSide,
            front: pbr.cbmtVtrFront,
            rear: pbr.cbmtVtrRear,
            roofHex: 0xb91c1c,
            rightBarColor: 0xf59e0b,
            rightBarEmissive: 0xfbbf24,
          }
          : {
            side: pbr.crPoliceSide,
            front: pbr.crPoliceFront,
            rear: pbr.crPoliceRear,
            roofHex: 0xebedf0,
            rightBarColor: 0x2563eb,
            rightBarEmissive: 0x2578ff,
          };

    const roofMat = trackMat(
      new THREE.MeshStandardMaterial({ color: vtrSkin.roofHex, roughness: 0.48, metalness: 0.22 })
    );
    const vtrBodyMats: THREE.Material[] = [
      vtrSkin.side,
      vtrSkin.side,
      roofMat,
      pbr.darkSteel,
      vtrSkin.front,
      vtrSkin.rear,
    ];
    const vtrCabinMats: THREE.Material[] = [
      vtrSkin.side,
      vtrSkin.side,
      roofMat,
      pbr.darkSteel,
      carCabinMat,
      carCabinMat,
    ];

    return { vtrSkin, vtrBodyMats, vtrCabinMats };
  };
  const materialsByForce = {
    SISPEN: buildMaterials('SISPEN'),
    CBMT: buildMaterials('CBMT'),
    PM_CR: buildMaterials('PM_CR'),
  };

  const vehicles = specs.map((spec, idx) => {
    const { vtrSkin, vtrBodyMats, vtrCabinMats } = materialsByForce[spec.force];
    const g = new THREE.Group();
    g.name = `PatrolVTR_${spec.id}`;
    g.userData.vtrId = spec.id;

    const body = new THREE.Mesh(vtrBodyGeo, vtrBodyMats);
    body.position.set(0, 0.64, 0);
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    const cabin = new THREE.Mesh(vtrCabinGeo, vtrCabinMats);
    cabin.position.set(0, 1.25, 0.16);
    cabin.castShadow = true;
    g.add(cabin);

    const bed = new THREE.Mesh(vtrBedGeo, pbr.darkSteel);
    bed.position.set(0, 0.96, -1.55);
    g.add(bed);

    const redMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xff3b30,
        emissive: 0xff2b20,
        emissiveIntensity: 1.4,
        roughness: 0.2,
      })
    );
    const blueMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: vtrSkin.rightBarColor,
        emissive: vtrSkin.rightBarEmissive,
        emissiveIntensity: 1.4,
        roughness: 0.2,
      })
    );

    const barL = new THREE.Mesh(vtrBarGeo, redMat);
    barL.position.set(-0.26, 1.63, 0.36);
    g.add(barL);

    const barR = new THREE.Mesh(vtrBarGeo, blueMat);
    barR.position.set(0.26, 1.63, 0.36);
    g.add(barR);

    [
      [-0.92, 1.42],
      [0.92, 1.42],
      [-0.92, -1.42],
      [0.92, -1.42],
    ].forEach(([wx, wz]) => {
      const w = new THREE.Mesh(vtrWheelGeo, tireMat);
      w.position.set(wx, 0.35, wz);
      g.add(w);
    });

    const shadow = new THREE.Mesh(vtrShadowGeo, pbr.contactAORect);
    shadow.position.set(0, 0.04, 0);
    shadow.renderOrder = 3;
    shadow.userData.ignoreRaycast = true;
    g.add(shadow);

    g.traverse((object) => { object.userData.vtrId = spec.id; });
    group.add(g);

    return {
      agent: {
        ...spec,
        meshRoot: g,
        position: new THREE.Vector3(),
        roofHeight: 1.72,
      },
      root: g,
      redMat,
      blueMat,
      phase: idx * 2.1,
    };
  });

  const [ox, oy, oz] = worldOffset;
  const agents: VtrAgent[] = vehicles.map((vehicle) => vehicle.agent);
  return {
    group,
    agents,
    move(index: number, x: number, y: number, z: number, yaw: number, elapsed: number): void {
      const vehicle = vehicles[index];
      vehicle.root.position.set(x, y, z);
      vehicle.root.rotation.y = yaw;
      vehicle.agent.position.set(x + ox, y + oy, z + oz);
      const blink = Math.sin(elapsed * 9.5 + vehicle.phase);
      vehicle.redMat.emissiveIntensity = blink > 0 ? 2.1 : 0.25;
      vehicle.blueMat.emissiveIntensity = blink <= 0 ? 2.1 : 0.25;
    },
    dispose() {
      for (const item of disposables) item.dispose();
    },
  };
}
