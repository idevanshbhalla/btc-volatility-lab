// Loads data.json (made by export_web.py) and turns each day into a readable object.

const quantile = (sorted, q) => sorted[Math.round((sorted.length - 1) * q)];

export async function loadData() {
  const response = await fetch("data.json");
  if (!response.ok) throw new Error(`data.json: ${response.status}`);
  const raw = await response.json();

  const days = raw.days.map(([date, low, mid, high, actual, close]) => ({
    date, low, mid, high, actual, close,
    inside: actual >= low && actual <= high,
  }));
  const forecasts = days.map((d) => d.mid).sort((a, b) => a - b);

  return {
    ...raw,
    days,
    byDate: new Map(days.map((d) => [d.date, d])),
    calmBelow: quantile(forecasts, 0.25),
    stormyAbove: quantile(forecasts, 0.75),
  };
}

export const shareInside = (days) => (100 * days.filter((d) => d.inside).length) / days.length;
