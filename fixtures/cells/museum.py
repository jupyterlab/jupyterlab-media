"""Small local teaching example. Figures are illustrative."""
from csv import DictReader
from html import escape
from IPython.display import SVG


def read_visits(path):
    with open(path, newline="") as file:
        return {r['day']: int(r['visits']) for r in DictReader(file)}


def bar_chart(visits):
    """Show visitor counts. Orange bars mark the weekend."""
    bars = []
    for i, (day, count) in enumerate(visits.items()):
        x = i * 75 + 38
        top = 120 - round(count / max(visits.values()) * 98)
        color = "#ee7328" if day in ("Sat", "Sun") else "#2776ae"
        bars.append(f'<rect fill="{color}" x="{x-23}" y="{top}" width="46" height="{120-top}" rx="3"/>')
        bars.append(f'<text x="{x}" y="{top-6}" font-weight="600">{count}</text>')
        bars.append(f'<text x="{x}" y="139">{escape(day)}</text>')
    return SVG(
        '<svg xmlns="http://www.w3.org/2000/svg" width="525" height="144" viewBox="0 0 525 144" '
        'role="img" aria-label="Daily museum visits, with weekends in orange">'
        '<g font-family="sans-serif" font-size="13" fill="#263544" text-anchor="middle">'
        + "".join(bars)
        + '</g></svg>'
    )
