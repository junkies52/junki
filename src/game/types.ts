export type Direction = 'up' | 'down' | 'left' | 'right';

export type TileKind =
  | 'void'
  | 'water'
  | 'stone'
  | 'moss'
  | 'door_pad'
  | 'plate'
  | 'bridge_a'
  | 'bridge_a_inv'
  | 'bridge_b'
  | 'bridge_b_inv'
  | 'gate_a'
  | 'gate_a_inv'
  | 'gate_b'
  | 'gate_b_inv'
  | 'pillar_deco';

export type Channel = 'a' | 'b';

export interface Pos {
  x: number;
  y: number;
}

export interface LeverDef {
  id: string;
  x: number;
  y: number;
  channel: Channel;
}

export interface ElenaLetter {
  title: string;
  dateLine: string;
  salutation: string;
  paragraphs: string[];
  signature: string;
}

export interface SceneryWaterfall {
  /** Edge position in grid coordinates where water pours down */
  side: 'left' | 'right' | 'back_left' | 'back_right';
  x: number;
  y: number;
  height?: number;
  width?: number;
}

export interface LevelDef {
  id: number;
  chapterRoman: string;
  name: string;
  subtitle: string;
  tip: string;
  /** ASCII map for ultra-clear authoring and visual layout verification */
  grid: string[];
  levers: LeverDef[];
  /** Starting state for channel A (cyan) and channel B (amber) */
  initialChannelA: boolean;
  initialChannelB: boolean;
  /** Optimal move count verified by BFS solver */
  parMoves: number;
  /** Door orientation: always on a back-right edge facing +y (down-left) or back-left edge facing +x */
  doorFacing: 'sw' | 'se';
  /** Ambient lighting tone per chapter for subtle progression through the temple */
  atmosphere: 'dawn' | 'mist' | 'emerald' | 'amber' | 'twilight' | 'sanctuary';
  /** Decorative waterfall placements around the sanctuary perimeter */
  waterfalls: SceneryWaterfall[];
  /** Elena's heartfelt letter revealed on clearing this chapter */
  letter: ElenaLetter;
}

export interface UndoSnapshot {
  player: Pos;
  facing: Direction;
  blocks: Pos[];
  channelA: boolean;
  channelB: boolean;
  hasKey: boolean;
  moves: number;
}

export interface GameState {
  levelId: number;
  player: Pos;
  facing: Direction;
  blocks: Pos[];
  channelA: boolean;
  channelB: boolean;
  hasKey: boolean;
  levelHasKey: boolean;
  moves: number;
  doorOpen: boolean;
  completed: boolean;
  undoStack: UndoSnapshot[];
}

export interface ParsedLevel {
  def: LevelDef;
  width: number;
  height: number;
  tiles: TileKind[][];
  playerStart: Pos;
  blockStarts: Pos[];
  plates: Pos[];
  doorPad: Pos;
  keyPos: Pos | null;
  levers: LeverDef[];
  /** Precomputed floor conduits (list of tile coordinate paths from each plate to doorPad) */
  conduits: Pos[][];
}

export interface InteractPrompt {
  key: string;
  label: string;
  worldX: number;
  worldY: number;
  kind: 'push' | 'lever' | 'door' | 'key';
  channel?: Channel;
  dir?: Direction;
  blockedReason?: string;
}

export interface ProgressSave {
  highestUnlocked: number;
  unlockedLetters: number[];
  bestMoves: Record<number, number>;
  muted: boolean;
}
