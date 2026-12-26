import type {
  Direction,
  GameState,
  InteractPrompt,
  LevelDef,
  ParsedLevel,
  Pos,
  TileKind,
  UndoSnapshot,
} from './types.ts';

export const DIR_DELTA: Record<Direction, Pos> = {
  // Visual isometric mapping:
  // screenX = (x - y) * tw/2, screenY = (x + y) * th/2
  // up (NW, toward back-left)  = (0, -1) goes up-right | (-1, 0) goes up-left
  up: { x: 0, y: -1 }, // Up-Right visually (W / ArrowUp moves toward the grand door)
  down: { x: 0, y: 1 }, // Down-Left visually (S / ArrowDown)
  left: { x: -1, y: 0 }, // Up-Left visually (A / ArrowLeft)
  right: { x: 1, y: 0 }, // Down-Right visually (D / ArrowRight)
};

export function dirFromDelta(dx: number, dy: number): Direction | null {
  if (dx === 0 && dy === -1) return 'up';
  if (dx === 0 && dy === 1) return 'down';
  if (dx === -1 && dy === 0) return 'left';
  if (dx === 1 && dy === 0) return 'right';
  return null;
}

function charToTile(ch: string): TileKind {
  switch (ch) {
    case '.':
    case ' ':
      return 'void';
    case '~':
      return 'water';
    case '#':
      return 'stone';
    case 'm':
      return 'moss';
    case 'P':
    case 'B':
    case 'K':
    case 'L':
      return 'stone';
    case 'O':
    case '*': // plate starting with a block already on it
      return 'plate';
    case 'D':
      return 'door_pad';
    case 'a':
      return 'bridge_a';
    case 'A':
      return 'bridge_a_inv';
    case 'b':
      return 'bridge_b';
    case 'G':
      return 'bridge_b_inv';
    case 'c':
      return 'gate_a';
    case 'C':
      return 'gate_a_inv';
    case 'e':
      return 'gate_b';
    case 'E':
      return 'gate_b_inv';
    case 'T':
      return 'pillar_deco';
    default:
      return 'void';
  }
}

export function parseLevel(def: LevelDef): ParsedLevel {
  const height = def.grid.length;
  const width = Math.max(...def.grid.map((r) => r.length));
  const tiles: TileKind[][] = [];
  let playerStart: Pos = { x: 1, y: 1 };
  const blockStarts: Pos[] = [];
  const plates: Pos[] = [];
  let doorPad: Pos = { x: 1, y: 0 };
  let keyPos: Pos | null = null;

  for (let y = 0; y < height; y++) {
    const row: TileKind[] = [];
    const line = def.grid[y];
    for (let x = 0; x < width; x++) {
      const ch = x < line.length ? line[x] : '.';
      const tile = charToTile(ch);
      row.push(tile);

      if (ch === 'P') playerStart = { x, y };
      else if (ch === 'B') blockStarts.push({ x, y });
      else if (ch === '*') {
        blockStarts.push({ x, y });
        plates.push({ x, y });
      } else if (ch === 'O') plates.push({ x, y });
      else if (ch === 'D') doorPad = { x, y };
      else if (ch === 'K') keyPos = { x, y };
    }
    tiles.push(row);
  }

  // Precompute carved rune conduits on stone floor from each plate to the doorPad
  const conduits = plates.map((plate) => findConduitPath(tiles, width, height, plate, doorPad));

  return {
    def,
    width,
    height,
    tiles,
    playerStart,
    blockStarts,
    plates,
    doorPad,
    keyPos,
    levers: def.levers,
    conduits,
  };
}

