---
name: video
description: 영상 제작·편집. 자르기, 이어붙이기, 자막(한글) 넣기, 배경음악 깔기, 이미지 슬라이드쇼, 세로 쇼츠 변환, 썸네일 추출, 용량 줄이기. "영상", "동영상", "쇼츠", "자막", "편집", "mp4" 가 나오면 사용.
---

# 영상 제작·편집 (ffmpeg)

## 준비
`bash scripts/setup-media.sh` (한글 폰트 NanumGothic, Python venv /tmp/mv). ffmpeg는 기본 설치됨.
원본 정보 먼저 확인: `ffprobe -v error -show_entries stream=codec_name,width,height,duration -of csv=p=0 입력.mp4`

## 검증된 레시피 (2026-12 이 환경에서 테스트함)
```bash
# 이미지 + 음악 + 한글 자막 → mp4
ffmpeg -y -loop 1 -i bg.png -i music.mp3 \
  -vf "subtitles=sub.srt:force_style='FontName=NanumGothic,FontSize=28'" \
  -c:v libx264 -pix_fmt yuv420p -c:a aac -shortest out.mp4
```
자주 쓰는 것:
| 작업 | 명령 |
|---|---|
| 구간 자르기 | `ffmpeg -ss 00:00:10 -to 00:00:25 -i in.mp4 -c:v libx264 -c:a aac cut.mp4` |
| 이어붙이기 | list.txt 에 `file 'a.mp4'` 줄 나열 → `ffmpeg -f concat -safe 0 -i list.txt -c copy all.mp4` (코덱·해상도 같을 때) |
| 세로 쇼츠(9:16) | `-vf "scale=1080:1920:force_original_aspect_ratio=decrease,pad=1080:1920:(ow-iw)/2:(oh-ih)/2"` |
| 배경음악 섞기 | `-filter_complex "[1:a]volume=0.25[b];[0:a][b]amix=inputs=2:duration=first"` |
| 슬라이드쇼 | 이미지마다 `-loop 1 -t 3 -i img.png`, `xfade=transition=fade:duration=0.5:offset=N` |
| 썸네일 | `ffmpeg -ss 2 -i in.mp4 -frames:v 1 thumb.png` |
| 용량 줄이기 | `-c:v libx264 -crf 28 -preset slow -c:a aac -b:a 128k` |
| 소리 크기 맞추기 | `-af loudnorm` |

## 작업 순서
1. 대본/장면 목록(어느 장면, 몇 초, 자막, 음악)을 먼저 사용자와 정한다.
2. 장면별 파일 → 합치기 → 자막·음악 → 마지막에 한 번만 인코딩(화질 손실 최소화).
3. **결과 확인**: 중간 프레임을 png로 뽑아 직접 눈으로 보고(자막 깨짐, 위치), ffprobe로 길이·해상도 확인.
4. 결과물은 저장소 `output/` 에 두고 커밋(대용량은 사용자에게 파일로 전달).

## 주의
- 남의 영상·음악·캐릭터를 허락 없이 쓰지 않는다. 배경음악은 music 스킬로 직접 만든 것이나 저작권 무료 음원.
- AI 영상 생성(장면을 글로 묘사해 만들기)은 외부 유료 서비스가 필요 → 플러그인(ManyMotions, Kling 등) 사용.
