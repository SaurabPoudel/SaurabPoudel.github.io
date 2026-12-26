import * as THREE from "three";

const MAX_PARTICLES = 25_000;
const MOBILE_PARTICLES = 8_000;
const MORPH_DURATION = 1;
const STAGGER_DURATION = 0.18;

const vertexShader = `
  attribute vec3 aFrom;
  attribute vec3 aTarget;
  attribute float aSize;
  attribute float aAngle;
  attribute float aBrightness;
  attribute float aDelay;
  attribute float aCurve;
  attribute float aCluster;
  uniform vec2 uViewport;
  uniform float uScale;
  uniform float uPixelRatio;
  uniform float uSizeScale;
  uniform float uTime;
  uniform float uMorphStarted;
  uniform float uMorphDuration;
  uniform float uSpringStrength;
  uniform float uCenterX;
  uniform float uPortraitMode;
  uniform vec2 uPointer;
  uniform float uPointerStrength;
  uniform float uReducedMotion;
  varying float vAngle;
  varying float vBrightness;
  varying float vCluster;

  void main() {
    float elapsed = max(0.0, uTime - uMorphStarted - aDelay * ${STAGGER_DURATION.toFixed(2)});
    float progressTime = clamp(elapsed / uMorphDuration, 0.0, 1.0);
    float damping = max(uSpringStrength, 0.1);
    float response = 1.0 - exp(-damping * progressTime) *
      (cos(10.0 * progressTime) + (damping / 10.0) * sin(10.0 * progressTime));
    float progress = mix(clamp(response, 0.0, 1.0), 1.0, uReducedMotion);

    vec3 delta = aTarget - aFrom;
    vec3 pointPosition = mix(aFrom, aTarget, progress);
    float deltaLength = length(delta.xy);
    if (deltaLength > 0.0001) {
      vec2 perpendicular = vec2(delta.y, -delta.x) / deltaLength;
      pointPosition.xy += perpendicular * sin(progress * 3.14159265) * aCurve * 0.09;
    }

    float breath = sin(uTime * 0.7 + pointPosition.y * 5.0) * 0.0008;
    pointPosition.xy += normalize(pointPosition.xy + vec2(0.001)) * breath * (1.0 - uReducedMotion);
    vec2 clipPosition = pointPosition.xy * (uScale / uViewport) * 2.0;
    clipPosition.x += uCenterX;

    vec2 screenPosition = (clipPosition * 0.5 + 0.5) * uViewport;
    vec2 awayFromPointer = screenPosition - uPointer;
    float pointerDistance = length(awayFromPointer);
    float falloff = 1.0 - smoothstep(0.0, 90.0, pointerDistance);
    if (pointerDistance > 0.001) {
      screenPosition += normalize(awayFromPointer) * falloff * falloff * 26.0 * uPointerStrength;
    }
    clipPosition = (screenPosition / uViewport) * 2.0 - 1.0;
    gl_Position = vec4(clipPosition, 0.0, 1.0);
    float shapeScale = mix(1.3, 1.0, uPortraitMode);
    float pointSize = aSize * uSizeScale * shapeScale * uPixelRatio;
    if (uPortraitMode < 0.5) pointSize = max(pointSize, 3.0 * uPixelRatio);
    gl_PointSize = max(pointSize, 1.0);
    vAngle = aAngle;
    vBrightness = aBrightness;
    vCluster = aCluster;
  }
`;

const fragmentShader = `
  precision highp float;
  uniform vec3 uInk;
  uniform vec3 uAccent;
  uniform float uHighlightCluster;
  uniform float uPortraitMode;
  uniform float uContrast;
  varying float vAngle;
  varying float vBrightness;
  varying float vCluster;

  void main() {
    vec2 point = gl_PointCoord - vec2(0.5);
    float c = cos(vAngle);
    float s = sin(vAngle);
    point = mat2(c, -s, s, c) * point;
    float stroke = length(vec2(point.x * 0.75, point.y * 3.0));
    if (stroke > 0.48) discard;

    float darkness = (1.0 - vBrightness - 0.12) * uContrast + 0.12;
    float opacity = uPortraitMode > 0.5 ? smoothstep(0.08, 0.75, darkness) : 1.0;
    if (opacity < 0.025) discard;
    vec3 color =
      uHighlightCluster >= 0.0 && abs(vCluster - uHighlightCluster) < 0.1 ? uAccent : uInk;
    gl_FragColor = vec4(color, opacity);
  }
`;

