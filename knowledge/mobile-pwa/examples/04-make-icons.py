# Draws the app icons (a white globe on the app's green) into icons/. Run from the repo root:
#   python3 knowledge/mobile-pwa/examples/04-make-icons.py      (needs Pillow)
# Three looks: "any" (rounded square, transparent corners), maskable (full bleed, globe inside the 80% safe zone)
# and the 180px iOS touch icon (full bleed, iOS rounds it itself).
from PIL import Image, ImageDraw

GREEN, WHITE = (0, 129, 62, 255), (255, 255, 255, 255)

def draw(size, full_bleed, globe_scale):
    S = size * 4                                   # draw big, shrink for smooth edges
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    if full_bleed: d.rectangle([0, 0, S, S], fill=GREEN)
    else: d.rounded_rectangle([0, 0, S - 1, S - 1], radius=S * 0.22, fill=GREEN)
    c, r = S / 2, S * globe_scale / 2
    w = max(2, int(S * 0.028))
    box = [c - r, c - r, c + r, c + r]
    d.ellipse(box, outline=WHITE, width=w)
    for k in (0.45,):                          # meridians
        d.ellipse([c - r * k, c - r, c + r * k, c + r], outline=WHITE, width=w)
    d.line([c, c - r + w / 2, c, c + r - w / 2], fill=WHITE, width=w)
    d.line([c - r + w / 2, c, c + r - w / 2, c], fill=WHITE, width=w)
    for dy in (-0.5, 0.5):                          # parallels
        y = c + r * dy; half = (r * r - (r * dy) ** 2) ** 0.5 - w / 2
        d.line([c - half, y, c + half, y], fill=WHITE, width=w)
    return img.resize((size, size), Image.LANCZOS)

draw(192, False, 0.62).save("icons/icon-192.png")
draw(512, False, 0.62).save("icons/icon-512.png")
draw(512, True, 0.5).save("icons/icon-maskable-512.png")
draw(180, True, 0.6).convert("RGB").save("icons/apple-touch-icon.png")
print("icons written")
