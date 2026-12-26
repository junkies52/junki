import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Undo2, RotateCcw, BookOpen, Volume2, VolumeX } from 'lucide-react';
import { sanctuaryAudio } from './game/audio.ts';
import {
  createInitialState,
  DIR_DELTA,
  dirFromDelta,
  getBlockIndexAt,
  getInteractPrompt,
  getLeverAt,
  getPoweredPlatesCount,
  getTile,
  interactWithNearby,
  isTileOpenForWalk,
  parseLevel,
  stepMove,
  undoMove,
} from './game/engine.ts';
import { LEVELS } from './game/levels.ts';
import { SanctuaryRenderer } from './game/renderer.ts';
import type { Direction, GameState, ParsedLevel, ProgressSave } from './game/types.ts';
import { JournalModal } from './components/JournalModal.tsx';
import { LetterModal } from './components/LetterModal.tsx';
import { PortraitMedallion } from './components/PortraitMedallion.tsx';
import { ReunionEnding } from './components/ReunionEnding.tsx';
import { TitleScreen } from './components/TitleScreen.tsx';

const SAVE_KEY = 'elenaya_mektuplar_save_v1';

type ScreenMode = 'TITLE' | 'PLAYING' | 'LETTER_COMPLETE' | 'LETTER_READ' | 'JOURNAL' | 'ENDING';

function loadSave(): ProgressSave {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) {
      return { highestUnlocked: 1, unlockedLetters: [], bestMoves: {}, muted: false };
    }
    const parsed = JSON.parse(raw) as Partial<ProgressSave>;
    return {
      highestUnlocked: Math.max(1, Math.min(LEVELS.length, Number(parsed.highestUnlocked) || 1)),
      unlockedLetters: Array.isArray(parsed.unlockedLetters) ? parsed.unlockedLetters : [],
      bestMoves: parsed.bestMoves && typeof parsed.bestMoves === 'object' ? parsed.bestMoves : {},
      muted: Boolean(parsed.muted),
    };
  } catch {
    return { highestUnlocked: 1, unlockedLetters: [], bestMoves: {}, muted: false };
  }
}

function writeSave(save: ProgressSave): void {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(save));
  } catch {
    // Ignore storage quota issues
  }
}

function findWalkPath(
  parsed: ParsedLevel,
  state: GameState,
  goalX: number,
  goalY: number
): Direction[] {
  const sx = state.player.x;
  const sy = state.player.y;
  if (sx === goalX && sy === goalY) return [];
  if (goalX < 0 || goalY < 0 || goalX >= parsed.width || goalY >= parsed.height) return [];

  const targetTile = getTile(parsed, goalX, goalY);
  if (
    !isTileOpenForWalk(targetTile, state.channelA, state.channelB) ||
    getBlockIndexAt(state, goalX, goalY) !== -1 ||
    getLeverAt(parsed, goalX, goalY) !== null
  ) {
    return [];
  }

  const dirs: Direction[] = ['up', 'right', 'down', 'left'];
  const startKey = `${sx},${sy}`;
  const goalKey = `${goalX},${goalY}`;
  const queue: Array<{ x: number; y: number }> = [{ x: sx, y: sy }];
  const prev = new Map<string, { from: string; dir: Direction } | null>();
  prev.set(startKey, null);

  let found = false;
  while (queue.length > 0) {
    const cur = queue.shift()!;
    const ck = `${cur.x},${cur.y}`;
    if (ck === goalKey) {
      found = true;
      break;
    }
    for (const dir of dirs) {
      const d = DIR_DELTA[dir];
      const nx = cur.x + d.x;
      const ny = cur.y + d.y;
      const nk = `${nx},${ny}`;
      if (prev.has(nk)) continue;
      if (nx < 0 || ny < 0 || nx >= parsed.width || ny >= parsed.height) continue;
      const tile = getTile(parsed, nx, ny);
      if (!isTileOpenForWalk(tile, state.channelA, state.channelB)) continue;
      if (getBlockIndexAt(state, nx, ny) !== -1) continue;
      if (getLeverAt(parsed, nx, ny) !== null) continue;
      prev.set(nk, { from: ck, dir });
      queue.push({ x: nx, y: ny });
    }
  }

  if (!found) return [];
  const path: Direction[] = [];
  let cursor = goalKey;
  while (cursor !== startKey) {
    const step = prev.get(cursor);
    if (!step) break;
    path.unshift(step.dir);
    cursor = step.from;
  }
  return path;
}

