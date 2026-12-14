"""Generate assets/demo.svg (the animated README demo, in the social-preview style).

Usage: python3 assets/src/gen_demo.py assets/demo.svg
"""
import sys

ACC, GREEN = "#D97757", "#5BC27A"
MONO = "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"
SANS = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Inter, sans-serif"
W, H = 820, 368
TX, TW = 136, 320            # track x, width
out = []
a = out.append

def esc(t):
    return t.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")

def steps_row(y, label, dur, steps, meta_fn, color=ACC):
    """A row whose bar grows 0->100 and whose % and meta text change in step with it."""
    n = len(steps)
    hold = 0.15                       # last 15% of the cycle holds the finished state
    times = [round(i * (1 - hold) / (n - 1), 4) for i in range(n)]
    a(f'<text x="40" y="{y}" fill="{color}">●</text>')
    a(f'<text x="62" y="{y}" fill="#EDEDED" font-weight="bold">{label}</text>')
    a(f'<rect x="{TX}" y="{y-10}" width="{TW}" height="12" rx="3" fill="#2E2E2E"/>')
    widths = ";".join(str(round(TW * p / 100, 1)) for p in steps) + f";{TW}"
    kt = ";".join(str(t) for t in times) + ";1"
    a(f'<rect x="{TX}" y="{y-10}" width="{round(TW*steps[2]/100,1)}" height="12" rx="3" fill="{color}">'
      f'<animate attributeName="width" values="{widths}" keyTimes="{kt}" dur="{dur}s" repeatCount="indefinite"/></rect>')
    for i, p in enumerate(steps):
        start = times[i]
        end = times[i + 1] if i + 1 < n else 1
        vals, kts = ("1;0", f"0;{end}") if start == 0 else (("0;1", f"0;{start}") if end == 1 else ("0;1;0", f"0;{start};{end}"))
        shown = "1" if i == 2 else "0"   # static renderers show the third step
        anim = f'<animate attributeName="opacity" values="{vals}" keyTimes="{kts}" dur="{dur}s" calcMode="discrete" repeatCount="indefinite"/>'
        a(f'<g opacity="{shown}"><text x="{TX+TW+52}" y="{y}" fill="#B4B4B4" text-anchor="end">{p}%</text>'
          f'<text x="{TX+TW+64}" y="{y}" fill="#8C8C8C">{esc(meta_fn(p))}</text>{anim}</g>')

a(f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="{MONO}" font-size="15">')
a(f'<title>Progress bars above the Claude Code prompt</title>')
a(f'<defs><clipPath id="win"><rect width="{W}" height="{H}" rx="14"/></clipPath></defs>')
a('<g clip-path="url(#win)">')
a(f'<rect width="{W}" height="{H}" fill="#1B1B1B"/>')
a(f'<rect width="{W}" height="36" fill="#242424"/><rect y="36" width="{W}" height="1" fill="#2E2E2E"/>')
for i, c in enumerate(["#FF5F57", "#FEBC2E", "#28C840"]):
    a(f'<circle cx="{21 + i*19}" cy="18" r="5.5" fill="{c}"/>')
a(f'<text x="{W/2}" y="23" fill="#8C8C8C" font-size="13" text-anchor="middle">claude</text>')

# conversation, dimmed; the call Claude made is highlighted
a('<text x="24" y="74" fill="#6E6E6E">&gt; train the model and run the tests</text>')
a(f'<text x="24" y="98" fill="#8C8C8C"><tspan fill="{ACC}">●</tspan> Running both. Progress is shown below.</text>')
a(f'<text x="24" y="122" fill="#6E6E6E" xml:space="preserve">  ⎿ <tspan fill="{ACC}">progress run</tspan> -l "Train" -- python train.py</text>')

# the band
a(f'<rect x="24" y="152" width="{W-48}" height="128" rx="10" fill="#211A17" stroke="{ACC}" stroke-width="1.5"/>')
a(f'<rect x="{W-48-110}" y="141" width="104" height="22" rx="6" fill="{ACC}"/>')
a(f'<text x="{W-48-58}" y="156" fill="#141414" font-family="{SANS}" font-size="13" font-weight="bold" text-anchor="middle">progress bars</text>')
a('<text x="40" y="182" fill="#8C8C8C">▾ <tspan fill="#EDEDED" font-weight="bold">Progress</tspan> 2/3 running</text>')
steps_row(210, "Train", 9, [10, 20, 30, 40, 50, 60, 70, 80, 90, 100], lambda p: f"epoch {p//10}/10")
steps_row(238, "Build", 6, [12, 24, 38, 52, 64, 76, 88, 100], lambda p: f"{round(p*2.5)}/250")
a(f'<text x="40" y="266" fill="{GREEN}">✔</text>')
a('<text x="62" y="266" fill="#EDEDED" font-weight="bold">Tests</text>')
a(f'<rect x="{TX}" y="256" width="{TW}" height="12" rx="3" fill="{GREEN}"/>')
a(f'<text x="{TX+TW+52}" y="266" fill="#B4B4B4" text-anchor="end">100%</text>')
a(f'<text x="{TX+TW+64}" y="266" fill="#8C8C8C">412 passed</text>')

# the prompt
a(f'<rect x="24" y="300" width="{W-48}" height="46" rx="10" fill="none" stroke="#4A4A4A"/>')
a(f'<rect x="{W-48-104}" y="290" width="98" height="20" fill="#1B1B1B"/>')
a(f'<text x="{W-48-55}" y="304" fill="#8C8C8C" font-family="{SANS}" font-size="13" text-anchor="middle">your prompt</text>')
a('<text x="40" y="328" fill="#EDEDED">&gt;</text>')
a('<rect x="56" y="315" width="2" height="18" fill="#EDEDED"><animate attributeName="opacity" values="1;0;1" dur="1.1s" calcMode="discrete" repeatCount="indefinite"/></rect>')
a('<text x="66" y="328" fill="#6E6E6E">Try "refactor the data loader"</text>')
a('</g>')
a(f'<rect x="0.5" y="0.5" width="{W-1}" height="{H-1}" rx="14" fill="none" stroke="#333333"/>')
a('</svg>')
open(sys.argv[1], "w").write("\n".join(out) + "\n")
