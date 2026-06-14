import { useEffect, useRef, useCallback } from "react";
import { INITIAL_MAZE, ROWS, COLS, CELL } from "./maze";

const CELL_SIZE = 28;
const PENGUIN_SPEED = 180;
const BEAR_SPEED = 280;
const FRIGHTENED_DURATION = 7000;

const DIRS = {
  ArrowUp:    { r: -1, c:  0 },
  ArrowDown:  { r:  1, c:  0 },
  ArrowLeft:  { r:  0, c: -1 },
  ArrowRight: { r:  0, c:  1 },
};

function cloneMaze(maze) {
  return maze.map(row => [...row]);
}

function isWalkable(maze, r, c) {
  if (r < 0 || r >= ROWS || c < 0 || c >= COLS) return false;
  return maze[r][c] !== CELL.WALL;
}

function bfsNextStep(maze, from, to) {
  const queue = [[from.r, from.c, null]];
  const visited = Array.from({ length: ROWS }, () => Array(COLS).fill(false));
  visited[from.r][from.c] = true;

  while (queue.length) {
    const [r, c, first] = queue.shift();
    for (const [dr, dc] of [[-1,0],[1,0],[0,-1],[0,1]]) {
      const nr = r + dr, nc = c + dc;
      if (nr < 0 || nr >= ROWS || nc < 0 || nc >= COLS) continue;
      if (visited[nr][nc] || maze[nr][nc] === CELL.WALL) continue;
      const step = first ?? { r: nr, c: nc };
      if (nr === to.r && nc === to.c) return step;
      visited[nr][nc] = true;
      queue.push([nr, nc, step]);
    }
  }
  return from;
}

function randomStep(maze, pos) {
  const options = [];
  for (const [dr, dc] of [[-1,0],[1,0],[0,-1],[0,1]]) {
    const nr = pos.r + dr, nc = pos.c + dc;
    if (isWalkable(maze, nr, nc)) options.push({ r: nr, c: nc });
  }
  return options[Math.floor(Math.random() * options.length)] ?? pos;
}

const BEAR_STARTS = [
  { r: 9,  c: 9  },
  { r: 9,  c: 10 },
  { r: 9,  c: 11 },
  { r: 10, c: 10 },
];

function initState() {
  return {
    maze: cloneMaze(INITIAL_MAZE),
    penguin: { r: 16, c: 10 },
    penguinDir: "ArrowRight",
    nextDir: "ArrowRight",
    bears: BEAR_STARTS.map((pos, i) => ({
      ...pos,
      frightened: false,
      id: i,
    })),
    score: 0,
    lives: 3,
    status: "playing",   // playing | dead | won | start
    frightened: false,
    frightenedUntil: 0,
  };
}

