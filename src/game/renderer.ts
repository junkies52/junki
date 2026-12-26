import {
  isBridgeOrGate,
  isPlatePowered,
  isTileOpenForWalk,
} from './engine.ts';
import {
  getBackgroundForAtmosphere,
  loadGameAssets,
  type GameAssets,
} from './sprites.ts';
import { WaterShaderEngine } from './waterShader.ts';
import type {
  GameState,
  InteractPrompt,
  ParsedLevel,
  Pos,
} from './types.ts';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

interface Firefly {
  u: number;
  v: number;
  phase: number;
  speed: number;
  size: number;
  amp: number;
}

interface UV {
  u: number;
  v: number;
}

/**
 * Exact calibrated bilinear corners of the empty central sunlit limestone courtyard
 * inside all 3 aligned 1376x768 hand-painted temple backgrounds.
 *
 * (0, 0) -> North (top corner where archway bridge meets door steps)
 * (W, 0) -> East  (right corner in front of right hooded statue)
 * (W, H) -> South (bottom corner inside mossy parapet)
 * (0, H) -> West  (left corner inside left mossy parapet)
 */
const QUAD_N: UV = { u: 0.562, v: 0.348 };
const QUAD_E: UV = { u: 0.722, v: 0.492 };
const QUAD_S: UV = { u: 0.515, v: 0.700 };
const QUAD_W: UV = { u: 0.348, v: 0.526 };

// Exact painted wooden-and-gold arched doorway center inside the 1376x768 background
const DOOR_CENTER_UV: UV = { u: 0.754, v: 0.236 };
const DOOR_THRESHOLD_UV: UV = { u: 0.715, v: 0.345 };

// Exact painted waterfalls inside the 1376x768 background for subtle live animation
const PAINTED_WATERFALLS = [
  { u: 0.088, v: 0.20, w: 0.030, h: 0.21 },
  { u: 0.145, v: 0.38, w: 0.028, h: 0.18 },
  { u: 0.478, v: 0.17, w: 0.030, h: 0.17 },
  { u: 0.902, v: 0.35, w: 0.044, h: 0.26 },
];

export class SanctuaryRenderer {
  private assets: GameAssets = {
    bgMain: null,
    bgEmerald: null,
    bgAmber: null,
    hakan: null,
    pillar: null,
    lever: null,
    ready: false,
  };

  // Drawn background rectangle in viewport CSS pixels
  private bgX = 0;
  private bgY = 0;
  private bgW = 1376;
  private bgH = 768;
  private gridW = 8;
  private gridH = 6;
  private tileScale = 1;

  // Smoothly animated positions
  private playerDrawX = 0;
  private playerDrawY = 0;
  private playerWalkPhase = 0;
  private blockDraw: Pos[] = [];
  private leverAnimA = 0;
  private leverAnimB = 0;
  private bridgeAnimA = 0;
  private bridgeAnimB = 0;
  private doorAnim = 0;
  private lanternFlare = 0;
  private screenShake = 0;
  private lastLevelId = -1;
  private blockedToast = '';
  private blockedToastTimer = 0;

  private particles: Particle[] = [];
  private fireflies: Firefly[] = [];
  private time = 0;
  private waterShader = new WaterShaderEngine();
  private splashTimer = 0;

  constructor() {
    for (let i = 0; i < 28; i++) {
      this.fireflies.push({
        u: 0.08 + Math.random() * 0.84,
        v: 0.12 + Math.random() * 0.78,
        phase: Math.random() * Math.PI * 2,
        speed: 0.45 + Math.random() * 0.75,
        size: 1.5 + Math.random() * 2.2,
        amp: 10 + Math.random() * 20,
      });
    }

    void loadGameAssets()
      .then((loaded) => {
        this.assets = loaded;
      })
      .catch(() => {
        // Keep graceful fallback state if assets fail
      });
  }

  public syncInstant(parsed: ParsedLevel, state: GameState): void {
    this.lastLevelId = parsed.def.id;
    this.gridW = parsed.width;
    this.gridH = parsed.height;
    this.playerDrawX = state.player.x;
    this.playerDrawY = state.player.y;
    this.blockDraw = state.blocks.map((b) => ({ x: b.x, y: b.y }));
    this.leverAnimA = state.channelA ? 1 : 0;
    this.leverAnimB = state.channelB ? 1 : 0;
    this.bridgeAnimA = state.channelA ? 1 : 0;
    this.bridgeAnimB = state.channelB ? 1 : 0;
    this.doorAnim = state.doorOpen ? 1 : 0;
    this.particles = [];
  }

  public triggerLanternFlare(): void {
    this.lanternFlare = 1;
    const p = this.isoToScreen(this.playerDrawX, this.playerDrawY);
    for (let i = 0; i < 20; i++) {
      const ang = (i / 20) * Math.PI * 2;
      this.particles.push({
        x: p.x,
        y: p.y - 26 * this.tileScale,
        vx: Math.cos(ang) * (58 + Math.random() * 44),
        vy: Math.sin(ang) * (30 + Math.random() * 22) - 18,
        life: 0,
        maxLife: 0.72 + Math.random() * 0.4,
        size: 2.2 + Math.random() * 2,
        color: '#ffd978',
      });
    }
  }

  public triggerPlateBurst(tx: number, ty: number, color = '#76f3ff'): void {
    const p = this.isoToScreen(tx, ty);
    this.screenShake = Math.max(this.screenShake, 2.4);
    for (let i = 0; i < 24; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 28 + Math.random() * 78;
      this.particles.push({
        x: p.x,
        y: p.y - 6,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd * 0.5 - 45 - Math.random() * 38,
        life: 0,
        maxLife: 0.65 + Math.random() * 0.55,
        size: 2 + Math.random() * 2.8,
        color: i % 3 === 0 ? '#ffffff' : color,
      });
    }
  }

  public triggerDoorOpenBurst(_parsed: ParsedLevel): void {
    this.screenShake = Math.max(this.screenShake, 4.5);
    const p = this.uvToScreen(DOOR_CENTER_UV.u, DOOR_CENTER_UV.v + 0.05);
    for (let i = 0; i < 38; i++) {
      this.particles.push({
        x: p.x + (Math.random() - 0.5) * 65,
        y: p.y + (Math.random() - 0.5) * 48,
        vx: (Math.random() - 0.5) * 85,
        vy: -30 - Math.random() * 82,
        life: 0,
        maxLife: 0.9 + Math.random() * 0.75,
        size: 2.5 + Math.random() * 2.8,
        color: i % 2 === 0 ? '#ffe694' : '#7ef4ff',
      });
    }
  }