function keyToDirection(k: string): Direction | null {
  if (k === 'arrowup' || k === 'w') return 'up';
  if (k === 'arrowdown' || k === 's') return 'down';
  if (k === 'arrowleft' || k === 'a') return 'left';
  if (k === 'arrowright' || k === 'd') return 'right';
  return null;
}

export default function App() {
  const [save, setSave] = useState<ProgressSave>(() => loadSave());
  const [mode, setMode] = useState<ScreenMode>('TITLE');
  const [journalTab, setJournalTab] = useState<'chapters' | 'letters'>('chapters');
  const [readingLetterId, setReadingLetterId] = useState<number>(1);
  const [levelId, setLevelId] = useState<number>(() => {
    const s = loadSave();
    return Math.max(1, Math.min(LEVELS.length, s.highestUnlocked));
  });
  const [lanternActive, setLanternActive] = useState(false);

  const parsedLevel = useMemo(() => {
    const def = LEVELS.find((l) => l.id === levelId) ?? LEVELS[0];
    return parseLevel(def);
  }, [levelId]);

  const [gameState, setGameState] = useState<GameState>(() => createInitialState(parsedLevel));

  // Refs synced for the 60fps canvas animation loop
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<SanctuaryRenderer>(new SanctuaryRenderer());
  const parsedRef = useRef(parsedLevel);
  const stateRef = useRef(gameState);
  const modeRef = useRef(mode);
  const completionTimerRef = useRef<number | null>(null);
  const lanternTimerRef = useRef<number | null>(null);
  const walkQueueRef = useRef<Direction[]>([]);
  const walkTimerRef = useRef<number | null>(null);
  const heldDirRef = useRef<Direction | null>(null);
  const heldTimerRef = useRef<number | null>(null);

  parsedRef.current = parsedLevel;
  stateRef.current = gameState;
  modeRef.current = mode;

  // Initialize mute preference
  useEffect(() => {
    sanctuaryAudio.setMuted(save.muted);
  }, [save.muted]);

  // Persist save changes
  useEffect(() => {
    writeSave(save);
  }, [save]);

  const stopAutoWalk = useCallback(() => {
    walkQueueRef.current = [];
    if (walkTimerRef.current) {
      window.clearTimeout(walkTimerRef.current);
      walkTimerRef.current = null;
    }
  }, []);

  const stopHeldWalk = useCallback(() => {
    heldDirRef.current = null;
    if (heldTimerRef.current) {
      window.clearInterval(heldTimerRef.current);
      heldTimerRef.current = null;
    }
  }, []);

  // Clean up timers on unmount
  useEffect(() => {
    return () => {
      if (completionTimerRef.current) window.clearTimeout(completionTimerRef.current);
      if (lanternTimerRef.current) window.clearTimeout(lanternTimerRef.current);
      stopAutoWalk();
      stopHeldWalk();
    };
  }, [stopAutoWalk, stopHeldWalk]);

  const loadLevel = useCallback(
    (id: number) => {
      stopAutoWalk();
      stopHeldWalk();
      if (completionTimerRef.current) {
        window.clearTimeout(completionTimerRef.current);
        completionTimerRef.current = null;
      }
      const def = LEVELS.find((l) => l.id === id) ?? LEVELS[0];
      const parsed = parseLevel(def);
      const initial = createInitialState(parsed);
      rendererRef.current.syncInstant(parsed, initial);
      setLevelId(def.id);
      setGameState(initial);
      setMode('PLAYING');
    },
    [stopAutoWalk, stopHeldWalk]
  );

  const completeCurrentLevel = useCallback((finalState: GameState) => {
    const lvlId = finalState.levelId;
    setSave((prev) => {
      const nextBest = { ...prev.bestMoves };
      const existing = nextBest[lvlId];
      if (typeof existing !== 'number' || finalState.moves < existing) {
        nextBest[lvlId] = finalState.moves;
      }
      const nextLetters = prev.unlockedLetters.includes(lvlId)
        ? prev.unlockedLetters
        : [...prev.unlockedLetters, lvlId].sort((a, b) => a - b);
      return {
        ...prev,
        highestUnlocked: Math.min(LEVELS.length, Math.max(prev.highestUnlocked, lvlId + 1)),
        unlockedLetters: nextLetters,
        bestMoves: nextBest,
      };
    });

    if (completionTimerRef.current) window.clearTimeout(completionTimerRef.current);
    completionTimerRef.current = window.setTimeout(() => {
      sanctuaryAudio.playLetterReveal();
      setReadingLetterId(lvlId);
      setMode('LETTER_COMPLETE');
    }, 680);
  }, []);

  const handleActionEvent = useCallback(
    (
      nextState: GameState,
      event:
        | ReturnType<typeof stepMove>['event']
        | NonNullable<ReturnType<typeof interactWithNearby>>['event']
    ) => {
      const renderer = rendererRef.current;
      const parsed = parsedRef.current;

      if (event.type === 'blocked') {
        sanctuaryAudio.playBlocked();
        return;
      }
      if (event.type === 'lever_blocked') {
        sanctuaryAudio.playBlocked();
        renderer.triggerBlockedToast(event.reason);
        return;
      }
      if (event.type === 'step') {
        sanctuaryAudio.playStep();
        if (event.pickedKey) {
          sanctuaryAudio.playKeyPickup();
          renderer.triggerPlateBurst(nextState.player.x, nextState.player.y, '#ffd873');
        }
        if (event.doorJustOpened) {
          sanctuaryAudio.playDoorOpen();
          renderer.triggerDoorOpenBurst(parsed);
        }
        if (event.completed) {
          completeCurrentLevel(nextState);
        }
      } else if (event.type === 'push') {
        sanctuaryAudio.playStonePush();
        const blockPos = nextState.blocks[event.blockIndex];
        if (event.plateLit && blockPos) {
          sanctuaryAudio.playPlateLit();
          renderer.triggerPlateBurst(blockPos.x, blockPos.y, '#7ef4ff');
        }
        if (event.doorJustOpened) {
          sanctuaryAudio.playDoorOpen();
          renderer.triggerDoorOpenBurst(parsed);
        }
      } else if (event.type === 'lever') {
        sanctuaryAudio.playLever();
        renderer.triggerPlateBurst(
          nextState.player.x,
          nextState.player.y,
          event.channel === 'a' ? '#74e8ff' : '#ffc65c'
        );
      }
    },
    [completeCurrentLevel]
  );

  const performMove = useCallback(
    (dir: Direction): boolean => {
      if (modeRef.current !== 'PLAYING' || stateRef.current.completed) return false;
      sanctuaryAudio.unlock();
      const res = stepMove(parsedRef.current, stateRef.current, dir, true);
      stateRef.current = res.state;
      setGameState(res.state);
      handleActionEvent(res.state, res.event);
      if (res.state.completed) {
        stopAutoWalk();
        stopHeldWalk();
      }
      return res.event.type !== 'blocked';
    },
    [handleActionEvent, stopAutoWalk, stopHeldWalk]
  );

  const pumpWalkQueue = useCallback(() => {
    if (modeRef.current !== 'PLAYING' || stateRef.current.completed) {
      stopAutoWalk();
      return;
    }
    const nextDir = walkQueueRef.current.shift();
    if (!nextDir) {
      walkTimerRef.current = null;
      return;
    }
    const moved = performMove(nextDir);
    if (!moved || stateRef.current.completed || walkQueueRef.current.length === 0) {
      stopAutoWalk();
      return;
    }
    walkTimerRef.current = window.setTimeout(pumpWalkQueue, 145);
  }, [performMove, stopAutoWalk]);

  const performInteract = useCallback(() => {
    if (modeRef.current !== 'PLAYING') return;
    stopAutoWalk();
    sanctuaryAudio.unlock();
    const res = interactWithNearby(parsedRef.current, stateRef.current);
    if (!res) return;
    stateRef.current = res.state;
    setGameState(res.state);
    handleActionEvent(res.state, res.event);
  }, [handleActionEvent, stopAutoWalk]);

  const performLantern = useCallback(() => {
    if (modeRef.current !== 'PLAYING') return;
    sanctuaryAudio.unlock();
    sanctuaryAudio.playLanternFlare();
    rendererRef.current.triggerLanternFlare();
    setLanternActive(true);
    if (lanternTimerRef.current) window.clearTimeout(lanternTimerRef.current);
    lanternTimerRef.current = window.setTimeout(() => setLanternActive(false), 1800);
  }, []);

  const performUndo = useCallback(() => {
    if (modeRef.current !== 'PLAYING') return;
    stopAutoWalk();
    const prev = undoMove(parsedRef.current, stateRef.current);
    if (prev) {
      sanctuaryAudio.unlock();
      sanctuaryAudio.playStep();
      stateRef.current = prev;
      setGameState(prev);
    }
  }, [stopAutoWalk]);

  const performReset = useCallback(() => {
    if (modeRef.current !== 'PLAYING') return;
    stopAutoWalk();
    stopHeldWalk();
    sanctuaryAudio.unlock();
    const initial = createInitialState(parsedRef.current);
    rendererRef.current.syncInstant(parsedRef.current, initial);
    stateRef.current = initial;
    setGameState(initial);
  }, [stopAutoWalk, stopHeldWalk]);

  // Keyboard listener with smooth held-key repeat (zero choppy OS delay)
  useEffect(() => {
    const startHeldDirection = (dir: Direction) => {
      stopAutoWalk();
      if (heldDirRef.current === dir && heldTimerRef.current !== null) return;
      stopHeldWalk();
      heldDirRef.current = dir;
      performMove(dir);
      heldTimerRef.current = window.setInterval(() => {
        if (modeRef.current !== 'PLAYING' || !heldDirRef.current) {
          stopHeldWalk();
          return;
        }
        performMove(heldDirRef.current);
      }, 150);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();

      if (k === 'escape') {
        stopAutoWalk();
        stopHeldWalk();
        if (modeRef.current === 'JOURNAL' || modeRef.current === 'LETTER_READ') {
          setMode('PLAYING');
        }
        return;
      }

      if (modeRef.current !== 'PLAYING') {
        if ((k === 'enter' || k === ' ') && modeRef.current === 'TITLE') {
          e.preventDefault();
          sanctuaryAudio.unlock();
          loadLevel(levelId);
        }
        return;
      }

      const dir = keyToDirection(k);
      if (dir) {
        e.preventDefault();
        if (!e.repeat) startHeldDirection(dir);
      } else if (k === 'e' || k === 'enter' || k === ' ') {
        e.preventDefault();
        performInteract();
      } else if (k === 'f') {
        e.preventDefault();
        performLantern();
      } else if (k === 'z') {
        e.preventDefault();
        performUndo();
      } else if (k === 'r') {
        e.preventDefault();
        performReset();
      } else if (k === 'm') {
        e.preventDefault();
        stopAutoWalk();
        stopHeldWalk();
        setJournalTab('letters');
        setMode('JOURNAL');
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const dir = keyToDirection(e.key.toLowerCase());
      if (dir && heldDirRef.current === dir) {
        stopHeldWalk();
      }
    };

    const onBlur = () => {
      stopAutoWalk();
      stopHeldWalk();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [
    levelId,
    loadLevel,
    performInteract,
    performLantern,
    performMove,
    performReset,
    performUndo,
    stopAutoWalk,
    stopHeldWalk,
  ]);

  // Canvas pointer click-to-walk (BFS pathfinding) / tap-adjacent-lever / push block / tap-door
  const handleCanvasPointerDown = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (modeRef.current !== 'PLAYING' || stateRef.current.completed) return;
      sanctuaryAudio.unlock();
      stopHeldWalk();
      stopAutoWalk();

      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const clicked = rendererRef.current.screenToGrid(sx, sy);
      const parsed = parsedRef.current;
      const cur = stateRef.current;
      const dx = clicked.x - cur.player.x;
      const dy = clicked.y - cur.player.y;

      // Clicked directly on Hakan -> lantern flare or open door
      if (dx === 0 && dy === 0) {
        if (cur.doorOpen && cur.player.x === parsed.doorPad.x && cur.player.y === parsed.doorPad.y) {
          performInteract();
        } else {
          performLantern();
        }
        return;
      }

      // Adjacent tile check: toggle lever or step/push immediately
      const exactDir = dirFromDelta(dx, dy);
      if (exactDir) {
        const lever = getLeverAt(parsed, clicked.x, clicked.y);
        if (lever) {
          const faced = { ...cur, facing: exactDir };
          stateRef.current = faced;
          const res = interactWithNearby(parsed, faced);
          if (res) {
            stateRef.current = res.state;
            setGameState(res.state);
            handleActionEvent(res.state, res.event);
          }
        } else {
          performMove(exactDir);
        }
        return;
      }

      // Distant tile: compute true BFS path around blocks, water, and levers
      const path = findWalkPath(parsed, cur, clicked.x, clicked.y);
      if (path.length > 0) {
        walkQueueRef.current = path;
        pumpWalkQueue();
        return;
      }

      // Fallback when clicking a distant lever/block: walk to closest open adjacent tile
      const adjCandidates = (['up', 'right', 'down', 'left'] as Direction[])
        .map((d) => ({ x: clicked.x + DIR_DELTA[d].x, y: clicked.y + DIR_DELTA[d].y }))
        .map((pos) => findWalkPath(parsed, cur, pos.x, pos.y))
        .filter((p) => p.length > 0)
        .sort((a, b) => a.length - b.length);
      if (adjCandidates.length > 0) {
        walkQueueRef.current = adjCandidates[0];
        pumpWalkQueue();
        return;
      }

      // Otherwise gentle single step toward click if inside courtyard direction
      if (Math.abs(dx) >= Math.abs(dy)) {
        performMove(dx > 0 ? 'right' : 'left');
      } else {
        performMove(dy > 0 ? 'down' : 'up');
      }
    },
    [handleActionEvent, performInteract, performLantern, performMove, pumpWalkQueue, stopAutoWalk, stopHeldWalk]
  );

  // Main 60fps Canvas Render Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastTime = performance.now();

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = window.innerWidth;
      const h = window.innerHeight;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      const w = window.innerWidth;
      const h = window.innerHeight;
      const p = parsedRef.current;
      const s = stateRef.current;
      const prompt = modeRef.current === 'PLAYING' ? getInteractPrompt(p, s) : null;

      rendererRef.current.render(ctx, w, h, dt, p, s, prompt);
      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  const poweredPlates = getPoweredPlatesCount(parsedLevel, gameState);
  const totalPlates = parsedLevel.plates.length;
  const runeRatio = totalPlates === 0 ? 1 : poweredPlates / totalPlates;
  const journeyRatio = save.unlockedLetters.length / LEVELS.length;

  const activeLetterDef = LEVELS.find((l) => l.id === readingLetterId) ?? parsedLevel.def;
  const totalBestMoves = useMemo(
    () => Object.values(save.bestMoves).reduce((acc, v) => acc + v, 0),
    [save.bestMoves]
  );

  const toggleMute = () => {
    sanctuaryAudio.unlock();
    setSave((prev) => ({ ...prev, muted: !prev.muted }));
  };

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#162426]">
      {/* Full-Viewport Isometric Game Canvas */}
      <canvas
        ref={canvasRef}
        onPointerDown={handleCanvasPointerDown}
        className="block w-full h-full cursor-pointer touch-none"
      />

      {/* Active Gameplay HUD */}
      {mode !== 'TITLE' && (
        <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-3 sm:p-5">
          {/* Top Row: Chapter Title Plaque (Left) & Utility Controls (Right) */}
          <div className="flex items-start justify-between gap-4">
            {/* Chapter Title & Quiet Objective Counters */}
            <div className="hud-frame pointer-events-auto rounded-md px-3.5 py-2.5 max-w-[300px] sm:max-w-[380px]">
              <div className="flex items-baseline gap-2 flex-wrap">
                <span className="font-display text-xs tracking-wider text-[#d9b878] whitespace-nowrap">
                  Bölüm {parsedLevel.def.chapterRoman}
                </span>
                <span aria-hidden="true" className="text-[#786a50]">
                  ·
                </span>
                <h1 className="font-display text-sm sm:text-base font-semibold text-[#f7ecd0] leading-tight">
                  {parsedLevel.def.name}
                </h1>
              </div>
              <p className="text-[11px] sm:text-xs text-[#cab997] mt-1 leading-snug">
                {gameState.doorOpen
                  ? 'Mühürler açıldı! Parlayan kapıya yürü.'
                  : parsedLevel.def.tip}
              </p>
              <div className="mt-1.5 flex items-center gap-2 text-[11px] tabular-nums text-[#b5a37f]">
                <span>
                  Rün: {poweredPlates}/{totalPlates}
                </span>
                <span aria-hidden="true">·</span>
                <span>Hamle: {gameState.moves}</span>
                {gameState.levelHasKey && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className={gameState.hasKey ? 'text-[#ffd973]' : 'text-[#d9a659]'}>
                      {gameState.hasKey ? 'Anahtar alındı' : 'Anahtar gerekli'}
                    </span>
                  </>
                )}
              </div>
            </div>

            {/* Minimal Top-Right Carved Action Buttons */}
            <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2 shrink-0">
              <button
                type="button"
                onClick={performUndo}
                disabled={gameState.undoStack.length === 0}
                title="Geri Al (Z)"
                aria-label="Geri Al"
                className="w-10 h-10 rounded-md hud-slot flex items-center justify-center text-[#ebd9b0] hover:border-[#d9b066] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
              >
                <Undo2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={performReset}
                title="Bölümü Sıfırla (R)"
                aria-label="Bölümü Sıfırla"
                className="w-10 h-10 rounded-md hud-slot flex items-center justify-center text-[#ebd9b0] hover:border-[#d9b066] cursor-pointer transition-colors"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setJournalTab('chapters');
                  setMode('JOURNAL');
                }}
                title="Bölümler ve Mektuplar (M)"
                aria-label="Bölümler"
                className="h-10 px-3 rounded-md hud-slot flex items-center gap-1.5 text-xs font-medium text-[#f0e0ba] hover:border-[#d9b066] cursor-pointer transition-colors whitespace-nowrap shrink-0"
              >
                <BookOpen className="w-4 h-4 text-[#d9b066]" />
                <span className="hidden sm:inline">Bölümler</span>
              </button>
              <button
                type="button"
                onClick={toggleMute}
                title={save.muted ? 'Sesi Aç' : 'Sesi Kapat'}
                aria-label={save.muted ? 'Sesi Aç' : 'Sesi Kapat'}
                className="w-10 h-10 rounded-md hud-slot flex items-center justify-center text-[#ebd9b0] hover:border-[#d9b066] cursor-pointer transition-colors"
              >
                {save.muted ? <VolumeX className="w-4 h-4 text-[#ab9978]" /> : <Volume2 className="w-4 h-4 text-[#7ce6f7]" />}
              </button>
            </div>
          </div>

          {/* Bottom Row: Authentic Hakan Portrait HUD (Left) + Controls/D-Pad (Right) */}
          <div className="flex items-end justify-between gap-4">
            <PortraitMedallion
              progressRatio={journeyRatio}
              runeRatio={runeRatio}
              hasKey={gameState.hasKey}
              levelHasKey={gameState.levelHasKey}
              letterCount={save.unlockedLetters.length}
              totalLetters={LEVELS.length}
              lanternActive={lanternActive}
              onLanternClick={performLantern}
              onJournalClick={() => {
                setJournalTab('letters');
                setMode('JOURNAL');
              }}
            />

            {/* Desktop quiet key legend */}
            <div className="hidden md:flex items-center gap-2.5 text-[11px] text-[#ddd0b0]/90 hud-frame rounded-md px-3.5 py-2 pointer-events-none whitespace-nowrap">
              <span>WASD / Oklar · Yürü</span>
              <span aria-hidden="true" className="text-[#786a50]">
                ·
              </span>
              <span>E · İt / Çevir</span>
              <span aria-hidden="true" className="text-[#786a50]">
                ·
              </span>
              <span>F · Fener</span>
              <span aria-hidden="true" className="text-[#786a50]">
                ·
              </span>
              <span>Z · Geri</span>
            </div>

            {/* Compact Isometric Mobile D-Pad */}
            <div className="md:hidden pointer-events-auto grid grid-cols-3 gap-1 w-[132px]">
              <button
                type="button"
                aria-label="Sol üst"
                onClick={() => performMove('left')}
                className="h-10 rounded hud-slot text-xs text-[#f2e4c2] active:scale-95"
              >
                ↖
              </button>
              <button
                type="button"
                aria-label="Sağ üst"
                onClick={() => performMove('up')}
                className="h-10 rounded hud-slot text-xs text-[#f2e4c2] active:scale-95"
              >
                ↗
              </button>
              <button
                type="button"
                aria-label="Etkileşim"
                onClick={performInteract}
                className="h-10 rounded hud-slot border-[#d9b066] text-xs font-bold text-[#ffd973] active:scale-95"
              >
                E
              </button>
              <button
                type="button"
                aria-label="Sol alt"
                onClick={() => performMove('down')}
                className="h-10 rounded hud-slot text-xs text-[#f2e4c2] active:scale-95"
              >
                ↙
              </button>
              <button
                type="button"
                aria-label="Sağ alt"
                onClick={() => performMove('right')}
                className="h-10 rounded hud-slot text-xs text-[#f2e4c2] active:scale-95"
              >
                ↘
              </button>
              <button
                type="button"
                aria-label="Fener"
                onClick={performLantern}
                className="h-10 rounded hud-slot text-xs font-bold text-[#ffd973] active:scale-95"
              >
                F
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Title Screen */}
      {mode === 'TITLE' && (
        <TitleScreen
          hasProgress={save.unlockedLetters.length > 0}
          unlockedCount={Math.min(save.highestUnlocked, LEVELS.length)}
          totalLevels={LEVELS.length}
          onStart={() => {
            sanctuaryAudio.unlock();
            loadLevel(levelId);
          }}
          onOpenChapters={() => {
            sanctuaryAudio.unlock();
            setJournalTab('chapters');
            setMode('JOURNAL');
          }}
        />
      )}

      {/* Elena's Wax-Sealed Letter (Post-Level Arrival or Re-read from Journal) */}
      {(mode === 'LETTER_COMPLETE' || mode === 'LETTER_READ') && (
        <LetterModal
          level={activeLetterDef}
          moves={mode === 'LETTER_COMPLETE' ? gameState.moves : undefined}
          isCompletion={mode === 'LETTER_COMPLETE'}
          isFinalLevel={activeLetterDef.id === LEVELS.length}
          onClose={() => setMode('PLAYING')}
          onReplay={() => loadLevel(activeLetterDef.id)}
          onNext={() => {
            if (activeLetterDef.id >= LEVELS.length) {
              setMode('ENDING');
            } else {
              loadLevel(activeLetterDef.id + 1);
            }
          }}
        />
      )}

      {/* Chapters & Elena's Letters Journal */}
      {mode === 'JOURNAL' && (
        <JournalModal
          levels={LEVELS}
          currentLevelId={levelId}
          progress={save}
          initialTab={journalTab}
          onClose={() => setMode('PLAYING')}
          onSelectLevel={(id) => loadLevel(id)}
          onReadLetter={(id) => {
            sanctuaryAudio.playLetterReveal();
            setReadingLetterId(id);
            setMode('LETTER_READ');
          }}
        />
      )}

      {/* Final Reunion Ending after Chapter 12 */}
      {mode === 'ENDING' && (
        <ReunionEnding
          totalMoves={totalBestMoves}
          onReadAllLetters={() => {
            setJournalTab('letters');
            setMode('JOURNAL');
          }}
          onRestart={() => loadLevel(1)}
        />
      )}
    </div>
  );
}
