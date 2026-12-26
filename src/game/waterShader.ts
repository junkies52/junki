/**
 * Hardware-accelerated WebGL Dual-Phase Flow-Map Water & Waterfall Shader.
 *
 * Uses true AAA dual-phase UV advection so the ACTUAL hand-painted waterfall and canal
 * pixels rush continuously downward & diagonally with zero stiff lines or stick artifacts,
 * keeping every stone wall, statue, root, and doorway 100% razor sharp.
 */

const VERT_SRC = `
  attribute vec2 aPos;
  varying vec2 vUv;
  void main() {
    vUv = vec2(aPos.x * 0.5 + 0.5, 1.0 - (aPos.y * 0.5 + 0.5));
    gl_Position = vec4(aPos, 0.0, 1.0);
  }
`;

const FRAG_SRC = `
  precision highp float;
  varying vec2 vUv;

  uniform sampler2D uTex;
  uniform float uTime;
  uniform vec2 uResolution;
  uniform vec2 uImgSize;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = p * 2.04 + vec2(2.3, 7.1);
      a *= 0.5;
    }
    return v;
  }

  float boxMask(vec2 uv, vec2 center, vec2 halfSize, float feather) {
    vec2 d = abs(uv - center) - halfSize;
    float dist = length(max(d, 0.0)) + min(max(d.x, d.y), 0.0);
    return 1.0 - smoothstep(-feather, feather, dist);
  }

  float ellipseMask(vec2 uv, vec2 center, vec2 radius, float feather) {
    vec2 q = (uv - center) / radius;
    float d = length(q) - 1.0;
    return 1.0 - smoothstep(-feather, feather, d);
  }

  // Matches CSS background-size: cover
  vec2 screenToImageUv(vec2 suv) {
    float viewAspect = uResolution.x / max(1.0, uResolution.y);
    float imgAspect = uImgSize.x / max(1.0, uImgSize.y);
    vec2 scale = vec2(1.0);
    if (viewAspect > imgAspect) {
      scale.y = imgAspect / viewAspect;
    } else {
      scale.x = viewAspect / imgAspect;
    }
    float xBias = uResolution.x < uResolution.y ? 0.58 : 0.5;
    vec2 offset = vec2((1.0 - scale.x) * xBias, (1.0 - scale.y) * 0.5);
    return suv * scale + offset;
  }

  // Dual-phase continuous advection — real flowing liquid with zero seam pop!
  vec3 flowSample(vec2 uv, vec2 flowDir, float speed, float strength) {
    float phase0 = fract(uTime * speed);
    float phase1 = fract(uTime * speed + 0.5);
    float blend = abs(phase0 * 2.0 - 1.0);

    vec2 uv0 = clamp(uv - flowDir * (phase0 - 0.5) * strength, 0.002, 0.998);
    vec2 uv1 = clamp(uv - flowDir * (phase1 - 0.5) * strength, 0.002, 0.998);

    vec3 c0 = texture2D(uTex, uv0).rgb;
    vec3 c1 = texture2D(uTex, uv1).rgb;
    return mix(c0, c1, blend);
  }

  void main() {
    vec2 uv = screenToImageUv(vUv);
    vec3 baseCol = texture2D(uTex, clamp(uv, 0.001, 0.999)).rgb;

    // Color mask selecting painted turquoise water & bright white foam (excludes warm stone, roots, wood)
    float coolWater = smoothstep(-0.02, 0.13, baseCol.b - baseCol.r) *
                      smoothstep(0.14, 0.32, baseCol.g) *
                      (1.0 - smoothstep(0.55, 0.85, baseCol.r - baseCol.b));
    float foamWhite = smoothstep(0.50, 0.78, baseCol.b) * smoothstep(0.48, 0.76, baseCol.g) *
                      smoothstep(-0.05, 0.06, baseCol.b - baseCol.r);
    float waterColor = clamp(coolWater + foamWhite * 0.8, 0.0, 1.0);

    // Protect the hooded cyan-rune stone statues & ornate doorway from any warping
    float doorGuard = 1.0 - boxMask(uv, vec2(0.750, 0.240), vec2(0.125, 0.165), 0.028);

    // Spatial waterfall masks (tightly hugging each painted waterfall column)
    float wfLeftUpper = boxMask(uv, vec2(0.084, 0.285), vec2(0.030, 0.112), 0.020);
    float wfLeftLower = boxMask(uv, vec2(0.142, 0.460), vec2(0.026, 0.092), 0.018);
    float wfMidUpper  = boxMask(uv, vec2(0.478, 0.245), vec2(0.030, 0.082), 0.018);
    float wfRightMain = boxMask(uv, vec2(0.905, 0.445), vec2(0.042, 0.150), 0.024);
    float wfExtraTop  = boxMask(uv, vec2(0.505, 0.065), vec2(0.028, 0.062), 0.018);
    float fallZone = clamp(wfLeftUpper + wfLeftLower + wfMidUpper + wfRightMain + wfExtraTop, 0.0, 1.0);
    float fallMask = fallZone * max(waterColor, 0.22 * fallZone) * doorGuard;

    // Spatial aqueduct & pool masks
    float aqLeft    = ellipseMask(uv, vec2(0.145, 0.365), vec2(0.125, 0.088), 0.38);
    float aqMid     = ellipseMask(uv, vec2(0.465, 0.125), vec2(0.135, 0.095), 0.38);
    float poolLeft  = ellipseMask(uv, vec2(0.205, 0.610), vec2(0.165, 0.140), 0.38);
    float poolRight = ellipseMask(uv, vec2(0.895, 0.615), vec2(0.115, 0.110), 0.38);
    float canalBot  = ellipseMask(uv, vec2(0.680, 0.785), vec2(0.250, 0.220), 0.40);
    float poolZone  = clamp(aqLeft + aqMid + poolLeft + poolRight + canalBot, 0.0, 1.0);
    float poolMask  = poolZone * coolWater * (1.0 - fallMask * 0.85) * doorGuard;

    vec3 col = baseCol;

    // ------------------------------------------------------------------
    // 1. REAL FLOWING WATERFALLS (dual-phase downward advection + organic churn)
    // ------------------------------------------------------------------
    if (fallMask > 0.005) {
      float turb = fbm(vec2(uv.x * 44.0, uv.y * 14.0 - uTime * 2.4)) - 0.5;
      vec2 wfVel = vec2(turb * 0.18, 1.0);
      vec3 flowing = flowSample(uv, wfVel, 0.85, 0.055);
      // Soft organic rushing foam shimmer (NO vertical lines/sticks!)
      float cloud = fbm(vec2(uv.x * 28.0 + turb * 1.4, uv.y * 12.0 - uTime * 3.1));
      float froth = smoothstep(0.56, 0.86, cloud);
      flowing += vec3(0.26, 0.38, 0.40) * froth * 0.42;
      col = mix(col, flowing, clamp(fallMask * 1.08, 0.0, 1.0));
    }

    // ------------------------------------------------------------------
    // 2. REAL FLOWING POOLS & CANALS (diagonal dual-phase advection + caustics)
    // ------------------------------------------------------------------
    if (poolMask > 0.005) {
      float sway = fbm(uv * 16.0 + vec2(uTime * 0.25, -uTime * 0.22)) - 0.5;
      // Canals flow gently down-left / down-right matching the isometric aqueducts
      vec2 streamDir = uv.x > 0.5 ? vec2(0.72, 0.68) : vec2(-0.68, 0.72);
      vec2 vel = streamDir + vec2(sway * 0.35, -sway * 0.28);
      vec3 poolCol = flowSample(uv, vel, 0.36, 0.022);

      // Soft organic sunlight caustics drifting continuously with the current
      float c1 = fbm(uv * 24.0 - vel * uTime * 0.85);
      float c2 = fbm(uv * 30.0 + vec2(-uTime * 0.42, uTime * 0.36));
      float caustic = smoothstep(0.57, 0.88, c1 * c2 * 2.15);
      poolCol += vec3(0.46, 0.82, 0.88) * caustic * 0.34;
      col = mix(col, poolCol, clamp(poolMask, 0.0, 1.0));
    }

    // ------------------------------------------------------------------
    // 3. BILLOWING PLUNGE-POOL MIST (smooth soft FBM vapor, zero sticks)
    // ------------------------------------------------------------------
    float s1 = ellipseMask(uv, vec2(0.088, 0.398), vec2(0.056, 0.036), 0.76);
    float s2 = ellipseMask(uv, vec2(0.148, 0.550), vec2(0.048, 0.032), 0.76);
    float s3 = ellipseMask(uv, vec2(0.478, 0.335), vec2(0.054, 0.034), 0.76);
    float s4 = ellipseMask(uv, vec2(0.905, 0.588), vec2(0.076, 0.052), 0.78);
    float splashSum = clamp(s1 + s2 + s3 + s4, 0.0, 1.0);
    if (splashSum > 0.01) {
      float vapor = fbm(uv * 18.0 + vec2(uTime * 0.26, -uTime * 0.48));
      float puff = splashSum * smoothstep(0.28, 0.86, vapor);
      col = mix(col, vec3(0.86, 0.96, 0.98), clamp(puff * 0.44, 0.0, 0.46));
    }

    // Soft breathing warm sunlight from upper-left stone archway
    float beam = ellipseMask(uv, vec2(0.28, 0.14), vec2(0.28, 0.24), 0.82);
    col += vec3(0.98, 0.86, 0.52) * beam * (0.85 + 0.15 * sin(uTime * 0.75)) * 0.045;

    gl_FragColor = vec4(col, 1.0);
  }
`;

