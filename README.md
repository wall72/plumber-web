# Plumber

파이프를 이어 물이 새지 않게 흐르게 만드는 게임입니다. Palm OS 시절 Pipe Dream/Plumber 계보의 웹 버전으로, [memory-web](https://github.com/wall72/memory-web), [minehunt-web](https://github.com/wall72/minehunt-web), [vexed-web](https://github.com/wall72/vexed-web), [bejeweled-web](https://github.com/wall72/bejeweled-web), [sokoban-web](https://github.com/wall72/sokoban-web), [rushhour-web](https://github.com/wall72/rushhour-web), [lightsout-web](https://github.com/wall72/lightsout-web), [samegame-web](https://github.com/wall72/samegame-web), [fruitsnine-web](https://github.com/wall72/fruitsnine-web), [summing-web](https://github.com/wall72/summing-web)과 같은 인프라 위에 만들었습니다. 설치나 빌드 없이 정적 HTML/CSS/바닐라 JS로 동작합니다.

**플레이:** https://wall72.github.io/plumber-web/

## 게임 방법

- 보드 위 대기열에 다음 파이프 다섯 개가 보입니다. **칸을 누르면 강조된 다음 파이프가 그 칸에 놓입니다(1수).** 파이프는 직선(가로/세로), 꺾인 파이프(4방향), 십자 파이프가 나옵니다.
- 이미 놓았지만 아직 물이 차지 않은 파이프를 누르면 **-5점으로 덮어씁니다.** 물이 찬 파이프와 주황색 수원지는 바꿀 수 없습니다.
- 카운트다운이 끝나면 수원지에서 물이 한 칸씩 흐릅니다. 흐르는 동안에도 계속 파이프를 놓을 수 있습니다. **물 흘리기 버튼**으로 일찍 시작하면 남은 카운트다운 1초마다 +2 보너스를 받습니다.
- 물이 빈 칸, 맞지 않는 입구, 보드 가장자리, 이미 물이 찬 파이프로 새면 게임이 끝납니다.
- **점수:** 물이 채운 파이프마다 +10, 십자 파이프를 두 번째로 가로질러 통과하면 +50, 덮어쓰기마다 -5(0점 아래로는 안 내려감), 조기 시작 보너스 초당 +2. 기록은 모드별로 따로 저장되고, 점수 높은 순, 그다음 채운 파이프 많은 순으로 정렬됩니다.
- **모드:** 보통은 7×9, 카운트다운 18초, 물은 1.3초마다 한 칸. 어려움은 8×10, 카운트다운 12초, 물은 0.9초마다 한 칸. 진행 중에 모드를 바꾸면 현재 게임이 사라집니다(확인 대화상자).
- 게임이 끝나면 결과 화면에서 이름을 입력해 기록을 저장합니다. "익명으로 저장"도 가능합니다.

## 주요 기능

- 세로/가로 화면에 대응하는 반응형 레이아웃, 모바일 탭, 키보드(N 새 게임, Space 물 흘리기)
- 파이프는 이미지 없이 인라인 SVG로 그림: 슬레이트색 파이프 몸통, 연한 내부 채널, 물이 찬 구간은 파란 물줄기
- 순수 로직(`logic.js`) 분리: 파이프 입구/출구, 흐름·누수 판정, 덮어쓰기 벌점, 점수, 탐욕 봇 시뮬레이션, 리더보드 정규화 — 단위 테스트가 모드별 봇 게임 1,000판씩 점수 분포(보통 중앙값 235점, 어려움 120점)를 검증
- 진행 중인 게임 자동 저장·복원 (물이 흐르는 중에도 새로고침하면 이어서 플레이)
- 게임 종료 시 사용자명 입력 (최대 12자, 다음 게임에 기억)
- 모드별로 최대 20개까지 저장되는 리더보드: 기본은 기기별 로컬 저장, `config.js`에 Google Apps Script URL을 설정하면 서버(Google 스프레드시트) 공유 리더보드 (GitHub Pages/로컬/자체 서버 어디서나 동일, 서버 장애 시 로컬로 대체. 설정 방법: `server/apps-script/README.md`. GitHub Pages 배포 시에는 레포 변수 `LEADERBOARD_API_URL`로 주입되며, 실제 URL은 커밋하지 않습니다)
- `localStorage` 키는 전부 `plumber-` 접두사 (같은 오리진의 다른 게임과 충돌 방지)
- English/한국어 UI (기본 English, 헤더의 EN|KO 토글로 전환)와 How to Play 팝업
- PWA: 홈 화면에 설치하고 오프라인에서도 실행. 실제 PNG `apple-touch-icon.png`(180×180)를 포함하고, 아이콘 링크에는 게임별 쿼리(`?v=plumber1`)를 붙입니다
- 단위 테스트 + Playwright E2E 테스트, GitHub Pages 자동 배포

## 로컬 실행

`index.html`을 브라우저에서 바로 열어도 되지만, 로컬 서버로 여는 것을 권장합니다.

```bash
python3 -m http.server 8000
# 또는
npx http-server -p 8000
```

브라우저에서 `http://localhost:8000`을 엽니다.

## 테스트

```bash
npm test                 # 단위 테스트 (Node 내장 러너, Node 18 이상)
npm ci                   # E2E 준비: 의존성 설치
npx playwright install chromium
npm run test:e2e         # Playwright E2E (모바일/데스크톱)
```

- 단위 테스트: 파이프 입구/출구, 수원지 배치, 대기열 분포, 배치·덮어쓰기 벌점, 조기 시작 보너스, 흐름·누수 판정(빈 칸/맞지 않는 입구/가장자리/찬 파이프), 십자 파이프 두 번째 통과 보너스, 저장 형식 검증, 리더보드 정렬(점수·파이프 내림차순·모드별 상위 20개), Apps Script 검증/정렬, 봇 시뮬레이션 모드별 1,000판
- E2E 테스트(`e2e/game.spec.js`): 보드 배치와 셸 캐시 버전(`plumber-v1`), 배치·덮어쓰기 흐름, 어려움 모드, 저장 복원 후 누수와 기록 저장, 파이프·수원지 색 대비, 기록 화면, 언어 전환, 게임 방법 팝업

## 배포

`main` 브랜치에 푸시하면 `.github/workflows/pages.yml`이 단위·E2E 테스트를 실행하고, 모두 통과하면 GitHub Pages에 배포합니다. 처음 한 번은 레포 **Settings > Pages > Source를 GitHub Actions로** 설정해야 합니다. 리더보드 URL은 푸시 전에 레포 변수 `LEADERBOARD_API_URL`에 등록하는 것을 권장합니다(첫 배포부터 연결 상태가 되도록).

## 제한 사항

- 효과음은 없습니다.
- 서버 리더보드는 선택 사항이며 URL을 설정해야 동작합니다. 기록은 서버에서 재현 검증하지 않습니다(모드와 점수·파이프 범위만 검사).

## 크레딧과 라이선스

- 원작 계보: Pipe Dream / Plumber (Palm OS). 파이프는 이미지 없이 SVG로 그립니다.
- 코드: [MIT License](LICENSE)
