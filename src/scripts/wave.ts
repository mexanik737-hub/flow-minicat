/**
 * Фоновая «волна» в hero: медленные слои линий из CSS-токенов.
 * Останавливается при prefers-reduced-motion, вне вьюпорта и на скрытой вкладке.
 */
export function initWave(): void {
  const canvas = document.querySelector<HTMLCanvasElement>("[data-wave]");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  let width = 0;
  let height = 0;
  let frame = 0;
  let visible = true;
  let ink = "#c8c8c2";

  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  const dark = window.matchMedia("(prefers-color-scheme: dark)");

  const readColors = (): void => {
    const styles = getComputedStyle(document.documentElement);
    ink = styles.getPropertyValue("--line-strong").trim() || "#c8c8c2";
  };

  const draw = (time: number): void => {
    ctx.clearRect(0, 0, width, height);
    const layers = 5;

    for (let layer = 0; layer < layers; layer += 1) {
      const baseY = height * (0.2 + layer * 0.085);
      const amplitude = height * (0.05 + layer * 0.012);
      const speed = 0.00022 * (1 + layer * 0.5);
      const phase = time * speed + layer * 1.9;
      const step = Math.max(4, width / 120);

      ctx.beginPath();
      let started = false;
      for (let x = -step; x <= width + step; x += step) {
        const y =
          baseY +
          Math.sin((x / width) * Math.PI * 2.1 + phase) * amplitude +
          Math.sin((x / width) * Math.PI * 5.3 - phase * 0.8) * amplitude * 0.32;
        if (started) ctx.lineTo(x, y);
        else {
          ctx.moveTo(x, y);
          started = true;
        }
      }

      ctx.strokeStyle = ink;
      ctx.globalAlpha = Math.max(0.06, 0.3 - layer * 0.045);
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    ctx.globalAlpha = 1;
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
