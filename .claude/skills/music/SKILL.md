---
name: music
description: 음악 만들기·편집. 멜로디/코드 작곡(MIDI), 악기 소리로 렌더링(wav/mp3), 오디오 자르기·이어붙이기·페이드·음량 맞추기, 영상용 배경음악. "음악", "작곡", "멜로디", "BGM", "MIDI", "mp3", "노래" 가 나오면 사용.
---

# 음악 만들기·편집

## 준비
`bash scripts/setup-media.sh` → FluidSynth + General MIDI 사운드폰트(FluidR3_GM), Python(midiutil, mido, pydub).

## 1) 작곡 → MIDI (검증됨)
```python
from midiutil import MIDIFile
m = MIDIFile(2); m.addTempo(0, 0, 100)           # 트랙 수, BPM
m.addProgramChange(0, 0, 0, 0)                    # 트랙0 채널0: 피아노(0)
m.addProgramChange(1, 1, 0, 48)                   # 트랙1 채널1: 현악(48)
# addNote(트랙, 채널, 음높이(60=가운데 도), 시작박, 길이박, 세기)
m.addNote(0, 0, 60, 0, 1, 90)
m.writeFile(open("song.mid", "wb"))
```
자주 쓰는 악기 번호(GM): 0 피아노, 24 기타, 32 베이스, 40 바이올린, 48 현악합주, 56 트럼펫, 73 플루트, 88 신스패드. 드럼은 채널 9(10번째).

## 2) MIDI → 소리 파일 (검증됨)
```bash
fluidsynth -ni -F song.wav -r 44100 /usr/share/sounds/sf2/FluidR3_GM.sf2 song.mid
ffmpeg -y -i song.wav -af loudnorm -b:a 192k song.mp3
```

## 3) 오디오 편집 (ffmpeg)
| 작업 | 옵션 |
|---|---|
| 자르기 | `-ss 5 -to 35` |
| 페이드 인/아웃 | `-af "afade=t=in:d=2,afade=t=out:st=28:d=2"` |
| 이어붙이기 | `-filter_complex "[0:a][1:a]concat=n=2:v=0:a=1"` |
| 반복(루프) | `-stream_loop 3 -i loop.wav` |
| 템포/피치 | `atempo=1.1`, `asetrate=44100*1.06,aresample=44100` |
| 음량 표준화 | `loudnorm` (유튜브 기준 약 -14 LUFS) |

## 작업 순서
1. 분위기·용도·길이·BPM·조성(예: C장조, 밝게, 60초, 100BPM)을 먼저 정한다.
2. 코드 진행 → 멜로디 → 베이스/드럼 순으로 쌓는다. 각 단계마다 렌더링해서 들려준다(mp3 전달).
3. 사용자가 DAW(작곡 프로그램)에서 이어서 다듬을 수 있게 .mid 파일도 함께 준다.

## 한계와 주의
- 이 방식은 악기 연주(MIDI) 음악만 가능. 사람 목소리 노래·가사 보컬은 외부 AI 음악 서비스가 필요.
- 기존 곡의 멜로디·가사를 베끼지 않는다. 항상 새로 작곡한다.
- 클라우드에서는 실시간으로 들을 수 없으니 파일로 만들어 전달한다.