  public triggerBlockedToast(msg: string): void {
    this.blockedToast = msg;
    this.blockedToastTimer = 2.0;
    this.screenShake = Math.max(this.screenShake, 2.2);
  }

  private uvToScreen(u: number, v: number): { x: number; y: number } {
    return {
      x: this.bgX + u * this.bgW,
      y: this.bgY + v * this.bgH,
    };
  }

  /** Maps fractional grid coordinate (gx, gy) inside courtyard quad onto screen space */
  public isoCornerToScreen(gx: number, gy: number): { x: number; y: number } {
    const s = gx / this.gridW;
    const t = gy / this.gridH;
    const u =
      (1 - s) * (1 - t) * QUAD_N.u +
      s * (1 - t) * QUAD_E.u +
      s * t * QUAD_S.u +
      (1 - s) * t * QUAD_W.u;
    const v =
      (1 - s) * (1 - t) * QUAD_N.v +
      s * (1 - t) * QUAD_E.v +
      s * t * QUAD_S.v +
      (1 - s) * t * QUAD_W.v;
    return this.uvToScreen(u, v);
  }

  public isoToScreen(gx: number, gy: number): { x: number; y: number } {
    return this.isoCornerToScreen(gx + 0.5, gy + 0.5);
  }

  /** Exact inverse bilinear mapping (Newton-Raphson) from pointer click to grid tile */
  public screenToGrid(sx: number, sy: number): Pos {
    const pN = this.uvToScreen(QUAD_N.u, QUAD_N.v);
    const pE = this.uvToScreen(QUAD_E.u, QUAD_E.v);
    const pS = this.uvToScreen(QUAD_S.u, QUAD_S.v);
    const pW = this.uvToScreen(QUAD_W.u, QUAD_W.v);

    // Initial linear estimate using affine basis from North corner
    const ex = pE.x - pN.x;
    const ey = pE.y - pN.y;
    const wx = pW.x - pN.x;
    const wy = pW.y - pN.y;
    const dx = sx - pN.x;
    const dy = sy - pN.y;
    const det0 = ex * wy - ey * wx;
    if (Math.abs(det0) < 1e-4) return { x: 0, y: 0 };

    let s = (dx * wy - dy * wx) / det0;
    let t = (ex * dy - ey * dx) / det0;

    // 6 Newton-Raphson iterations for exact perspective quad inversion
    for (let i = 0; i < 6; i++) {
      const fx =
        (1 - s) * (1 - t) * pN.x +
        s * (1 - t) * pE.x +
        s * t * pS.x +
        (1 - s) * t * pW.x -
        sx;
      const fy =
        (1 - s) * (1 - t) * pN.y +
        s * (1 - t) * pE.y +
        s * t * pS.y +
        (1 - s) * t * pW.y -
        sy;

      if (Math.abs(fx) < 0.15 && Math.abs(fy) < 0.15) break;

      const dFds_x = (1 - t) * (pE.x - pN.x) + t * (pS.x - pW.x);
      const dFds_y = (1 - t) * (pE.y - pN.y) + t * (pS.y - pW.y);
      const dFdt_x = (1 - s) * (pW.x - pN.x) + s * (pS.x - pE.x);
      const dFdt_y = (1 - s) * (pW.y - pN.y) + s * (pS.y - pE.y);

      const jac = dFds_x * dFdt_y - dFds_y * dFdt_x;
      if (Math.abs(jac) < 1e-5) break;

      s -= (fx * dFdt_y - fy * dFdt_x) / jac;
      t -= (dFds_x * fy - dFds_y * fx) / jac;
    }

    return {
      x: Math.floor(s * this.gridW),
      y: Math.floor(t * this.gridH),
    };
  }

  private computeTransform(parsed: ParsedLevel, w: number, h: number): void {
    this.gridW = parsed.width;
    this.gridH = parsed.height;

    const imgW = 1376;
    const imgH = 768;
    const scale = Math.max(0.05, Math.max(w / imgW, h / imgH));
    this.bgW = imgW * scale;
    this.bgH = imgH * scale;
    // Slight rightward bias on narrow screens so the courtyard & doorway stay centered
    const xRatio = w < h ? 0.58 : 0.5;
    this.bgX = (w - this.bgW) * xRatio;
    this.bgY = (h - this.bgH) * 0.5;

    const avgGrid = Math.max(1, Math.max(parsed.width, parsed.height));
    this.tileScale = Math.max(0.1, (this.bgW / 1376) * (7.2 / avgGrid));
  }

  private getTileDiamond(gx: number, gy: number): [Pos, Pos, Pos, Pos] {
    return [
      this.isoCornerToScreen(gx, gy),
      this.isoCornerToScreen(gx + 1, gy),
      this.isoCornerToScreen(gx + 1, gy + 1),
      this.isoCornerToScreen(gx, gy + 1),
    ];
  }

