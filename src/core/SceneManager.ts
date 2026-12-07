import * as THREE from 'three';

export type FrameCallback = (elapsedSeconds: number, deltaSeconds: number) => void;

const HORIZON_COLOR = new THREE.Color(0xdfeef8);
const MID_SKY_COLOR = new THREE.Color(0x78b5e8);
const ZENITH_COLOR = new THREE.Color(0x4b8fd4);
const GROUND_BOUNCE_COLOR = new THREE.Color(0x6b704c);

function createSkyDomeMesh(
  sunDirection: THREE.Vector3,
  radius: number,
  withClouds = true
): THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial> {
  const geo = new THREE.SphereGeometry(radius, 32, 20);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uHorizonColor: { value: HORIZON_COLOR.clone() },
      uMidColor: { value: MID_SKY_COLOR.clone() },
      uZenithColor: { value: ZENITH_COLOR.clone() },
      uGroundColor: { value: GROUND_BOUNCE_COLOR.clone() },
      uSunDir: { value: sunDirection.clone().normalize() },
      uSunColor: { value: new THREE.Color(0xfff1d6) },
      uTime: { value: 0 },
      uClouds: { value: withClouds ? 1.0 : 0.0 },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        // Direção local da esfera: permite acompanhar camera.position sem deslocar o horizonte
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uHorizonColor;
      uniform vec3 uMidColor;
      uniform vec3 uZenithColor;
      uniform vec3 uGroundColor;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform float uTime;
      uniform float uClouds;
      varying vec3 vDir;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float noise2(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }

      float fbmClouds(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise2(p);
          p = p * 2.07 + vec2(13.1, 7.7);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 dir = normalize(vDir);
        float h = dir.y;

        // Gradiente atmosférico limpo: horizonte -> azul celeste -> zênite profundo
        vec3 sky;
        if (h >= 0.0) {
          float tMid = smoothstep(0.0, 0.30, h);
          float tTop = smoothstep(0.26, 0.90, h);
          sky = mix(uHorizonColor, uMidColor, tMid);
          sky = mix(sky, uZenithColor, tTop);
        } else {
          sky = mix(uHorizonColor, uGroundColor, smoothstep(0.0, -0.22, h));
        }

        // Halo solar sutil na direção da luz direcional
        float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
        float sunGlow = pow(sunDot, 14.0) * 0.22 + pow(sunDot, 160.0) * 0.42;
        sky += uSunColor * sunGlow * smoothstep(-0.04, 0.14, h);

        // Nuvens suaves procedurais no shader (zero polígonos, zero clipping!)
        if (uClouds > 0.5 && h > 0.03) {
          vec2 cloudUv = dir.xz / (h + 0.28) * 1.15 + vec2(uTime * 0.0045, uTime * 0.0018);
          float n = fbmClouds(cloudUv);
          float cloudMask = smoothstep(0.56, 0.78, n) * smoothstep(0.03, 0.24, h) * (1.0 - smoothstep(0.75, 0.98, h) * 0.45);
          vec3 cloudCol = mix(vec3(0.95, 0.97, 0.99), uSunColor, pow(sunDot, 6.0) * 0.25);
          sky = mix(sky, cloudCol, cloudMask * 0.46);
        }

        gl_FragColor = vec4(sky, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  return mesh;
}

export class SceneManager {
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;
  public readonly renderer: THREE.WebGLRenderer;
  public readonly sunDirection: THREE.Vector3;

  private readonly container: HTMLElement;
  private readonly callbacks: FrameCallback[] = [];
  private readonly clock = new THREE.Clock();
  private readonly skyDome: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  private rafId = 0;
  private firstFrameRendered = false;
  private onFirstFrame?: () => void;
  private envRenderTarget: THREE.WebGLRenderTarget | null = null;

  constructor(container: HTMLElement, onFirstFrame?: () => void) {
    this.container = container;
    this.onFirstFrame = onFirstFrame;

    this.scene = new THREE.Scene();
    this.scene.background = HORIZON_COLOR.clone();
    // Neblina atmosférica suave exatamente na cor do horizonte ensolarado (#dfeef8)
    this.scene.fog = new THREE.FogExp2(HORIZON_COLOR.getHex(), 0.0028);

    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    // Far plane amplo (950) + domo centrado na câmera: elimina 100% qualquer recorte no céu
    this.camera = new THREE.PerspectiveCamera(45, w / h, 0.18, 950);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    container.appendChild(this.renderer.domElement);

    // Sol de final de tarde para sombras visíveis e definidas
    this.sunDirection = new THREE.Vector3();
    const elevationDeg = 24;
    const azimuthDeg = 124;
    const phi = THREE.MathUtils.degToRad(90 - elevationDeg);
    const theta = THREE.MathUtils.degToRad(azimuthDeg);
    this.sunDirection.setFromSphericalCoords(1, phi, theta).normalize();

    this.skyDome = createSkyDomeMesh(this.sunDirection, 680, true);
    this.scene.add(this.skyDome);

    this.setupEnvironment();
    this.setupLighting();

    window.addEventListener('resize', this.handleResize);
  }

  private setupEnvironment(): void {
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    pmrem.compileEquirectangularShader();

    const envScene = new THREE.Scene();
    envScene.add(createSkyDomeMesh(this.sunDirection, 80, false));

    this.envRenderTarget = pmrem.fromScene(envScene, 0.04);
    this.scene.environment = this.envRenderTarget.texture;
    this.scene.environmentIntensity = 0.72;
    pmrem.dispose();
  }

  private setupLighting(): void {
    // Luz hemisférica equilibrada: sombras azuladas suaves do céu + rebote verde-ocre do solo
    const hemi = new THREE.HemisphereLight(0x9ec5e8, 0x6b704c, 0.85);
    this.scene.add(hemi);

    // Sol direcional quente de final de tarde com sombras limpas da torre, abrigo e cerca
    const sunLight = new THREE.DirectionalLight(0xffe9c7, 2.95);
    sunLight.position.copy(this.sunDirection).multiplyScalar(76);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(2048, 2048);
    sunLight.shadow.camera.near = 12;
    sunLight.shadow.camera.far = 155;
    const frustum = 25;
    sunLight.shadow.camera.left = -frustum;
    sunLight.shadow.camera.right = frustum;
    sunLight.shadow.camera.top = frustum + 12;
    sunLight.shadow.camera.bottom = -frustum + 4;
    sunLight.shadow.bias = -0.00025;
    sunLight.shadow.normalBias = 0.018;
    sunLight.target.position.set(-2.5, 7.5, 0);
    this.scene.add(sunLight);
    this.scene.add(sunLight.target);

    // Contra-luz celeste suave para manter leitura de volume nas sombras
    const skyFill = new THREE.DirectionalLight(0xb9d6f2, 0.42);
    skyFill.position.set(-48, 28, -36);
    this.scene.add(skyFill);
  }

  public addFrameCallback(cb: FrameCallback): void {
    this.callbacks.push(cb);
  }

  public start(): void {
    const loop = () => {
      this.rafId = requestAnimationFrame(loop);
      const dt = Math.min(this.clock.getDelta(), 0.05);
      const elapsed = this.clock.getElapsedTime();

      for (const cb of this.callbacks) {
        cb(elapsed, dt);
      }

      // Mantém o domo de céu sempre centrado na câmera (impossível sofrer clipping do far plane)
      this.skyDome.position.copy(this.camera.position);
      this.skyDome.material.uniforms.uTime.value = elapsed;

      this.renderer.render(this.scene, this.camera);

      if (!this.firstFrameRendered) {
        this.firstFrameRendered = true;
        this.onFirstFrame?.();
      }
    };
    this.rafId = requestAnimationFrame(loop);
  }

  private handleResize = (): void => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    this.skyDome.geometry.dispose();
    this.skyDome.material.dispose();
    this.envRenderTarget?.dispose();
    this.renderer.dispose();
  }
}
