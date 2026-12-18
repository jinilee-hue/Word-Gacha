# Word Gacha — Phonics Meaning First

그림으로 단어 뜻을 먼저 보고 → 단어 글자·소리를 잇는 가챠 게임 (교사 스마트보드용, 기준 1280×800).
공유: https://jinilee-hue.github.io/Word-Gacha/

- 기획: `Meaning First_상세기획.pptx` (PIVOT CDD, 2026.12) · 룩·모션: `Word Gacha_intro.png`, `Word Gacha_game.png`, 인트로 영상

## 실행
빌드 없음(ES modules + vendored three r180).
```
python3 tools/serve.py 5397                       # 이 폴더에서 (캐시 끔)
open http://127.0.0.1:5397/                       # ?lesson=1~10 = 반의 현재 레슨(기본 5)
```
QA용: `?nointro`(인트로 건너뜀), `?debug`(`window.WG`), `?ts=N`(느린 재생), `?lang=en`(영어 대사).

## 흐름 (기획 슬라이드 4–8 + 사용자 2026-12-08 + 피드백 1차 ①②④⑥⑧, 2026-12-14)
1. 페이지가 열리면 바로 START 화면 + 배경음악(브라우저가 첫 터치 전 소리를 막으면 첫 터치부터). 타이틀은 기계 위 가운데.
   how to 음성 인트로·몬스터 캐릭터는 뺐다(①⑥) — 코드는 남아 있고 `js/main.js`의 `HOWTO`·`MONSTER`를 `true`로 하면 돌아온다.
   START 위 손 안내도 없음(사용자 2026-12-14).
2. START → 타이틀이 화면 왼쪽 위로 옮겨 가 작아짐(④), 공만 굴러감(달그락 소리 없음 ⑤ — 배경음악과 겹쳐서. 다이얼 딸깍·캡슐 소리는 그대로) → **노란 다이얼을 돌리면**(드래그·탭) 캡슐이 나와 바로 열림(빛 효과).
3. 화면 **가운데** 단어 카드(기울기 없음 ⑧): 그림(투명 여백 잘라 칸을 채움) + 단어 음성 1회 → 단어 글자 + 음성 1회. 다시 듣기 = **카드 어디든 탭**(🔊 버튼 없음 ②).
   카드 바깥 양옆(카드 높이 가운데): < > = ☰ 목록 순서(보이는 레슨들, 레슨마다 단어)의 이전·다음 단어. < = 카드가 바로 바뀜(목록 첫 단어엔 없음),
   > = 카드가 닫히고 기계가 저절로 다음 캡슐을 뽑음(노란 다이얼은 한 판의 첫 캡슐만, 사용자 2026-12-14).
   글자 색: 기획 시트에서 빨간 글자로 표시된 글자만 포인트 색(분홍), 나머지는 한 색(남색) — `tools/build_points.py`.
4. X: 카드에서 → 다이얼 화면(다음 단어, 돌리기만 하면 됨) · 다이얼 화면에서 → START 화면. 기계의 ◀ ▶ 는 없음(2차 피드백 ①: 기능 오해) — 단어 고르기는 ☰ 목록, 카드의 < > . 왼쪽 위 로고는 카드가 떠 있는 동안에도 그대로 보임(2차 ③).
5. 상단 오른쪽: ☰(Lessons | Words 한 패널, Wake the Capybara 방식) · 🔊(배경음악) · X.

