/**
 * «Gradient wave» в hero: слоистые волны с мягкими градиентами.
 * Палитра — монохром сайта (CSS-переменные), поэтому волна не спорит с типографикой.
 * Останавливается при prefers-reduced-motion, вне вьюпорта и на скрытой вкладке.
 */
interface WaveLayer {
  base: number;
  amp: number;
  freq: number;
  speed: number;
  color: string;
  line: string;
}

export function initWave(): void {
  const canvas = document.querySelector<HTMLCanvasElement>("[data-wave]");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  let width = 0;
  let height = 0;
  let frame = 0;
  let visible = true;
  let layers: WaveLayer[] = [];

  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  const dark = window.matchMedia("(prefers-color-scheme: dark)");

  const readColors = (): void => {
    const styles = getComputedStyle(document.documentElement);
    const pick = (name: string, fallback: string): string =>
      styles.getPropertyValue(name).trim() || fallback;

    layers = [
      {
        base: 0.36,
        amp: 0.075,
        freq: 0.85,
        speed: 0.00011,
        color: pick("--wave-1", "rgba(28, 28, 27, 0.07)"),
        line: pick("--wave-line", "rgba(28, 28, 27, 0.16)"),
      },
      {
        base: 0.5,
        amp: 0.06,
        freq: 1.25,
        speed: 0.00016,
        color: pick("--wave-2", "rgba(28, 28, 27, 0.05)"),
        line: pick("--wave-line", "rgba(28, 28, 27, 0.14)"),
      },
      {
        base: 0.64,
        amp: 0.05,
        freq: 1.7,
        speed: 0.00022,
        color: pick("--wave-3", "rgba(28, 28, 27, 0.038)"),
        line: pick("--wave-line", "rgba(28, 28, 27, 0.12)"),
      },
      {
        base: 0.78,
        amp: 0.04,
        freq: 2.2,
        speed: 0.00028,
        color: pick("--wave-4", "rgba(28, 28, 27, 0.028)"),
        line: pick("--wave-line", "rgba(28, 28, 27, 0.1)"),
      },
    ];
  };

  const draw = (time: number): void => {
    ctx.clearRect(0, 0, width, height);

    for (const layer of layers) {
      const baseY = height * layer.base;
      const amplitude = height * layer.amp;
      const phase = time * layer.speed;
      const step = Math.max(6, width / 110);

      const points: Array<[number, number]> = [];
      for (let x = -step; x <= width + step; x += step) {
        const t = (x / width) * Math.PI * 2 * layer.freq;
        const y =
          baseY +
          Math.sin(t + phase) * amplitude +
          Math.sin(t * 2.3 - phase * 1.6) * amplitude * 0.35 +
          Math.sin(t * 0.55 + phase * 0.6) * amplitude * 0.5;
        points.push([x, y]);
      }

      if (points.length < 2) continue;

      const gradient = ctx.createLinearGradient(0, baseY - amplitude * 2, 0, height);
      gradient.addColorStop(0, layer.color);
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
      ctx.strokeStyle = layer.line;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  };

  const resize = (): void => {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = Math.max(1, Math.round(rect.width));
    height = Math.max(1, Math.round(rect.height));
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    readColors();
    draw(performance.now());
  };

  const loop = (now: number): void => {
    draw(now);
    frame = requestAnimationFrame(loop);
  };

  const start = (): void => {
    if (frame !== 0 || reduced.matches || !visible) return;
    frame = requestAnimationFrame(loop);
  };

  const stop = (): void => {
    if (frame === 0) return;
    cancelAnimationFrame(frame);
    frame = 0;
  };

  const refresh = (): void => {
    readColors();
    draw(performance.now());
  };

  resize();
  new ResizeObserver(resize).observe(canvas);
  start();

  if ("IntersectionObserver" in window) {
    new IntersectionObserver(
      (entries) => {
        visible = entries[0]?.isIntersecting ?? true;
        if (visible) start();
        else stop();
      },
      { rootMargin: "120px" },
    ).observe(canvas);
  }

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
