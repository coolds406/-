#!/usr/bin/env bash
# 영상·음악 작업 도구 설치 (클라우드 세션은 매번 새로 시작하므로 세션마다 1회 실행)
set -e
if ! command -v fluidsynth >/dev/null || [ ! -f /usr/share/sounds/sf2/FluidR3_GM.sf2 ]; then
  apt-get update -q >/dev/null 2>&1 || true
  apt-get install -y -q fluidsynth fluid-soundfont-gm fonts-nanum >/dev/null
fi
VENV=${MEDIA_VENV:-/tmp/mv}
[ -x "$VENV/bin/python" ] || python3 -m venv "$VENV"
"$VENV/bin/pip" install -q midiutil mido pydub pillow
echo "ready: ffmpeg=$(command -v ffmpeg) fluidsynth=$(command -v fluidsynth) python=$VENV/bin/python"