export interface ParticleEngineOptions {
  onFailure: (reason: string) => void;
}

interface PortraitSamples {
  positions: Float32Array;
  sizes: Float32Array;
  angles: Float32Array;
  brightness: Float32Array;
  delays: Float32Array;
  curves: Float32Array;
  clusters: Float32Array;
}

function messageForError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function springProgress(progressTime: number, springStrength: number): number {
  const damping = Math.max(springStrength, 0.1);
  const response =
    1 -
    Math.exp(-damping * progressTime) *
      (Math.cos(10 * progressTime) + (damping / 10) * Math.sin(10 * progressTime));
  return THREE.MathUtils.clamp(response, 0, 1);
}

function readEnhancedLuminance(data: Uint8ClampedArray, width: number, height: number): Float32Array {
  const grayscale = new Float32Array(width * height);
  for (let index = 0; index < grayscale.length; index += 1) {
    const offset = index * 4;
    grayscale[index] =
      (0.2126 * data[offset] + 0.7152 * data[offset + 1] + 0.0722 * data[offset + 2]) / 255;
  }

  const enhanced = new Float32Array(grayscale.length);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const index = y * width + x;
      const left = grayscale[y * width + Math.max(0, x - 1)];
      const right = grayscale[y * width + Math.min(width - 1, x + 1)];
      const above = grayscale[Math.max(0, y - 1) * width + x];
      const below = grayscale[Math.min(height - 1, y + 1) * width + x];
      const sharpened = grayscale[index] * 1.8 - (left + right + above + below) * 0.2;
      enhanced[index] = THREE.MathUtils.clamp((sharpened - 0.45) * 1.65 + 0.5, 0, 1);
    }
  }
  return enhanced;
}

export class ParticleEngine {
  readonly maxParticles = MAX_PARTICLES;
  readonly defaultParticleCount: number;

  private readonly canvas: HTMLCanvasElement;
  private readonly onFailure: (reason: string) => void;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.Camera();
  private readonly uniforms = {
    uViewport: { value: new THREE.Vector2(1, 1) },
    uScale: { value: 1 },
    uPixelRatio: { value: 1 },
    uSizeScale: { value: 1 },
    uTime: { value: 0 },
    uMorphStarted: { value: 0 },
    uMorphDuration: { value: MORPH_DURATION },
    uSpringStrength: { value: 7 },
    uCenterX: { value: 0 },
    uPointer: { value: new THREE.Vector2(-1000, -1000) },
    uPointerStrength: { value: 0 },
    uReducedMotion: { value: 0 },
    uHighlightCluster: { value: -1 },
    uPortraitMode: { value: 1 },
    uContrast: { value: 1 },
    uInk: { value: new THREE.Color("#102A43") },
    uAccent: { value: new THREE.Color("#C1121F") },
  };