  public render(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    dt: number,
    parsed: ParsedLevel,
    state: GameState,
    prompt: InteractPrompt | null
  ): void {
    if (w <= 0 || h <= 0) return;
    this.time += dt;
    if (this.lastLevelId !== parsed.def.id || this.blockDraw.length !== state.blocks.length) {
      this.syncInstant(parsed, state);
    }

    this.computeTransform(parsed, w, h);

    // Smooth visual interpolation
    const moveLerp = 1 - Math.exp(-15 * dt);
    const dist = Math.hypot(state.player.x - this.playerDrawX, state.player.y - this.playerDrawY);
    if (dist > 0.025) this.playerWalkPhase += dt * 13;
    else this.playerWalkPhase = 0;
    this.playerDrawX += (state.player.x - this.playerDrawX) * moveLerp;
    this.playerDrawY += (state.player.y - this.playerDrawY) * moveLerp;

    for (let i = 0; i < state.blocks.length; i++) {
      this.blockDraw[i].x += (state.blocks[i].x - this.blockDraw[i].x) * moveLerp;
      this.blockDraw[i].y += (state.blocks[i].y - this.blockDraw[i].y) * moveLerp;
    }

    const mechLerp = 1 - Math.exp(-10 * dt);
    this.leverAnimA += ((state.channelA ? 1 : 0) - this.leverAnimA) * mechLerp;
    this.leverAnimB += ((state.channelB ? 1 : 0) - this.leverAnimB) * mechLerp;
    this.bridgeAnimA += ((state.channelA ? 1 : 0) - this.bridgeAnimA) * (1 - Math.exp(-7 * dt));
    this.bridgeAnimB += ((state.channelB ? 1 : 0) - this.bridgeAnimB) * (1 - Math.exp(-7 * dt));
    this.doorAnim += ((state.doorOpen ? 1 : 0) - this.doorAnim) * (1 - Math.exp(-4 * dt));

    if (this.lanternFlare > 0) this.lanternFlare = Math.max(0, this.lanternFlare - dt * 0.52);
    if (this.screenShake > 0) this.screenShake = Math.max(0, this.screenShake - dt * 12);
    if (this.blockedToastTimer > 0) this.blockedToastTimer = Math.max(0, this.blockedToastTimer - dt);

    ctx.save();
    if (this.screenShake > 0.1) {
      ctx.translate(
        (Math.random() - 0.5) * this.screenShake * 2,
        (Math.random() - 0.5) * this.screenShake * 1.5
      );
    }

    // 1. Hand-painted full-bleed temple artwork rendered through GPU WebGL GLSL Flowing Water Shader!
    const bgImg = getBackgroundForAtmosphere(this.assets, parsed.def.atmosphere);
    if (bgImg) {
      if (this.waterShader.render(bgImg, w, h, this.time)) {
        ctx.drawImage(this.waterShader.getCanvas(), 0, 0, w, h);
      } else {
        ctx.drawImage(bgImg, this.bgX, this.bgY, this.bgW, this.bgH);
      }
    } else {
      ctx.fillStyle = '#182626';
      ctx.fillRect(0, 0, w, h);
    }

    // 2. Layered waterfall splash droplets & billowing mist plumes directly on the painted waterfalls
    this.drawWaterfallFX(ctx, dt);

    // 3. Overlay ONLY active puzzle terrain (water canals, rising stepping stones, plates, subtle stone hints)
    //    Solid stone/moss flagstones remain 100% transparent so the real painted artwork shines through!
    this.drawCourtyardOverlays(ctx, parsed, state);

    // 4. Glowing Cyan Rune Conduits connecting Pressure Plates -> Door Seal Pad -> Real Painted Doorway!
    this.drawConduits(ctx, parsed, state);

    // 5. Lantern Link Reveal Lines (when pressing F)
    if (this.lanternFlare > 0.02) {
      this.drawLanternLinks(ctx, parsed, state, this.lanternFlare);
    }

    // 6. Radiant Golden Doorway Glow + Elena silhouette in Chapter 12 directly on the REAL painted doorway!
    this.drawPaintedDoorEffects(ctx, parsed, state);

    // 7. Depth-Sorted Hand-Painted Interactive Entities (Levers, Pillars, Gates, Key, Rune Blocks, Hakan)
    this.drawEntities(ctx, parsed, state);

    // 8. Atmospheric Fireflies & Spark Particles
    this.updateAndDrawParticles(ctx, dt);

    // 9. Diegetic Floating [E] Prompt right above target (matching screenshot!)
    if (prompt && !state.completed) {
      this.drawInteractPrompt(ctx, prompt);
    }

    // 10. Subtle blocked toast
    if (this.blockedToastTimer > 0 && this.blockedToast) {
      this.drawToast(ctx, w, h, this.blockedToast, Math.min(1, this.blockedToastTimer));
    }

    ctx.restore();
  }

