// Loads data.json (made by export_web.py) and turns each day into a readable object.

export async function loadData() {
  const response = await fetch("data.json");
  if (!response.ok) throw new Error(`data.json: ${response.status}`);
  const raw = await response.json();

  const days = raw.days.map(([date, low, mid, high, actual, close]) => ({
    date, low, mid, high, actual, close,
    inside: actual >= low && actual <= high,
  }));

  return {
    ...raw,
    shown: days.slice(-10), // the days that stand on the robot’s desk
    share: shareInside(days),
    days,
    byDate: new Map(days.map((d) => [d.date, d])),
  };
}

export const shareInside = (days) => (100 * days.filter((d) => d.inside).length) / days.length;
