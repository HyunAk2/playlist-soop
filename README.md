# SOOP 클립 플레이리스트 (ddung 플레이리스트)

이 프로젝트는 SOOP 검색 → 클립 담기 → 플리 재생/자동 다음곡 이동을 지원하는
정적 웹앱입니다. Netlify Functions(`/.netlify/functions/clip`)로 SOOP 클립 재생 URL을 받아오고,
브라우저에서는 클립 리스트/캐시/플레이리스트 상태를 LocalStorage에 저장합니다.

## 주요 기능

- SOOP 클립 검색 (드롭다운/최근 검색어/중복 제거)
- 플리(재생목록) 생성·삭제·이름 수정·정렬
- 검색 결과에서 플리에 담기 (담기 후 검색창 자동 닫힘)
- 자동 재생 후 다음 곡 이동
- 반복/셔플
- 수동 URL/메타데이터 직접 추가
- 공유 링크 복사
- 검색/클립 API 캐시 + 중복 요청 방지

## 배포 아키텍처

- 정적 파일: `dist/`
- Netlify Functions: `netlify/functions/clip.js`
- Netlify 설정: `netlify.toml`

## 로컬 점검

```bash
cd soop-playlist
node -c netlify/functions/clip.js
```

브라우저에서 `dist/index.html`을 직접 열어 기능 확인이 가능합니다.

## GitHub 연동(권장)

코드 버전 관리/자동 배포를 위해 GitHub에 연결하는 방법:

```bash
cd soop-playlist

# 원격 저장소 연결
git remote add origin https://github.com/<YOUR_GITHUB_ID>/<REPO_NAME>.git

# 메인 브랜치로 정리
git checkout -b main

# 파일 반영
git add .
git commit -m "chore: 준비된 배포판 반영"

# GitHub에 최초 푸시
git push -u origin main
```

> `<YOUR_GITHUB_ID>/<REPO_NAME>`은 본인 계정과 저장소명으로 교체하세요.

## Netlify 연동

1. Netlify에서 **New site from Git**  
2. GitHub 저장소 선택
3. Branch: `main`
4. Build settings:
   - Publish directory: `dist`
   - Functions directory: `netlify/functions`
5. 배포 완료 후 도메인 확인

`https://<site-name>.netlify.app` 또는 네임서버 연결 후 커스텀 도메인 연결 가능.

## 자주 바뀌는 파일

- 핵심 화면: `dist/index.html`
- 함수: `netlify/functions/clip.js`
- Netlify 설정: `netlify.toml`
- 캐시 제외 설정: `.gitignore`