function findConduitPath(
  tiles: TileKind[][],
  width: number,
  height: number,
  start: Pos,
  goal: Pos
): Pos[] {
  const key = (p: Pos) => `${p.x},${p.y}`;
  const queue: Pos[] = [start];
  const prev = new Map<string, Pos | null>();
  prev.set(key(start), null);

  const isConduitFloor = (x: number, y: number): boolean => {
    if (x < 0 || y < 0 || x >= width || y >= height) return false;
    const t = tiles[y][x];
    return t !== 'void' && t !== 'water' && t !== 'pillar_deco';
  };

  // Fallback allowing bridges/gates first, otherwise allow any non-void tile
  let found = false;
  while (queue.length > 0) {
    const cur = queue.shift()!;
    if (cur.x === goal.x && cur.y === goal.y) {
      found = true;
      break;
    }
    const dirs = [
      { x: 0, y: -1 },
      { x: 1, y: 0 },
      { x: -1, y: 0 },
      { x: 0, y: 1 },
    ];
    for (const d of dirs) {
      const nx = cur.x + d.x;
      const ny = cur.y + d.y;
      const nk = `${nx},${ny}`;
      if (!prev.has(nk) && isConduitFloor(nx, ny)) {
        prev.set(nk, cur);
        queue.push({ x: nx, y: ny });
      }
    }
  }

  if (!found) {
    // Allow crossing water visually if isolated island plate (energy arc across canal)
    const q2: Pos[] = [start];
    const p2 = new Map<string, Pos | null>();
    p2.set(key(start), null);
    while (q2.length > 0) {
      const cur = q2.shift()!;
      if (cur.x === goal.x && cur.y === goal.y) {
        const out: Pos[] = [];
        let node: Pos | null = goal;
        while (node) {
          out.unshift(node);
          node = p2.get(key(node)) ?? null;
        }
        return out;
      }
      for (const d of [
        { x: 0, y: -1 },
        { x: 1, y: 0 },
        { x: -1, y: 0 },
        { x: 0, y: 1 },
      ]) {
        const nx = cur.x + d.x;
        const ny = cur.y + d.y;
        const nk = `${nx},${ny}`;
        if (nx >= 0 && ny >= 0 && nx < width && ny < height && !p2.has(nk) && tiles[ny][nx] !== 'void') {
          p2.set(nk, cur);
          q2.push({ x: nx, y: ny });
        }
      }
    }
    return [start, goal];
  }

  const path: Pos[] = [];
  let node: Pos | null = goal;
  while (node) {
    path.unshift(node);
    node = prev.get(key(node)) ?? null;
  }
  return path;
}

export function createInitialState(parsed: ParsedLevel): GameState {
  const state: GameState = {
    levelId: parsed.def.id,
    player: { ...parsed.playerStart },
    facing: 'up',
    blocks: parsed.blockStarts.map((b) => ({ ...b })),
    channelA: parsed.def.initialChannelA,
    channelB: parsed.def.initialChannelB,
    hasKey: false,
    levelHasKey: parsed.keyPos !== null,
    moves: 0,
    doorOpen: false,
    completed: false,
    undoStack: [],
  };
  state.doorOpen = checkDoorOpen(parsed, state);
  return state;
}

export function isTileOpenForWalk(
  tile: TileKind,
  channelA: boolean,
  channelB: boolean
): boolean {
  switch (tile) {
    case 'void':
    case 'water':
    case 'pillar_deco':
      return false;
    case 'stone':
    case 'moss':
    case 'plate':
    case 'door_pad':
      return true;
    case 'bridge_a':
    case 'gate_a':
      return channelA;
    case 'bridge_a_inv':
    case 'gate_a_inv':
      return !channelA;
    case 'bridge_b':
    case 'gate_b':
      return channelB;
    case 'bridge_b_inv':
    case 'gate_b_inv':
      return !channelB;
  }
}

export function isBridgeOrGate(tile: TileKind): 'a' | 'b' | null {
  if (tile === 'bridge_a' || tile === 'bridge_a_inv' || tile === 'gate_a' || tile === 'gate_a_inv') return 'a';
  if (tile === 'bridge_b' || tile === 'bridge_b_inv' || tile === 'gate_b' || tile === 'gate_b_inv') return 'b';
  return null;
}