  private renderer: THREE.WebGLRenderer | undefined;
  private points: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial> | undefined;
  private fromPositions: Float32Array<ArrayBufferLike> = new Float32Array();
  private targetPositions: Float32Array<ArrayBufferLike> = new Float32Array();
  private portraitPositions: Float32Array<ArrayBufferLike> = new Float32Array();
  private delays: Float32Array<ArrayBufferLike> = new Float32Array();
  private curves: Float32Array<ArrayBufferLike> = new Float32Array();
  private clusters: Float32Array<ArrayBufferLike> = new Float32Array();
  private particleCount = MAX_PARTICLES;
  private animationFrame = 0;
  private previousFrameTime = 0;
  private morphStarted = 0;
  private pointerTarget = 0;
  private sceneAspect = 0.75;
  private manuallySetCount = false;
  private active = true;
  private readonly reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  constructor(canvas: HTMLCanvasElement, options: ParticleEngineOptions) {
    this.canvas = canvas;
    this.onFailure = options.onFailure;
    this.defaultParticleCount = window.matchMedia("(max-width: 700px)").matches
      ? MOBILE_PARTICLES
      : MAX_PARTICLES;
    this.particleCount = this.defaultParticleCount;

    try {
      this.renderer = new THREE.WebGLRenderer({
        canvas,
        alpha: false,
        antialias: false,
        powerPreference: "high-performance",
      });
    } catch (error) {
      this.fail(messageForError(error));
      return;
    }

    this.renderer.setClearColor("#F2B705");
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    this.setReducedMotionUniform();
    window.addEventListener("resize", this.handleResize);
    window.addEventListener("pointermove", this.handlePointerMove);
    window.addEventListener("pointerdown", this.handlePointerMove);
    window.addEventListener("pointerup", this.handlePointerUp);
    window.addEventListener("pointercancel", this.handlePointerUp);
    window.addEventListener("pointerleave", this.handlePointerLeave);
    document.addEventListener("visibilitychange", this.handleVisibilityChange);
    this.reducedMotion.addEventListener("change", this.handleMotionPreference);
    this.startAnimation();
  }

  async loadPortrait(photoUrl: string): Promise<boolean> {
    if (!this.renderer) return false;

    try {
      const image = await this.loadImage(photoUrl);
      this.createPortrait(image);
      this.resize();
      return true;
    } catch (error) {
      this.fail(messageForError(error));
      return false;
    }
  }

  morphTo(targets: Float32Array, aspect: number, portraitMode = false): void {
    if (!this.renderer || !this.points) return;
    if (targets.length !== this.fromPositions.length) {
      throw new Error(`Morph target length ${targets.length} does not match the particle count.`);
    }

    const now = performance.now() * 0.001;
    const current = this.currentPositions(now);
    this.fromPositions.set(this.reducedMotion.matches ? targets : current);
    this.targetPositions.set(targets);
    this.morphStarted = now;
    this.uniforms.uMorphStarted.value = now;
    this.uniforms.uPortraitMode.value = portraitMode ? 1 : 0;
    this.uniforms.uHighlightCluster.value = -1;
    this.points.geometry.getAttribute("aFrom").needsUpdate = true;
    this.points.geometry.getAttribute("aTarget").needsUpdate = true;
    this.setSceneAspect(aspect);
    this.renderer.render(this.scene, this.camera);
  }

  setParticleCount(count: number): void {
    this.particleCount = THREE.MathUtils.clamp(Math.round(count), 1, MAX_PARTICLES);
    this.manuallySetCount = true;
    this.points?.geometry.setDrawRange(0, this.particleCount);
    this.render();
  }

  setParticleSize(size: number): void {
    this.uniforms.uSizeScale.value = size;
    this.render();
  }

  setContrast(contrast: number): void {
    this.uniforms.uContrast.value = contrast;
    this.render();
  }

  setSpringStrength(strength: number): void {
    this.uniforms.uSpringStrength.value = strength;
    this.render();
  }

  setActive(active: boolean): void {
    this.active = active;
    if (!active) {
      this.pointerTarget = 0;
      this.uniforms.uPointerStrength.value = 0;
      cancelAnimationFrame(this.animationFrame);
      this.animationFrame = 0;
      return;
    }
    this.startAnimation();
  }

  highlightCluster(cluster: number): void {
    this.uniforms.uHighlightCluster.value = cluster;
    this.render();
  }

  createHomeTargets(): Float32Array {
    return this.portraitPositions.slice();
  }

