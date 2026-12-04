# 문서 작업 메모 (Claude 기억용)

사용자는 한국어로 대화하며 한글·워드·PDF·PPT 문서 작업을 자주 한다. 답변은 한국어로.

## 형식별로 쓸 스킬
| 형식 | 스킬 | 핵심 |
|---|---|---|
| .hwp / .hwpx (한글) | `.claude/skills/hwp` (이 저장소) | hwpx는 읽기·쓰기, hwp는 읽기·변환만 |
| .docx (워드) | `anthropic-skills:docx` | 서식·표·변경내용 추적, 템플릿 채우기 |
| .pdf | `anthropic-skills:pdf` | 추출·병합·분할·양식 채우기·OCR |
| .pptx | `anthropic-skills:pptx` | 이 저장소에 교육교안 pptx 있음 |
| .xlsx / .csv | `anthropic-skills:xlsx` | |
| 형식 지정 없는 문서 | `anthropic-skills:docs` | 공유·댓글용, 나중에 Word/PDF로 내보내기 |

## 작업 원칙
1. 원본 양식이 있으면 새로 만들지 말고 원본을 열어 필요한 부분만 고친다(서식 보존).
2. 저장 후 항상 다시 열어 내용 확인 (hwpx는 `hwpx-validate`, docx/pptx는 PDF로 변환해 눈으로 확인).
3. 변환: 한글→PDF/Word는 `hwp5odt` → `soffice --headless --convert-to pdf|docx`.
4. 결과물은 저장소 폴더에 두고 커밋·푸시해야 세션이 끝나도 남는다.

## 환경 메모
- 클라우드 세션이라 사용자 PC 프로그램(한컴오피스, Antigravity 등)은 설치할 수 없음.
- 사용자 PC "MyPartner"의 "클로드작업물" 폴더는 아직 클라우드 세션에 연결되지 않음(Claude 앱 업데이트 필요 가능성).
- LibreOffice(soffice) 사용 가능.
