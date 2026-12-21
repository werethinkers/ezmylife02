# Launch video (20 s, 9:16 and 16:9)

Made with the animation skills kit from github.com/artemnovitckii/claude-animation-skills (HyperFrames + GSAP, free Kokoro voice, music and sound made in code).

1. Install the kit: `git clone https://github.com/artemnovitckii/claude-animation-skills ~/claude-animation-skills && cd ~/claude-animation-skills && ./install.sh --voice`
2. Put `assets/` next to these files (the two fonts from `public/fonts` and the design previews used: gym-website, wedding).
3. Voice: from this folder, `~/claude-animation-skills/kit/.venv/bin/python ~/claude-animation-skills/skills/stick-figure/engine/tools/tts_kokoro.py am_michael 1.1`, then copy `audio/vo_kokoro.wav` to `audio/vo.wav`.
4. Sound: `~/claude-animation-skills/kit/.venv/bin/python audio.py`
5. Video: `python3 build.py vertical` and `python3 build.py wide` (about 5 minutes each).

Scene times follow the voiceover word times; change `script.json` and the `t(...)` values in `template.html` together.