  destroy(): void {
    cancelAnimationFrame(this.animationFrame);
    window.removeEventListener("resize", this.handleResize);
    window.removeEventListener("pointermove", this.handlePointerMove);
    window.removeEventListener("pointerdown", this.handlePointerMove);
    window.removeEventListener("pointerup", this.handlePointerUp);
    window.removeEventListener("pointercancel", this.handlePointerUp);
    window.removeEventListener("pointerleave", this.handlePointerLeave);
    document.removeEventListener("visibilitychange", this.handleVisibilityChange);
    this.reducedMotion.removeEventListener("change", this.handleMotionPreference);
    this.points?.geometry.dispose();
    this.points?.material.dispose();
    this.renderer?.dispose();
  }

  private fail(reason: string): void {
    console.error(`Portrait particle renderer unavailable: ${reason}`);
    this.onFailure(reason);
  }

  private loadImage(url: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.addEventListener("load", () => resolve(image), { once: true });
      image.addEventListener(
        "error",
        () => reject(new Error(`Could not load the portrait photo at ${url}.`)),
        { once: true },
      );
      image.src = url;
    });
  }

  private createPortrait(image: HTMLImageElement): void {
    const width = 240;
    const height = Math.round(width / (image.naturalWidth / image.naturalHeight));
    const samplingCanvas = document.createElement("canvas");
    samplingCanvas.width = width;
    samplingCanvas.height = height;
    const context = samplingCanvas.getContext("2d", { willReadFrequently: true });
    if (!context) throw new Error("Could not create the photo sampling canvas.");

    context.drawImage(image, 0, 0, width, height);
    const pixels = context.getImageData(0, 0, width, height);
    const brightness = readEnhancedLuminance(pixels.data, width, height);
    const samples = this.samplePortraitPixels(pixels.data, brightness, width, height);
    this.fromPositions = new Float32Array(samples.positions);
    this.targetPositions = new Float32Array(samples.positions);
    this.portraitPositions = samples.positions.slice();
    this.delays = samples.delays;
    this.curves = samples.curves;
    this.clusters = samples.clusters;
    this.sceneAspect = image.naturalWidth / image.naturalHeight;

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(this.fromPositions, 3));
    geometry.setAttribute("aFrom", new THREE.BufferAttribute(this.fromPositions, 3));
    geometry.setAttribute("aTarget", new THREE.BufferAttribute(this.targetPositions, 3));
    geometry.setAttribute("aSize", new THREE.BufferAttribute(samples.sizes, 1));
    geometry.setAttribute("aAngle", new THREE.BufferAttribute(samples.angles, 1));
    geometry.setAttribute("aBrightness", new THREE.BufferAttribute(samples.brightness, 1));
    geometry.setAttribute("aDelay", new THREE.BufferAttribute(samples.delays, 1));
    geometry.setAttribute("aCurve", new THREE.BufferAttribute(samples.curves, 1));
    geometry.setAttribute("aCluster", new THREE.BufferAttribute(samples.clusters, 1));
    geometry.setDrawRange(0, this.particleCount);

    const material = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader,
      fragmentShader,
      depthTest: false,
      depthWrite: false,
      transparent: true,
    });
    this.points = new THREE.Points(geometry, material);
    this.points.frustumCulled = false;
    this.scene.add(this.points);
    this.morphStarted = performance.now() * 0.001;
    this.uniforms.uMorphStarted.value = this.morphStarted;
  }

  private samplePortraitPixels(
    rgba: Uint8ClampedArray,
    brightness: Float32Array,
    width: number,
    height: number,
  ): PortraitSamples {
    const positions: number[] = [];
    const sizes: number[] = [];
    const angles: number[] = [];
    const sampledBrightness: number[] = [];
    const delays: number[] = [];
    const curves: number[] = [];
    const clusters: number[] = [];
    const aspect = width / height;
    const cell = Math.sqrt((width * height) / (MAX_PARTICLES * 3));
    const clusterSize = Math.floor(MAX_PARTICLES * 0.018);

    for (let y = 0; y < height && positions.length / 3 < MAX_PARTICLES; y += cell) {
      for (let x = 0; x < width && positions.length / 3 < MAX_PARTICLES; x += cell) {
        const sampleX = Math.min(width - 1, Math.floor(x + Math.random() * cell));
        const sampleY = Math.min(height - 1, Math.floor(y + Math.random() * cell));
        const index = sampleY * width + sampleX;
        if (rgba[index * 4 + 3] === 0) continue;
        const value = brightness[index];
        if (Math.random() > 0.24 + (1 - value) * 0.76) continue;

        const left = brightness[sampleY * width + Math.max(0, sampleX - 1)];
        const right = brightness[sampleY * width + Math.min(width - 1, sampleX + 1)];
        const above = brightness[Math.max(0, sampleY - 1) * width + sampleX];
        const below = brightness[Math.min(height - 1, sampleY + 1) * width + sampleX];
        const particleIndex = positions.length / 3;
        positions.push(
          ((sampleX + 0.5) / width - 0.5) * aspect,
          0.5 - (sampleY + 0.5) / height,
          0,
        );
        sizes.push(1.2 + (1 - value) * 2);
        angles.push(Math.atan2(below - above, right - left));
        sampledBrightness.push(value);
        delays.push(Math.random());
        curves.push(Math.random() * 2 - 1);
        clusters.push(
          particleIndex < clusterSize * 4 ? Math.floor(particleIndex / clusterSize) : -1,
        );
      }
    }

    if (positions.length === 0) {
      throw new Error("The photo did not contain any visible pixels.");
    }
    if (positions.length / 3 < MAX_PARTICLES) {
      throw new Error(`Only ${positions.length / 3} visible portrait particles could be sampled.`);
    }
    for (let index = MAX_PARTICLES - 1; index > 0; index -= 1) {
      const swapIndex = Math.floor(Math.random() * (index + 1));
      if (index === swapIndex) continue;
      const firstOffset = index * 3;
      const secondOffset = swapIndex * 3;
      for (let axis = 0; axis < 3; axis += 1) {
        [positions[firstOffset + axis], positions[secondOffset + axis]] = [
          positions[secondOffset + axis],
          positions[firstOffset + axis],
        ];
      }
      [sizes[index], sizes[swapIndex]] = [sizes[swapIndex], sizes[index]];
      [angles[index], angles[swapIndex]] = [angles[swapIndex], angles[index]];
      [sampledBrightness[index], sampledBrightness[swapIndex]] = [
        sampledBrightness[swapIndex],
        sampledBrightness[index],
      ];
      [delays[index], delays[swapIndex]] = [delays[swapIndex], delays[index]];
      [curves[index], curves[swapIndex]] = [curves[swapIndex], curves[index]];
      [clusters[index], clusters[swapIndex]] = [clusters[swapIndex], clusters[index]];
    }
    return {
      positions: new Float32Array(positions),
      sizes: new Float32Array(sizes),
      angles: new Float32Array(angles),
      brightness: new Float32Array(sampledBrightness),
      delays: new Float32Array(delays),
      curves: new Float32Array(curves),
      clusters: new Float32Array(clusters),
    };
  }

  private currentPositions(now: number): Float32Array {
    const current = new Float32Array(this.fromPositions.length);
    const duration = MORPH_DURATION;
    const springStrength = this.uniforms.uSpringStrength.value;
    for (let index = 0; index < this.fromPositions.length / 3; index += 1) {
      const offset = index * 3;
      const progressTime = THREE.MathUtils.clamp(
        (now - this.morphStarted - this.delays[index] * STAGGER_DURATION) / duration,
        0,
        1,
      );
      const progress = this.reducedMotion.matches
        ? 1
        : springProgress(progressTime, springStrength);
      const dx = this.targetPositions[offset] - this.fromPositions[offset];
      const dy = this.targetPositions[offset + 1] - this.fromPositions[offset + 1];
      const length = Math.hypot(dx, dy);
      const curve = Math.sin(progress * Math.PI) * this.curves[index] * 0.09;
      const perpendicularX = length > 0.0001 ? dy / length : 0;
      const perpendicularY = length > 0.0001 ? -dx / length : 0;
      current[offset] = this.fromPositions[offset] + dx * progress + perpendicularX * curve;
      current[offset + 1] =
        this.fromPositions[offset + 1] + dy * progress + perpendicularY * curve;
      current[offset + 2] =
        this.fromPositions[offset + 2] +
        (this.targetPositions[offset + 2] - this.fromPositions[offset + 2]) * progress;
    }
    return current;
  }

  private setSceneAspect(aspect: number): void {
    this.sceneAspect = aspect;
    this.resize();
  }

  private resize = (): void => {
    if (!this.renderer) return;
    const width = this.canvas.clientWidth;
    const height = this.canvas.clientHeight;
    if (width <= 0 || height <= 0) return;
    const mobile = window.matchMedia("(max-width: 700px)").matches;
    const pixelRatio = Math.min(window.devicePixelRatio, 1.5);
    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(width, height, false);
    this.uniforms.uViewport.value.set(width, height);
    this.uniforms.uPixelRatio.value = pixelRatio;
    this.uniforms.uScale.value = Math.min(
      height * (mobile ? 0.76 : 0.78),
      (width * (mobile ? 0.88 : 0.58)) / this.sceneAspect,
    );
    this.uniforms.uCenterX.value = mobile ? 0 : 0.5;
    if (!this.manuallySetCount && this.points) {
      this.setParticleCount(window.matchMedia("(max-width: 700px)").matches ? MOBILE_PARTICLES : MAX_PARTICLES);
      this.manuallySetCount = false;
    } else {
      this.render();
    }
  };

  private render(): void {
    if (this.renderer) this.renderer.render(this.scene, this.camera);
  }

  private animate = (time: number): void => {
    const delta =
      this.previousFrameTime === 0 ? 0 : Math.min((time - this.previousFrameTime) / 1000, 0.05);
    this.previousFrameTime = time;
    this.uniforms.uTime.value = time * 0.001;
    this.uniforms.uPointerStrength.value = this.reducedMotion.matches
      ? 0
      : THREE.MathUtils.damp(this.uniforms.uPointerStrength.value, this.pointerTarget, 9, delta);
    this.render();
    if (this.active && !this.reducedMotion.matches && !document.hidden) {
      this.animationFrame = requestAnimationFrame(this.animate);
    }
  };

  private startAnimation(): void {
    cancelAnimationFrame(this.animationFrame);
    this.previousFrameTime = 0;
    this.render();
    if (this.active && !this.reducedMotion.matches && !document.hidden) {
      this.animationFrame = requestAnimationFrame(this.animate);
    }
  }

  private setReducedMotionUniform(): void {
    this.uniforms.uReducedMotion.value = this.reducedMotion.matches ? 1 : 0;
    if (this.reducedMotion.matches) {
      this.uniforms.uPointerStrength.value = 0;
      this.pointerTarget = 0;
    }
    this.startAnimation();
  }

  private updatePointer(event: PointerEvent): void {
    const bounds = this.canvas.getBoundingClientRect();
    if (
      event.clientX < bounds.left ||
      event.clientX > bounds.right ||
      event.clientY < bounds.top ||
      event.clientY > bounds.bottom
    ) {
      this.pointerTarget = 0;
      return;
    }
    this.uniforms.uPointer.value.set(event.clientX - bounds.left, bounds.bottom - event.clientY);
    this.pointerTarget = this.reducedMotion.matches ? 0 : 1;
  }

  private handleResize = (): void => {
    this.resize();
  };

  private handlePointerMove = (event: PointerEvent): void => {
    this.updatePointer(event);
  };

  private handlePointerUp = (event: PointerEvent): void => {
    if (event.pointerType !== "mouse") this.pointerTarget = 0;
  };

  private handlePointerLeave = (): void => {
    this.pointerTarget = 0;
  };

  private handleVisibilityChange = (): void => {
    if (document.hidden) this.pointerTarget = 0;
    this.startAnimation();
  };

  private handleMotionPreference = (): void => {
    this.setReducedMotionUniform();
  };
}