  private drawWaterfallFX(ctx: CanvasRenderingContext2D, dt: number): void {
    ctx.save();
    // Spawn delicate circular spray droplets at each painted waterfall plunge pool
    // (All artificial vertical stick/stroke lines removed — real flow comes from the WebGL GLSL shader!)
    this.splashTimer += dt;
    if (this.splashTimer >= 0.11) {
      this.splashTimer = 0;
      for (const wf of PAINTED_WATERFALLS) {
        if (Math.random() > 0.58) continue;
        const p = this.uvToScreen(wf.u, wf.v + wf.h);
        const pw = Math.max(8, wf.w * this.bgW);
        this.particles.push({
          x: p.x + (Math.random() - 0.5) * pw * 1.1,
          y: p.y + (Math.random() - 0.5) * 5,
          vx: (Math.random() - 0.5) * 24,
          vy: -18 - Math.random() * 28,
          life: 0,
          maxLife: 0.42 + Math.random() * 0.42,
          size: 1.4 + Math.random() * 1.8,
          color: Math.random() > 0.35 ? '#e4fbff' : '#8aeaf5',
        });
      }
    }

    for (const wf of PAINTED_WATERFALLS) {
      const p = this.uvToScreen(wf.u, wf.v);
      const pw = Math.max(4, wf.w * this.bgW);
      const ph = Math.max(4, wf.h * this.bgH);

      // Soft pulsing mist puff at the plunge pool base
      const pulse = Math.sin(this.time * 2.1 + wf.u * 10) * Math.min(5, pw * 0.16);
      const mistRx = Math.max(4, pw * 1.65 + pulse);
      const mistRy = Math.max(2, pw * 0.68);
      const mGrad = ctx.createRadialGradient(p.x, p.y + ph, Math.min(2, mistRx * 0.2), p.x, p.y + ph, mistRx);
      mGrad.addColorStop(0, 'rgba(226, 250, 252, 0.26)');
      mGrad.addColorStop(0.55, 'rgba(196, 240, 244, 0.10)');
      mGrad.addColorStop(1, 'rgba(180, 232, 236, 0)');
      ctx.fillStyle = mGrad;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + ph, mistRx, mistRy, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawCourtyardOverlays(
    ctx: CanvasRenderingContext2D,
    parsed: ParsedLevel,
    state: GameState
  ): void {
    // Draw subtle grid edges + carved overlays ONLY where meaningful
    for (let y = 0; y < parsed.height; y++) {
      for (let x = 0; x < parsed.width; x++) {
        const tile = parsed.tiles[y][x];
        if (tile === 'void') continue;
        const corners = this.getTileDiamond(x, y);
        const center = this.isoToScreen(x, y);

        if (tile === 'water') {
          this.drawRecessedWaterTile(ctx, x, y, corners, center);
          continue;
        }

        const ch = isBridgeOrGate(tile);
        const isBridge =
          tile === 'bridge_a' ||
          tile === 'bridge_a_inv' ||
          tile === 'bridge_b' ||
          tile === 'bridge_b_inv';

        if (isBridge && ch) {
          this.drawRecessedWaterTile(ctx, x, y, corners, center);
          const rawAnim = ch === 'a' ? this.bridgeAnimA : this.bridgeAnimB;
          const isInv = tile === 'bridge_a_inv' || tile === 'bridge_b_inv';
          const raised = isInv ? 1 - rawAnim : rawAnim;
          this.drawSteppingStoneTile(ctx, corners, center, raised, ch);
          continue;
        }

        // Subtle sunlit mortar hint on walkable stones so movement grid feels readable while keeping artwork pristine
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(corners[0].x, corners[0].y);
        ctx.lineTo(corners[1].x, corners[1].y);
        ctx.lineTo(corners[2].x, corners[2].y);
        ctx.lineTo(corners[3].x, corners[3].y);
        ctx.closePath();
        ctx.strokeStyle = 'rgba(42, 38, 28, 0.16)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.restore();

        if (tile === 'plate') {
          const lit = isPlatePowered(state, { x, y });
          this.drawPressurePlate(ctx, corners, center, lit);
        } else if (tile === 'door_pad') {
          this.drawDoorSealPad(ctx, corners, center, state.doorOpen, state.levelHasKey && !state.hasKey);
        }
      }
    }
  }

  private drawRecessedWaterTile(
    ctx: CanvasRenderingContext2D,
    gx: number,
    gy: number,
    corners: [Pos, Pos, Pos, Pos],
    center: Pos
  ): void {
    const wave = Math.sin(this.time * 2.5 + gx * 1.1 + gy * 0.9) * 0.5 + 0.5;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(corners[0].x, corners[0].y);
    ctx.lineTo(corners[1].x, corners[1].y);
    ctx.lineTo(corners[2].x, corners[2].y);
    ctx.lineTo(corners[3].x, corners[3].y);
    ctx.closePath();
    const g = ctx.createLinearGradient(corners[0].x, corners[0].y, corners[2].x, corners[2].y);
    g.addColorStop(0, 'rgba(22, 62, 68, 0.88)');
    g.addColorStop(0.5, wave > 0.5 ? 'rgba(66, 148, 156, 0.86)' : 'rgba(38, 98, 106, 0.88)');
    g.addColorStop(1, 'rgba(16, 46, 54, 0.92)');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = 'rgba(24, 34, 30, 0.85)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Soft organic light shimmer on recessed water tile
    const shift = Math.sin(this.time * 1.4 + gx * 1.7 + gy * 0.8) * 4;
    const rx = Math.max(4, 14 * this.tileScale);
    const ry = Math.max(2, 6 * this.tileScale);
    const sGrad = ctx.createRadialGradient(center.x + shift, center.y, 1, center.x + shift, center.y, rx);
    sGrad.addColorStop(0, `rgba(202, 246, 250, ${0.24 + wave * 0.16})`);
    sGrad.addColorStop(1, 'rgba(130, 224, 232, 0)');
    ctx.fillStyle = sGrad;
    ctx.beginPath();
    ctx.ellipse(center.x + shift, center.y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawSteppingStoneTile(
    ctx: CanvasRenderingContext2D,
    corners: [Pos, Pos, Pos, Pos],
    center: Pos,
    raised: number,
    channel: 'a' | 'b'
  ): void {
    const glowHex = channel === 'a' ? '#6beeff' : '#ffc65c';
    const scaleF = 0.68;
    const drop = (1 - raised) * 14 * this.tileScale;

    ctx.save();
    if (raised < 0.12) ctx.globalAlpha = 0.34;
    const inner = corners.map((c) => ({
      x: center.x + (c.x - center.x) * scaleF,
      y: center.y + (c.y - center.y) * scaleF + drop,
    }));

    // Side thickness lip
    ctx.fillStyle = '#4e5447';
    ctx.beginPath();
    ctx.moveTo(inner[3].x, inner[3].y);
    ctx.lineTo(inner[2].x, inner[2].y);
    ctx.lineTo(inner[2].x, inner[2].y + 8 * this.tileScale + raised * 5);
    ctx.lineTo(inner[3].x, inner[3].y + 8 * this.tileScale + raised * 5);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#363d35';
    ctx.beginPath();
    ctx.moveTo(inner[2].x, inner[2].y);
    ctx.lineTo(inner[1].x, inner[1].y);
    ctx.lineTo(inner[1].x, inner[1].y + 8 * this.tileScale + raised * 5);
    ctx.lineTo(inner[2].x, inner[2].y + 8 * this.tileScale + raised * 5);
    ctx.closePath();
    ctx.fill();

    // Top stone face
    ctx.beginPath();
    ctx.moveTo(inner[0].x, inner[0].y);
    ctx.lineTo(inner[1].x, inner[1].y);
    ctx.lineTo(inner[2].x, inner[2].y);
    ctx.lineTo(inner[3].x, inner[3].y);
    ctx.closePath();
    ctx.fillStyle = raised > 0.5 ? '#b3a785' : '#657a78';
    ctx.fill();
    ctx.strokeStyle = '#252a22';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Colored rune diamond marker (cyan for A, amber for B)
    const rim = corners.map((c) => ({
      x: center.x + (c.x - center.x) * 0.34,
      y: center.y + (c.y - center.y) * 0.34 + drop,
    }));
    ctx.beginPath();
    ctx.moveTo(rim[0].x, rim[0].y);
    ctx.lineTo(rim[1].x, rim[1].y);
    ctx.lineTo(rim[2].x, rim[2].y);
    ctx.lineTo(rim[3].x, rim[3].y);
    ctx.closePath();
    ctx.strokeStyle = glowHex;
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.restore();
  }

  private drawPressurePlate(
    ctx: CanvasRenderingContext2D,
    corners: [Pos, Pos, Pos, Pos],
    center: Pos,
    lit: boolean
  ): void {
    const pulse = Math.sin(this.time * 4.2) * 0.16 + 0.84;
    const outer = corners.map((c) => ({
      x: center.x + (c.x - center.x) * 0.72,
      y: center.y + (c.y - center.y) * 0.72,
    }));
    const inner = corners.map((c) => ({
      x: center.x + (c.x - center.x) * 0.44,
      y: center.y + (c.y - center.y) * 0.44,
    }));

    ctx.save();
    // Carved stone bezel pad matching the glowing plates in reference artwork
    ctx.beginPath();
    ctx.moveTo(outer[0].x, outer[0].y);
    ctx.lineTo(outer[1].x, outer[1].y);
    ctx.lineTo(outer[2].x, outer[2].y);
    ctx.lineTo(outer[3].x, outer[3].y);
    ctx.closePath();
    ctx.fillStyle = lit ? `rgba(116, 236, 255, ${0.72 * pulse})` : 'rgba(92, 108, 106, 0.76)';
    ctx.fill();
    ctx.strokeStyle = lit ? '#e8ffff' : '#35494a';
    ctx.lineWidth = lit ? 2.4 : 1.7;
    ctx.stroke();

    // Inner glowing cyan rune diamond
    ctx.beginPath();
    ctx.moveTo(inner[0].x, inner[0].y);
    ctx.lineTo(inner[1].x, inner[1].y);
    ctx.lineTo(inner[2].x, inner[2].y);
    ctx.lineTo(inner[3].x, inner[3].y);
    ctx.closePath();
    ctx.fillStyle = lit ? `rgba(232, 255, 255, ${0.85 * pulse})` : 'rgba(84, 198, 224, 0.34)';
    ctx.fill();
    ctx.strokeStyle = lit ? '#ffffff' : '#6ae0fa';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    if (lit) {
      const bloom = ctx.createRadialGradient(center.x, center.y, 4, center.x, center.y, 56 * this.tileScale);
      bloom.addColorStop(0, `rgba(130, 244, 255, ${0.58 * pulse})`);
      bloom.addColorStop(1, 'rgba(60, 200, 255, 0)');
      ctx.fillStyle = bloom;
      ctx.beginPath();
      ctx.ellipse(center.x, center.y, 56 * this.tileScale, 28 * this.tileScale, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawDoorSealPad(
    ctx: CanvasRenderingContext2D,
    _corners: [Pos, Pos, Pos, Pos],
    center: Pos,
    open: boolean,
    needsKey: boolean
  ): void {
    const pulse = Math.sin(this.time * 3.8) * 0.16 + 0.84;
    const rx = 32 * this.tileScale;
    const ry = 16 * this.tileScale;

    ctx.save();
    ctx.beginPath();
    ctx.ellipse(center.x, center.y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = open ? `rgba(255, 224, 130, ${0.42 * pulse})` : 'rgba(32, 62, 70, 0.42)';
    ctx.fill();
    ctx.strokeStyle = open ? '#fff0ad' : needsKey ? '#e5ae4a' : '#65dcf5';
    ctx.lineWidth = open ? 2.8 : 1.8;
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(center.x, center.y, rx * 0.56, ry * 0.56, 0, 0, Math.PI * 2);
    ctx.strokeStyle = open ? '#ffffff' : needsKey ? '#ffd178' : '#96edff';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    if (open) {
      const bloom = ctx.createRadialGradient(center.x, center.y, 2, center.x, center.y, rx * 1.9);
      bloom.addColorStop(0, `rgba(255, 234, 146, ${0.6 * pulse})`);
      bloom.addColorStop(1, 'rgba(92, 226, 255, 0)');
      ctx.fillStyle = bloom;
      ctx.beginPath();
      ctx.ellipse(center.x, center.y, rx * 1.9, ry * 1.9, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawConduits(
    ctx: CanvasRenderingContext2D,
    parsed: ParsedLevel,
    state: GameState
  ): void {
    const thresholdPt = this.uvToScreen(DOOR_THRESHOLD_UV.u, DOOR_THRESHOLD_UV.v);
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (let i = 0; i < parsed.conduits.length; i++) {
      const path = parsed.conduits[i];
      if (path.length < 2) continue;
      const active = isPlatePowered(state, parsed.plates[i]);

      ctx.beginPath();
      path.forEach((p, idx) => {
        const sp = this.isoToScreen(p.x, p.y);
        if (idx === 0) ctx.moveTo(sp.x, sp.y);
        else ctx.lineTo(sp.x, sp.y);
      });
      // Connect final doorPad smoothly up the steps to the real painted doorway!
      ctx.lineTo(thresholdPt.x, thresholdPt.y);

      ctx.strokeStyle = 'rgba(28, 42, 42, 0.72)';
      ctx.lineWidth = active ? 8 : 5;
      ctx.stroke();

      if (active) {
        ctx.strokeStyle = 'rgba(68, 222, 255, 0.45)';
        ctx.lineWidth = 11.5;
        ctx.stroke();
        ctx.strokeStyle = '#5ce8ff';
        ctx.lineWidth = 4.2;
        ctx.stroke();
        ctx.strokeStyle = '#ebffff';
        ctx.lineWidth = 1.6;
        ctx.stroke();

        ctx.save();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.8;
        ctx.setLineDash([7, 22]);
        ctx.lineDashOffset = -this.time * 54;
        ctx.stroke();
        ctx.restore();
      } else {
        ctx.strokeStyle = 'rgba(84, 178, 198, 0.42)';
        ctx.lineWidth = 2.1;
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  private drawLanternLinks(
    ctx: CanvasRenderingContext2D,
    parsed: ParsedLevel,
    state: GameState,
    strength: number
  ): void {
    ctx.save();
    const p = this.isoToScreen(this.playerDrawX, this.playerDrawY);
    const radius = ((1 - strength) * 290 + 38) * this.tileScale;
    ctx.strokeStyle = `rgba(255, 224, 128, ${strength * 0.72})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y - 4, radius, radius * 0.5, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.setLineDash([6, 8]);
    ctx.lineDashOffset = -this.time * 34;
    ctx.lineWidth = 2.2;
    for (const lever of parsed.levers) {
      const lp = this.isoToScreen(lever.x, lever.y);
      ctx.strokeStyle =
        lever.channel === 'a'
          ? `rgba(110, 234, 255, ${strength * 0.9})`
          : `rgba(255, 196, 88, ${strength * 0.9})`;
      for (let y = 0; y < parsed.height; y++) {
        for (let x = 0; x < parsed.width; x++) {
          if (isBridgeOrGate(parsed.tiles[y][x]) === lever.channel) {
            const tp = this.isoToScreen(x, y);
            ctx.beginPath();
            ctx.moveTo(lp.x, lp.y - 12);
            ctx.quadraticCurveTo((lp.x + tp.x) / 2, Math.min(lp.y, tp.y) - 48, tp.x, tp.y);
            ctx.stroke();
          }
        }
      }
    }

    if (parsed.keyPos && !state.hasKey) {
      const kp = this.isoToScreen(parsed.keyPos.x, parsed.keyPos.y);
      ctx.setLineDash([]);
      ctx.strokeStyle = `rgba(255, 224, 118, ${strength * 0.92})`;
      ctx.beginPath();
      ctx.ellipse(kp.x, kp.y, 34 * this.tileScale, 17 * this.tileScale, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawPaintedDoorEffects(
    ctx: CanvasRenderingContext2D,
    parsed: ParsedLevel,
    state: GameState
  ): void {
    const dp = this.uvToScreen(DOOR_CENTER_UV.u, DOOR_CENTER_UV.v);
    const pulse = Math.sin(this.time * 3.5) * 0.14 + 0.86;
    const isOpen = this.doorAnim;

    ctx.save();
    // Subtle golden keyhole glint while door awaits a Golden Key
    if (!state.doorOpen && state.levelHasKey && !state.hasKey) {
      const kg = ctx.createRadialGradient(dp.x, dp.y + 8 * this.tileScale, 2, dp.x, dp.y + 8 * this.tileScale, 28 * this.tileScale);
      kg.addColorStop(0, `rgba(255, 220, 110, ${0.65 * pulse})`);
      kg.addColorStop(1, 'rgba(255, 190, 60, 0)');
      ctx.fillStyle = kg;
      ctx.beginPath();
      ctx.arc(dp.x, dp.y + 8 * this.tileScale, 28 * this.tileScale, 0, Math.PI * 2);
      ctx.fill();
    }

    // Radiant golden portal opening across the REAL painted double doors!
    if (isOpen > 0.04) {
      const portalW = 54 * (this.bgW / 1376);
      const portalH = 86 * (this.bgH / 768);
      ctx.save();
      ctx.translate(dp.x, dp.y + 10 * (this.bgH / 768));
      ctx.transform(1, 0.42, 0, 1, 0, 0);

      const pGrad = ctx.createRadialGradient(0, -12, 4, 0, -10, portalH * 0.85);
      pGrad.addColorStop(0, `rgba(255, 250, 212, ${0.95 * isOpen})`);
      pGrad.addColorStop(0.5, `rgba(248, 200, 102, ${0.72 * isOpen})`);
      pGrad.addColorStop(1, 'rgba(242, 168, 56, 0)');
      ctx.fillStyle = pGrad;
      ctx.beginPath();
      ctx.ellipse(0, -6, portalW * 0.85, portalH * 0.72, 0, 0, Math.PI * 2);
      ctx.fill();

      // Grand Finale (Chapter 50) heartfelt silhouette of Elena waiting inside the glowing doorway!
      if (parsed.def.id === 50 && isOpen > 0.25) {
        ctx.globalAlpha = Math.min(1, (isOpen - 0.25) * 1.4);
        ctx.fillStyle = '#5a3d24';
        ctx.beginPath();
        ctx.ellipse(0, -24, 6.5, 8.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(-10, 24);
        ctx.lineTo(-7, -14);
        ctx.lineTo(7, -14);
        ctx.lineTo(12, 24);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      // Warm golden light spilling down the painted stone steps
      const th = this.uvToScreen(DOOR_THRESHOLD_UV.u, DOOR_THRESHOLD_UV.v);
      const spill = ctx.createRadialGradient(th.x, th.y, 4, th.x, th.y + 18, 150 * (this.bgW / 1376));
      spill.addColorStop(0, `rgba(255, 232, 145, ${0.42 * isOpen})`);
      spill.addColorStop(1, 'rgba(255, 200, 86, 0)');
      ctx.fillStyle = spill;
      ctx.beginPath();
      ctx.ellipse(th.x - 16, th.y + 12, 140 * (this.bgW / 1376), 72 * (this.bgH / 768), -0.25, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  private drawEntities(
    ctx: CanvasRenderingContext2D,
    parsed: ParsedLevel,
    state: GameState
  ): void {
    type DrawItem = { depth: number; fn: () => void };
    const items: DrawItem[] = [];

    for (let y = 0; y < parsed.height; y++) {
      for (let x = 0; x < parsed.width; x++) {
        const t = parsed.tiles[y][x];
        if (t === 'pillar_deco') {
          items.push({ depth: x + y + 0.05, fn: () => this.drawDecoPillar(ctx, x, y) });
        } else if (t === 'gate_a' || t === 'gate_a_inv' || t === 'gate_b' || t === 'gate_b_inv') {
          const ch = isBridgeOrGate(t)!;
          const isOpen = isTileOpenForWalk(t, state.channelA, state.channelB);
          items.push({ depth: x + y + 0.04, fn: () => this.drawRuneGate(ctx, x, y, ch, isOpen) });
        }
      }
    }

    for (const lever of parsed.levers) {
      items.push({
        depth: lever.x + lever.y + 0.06,
        fn: () =>
          this.drawLeverSprite(
            ctx,
            lever.x,
            lever.y,
            lever.channel,
            lever.channel === 'a' ? this.leverAnimA : this.leverAnimB
          ),
      });
    }

    if (parsed.keyPos && !state.hasKey) {
      const kp = parsed.keyPos;
      items.push({ depth: kp.x + kp.y + 0.08, fn: () => this.drawGoldenKey(ctx, kp.x, kp.y) });
    }

    for (let i = 0; i < this.blockDraw.length; i++) {
      const bd = this.blockDraw[i];
      const logical = state.blocks[i];
      const lit = parsed.plates.some((p) => p.x === logical.x && p.y === logical.y);
      items.push({ depth: bd.x + bd.y + 0.14, fn: () => this.drawRuneBlockSprite(ctx, bd.x, bd.y, lit) });
    }

    items.push({
      depth: this.playerDrawX + this.playerDrawY + 0.16,
      fn: () => this.drawHakanSprite(ctx, this.playerDrawX, this.playerDrawY, state.facing),
    });

    items.sort((a, b) => a.depth - b.depth);
    for (const it of items) it.fn();
  }

  private drawDecoPillar(ctx: CanvasRenderingContext2D, gx: number, gy: number): void {
    const p = this.isoToScreen(gx, gy);
    const s = this.tileScale;
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.34)';
    ctx.beginPath();
    ctx.ellipse(p.x + 6, p.y + 3, 24 * s, 12 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    // Weathered mossy ruin column matching artwork stone palette
    ctx.fillStyle = '#6f705c';
    ctx.strokeStyle = '#242920';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(p.x - 16 * s, p.y - 44 * s, 32 * s, 46 * s, 4);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#9e977b';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y - 44 * s, 16 * s, 8 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#759648';
    ctx.beginPath();
    ctx.ellipse(p.x - 5 * s, p.y - 45 * s, 8 * s, 4 * s, -0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawRuneGate(
    ctx: CanvasRenderingContext2D,
    gx: number,
    gy: number,
    channel: 'a' | 'b',
    isOpen: boolean
  ): void {
    const p = this.isoToScreen(gx, gy);
    const s = this.tileScale;
    const color = channel === 'a' ? '#63e8ff' : '#ffbf52';
    const rgba = channel === 'a' ? 'rgba(99, 232, 255,' : 'rgba(255, 191, 82,';

    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(s, s);

    const drawPost = (px: number, py: number) => {
      ctx.fillStyle = '#696b59';
      ctx.strokeStyle = '#252920';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(px - 6, py - (isOpen ? 14 : 42), 12, isOpen ? 16 : 44, 3);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(px, py - (isOpen ? 9 : 32), 2.8, 0, Math.PI * 2);
      ctx.fill();
    };
    drawPost(-24, -6);
    drawPost(24, 6);

    if (!isOpen) {
      const pulse = Math.sin(this.time * 5) * 0.16 + 0.72;
      const g = ctx.createLinearGradient(-24, -40, 24, 8);
      g.addColorStop(0, `${rgba}${0.2 * pulse})`);
      g.addColorStop(0.5, `${rgba}${0.46 * pulse})`);
      g.addColorStop(1, `${rgba}${0.2 * pulse})`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(-20, -38);
      ctx.lineTo(20, -24);
      ctx.lineTo(20, 6);
      ctx.lineTo(-20, -8);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = color;
      ctx.lineWidth = 2.4;
      for (let b = 0; b < 3; b++) {
        const yOff = b * 11;
        ctx.beginPath();
        ctx.moveTo(-20, -30 + yOff);
        ctx.lineTo(20, -16 + yOff);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  private drawLeverSprite(
    ctx: CanvasRenderingContext2D,
    gx: number,
    gy: number,
    channel: 'a' | 'b',
    anim: number
  ): void {
    const p = this.isoToScreen(gx, gy);
    const s = this.tileScale;
    const gemColor = channel === 'a' ? '#63e8ff' : '#ffbf52';

    ctx.save();
    ctx.translate(p.x, p.y);

    // Contact shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.beginPath();
    ctx.ellipse(2, 4 * s, 26 * s, 13 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    // Colored channel glow halo underneath lever base
    const g = ctx.createRadialGradient(0, 0, 2, 0, 0, 28 * s);
    g.addColorStop(0, channel === 'a' ? 'rgba(99, 232, 255, 0.38)' : 'rgba(255, 191, 82, 0.42)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, 0, 28 * s, 14 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    if (this.assets.lever) {
      const targetW = 60 * s;
      const ratio = this.assets.lever.height / this.assets.lever.width;
      const targetH = targetW * ratio;
      // Flip smoothly horizontally when lever state toggles!
      const flip = anim > 0.5 ? -1 : 1;
      const squash = Math.max(0.25, Math.abs(anim * 2 - 1));
      ctx.save();
      ctx.scale(flip * (0.85 + 0.15 * squash), 1);
      ctx.drawImage(
        this.assets.lever.canvas,
        -targetW / 2,
        -targetH * 0.72,
        targetW,
        targetH
      );
      ctx.restore();
    }

    // Channel gem dot clearly distinguishing Cyan (A) vs Amber (B) levers
    ctx.fillStyle = gemColor;
    ctx.strokeStyle = '#1b201b';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, 9 * s, 4.2 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }

  private drawGoldenKey(ctx: CanvasRenderingContext2D, gx: number, gy: number): void {
    const p = this.isoToScreen(gx, gy);
    const s = this.tileScale;
    const bob = Math.sin(this.time * 3.4) * 5;
    const pulse = Math.sin(this.time * 4.2) * 0.2 + 0.8;

    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(s, s);

    const g = ctx.createRadialGradient(0, 2, 2, 0, 2, 28);
    g.addColorStop(0, `rgba(255, 214, 96, ${0.52 * pulse})`);
    g.addColorStop(1, 'rgba(255, 190, 60, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, 2, 28, 14, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.translate(0, -24 + bob);
    ctx.rotate(-0.35 + Math.sin(this.time * 2.1) * 0.08);
    ctx.strokeStyle = '#2d1e0a';
    ctx.lineWidth = 6.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-12, 0);
    ctx.lineTo(14, 0);
    ctx.moveTo(9, 0);
    ctx.lineTo(9, 8);
    ctx.moveTo(14, 0);
    ctx.lineTo(14, 6);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(-16, 0, 7, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#ffd96e';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(-12, 0);
    ctx.lineTo(14, 0);
    ctx.moveTo(9, 0);
    ctx.lineTo(9, 8);
    ctx.moveTo(14, 0);
    ctx.lineTo(14, 6);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(-16, 0, 7, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  private drawRuneBlockSprite(
    ctx: CanvasRenderingContext2D,
    gx: number,
    gy: number,
    lit: boolean
  ): void {
    const p = this.isoToScreen(gx, gy);
    const s = this.tileScale;
    const pulse = Math.sin(this.time * 4.5) * 0.14 + 0.86;

    ctx.save();
    ctx.translate(p.x, p.y);

    // Contact shadow anchored to floor
    ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
    ctx.beginPath();
    ctx.ellipse(6 * s, 4 * s, 30 * s, 14 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    // Glowing cyan aura beneath pillar when seated on a Pressure Plate!
    if (lit) {
      const aura = ctx.createRadialGradient(0, 0, 4, 0, -10 * s, 56 * s);
      aura.addColorStop(0, `rgba(120, 244, 255, ${0.65 * pulse})`);
      aura.addColorStop(1, 'rgba(60, 200, 255, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.ellipse(0, 0, 56 * s, 28 * s, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    if (this.assets.pillar) {
      const targetH = 112 * s;
      const ratio = this.assets.pillar.width / this.assets.pillar.height;
      const targetW = targetH * ratio;
      if (lit) {
        ctx.filter = `brightness(${1.12 + pulse * 0.08}) drop-shadow(0 0 10px rgba(96, 236, 255, 0.8))`;
      }
      ctx.drawImage(
        this.assets.pillar.canvas,
        -targetW / 2,
        -targetH * 0.86,
        targetW,
        targetH
      );
      ctx.filter = 'none';
    }

    ctx.restore();
  }

  private drawHakanSprite(
    ctx: CanvasRenderingContext2D,
    gx: number,
    gy: number,
    facing: GameState['facing']
  ): void {
    const p = this.isoToScreen(gx, gy);
    const s = this.tileScale;
    const bob = Math.abs(Math.sin(this.playerWalkPhase)) * -5 * s;
    const tilt = Math.sin(this.playerWalkPhase) * 0.04;
    const flipX = facing === 'left' || facing === 'down' ? -1 : 1;
    const flicker = 0.92 + Math.sin(this.time * 9.5) * 0.05 + Math.cos(this.time * 15) * 0.03;

    ctx.save();
    ctx.translate(p.x, p.y);

    // Real-time warm golden lantern glow pooling directly onto the painted flagstones!
    const lampX = flipX * 26 * s;
    const floorGlow = ctx.createRadialGradient(lampX * 0.65, 2, 2, lampX * 0.35, 0, 78 * s);
    floorGlow.addColorStop(0, `rgba(255, 224, 126, ${0.52 * flicker})`);
    floorGlow.addColorStop(0.45, `rgba(244, 178, 66, ${0.24 * flicker})`);
    floorGlow.addColorStop(1, 'rgba(244, 168, 46, 0)');
    ctx.fillStyle = floorGlow;
    ctx.beginPath();
    ctx.ellipse(lampX * 0.35, 2, 78 * s, 40 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    // Soft grounded shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
    ctx.beginPath();
    ctx.ellipse(0, 3 * s, 20 * s, 9 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    if (this.assets.hakan) {
      const targetH = 104 * s;
      const ratio = this.assets.hakan.width / this.assets.hakan.height;
      const targetW = targetH * ratio;
      ctx.save();
      ctx.translate(0, bob);
      ctx.scale(flipX, 1);
      ctx.rotate(tilt);
      ctx.drawImage(
        this.assets.hakan.canvas,
        -targetW * 0.45,
        -targetH * 0.9,
        targetW,
        targetH
      );
      ctx.restore();
    }

    // Subtle live glowing core overlay right on Hakan's golden lantern
    const lGlow = ctx.createRadialGradient(lampX, -38 * s + bob, 2, lampX, -38 * s + bob, 32 * s);
    lGlow.addColorStop(0, `rgba(255, 244, 188, ${0.58 * flicker})`);
    lGlow.addColorStop(1, 'rgba(255, 190, 62, 0)');
    ctx.fillStyle = lGlow;
    ctx.beginPath();
    ctx.arc(lampX, -38 * s + bob, 32 * s, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  private updateAndDrawParticles(ctx: CanvasRenderingContext2D, dt: number): void {
    ctx.save();
    for (const ff of this.fireflies) {
      const base = this.uvToScreen(ff.u, ff.v);
      const x = base.x + Math.sin(this.time * ff.speed + ff.phase) * ff.amp;
      const y = base.y + Math.cos(this.time * ff.speed * 0.8 + ff.phase) * ff.amp * 0.65;
      const alpha = 0.25 + 0.6 * (Math.sin(this.time * (1.8 + ff.speed) + ff.phase) * 0.5 + 0.5);
      const g = ctx.createRadialGradient(x, y, 0.5, x, y, ff.size * 4.5);
      g.addColorStop(0, `rgba(255, 240, 165, ${alpha})`);
      g.addColorStop(0.45, `rgba(255, 206, 86, ${alpha * 0.42})`);
      g.addColorStop(1, 'rgba(255, 200, 60, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, ff.size * 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life += dt;
      if (pt.life >= pt.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += 60 * dt;
      const a = 1 - pt.life / pt.maxLife;
      ctx.globalAlpha = a;
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size * a + 0.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawInteractPrompt(ctx: CanvasRenderingContext2D, prompt: InteractPrompt): void {
    const p = this.isoToScreen(prompt.worldX, prompt.worldY);
    const bob = Math.sin(this.time * 4.2) * 3;
    const py =
      prompt.kind === 'push'
        ? p.y - 114 * this.tileScale + bob
        : prompt.kind === 'door'
        ? p.y - 94 * this.tileScale + bob
        : p.y - 68 * this.tileScale + bob;

    const label = prompt.blockedReason ? prompt.blockedReason : prompt.label;

    ctx.save();
    ctx.font = '600 12px "DM Sans", sans-serif';
    const textW = ctx.measureText(label).width;
    const keyBoxW = 22;
    const padX = 10;
    const totalW = padX + keyBoxW + 8 + textW + padX;
    const totalH = 30;
    const rx = p.x - totalW / 2;
    const ry = py - totalH / 2;

    ctx.fillStyle = 'rgba(20, 22, 19, 0.90)';
    ctx.strokeStyle = prompt.blockedReason
      ? '#d66e56'
      : prompt.kind === 'lever' && prompt.channel === 'b'
      ? '#e6b152'
      : '#b9aa83';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(rx, ry, totalW, totalH, 6);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = 'rgba(240, 232, 206, 0.14)';
    ctx.strokeStyle = '#efe5c8';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(rx + padX, ry + 5, keyBoxW, 20, 4);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#fff5d8';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(prompt.key, rx + padX + keyBoxW / 2, ry + totalH / 2 + 0.5);

    ctx.textAlign = 'left';
    ctx.fillStyle = prompt.blockedReason ? '#ffc2b3' : '#f7f0dc';
    ctx.fillText(label, rx + padX + keyBoxW + 8, ry + totalH / 2 + 0.5);
    ctx.restore();
  }

  private drawToast(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    text: string,
    alpha: number
  ): void {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = '600 13px "DM Sans", sans-serif';
    const tw = ctx.measureText(text).width;
    const bw = tw + 28;
    const bh = 34;
    const bx = w / 2 - bw / 2;
    const by = h - 108;

    ctx.fillStyle = 'rgba(32, 22, 18, 0.92)';
    ctx.strokeStyle = '#d98a5f';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, 6);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffdfc4';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, w / 2, by + bh / 2);
    ctx.restore();
  }
}