export function getTile(parsed: ParsedLevel, x: number, y: number): TileKind {
  if (x < 0 || y < 0 || x >= parsed.width || y >= parsed.height) return 'void';
  return parsed.tiles[y][x];
}

export function getBlockIndexAt(state: GameState, x: number, y: number): number {
  return state.blocks.findIndex((b) => b.x === x && b.y === y);
}

export function getLeverAt(parsed: ParsedLevel, x: number, y: number) {
  return parsed.levers.find((l) => l.x === x && l.y === y) ?? null;
}

export function getPoweredPlatesCount(parsed: ParsedLevel, state: GameState): number {
  let count = 0;
  for (const plate of parsed.plates) {
    if (getBlockIndexAt(state, plate.x, plate.y) !== -1) count++;
  }
  return count;
}

export function isPlatePowered(state: GameState, plate: Pos): boolean {
  return getBlockIndexAt(state, plate.x, plate.y) !== -1;
}

export function checkDoorOpen(parsed: ParsedLevel, state: GameState): boolean {
  const allPlates = parsed.plates.every((p) => getBlockIndexAt(state, p.x, p.y) !== -1);
  const keyOk = !state.levelHasKey || state.hasKey;
  return allPlates && keyOk;
}

export function canToggleLever(
  parsed: ParsedLevel,
  state: GameState,
  channel: 'a' | 'b'
): { ok: boolean; reason?: string } {
  const nextA = channel === 'a' ? !state.channelA : state.channelA;
  const nextB = channel === 'b' ? !state.channelB : state.channelB;

  const pTile = getTile(parsed, state.player.x, state.player.y);
  if (!isTileOpenForWalk(pTile, nextA, nextB)) {
    return { ok: false, reason: 'Önce köprüden çekil' };
  }
  for (const b of state.blocks) {
    const bt = getTile(parsed, b.x, b.y);
    if (!isTileOpenForWalk(bt, nextA, nextB)) {
      return { ok: false, reason: 'Sütun geçidin üzerinde' };
    }
  }
  return { ok: true };
}

function makeSnapshot(state: GameState): UndoSnapshot {
  return {
    player: { ...state.player },
    facing: state.facing,
    blocks: state.blocks.map((b) => ({ ...b })),
    channelA: state.channelA,
    channelB: state.channelB,
    hasKey: state.hasKey,
    moves: state.moves,
  };
}

export type ActionEvent =
  | { type: 'blocked' }
  | { type: 'step'; pickedKey: boolean; completed: boolean; doorJustOpened: boolean }
  | { type: 'push'; blockIndex: number; plateLit: boolean; plateUnlit: boolean; doorJustOpened: boolean }
  | { type: 'lever'; channel: 'a' | 'b'; active: boolean }
  | { type: 'lever_blocked'; reason: string }
  | { type: 'undo' };

export function stepMove(
  parsed: ParsedLevel,
  state: GameState,
  dir: Direction,
  allowAutoPush = true
): { state: GameState; event: ActionEvent } {
  if (state.completed) return { state, event: { type: 'blocked' } };

  const d = DIR_DELTA[dir];
  const nx = state.player.x + d.x;
  const ny = state.player.y + d.y;
  const targetTile = getTile(parsed, nx, ny);

  if (!isTileOpenForWalk(targetTile, state.channelA, state.channelB)) {
    return { state: { ...state, facing: dir }, event: { type: 'blocked' } };
  }

  // Cannot walk directly through a lever pedestal? Actually allow walking on a lever tile?
  // Better: levers sit on stone tiles as compact floor mechanisms Hakan stands beside OR steps on!
  // Preventing stepping directly onto the lever keeps it crystal clear & matching the screenshot.
  if (getLeverAt(parsed, nx, ny)) {
    return { state: { ...state, facing: dir }, event: { type: 'blocked' } };
  }

  const bIdx = getBlockIndexAt(state, nx, ny);
  if (bIdx !== -1) {
    if (!allowAutoPush) {
      return { state: { ...state, facing: dir }, event: { type: 'blocked' } };
    }
    return tryPushBlock(parsed, state, dir);
  }

  const snapshot = makeSnapshot(state);
  let hasKey = state.hasKey;
  let pickedKey = false;
  if (parsed.keyPos && !hasKey && parsed.keyPos.x === nx && parsed.keyPos.y === ny) {
    hasKey = true;
    pickedKey = true;
  }

  const nextState: GameState = {
    ...state,
    player: { x: nx, y: ny },
    facing: dir,
    hasKey,
    moves: state.moves + 1,
    undoStack: [...state.undoStack.slice(-149), snapshot],
  };

  const doorOpen = checkDoorOpen(parsed, nextState);
  const doorJustOpened = doorOpen && !state.doorOpen;
  nextState.doorOpen = doorOpen;

  if (doorOpen && nx === parsed.doorPad.x && ny === parsed.doorPad.y) {
    nextState.completed = true;
  }

  return {
    state: nextState,
    event: {
      type: 'step',
      pickedKey,
      completed: nextState.completed,
      doorJustOpened,
    },
  };
}

