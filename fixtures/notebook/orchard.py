"""Small, self-contained chart of crates picked on weekdays."""
from IPython.display import SVG


def chart(crates):
    bars = []
    for i, (day, count) in enumerate(zip(("Mon", "Tue", "Wed", "Thu", "Fri"), crates)):
        x = i * 83 + 43
        height = round(count * 2.4)
        color = "#ef7632" if count == max(crates) else "#18779b"
        bars += [
            f'<rect fill="{color}" x="{x-26}" y="{154-height}" width="52" height="{height}" rx="4"/>',
            f'<text x="{x}" y="{147-height}" font-weight="600">{count}</text>',
            f'<text x="{x}" y="175">{day}</text>',
        ]
    return SVG(
        '<svg xmlns="http://www.w3.org/2000/svg" width="418" height="180" viewBox="0 0 418 180" '
        'role="img" aria-label="Crates of apples by day, with the busiest day in orange">'
        '<g font-family="sans-serif" font-size="14" fill="#263544" text-anchor="middle">'
        + "".join(bars)
        + '</g></svg>'
    )