export class WaterShaderEngine {
  private canvas: HTMLCanvasElement;
  private gl: WebGLRenderingContext | null = null;
  private program: WebGLProgram | null = null;
  private texCache = new WeakMap<HTMLImageElement, WebGLTexture>();
  private locTime: WebGLUniformLocation | null = null;
  private locRes: WebGLUniformLocation | null = null;
  private locImgSize: WebGLUniformLocation | null = null;
  private supported = false;

  constructor() {
    this.canvas = document.createElement('canvas');
    this.init();
  }

  public isSupported(): boolean {
    return this.supported;
  }

  public getCanvas(): HTMLCanvasElement {
    return this.canvas;
  }

  private compileShader(gl: WebGLRenderingContext, type: number, source: string): WebGLShader | null {
    const sh = gl.createShader(type);
    if (!sh) return null;
    gl.shaderSource(sh, source);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      gl.deleteShader(sh);
      return null;
    }
    return sh;
  }

  private init(): void {
    try {
      const gl = this.canvas.getContext('webgl', {
        alpha: false,
        antialias: false,
        depth: false,
        stencil: false,
        preserveDrawingBuffer: false,
      });
      if (!gl) return;

      const vs = this.compileShader(gl, gl.VERTEX_SHADER, VERT_SRC);
      const fs = this.compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
      if (!vs || !fs) return;

      const prog = gl.createProgram();
      if (!prog) return;
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;

      gl.useProgram(prog);

      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(
        gl.ARRAY_BUFFER,
        new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
        gl.STATIC_DRAW
      );
      const locPos = gl.getAttribLocation(prog, 'aPos');
      gl.enableVertexAttribArray(locPos);
      gl.vertexAttribPointer(locPos, 2, gl.FLOAT, false, 0, 0);

      this.locTime = gl.getUniformLocation(prog, 'uTime');
      this.locRes = gl.getUniformLocation(prog, 'uResolution');
      this.locImgSize = gl.getUniformLocation(prog, 'uImgSize');
      this.gl = gl;
      this.program = prog;
      this.supported = true;
    } catch {
      this.supported = false;
    }
  }

  private getTexture(gl: WebGLRenderingContext, img: HTMLImageElement): WebGLTexture | null {
    const existing = this.texCache.get(img);
    if (existing) return existing;

    const tex = gl.createTexture();
    if (!tex) return null;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    this.texCache.set(img, tex);
    return tex;
  }

  public render(
    img: HTMLImageElement,
    width: number,
    height: number,
    time: number
  ): boolean {
    if (!this.supported || !this.gl || !this.program || width <= 0 || height <= 0) {
      return false;
    }

    const gl = this.gl;
    const scale = width > 1920 ? 0.85 : 1;
    const tw = Math.max(1, Math.floor(width * scale));
    const th = Math.max(1, Math.floor(height * scale));
    if (this.canvas.width !== tw || this.canvas.height !== th) {
      this.canvas.width = tw;
      this.canvas.height = th;
      gl.viewport(0, 0, tw, th);
    }

    const tex = this.getTexture(gl, img);
    if (!tex) return false;

    gl.useProgram(this.program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform1i(gl.getUniformLocation(this.program, 'uTex'), 0);
    gl.uniform1f(this.locTime, time);
    gl.uniform2f(this.locRes, width, height);
    gl.uniform2f(this.locImgSize, img.naturalWidth || 1376, img.naturalHeight || 768);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    return true;
  }
}