export default function Game() {
  const canvasRef = useRef(null);
  const stateRef = useRef(initState());
  const lastPenguinMove = useRef(0);
  const lastBearMove = useRef(0);
  const animRef = useRef(null);
  const keysRef = useRef(new Set());

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const { maze, penguin, bears, score, lives, status, frightened } = stateRef.current;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Draw maze
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const x = c * CELL_SIZE, y = r * CELL_SIZE;
        const cell = maze[r][c];

        if (cell === CELL.WALL) {
          ctx.fillStyle = "#1a1aff";
          ctx.fillRect(x, y, CELL_SIZE, CELL_SIZE);
          ctx.strokeStyle = "#4444ff";
          ctx.strokeRect(x + 1, y + 1, CELL_SIZE - 2, CELL_SIZE - 2);
        } else {
          ctx.fillStyle = "#000";
          ctx.fillRect(x, y, CELL_SIZE, CELL_SIZE);

          if (cell === CELL.HAMBURGER) {
            ctx.font = "12px serif";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText("🍔", x + CELL_SIZE / 2, y + CELL_SIZE / 2);
          } else if (cell === CELL.POWER) {
            ctx.font = "16px serif";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText("⭐", x + CELL_SIZE / 2, y + CELL_SIZE / 2);
          }
        }
      }
    }

    // Draw bears
    for (const bear of bears) {
      const x = bear.c * CELL_SIZE + CELL_SIZE / 2;
      const y = bear.r * CELL_SIZE + CELL_SIZE / 2;
      ctx.font = "20px serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(frightened ? "😨" : "🐻", x, y);
    }

    // Draw penguin
    {
      const x = penguin.c * CELL_SIZE + CELL_SIZE / 2;
      const y = penguin.r * CELL_SIZE + CELL_SIZE / 2;
      ctx.font = "22px serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("🐧", x, y);
    }

    // HUD
    ctx.fillStyle = "#000";
    ctx.fillRect(0, ROWS * CELL_SIZE, canvas.width, 40);
    ctx.fillStyle = "#fff";
    ctx.font = "bold 16px monospace";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(`Score: ${score}`, 10, ROWS * CELL_SIZE + 20);
    ctx.textAlign = "right";
    ctx.fillText(`${"🐧".repeat(lives)}`, canvas.width - 10, ROWS * CELL_SIZE + 20);

    // Overlay
    if (status === "dead") {
      ctx.fillStyle = "rgba(0,0,0,0.6)";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = "#fff";
      ctx.font = "bold 32px monospace";
      ctx.textAlign = "center";
      ctx.fillText("GAME OVER", canvas.width / 2, canvas.height / 2 - 20);
      ctx.font = "18px monospace";
      ctx.fillText("Press Enter to restart", canvas.width / 2, canvas.height / 2 + 20);
    } else if (status === "won") {
      ctx.fillStyle = "rgba(0,0,0,0.6)";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = "#ffd700";
      ctx.font = "bold 32px monospace";
      ctx.textAlign = "center";
      ctx.fillText("YOU WIN! 🐧", canvas.width / 2, canvas.height / 2 - 20);
      ctx.font = "18px monospace";
      ctx.fillStyle = "#fff";
      ctx.fillText("Press Enter to play again", canvas.width / 2, canvas.height / 2 + 20);
    }
  }, []);

  const resetRound = useCallback(() => {
    const s = stateRef.current;
    s.penguin = { r: 16, c: 10 };
    s.penguinDir = "ArrowRight";
    s.nextDir = "ArrowRight";
    s.bears = BEAR_STARTS.map((pos, i) => ({ ...pos, frightened: false, id: i }));
    s.frightened = false;
    s.frightenedUntil = 0;
    s.status = "playing";
  }, []);

  const loop = useCallback((ts) => {
    const s = stateRef.current;

    if (s.status !== "playing") {
      draw();
      animRef.current = requestAnimationFrame(loop);
      return;
    }

    // Frightened timer
    if (s.frightened && ts > s.frightenedUntil) {
      s.frightened = false;
    }

    // Move penguin
    if (ts - lastPenguinMove.current > PENGUIN_SPEED) {
      lastPenguinMove.current = ts;

      const tryDir = (dir) => {
        const d = DIRS[dir];
        if (!d) return false;
        const nr = s.penguin.r + d.r, nc = s.penguin.c + d.c;
        if (isWalkable(s.maze, nr, nc)) {
          s.penguin = { r: nr, c: nc };
          s.penguinDir = dir;
          return true;
        }
        return false;
      };

      if (!tryDir(s.nextDir)) tryDir(s.penguinDir);

      // Eat
      const cell = s.maze[s.penguin.r][s.penguin.c];
      if (cell === CELL.HAMBURGER) {
        s.maze[s.penguin.r][s.penguin.c] = CELL.EMPTY;
        s.score += 10;
      } else if (cell === CELL.POWER) {
        s.maze[s.penguin.r][s.penguin.c] = CELL.EMPTY;
        s.score += 50;
        s.frightened = true;
        s.frightenedUntil = ts + FRIGHTENED_DURATION;
      }

      // Check win
      const hasFood = s.maze.some(row => row.some(c => c === CELL.HAMBURGER || c === CELL.POWER));
      if (!hasFood) { s.status = "won"; }
    }

    // Move bears
    if (ts - lastBearMove.current > BEAR_SPEED) {
      lastBearMove.current = ts;

      s.bears = s.bears.map(bear => {
        let next;
        if (s.frightened) {
          next = randomStep(s.maze, bear);
        } else {
          next = bfsNextStep(s.maze, bear, s.penguin);
        }
        return { ...bear, r: next.r, c: next.c };
      });
    }

    // Collision
    for (const bear of s.bears) {
      if (bear.r === s.penguin.r && bear.c === s.penguin.c) {
        if (s.frightened) {
          s.score += 200;
          // Respawn bear to start
          const idx = s.bears.indexOf(bear);
          s.bears[idx] = { ...BEAR_STARTS[idx], frightened: false, id: idx };
        } else {
          s.lives -= 1;
          if (s.lives <= 0) {
            s.status = "dead";
          } else {
            resetRound();
          }
        }
        break;
      }
    }

    draw();
    animRef.current = requestAnimationFrame(loop);
  }, [draw, resetRound]);

  useEffect(() => {
    const onKey = (e) => {
      if (DIRS[e.key]) {
        e.preventDefault();
        stateRef.current.nextDir = e.key;
      }
      if (e.key === "Enter") {
        const s = stateRef.current;
        if (s.status === "dead" || s.status === "won") {
          stateRef.current = initState();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    animRef.current = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(animRef.current);
  }, [loop]);

  // Touch/swipe support
  const touchStart = useRef(null);
  const onTouchStart = (e) => { touchStart.current = e.touches[0]; };
  const onTouchEnd = (e) => {
    if (!touchStart.current) return;
    const dx = e.changedTouches[0].clientX - touchStart.current.clientX;
    const dy = e.changedTouches[0].clientY - touchStart.current.clientY;
    if (Math.abs(dx) > Math.abs(dy)) {
      stateRef.current.nextDir = dx > 0 ? "ArrowRight" : "ArrowLeft";
    } else {
      stateRef.current.nextDir = dy > 0 ? "ArrowDown" : "ArrowUp";
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", background: "#111", minHeight: "100vh", padding: "20px" }}>
      <h1 style={{ color: "#ffd700", fontFamily: "monospace", marginBottom: 12 }}>🐧 Penguin vs Bears 🐻</h1>
      <p style={{ color: "#aaa", fontFamily: "monospace", fontSize: 13, marginBottom: 8 }}>
        Arrow keys to move • Eat ⭐ to frighten bears • Eat 🍔 for points
      </p>
      <canvas
        ref={canvasRef}
        width={COLS * CELL_SIZE}
        height={ROWS * CELL_SIZE + 40}
        style={{ border: "2px solid #333", cursor: "none" }}
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
        tabIndex={0}
      />
    </div>
  );
}