export function tryPushBlock(
  parsed: ParsedLevel,
  state: GameState,
  dir: Direction
): { state: GameState; event: ActionEvent } {
  if (state.completed) return { state, event: { type: 'blocked' } };

  const d = DIR_DELTA[dir];
  const bx = state.player.x + d.x;
  const by = state.player.y + d.y;
  const bIdx = getBlockIndexAt(state, bx, by);
  if (bIdx === -1) {
    return { state: { ...state, facing: dir }, event: { type: 'blocked' } };
  }

  const tx = bx + d.x;
  const ty = by + d.y;
  const destTile = getTile(parsed, tx, ty);

  // Blocks cannot sit on door_pad, void, water, pillar_deco, levers, or closed bridges/gates, or key tile
  if (
    !isTileOpenForWalk(destTile, state.channelA, state.channelB) ||
    destTile === 'door_pad' ||
    getBlockIndexAt(state, tx, ty) !== -1 ||
    getLeverAt(parsed, tx, ty) !== null
  ) {
    return { state: { ...state, facing: dir }, event: { type: 'blocked' } };
  }

  const wasOnPlate = parsed.plates.some((p) => p.x === bx && p.y === by);
  const isNowOnPlate = parsed.plates.some((p) => p.x === tx && p.y === ty);

  const snapshot = makeSnapshot(state);
  const nextBlocks = state.blocks.map((b, i) => (i === bIdx ? { x: tx, y: ty } : { ...b }));
  let hasKey = state.hasKey;
  if (parsed.keyPos && !hasKey && parsed.keyPos.x === bx && parsed.keyPos.y === by) {
    hasKey = true;
  }

  const nextState: GameState = {
    ...state,
    player: { x: bx, y: by },
    facing: dir,
    blocks: nextBlocks,
    hasKey,
    moves: state.moves + 1,
    undoStack: [...state.undoStack.slice(-149), snapshot],
  };

  const doorOpen = checkDoorOpen(parsed, nextState);
  const doorJustOpened = doorOpen && !state.doorOpen;
  nextState.doorOpen = doorOpen;

  return {
    state: nextState,
    event: {
      type: 'push',
      blockIndex: bIdx,
      plateLit: isNowOnPlate && !wasOnPlate,
      plateUnlit: wasOnPlate && !isNowOnPlate,
      doorJustOpened,
    },
  };
}

