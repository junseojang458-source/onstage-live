# ONSTAGE LIVE

내가 아이돌이 되어 라이브 방송, DM, 피드로 AI 팬들과 소통하는 체험 웹앱입니다.
사용자는 API 키 없이 바로 쓸 수 있고, Claude 키는 서버(Cloudflare Worker)에만 있습니다.

- 앱: https://junseojang458-source.github.io/onstage-live/
- 서버 코드: `api/` (GitHub에 올리면 Actions가 Cloudflare에 자동 배포)

## 무료 / 구독
| | 무료 | 구독 코드 |
|---|---|---|
| AI 모델 | Claude Haiku 5.5 | Claude Opus 5.5 |
| 라이브 | 무대 화면, 하루 10분 | 실시간 카메라, 시간 제한 없음 |
| 팬 규모·화력 | 대형·뜨거움까지 | 월드스타·폭발까지 |
| 분당 요청 | 20회 | 40회 |

결제 기능이 생기기 전까지는 구독 코드(`PREMIUM_CODE`)를 아는 사람만 구독 기능을 씁니다.

## 서버 설정 (처음 한 번)
1. Cloudflare 가입 → 오른쪽 위 프로필 → API Tokens → Create Token → "Edit Cloudflare Workers" 템플릿으로 토큰 생성
2. Cloudflare 대시보드 → Workers & Pages 화면에서 Account ID 복사
3. platform.claude.com → API Keys에서 키 생성, Limits에서 월 사용 한도 설정
4. 이 저장소 → Settings → Secrets and variables → Actions → New repository secret 으로 4개 등록
   - `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `ANTHROPIC_API_KEY`, `PREMIUM_CODE`(원하는 구독 코드)
5. Actions → Deploy API → Run workflow

## 개인정보
- 영상은 저장되지 않으며, 구독 라이브 중 몇 초마다 한 장면만 서버를 거쳐 Anthropic API로 전송됩니다.
- 프로필, 메시지, 글은 이 기기의 브라우저에만 저장됩니다.

## 플레이스토어

출시 순서는 [PLAYSTORE.md](PLAYSTORE.md)에 정리되어 있어요.
