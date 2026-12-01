/**
 * Сборка заголовка «по буквам»: каждая буква получает свою задержку и
 * разрядку, а суммарная разрядка строки остаётся постоянной, чтобы длинные
 * строки не переносились.
 */

export interface SpreadLine {
  html: string;
  italic: boolean;
}

export interface SpreadOptions {
  /** Шаг между буквами, мс. */
  step?: number;
  /** Суммарная разрядка строки, em. */
  total?: number;
  /** Длительность CSS-перехода одной буквы, мс (для расчёта паузы после). */
  duration?: number;
}

export interface SpreadResult {
  lines: SpreadLine[];
  /** Сколько миллисекунд длится весь каскад заголовка. */
  duration: number;
}

const escapeHtml = (value: string): string =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function buildSpread(lines: string[], options: SpreadOptions = {}): SpreadResult {
  const step = options.step ?? 30;
  const totalEm = options.total ?? 0.32;
  const transition = options.duration ?? 1250;

  let cursor = 0;
  let lastDelay = 0;

  const result = lines.map((line, lineIndex) => {
    const chars = [...line];
    const maxGap = chars.length > 1 ? (2 * totalEm) / chars.length : 0;

    const html = chars
      .map((char, position) => {
        const delay = cursor * step;
        lastDelay = Math.max(lastDelay, delay);
        cursor += 1;

        const spread =
          /[,.!?;:]/.test(char) ? 0 : (maxGap * position) / Math.max(1, chars.length - 1);
        const content = escapeHtml(char === " " ? "\u00a0" : char);

        return `<span style="--spread:${spread.toFixed(3)}em;transition-delay:${delay}ms">${content}</span>`;
      })
      .join("");

    return { html, italic: lines.length > 1 && lineIndex === lines.length - 1 };
  });

  return { lines: result, duration: lastDelay + transition };
}
