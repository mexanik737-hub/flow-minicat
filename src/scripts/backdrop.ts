/**
 * Волновой слой сквозного фона: тонкие слоистые линии по всему документу.
 * Градиентные пятна рисует CSS (композитор), canvas — только волны: так дешевле.
 * Останавливается при prefers-reduced-motion и на скрытой вкладке, ~30 fps.
 */
interface Wave {
  base: number;
  amp: number;
  freq: number;
  speed: number;
  fill: string;
  line: string;
}

export function initBackdrop(): void {
  const canvas = document.querySelector<HTMLCanvasElement>("[data-backdrop]");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  let width = 0;
  let height = 0;
  let frame = 0;
  let lastPaint = 0;
  let waves: Wave[] = [];

  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  const dark = window.matchMedia("(prefers-color-scheme: dark)");

  const readPalette = (): void => {
    const styles = getComputedStyle(document.documentElement);
    const pick = (name: string, fallback: string): string =>
      styles.getPropertyValue(name).trim() || fallback;

    waves = [
      {
        base: 0.58,
        amp: 0.075,
        freq: 0.9,
        speed: 0.00052,
        fill: pick("--backdrop-wave", "rgba(28, 28, 27, 0.05)"),
        line: pick("--backdrop-line", "rgba(28, 28, 27, 0.1)"),
      },
      {
        base: 0.71,
        amp: 0.062,
        freq: 1.25,
        speed: 0.00072,
        fill: pick("--backdrop-wave", "rgba(28, 28, 27, 0.04)"),
        line: pick("--backdrop-line", "rgba(28, 28, 27, 0.08)"),
      },
      {
        base: 0.84,
        amp: 0.05,
        freq: 1.7,
        speed: 0.00094,
        fill: pick("--backdrop-wave", "rgba(28, 28, 27, 0.03)"),
        line: pick("--backdrop-line", "rgba(28, 28, 27, 0.06)"),
      },
    ];
  };

  const draw = (time: number): void => {
    ctx.clearRect(0, 0, width, height);

    for (const wave of waves) {
      const baseY = height * wave.base;
      const amplitude = height * wave.amp;
      const phase = time * wave.speed;
      const step = Math.max(8, width / 90);

      const points: Array<[number, number]> = [];
      for (let x = -step; x <= width + step; x += step) {
        const t = (x / width) * Math.PI * 2 * wave.freq;
        points.push([
          x,
          baseY +
            Math.sin(t + phase) * amplitude +
            Math.sin(t * 2.1 - phase * 1.4) * amplitude * 0.35,
        ]);
      }

      const gradient = ctx.createLinearGradient(0, baseY - amplitude * 2, 0, height);
      gradient.addColorStop(0, wave.fill);
      gradient.addColorStop(1, "rgba(0, 0, 0, 0)");

      ctx.beginPath();
      ctx.moveTo(points[0][0], points[0][1]);
      for (let index = 1; index < points.length; index += 1) {
        ctx.lineTo(points[index][0], points[index][1]);
      }
      ctx.lineTo(width + step, height);
      ctx.lineTo(-step, height);
      ctx.closePath();
      ctx.fillStyle = gradient;
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(points[0][0], points[0][1]);
      for (let index = 1; index < points.length; index += 1) {
        ctx.lineTo(points[index][0], points[index][1]);
      }
      ctx.strokeStyle = wave.line;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  };

  const resize = (): void => {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.35);
    width = Math.max(1, window.innerWidth);
    height = Math.max(1, window.innerHeight);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    readPalette();
    draw(performance.now());
  };

  const loop = (now: number): void => {
    if (now - lastPaint >= 33) {
      lastPaint = now;
      draw(now);
    }
    frame = requestAnimationFrame(loop);
  };

  const start = (): void => {
    if (frame !== 0 || reduced.matches) return;
    frame = requestAnimationFrame(loop);
  };

  const stop = (): void => {
    if (frame === 0) return;
    cancelAnimationFrame(frame);
    frame = 0;
  };

  const refresh = (): void => {
    readPalette();
    draw(performance.now());
  };

  resize();
  start();

  window.addEventListener("resize", resize);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stop();
    else start();
  });

  reduced.addEventListener("change", () => {
    if (reduced.matches) {
      stop();
      draw(0);
    } else {
      start();
    }
  });

  dark.addEventListener("change", refresh);
  window.addEventListener("themechange", refresh);
}