## 만드는 도구
| 도구 | 내용 |
|---|---|
| `tools/build_words.py` | 단어 = 기획서 구글시트 "FPR K L1-L10 Target Words"(시트 131개 중 130개, 시트 순서 — L10 'did'는 그림으로 뜻을 보여 줄 수 없어 뺌, 피드백 ⑨ · `DROP`) → `js/words.js`, 그림·음성. 시트 링크는 공개 저장소에 넣지 않음: `data/sheet_url.txt`(git 제외) 또는 `WG_SHEET_URL` |
| `tools/build_points.py` | 포인트 색 글자 = 기획 시트 Word 칸의 빨간 글자(서식, CSV엔 없어 xlsx로 읽음) → `js/word-points.js` (레슨\|단어 → 글자 위치) |
| `tools/build_word_svg.py` | 카드 글자 = FPR 기본 폰트 **Report Bold**(FPR 전용 서체 사용 가이드, 폰트 팩 v1.1 — Downloads/Poly_Phonics_Font_Pack_v1.1). Report는 상용 라이선스라 폰트 파일은 넣지 않고 단어마다 SVG로 만든다(글자별 평면 도형, 입체·그림자 없음 — 사용자 2026-12-08) → `assets/word-svg/` |
| `tools/build_ball_glyphs.py` | 가챠 공 글자도 같은 Report Bold(사용자 2026-12-14) — a–z 글자 도형(꼬리 q = ss01) → `js/ball-glyphs.js`, `machine.js`가 글자를 평평한 스티커로 그린 뒤 구 표면에 붙임(위도 따라 눌리던 찌그러짐 없음). 나오는 캡슐은 위·아래 반구가 각자 한 색. 폰트 파일은 넣지 않음 |
| `tools/build_voice.py` | 몬스터 대사(phonics 공통 튜터 목소리) → `assets/voice/`, `js/voice-lines.js` |
| `tools/make_bgm.py` | 배경음악(스카, F 156 BPM, 다른 게임과 다른 곡) → `assets/audio/bgm.mp3` |

카드 그림 = 콘스텔라 대표 그림(`assets/words/`). 받은 주소 목록 `data/constella_pictures.json`은 내부 서버 주소라 git 제외.

## 파일
| 파일 | 내용 |
|---|---|
| `js/main.js` | 렌더러·카메라·상태(gate → intro → ready → armed → spin → card → cardIdle)·HUD·메뉴·인트로 |
| `js/stage.js` | 배경 = 가챠 가게 그림(`assets/img/bg-shop.webp` ← Downloads `Gemini_Generated_Image_bo07…png`, 오른쪽 아래 Gemini ✦는 역합성으로 지움, 채도 +30 %(기계와 차이 줄임), 기계가 돋보이게 살짝 흐림(1280 기준 ≈2px)·가장자리 어둡게·기계 뒤 은은하게 밝게를 그림에 직접 입힘(유리 속 배경과 맞추려고, 사용자 2026-12-14). 기계엔 뒤에서 비추는 테두리 빛, css `#app`, 사용자 2026-12-14) , 조명(하늘 = 크림 천장, 바닥 반사 = 베이지). 바닥엔 드리우는 그림자 없이 닿는 자리 접지 그림자만(그림 속 카운터·화분처럼, `machine.js`). 유리구가 뒤 가게를 비추도록 같은 그림을 투과 버퍼에만 그림(화면엔 CSS 그림 그대로). 예전 3D 방·노란 무대는 `ROOM_3D = true`로 다시 켬 |
| `js/machine.js` | 가챠 머신(SDF 클레이), 유리구, 공 40개 물리, 노브, 배출구, 나온 캡슐, 오른쪽 바닥의 뽑은 캡슐 장식 |
| `js/monster.js` | 몬스터 3D 클레이(레퍼런스 맞춤, `dev/monster.html`), 표정·립싱크 — 지금은 화면에 안 씀(`MONSTER = false`, 피드백 ⑥) |
| `js/audio.js` | 음성·배경음악·합성 효과음. 립싱크: 대사마다 10 ms 단위 음량·밝기를 미리 분석 → 스피커로 **들리는 시점**(출력 지연 포함)에 맞춰 입이 살짝 먼저 움직임 |
| `js/fx.js` | 캡슐이 열릴 때 빛 효과 |
| `js/words.js` | 생성물 — `tools/build_words.py` |
