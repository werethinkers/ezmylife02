#!/usr/bin/env python3
"""ezyourlife launch video, built on the animation skills kit (HyperFrames + GSAP).
    python3 build.py vertical|wide [--snap 1,3,6]
"""
import json, shutil, subprocess, sys
from pathlib import Path
HERE = Path(__file__).resolve().parent
KIT = Path.home() / 'claude-animation-skills' / 'kit'
sys.path.insert(0, str(KIT))
import anim  # noqa: E402

fmt = sys.argv[1] if len(sys.argv) > 1 else 'vertical'
W, H = (1080, 1920) if fmt == 'vertical' else (1920, 1080)
OFFSET = 0.35            # the voiceover starts this many seconds into the video
DUR = 17.3 + OFFSET + 2.4
APPS = ["GST Quotation", "Salary Slip", "Rent Agreement", "Business Plan Studio", "Resume Studio", "Catalogue Photo Studio",
        "Pitch Deck Builder", "EMI Calculator", "Offer Letter", "Mail Brain", "Brand Identity Studio", "Meal Plan Studio",
        "Trip Planner Studio", "Income Tax Regime Planner", "Wedding Planner Studio", "Jewellery Shot Studio", "Ad Campaign Studio",
        "Proforma Invoice", "Purchase Order", "Legal Notice", "Mock Interview Coach", "Food Menu Photo Studio", "Homework Explainer",
        "Maa ki Virasat", "Partnership Deed", "Cash Flow Forecaster", "Podcast Studio", "Virtual Model Try-On", "Pricing Strategy Lab",
        "WhatsApp Sales Funnel", "Delivery Challan", "Company Registration Guide", "Ebook Writer", "SIP Calculator", "AI Headshot Studio"]
TAGS = ["Studio", "Money", "Legal", "HR", "Photos", "Sales"]
spec = {'offset': OFFSET, 'dur': DUR, 'apps': APPS, 'tags': TAGS}

work = HERE / '.work' / fmt
anim.prepare(HERE / 'template.html', spec, DUR, work)
html = (work / 'index.html').read_text()
(work / 'index.html').write_text(html.replace('__W__', str(W)).replace('__H__', str(H)).replace('__SEED__', '7'))
shutil.copytree(HERE / 'assets', work / 'assets', dirs_exist_ok=True)

if '--snap' in sys.argv:
    times = [float(x) for x in sys.argv[sys.argv.index('--snap') + 1].split(',')]
    anim.snapshots(work, times, HERE / f'snaps-{fmt}')
    sys.exit()

silent = HERE / f'.work/{fmt}-silent.mp4'
anim.render(work, silent)
out = HERE / f'ezyourlife-launch-{fmt}.mp4'
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', silent, '-i', HERE / 'audio' / 'mix.wav', '-map', '0:v', '-map', '1:a',
                '-c:v', 'copy', '-af', 'loudnorm=I=-14:TP=-1.0:LRA=9', '-ar', '48000', '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', out], check=True)
print('done', out)
