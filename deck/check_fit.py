"""Approximate text-fit check for a generated deck (no renderer available)."""
import sys, os
from pptx import Presentation
from pptx.util import Emu
from PIL import ImageFont

FONT_DIR = r"C:\Windows\Fonts"
FONT_MAP = {
    ("calibri", False): "calibri.ttf",
    ("calibri", True): "calibrib.ttf",
    ("cambria", False): "cambria.ttc",
    ("cambria", True): "cambriab.ttf",
}

def font_path(name, bold):
    key = ((name or "calibri").lower(), bool(bold))
    if key not in FONT_MAP:
        key = (key[0], False)
    fn = FONT_MAP.get(key)
    if not fn:
        return None
    p = os.path.join(FONT_DIR, fn)
    return p if os.path.exists(p) else None

def measure(text, fpath, size_pt):
    # 1 pt = 1 px at 72 dpi for PIL when using size in px
    px = max(1, int(round(size_pt)))
    f = ImageFont.truetype(fpath, px)
    return f.getlength(text)  # in px == pt

def wrap_lines(text, fpath, size_pt, width_pt):
    lines = []
    for para in text.split("\n"):
        words = para.split(" ")
        cur = ""
        for w in words:
            trial = (cur + " " + w).strip()
            if measure(trial, fpath, size_pt) <= width_pt or not cur:
                cur = trial
            else:
                lines.append(cur)
                cur = w
        lines.append(cur)
    return lines

def main(path):
    prs = Presentation(path)
    slide_w = prs.slide_width
    slide_h = prs.slide_height
    issues = []
    for idx, slide in enumerate(prs.slides, 1):
        for sh in slide.shapes:
            # bounds check
            if sh.left is not None and sh.top is not None and sh.width and sh.height:
                if sh.left < 0 or sh.top < 0 or sh.left + sh.width > slide_w + Emu(1) or sh.top + sh.height > slide_h + Emu(1):
                    issues.append((idx, "OUT-OF-BOUNDS", sh.name, f"{Emu(sh.left).inches:.2f},{Emu(sh.top).inches:.2f} {Emu(sh.width).inches:.2f}x{Emu(sh.height).inches:.2f}"))
            if not sh.has_text_frame:
                continue
            tf = sh.text_frame
            text = tf.text
            if not text.strip():
                continue
            sizes, names, bolds = [], [], []
            for p in tf.paragraphs:
                for r in p.runs:
                    if r.font.size:
                        sizes.append(r.font.size.pt)
                    if r.font.name:
                        names.append(r.font.name)
                    bolds.append(bool(r.font.bold))
            size = max(sizes) if sizes else 18
            name = names[0] if names else "Calibri"
            bold = any(bolds)
            fpath = font_path(name, bold)
            if not fpath:
                continue
            lIns = tf.margin_left if tf.margin_left is not None else Emu(91440)
            rIns = tf.margin_right if tf.margin_right is not None else Emu(91440)
            tIns = tf.margin_top if tf.margin_top is not None else Emu(45720)
            bIns = tf.margin_bottom if tf.margin_bottom is not None else Emu(45720)
            w_pt = Emu(sh.width - lIns - rIns).pt
            h_pt = Emu(sh.height - tIns - bIns).pt
            if w_pt <= 0 or h_pt <= 0:
                continue
            lines = wrap_lines(text, fpath, size, w_pt)
            spacing = 1.2
            for p in tf.paragraphs:
                if p.line_spacing:
                    spacing = p.line_spacing if isinstance(p.line_spacing, float) else p.line_spacing.pt / size
                    break
            need = len(lines) * size * spacing
            if need > h_pt * 1.02:
                issues.append((idx, "TEXT-OVERFLOW", sh.name, f"need {need:.0f}pt / box {h_pt:.0f}pt · {len(lines)} lines · '{text[:60]}'"))
    if not issues:
        print("OK: no approximate overflow detected")
    for it in issues:
        print(" | ".join(str(x) for x in it))

if __name__ == "__main__":
    main(sys.argv[1])