export function interactWithNearby(
  parsed: ParsedLevel,
  state: GameState
): { state: GameState; event: ActionEvent } | null {
  if (state.completed) return null;

  const prompt = getInteractPrompt(parsed, state);
  if (!prompt) return null;

  if (prompt.kind === 'push' && prompt.dir) {
    return tryPushBlock(parsed, state, prompt.dir);
  }

  if (prompt.kind === 'lever' && prompt.channel) {
    const check = canToggleLever(parsed, state, prompt.channel);
    if (!check.ok) {
      return {
        state,
        event: { type: 'lever_blocked', reason: check.reason ?? 'Geçit dolu' },
      };
    }
    const snapshot = makeSnapshot(state);
    const nextA = prompt.channel === 'a' ? !state.channelA : state.channelA;
    const nextB = prompt.channel === 'b' ? !state.channelB : state.channelB;
    const nextState: GameState = {
      ...state,
      channelA: nextA,
      channelB: nextB,
      moves: state.moves + 1,
      undoStack: [...state.undoStack.slice(-149), snapshot],
    };
    return {
      state: nextState,
      event: {
        type: 'lever',
        channel: prompt.channel,
        active: prompt.channel === 'a' ? nextA : nextB,
      },
    };
  }

  if (prompt.kind === 'door' && state.doorOpen) {
    return {
      state: { ...state, completed: true },
      event: { type: 'step', pickedKey: false, completed: true, doorJustOpened: false },
    };
  }

  return null;
}

export function undoMove(parsed: ParsedLevel, state: GameState): GameState | null {
  if (state.undoStack.length === 0) return null;
  const last = state.undoStack[state.undoStack.length - 1];
  const next: GameState = {
    ...state,
    player: { ...last.player },
    facing: last.facing,
    blocks: last.blocks.map((b) => ({ ...b })),
    channelA: last.channelA,
    channelB: last.channelB,
    hasKey: last.hasKey,
    moves: last.moves,
    completed: false,
    undoStack: state.undoStack.slice(0, -1),
  };
  next.doorOpen = checkDoorOpen(parsed, next);
  return next;
}

export function getInteractPrompt(
  parsed: ParsedLevel,
  state: GameState
): InteractPrompt | null {
  if (state.completed) return null;

  // Priority 1: Standing on doorPad while door is open
  if (
    state.doorOpen &&
    state.player.x === parsed.doorPad.x &&
    state.player.y === parsed.doorPad.y
  ) {
    return {
      key: 'E',
      label: 'KAPIYI AÇ',
      worldX: parsed.doorPad.x,
      worldY: parsed.doorPad.y,
      kind: 'door',
    };
  }

  // Priority 2: Facing direction block or lever
  const dirsToCheck: Direction[] = [
    state.facing,
    ...(['up', 'right', 'down', 'left'] as Direction[]).filter((d) => d !== state.facing),
  ];

  // Check facing direction first for pushable block
  for (const dir of dirsToCheck) {
    const d = DIR_DELTA[dir];
    const tx = state.player.x + d.x;
    const ty = state.player.y + d.y;
    const bIdx = getBlockIndexAt(state, tx, ty);
    if (bIdx !== -1) {
      const destX = tx + d.x;
      const destY = ty + d.y;
      const destTile = getTile(parsed, destX, destY);
      const canPush =
        isTileOpenForWalk(destTile, state.channelA, state.channelB) &&
        destTile !== 'door_pad' &&
        getBlockIndexAt(state, destX, destY) === -1 &&
        getLeverAt(parsed, destX, destY) === null;
      if (canPush) {
        return {
          key: 'E',
          label: 'BLOKU İT',
          worldX: tx,
          worldY: ty,
          kind: 'push',
          dir,
        };
      }
    }
  }

  // Check adjacent lever
  for (const dir of dirsToCheck) {
    const d = DIR_DELTA[dir];
    const tx = state.player.x + d.x;
    const ty = state.player.y + d.y;
    const lever = getLeverAt(parsed, tx, ty);
    if (lever) {
      const check = canToggleLever(parsed, state, lever.channel);
      return {
        key: 'E',
        label: lever.channel === 'a' ? 'MAVİ KOLU ÇEVİR' : 'SARI KOLU ÇEVİR',
        worldX: tx,
        worldY: ty,
        kind: 'lever',
        channel: lever.channel,
        blockedReason: check.ok ? undefined : check.reason,
      };
    }
  }

  return null;
}
