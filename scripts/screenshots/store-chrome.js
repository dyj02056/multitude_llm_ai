// 크롬 웹 스토어용 스크린샷 (1280×800): 실제 크롬에 이 저장소의 extension/을 설치해 찍는다.
//   node scripts/screenshots/store-chrome.js ko
//   node scripts/screenshots/store-chrome.js en
//
// [쉽게 말하면] 빈 임시 프로필로 크롬을 띄우므로 쓰던 크롬 · 계정은 건드리지 않습니다.
// 패널 안은 로그인하지 않은 실제 AI 사이트이고, 질문은 보내지 않습니다 (쿠키 창은 필수만 허용).
// 비교 · 분석 · 수정안 장면의 답변 글과 demo-app 프로젝트는 예시입니다 (실제 AI의 답이 아님).
// 사이트 화면은 그때그때 바뀌므로 찍은 뒤 그림을 눈으로 확인하세요. MLA_CHROME=크롬 경로, MLA_SHOT_OUT=저장 폴더
'use strict';
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const S = require('./sample');

const ROOT = path.join(__dirname, '..', '..');
const lang = process.argv[2] === 'en' ? 'en' : 'ko';
const en = lang === 'en';
const T = (ko, e) => (en ? e : ko);
const OUT = process.env.MLA_SHOT_OUT || path.join(ROOT, 'store', 'screenshots', lang);
const CHROME = process.env.MLA_CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const Q=T('처음 배울 언어로 Python과 JavaScript 중 무엇이 좋을까?','Python or JavaScript: which should I learn first?');
// 계정 없이도 화면이 뜨는 서비스. Genspark는 접속 지역 언어로 나와 영어판은 Z.ai를 쓴다
const FOURTH = en ? 'zai' : 'genspark';
const names = { gemini: 'Gemini', chatgpt: 'ChatGPT', perplexity: 'Perplexity', [FOURTH]: en ? 'Z.ai' : 'Genspark' };
const ids = Object.keys(names);
const ANS={
gemini:T('목표에 따라 고르세요.\n\n- 데이터 분석이나 AI가 목표라면 Python\n- 눈에 보이는 웹 화면을 만들고 싶다면 JavaScript\n\n둘 다 처음 배우기 쉬운 편이고, 하나를 익히면 다른 하나는 훨씬 빨리 배웁니다.','It depends on your goal.\n\n- Data analysis or AI: Python\n- Web pages you can see right away: JavaScript\n\nBoth are friendly to beginners, and once you know one, the other is much faster to learn.'),
chatgpt:T('대부분의 입문자에게는 Python을 권합니다.\n\n1. 문법이 짧고 읽기 쉽습니다.\n2. 자동화, 데이터, AI까지 바로 이어집니다.\n3. 오류 메시지가 이해하기 쉽습니다.\n\n웹 개발이 목표라면 JavaScript부터 시작해도 좋습니다.','For most beginners I suggest Python.\n\n1. The syntax is short and easy to read.\n2. It leads straight to automation, data and AI.\n3. Error messages are easier to understand.\n\nIf web development is your goal, starting with JavaScript is fine.'),
perplexity:T('두 언어 모두 입문용으로 널리 쓰입니다.\n\n- Python: 교육 과정에서 많이 쓰이고 데이터 분야에 강함\n- JavaScript: 설치 없이 브라우저만으로 바로 실행\n\n빨리 결과를 보고 싶다면 JavaScript가 유리합니다.','Both are widely used for beginners.\n\n- Python: common in courses and strong in data work\n- JavaScript: runs in the browser with nothing to install\n\nIf you want to see results quickly, JavaScript has the edge.'),
[FOURTH]:T('만들고 싶은 것을 먼저 정하세요.\n\n- 업무 자동화, 데이터 정리: Python\n- 웹사이트, 간단한 게임: JavaScript\n\n한 언어를 정해 작은 프로젝트를 끝까지 만들어 보는 것이 가장 중요합니다.','Decide what you want to build first.\n\n- Automating work or cleaning data: Python\n- Websites and small games: JavaScript\n\nWhat matters most is finishing one small project in the language you pick.')};
const AN=T(`## 공통 의견
- 만들고 싶은 것에 맞춰 고르는 것이 가장 중요하다
- 데이터와 AI는 Python, 웹 화면은 JavaScript가 어울린다

## 이견
| 쟁점 | Gemini | ChatGPT | Perplexity | Genspark | 판단 |
|---|---|---|---|---|---|
| 하나만 고른다면 | 목표에 따라 | Python | 언급 없음 | 목표에 따라 | 목표가 없다면 Python이 무난함 |
| 빨리 결과 보기 | 웹이면 JavaScript | 언급 없음 | JavaScript | 언급 없음 | 브라우저만 있으면 되는 JavaScript가 유리함 |

## 근거 부족
- ChatGPT: "오류 메시지가 이해하기 쉽다" — 비교 근거가 없음

## 최종 답변
만들고 싶은 것이 있다면 거기에 맞추세요. 웹사이트라면 JavaScript, 데이터나 자동화라면 Python입니다. 아직 정하지 못했다면 문법이 짧은 Python으로 시작해 작은 프로젝트 하나를 끝내 보세요.`,`## Common ground
- Choosing by what you want to build matters most
- Python suits data and AI, JavaScript suits web pages

## Disagreements
| Issue | Gemini | ChatGPT | Perplexity | Z.ai | Verdict |
|---|---|---|---|---|---|
| If you pick only one | Depends on goal | Python | Not mentioned | Depends on goal | Python is a safe choice without a goal |
| Seeing results quickly | JavaScript for web | Not mentioned | JavaScript | Not mentioned | JavaScript, since a browser is enough |

## Weak evidence
- ChatGPT: "error messages are easier to understand" — no comparison given

## Final answer
Choose by what you want to build: JavaScript for websites, Python for data or automation. If you have not decided yet, start with Python for its short syntax and finish one small project.`);
const now=Date.now();
const round={question:Q,answers:ids.map(i=>({id:i,name:names[i],text:ANS[i],md:ANS[i]})),analysis:{judge:'Gemini',at:now,text:AN,md:AN,mode:'analysis',names:ids.map(i=>names[i])}};
const tr=s=>en?s.replace('`getUser`가 실패 응답을 그대로 돌려줍니다. 상태 코드를 확인하고 캐시를 붙였습니다.','`getUser` returned failed responses as is. I added a status check and a cache.').replace('실패 응답을 오류로 바꾸고 테스트를 더했습니다.','Failed responses now throw, and I added a test.').replaceAll('파일: ','File: ').replaceAll('사용자를 불러오지 못했습니다','Could not load the user').replaceAll('불러오지 못했습니다','Could not load').replaceAll('없는 사용자면 오류','throws for an unknown user').replaceAll('사용자 정보를 불러오는 예시 프로젝트','Sample project that loads user data'):s;
const code={question:T('getUser가 실패 응답을 처리하도록 고쳐 줘','Make getUser handle failed responses'),answers:['gemini','chatgpt'].map(i=>({id:i,name:names[i],text:tr(S.PROJECT_ANSWERS[i]),md:tr(S.PROJECT_ANSWERS[i])}))};
const files=Object.fromEntries(Object.entries(S.PROJECT_FILES).map(([k,v])=>[k,tr(v)]));files['.mla/roadmap.json']=JSON.stringify(S.roadmapCardSample(lang),null,2);

// ---------- 크롬 (DevTools 파이프) ----------
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mla-store-shot-'));
fs.cpSync(path.join(ROOT, 'extension'), path.join(tmp, 'ext'), { recursive: true });
const chrome = spawn(CHROME, [`--user-data-dir=${path.join(tmp, 'profile')}`, '--remote-debugging-pipe', '--enable-unsafe-extension-debugging', '--no-first-run', '--no-default-browser-check', `--lang=${en ? 'en-US' : 'ko'}`, '--window-size=1320,960', 'about:blank'], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
const exited = new Promise((r) => chrome.once('exit', r));
const pending = new Map();
const sessions = new Map(); // sessionId → 탭 · 패널 정보
let seq = 0;
let buf = '';
const send = (method, params = {}, sessionId) =>
  new Promise((resolve) => {
    pending.set(++seq, resolve);
    chrome.stdio[3].write(JSON.stringify({ id: seq, method, params, sessionId }) + '\0');
  });
const attach = (sessionId) => send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: false, flatten: true }, sessionId);
chrome.stdio[4].setEncoding('utf8');
chrome.stdio[4].on('data', (d) => {
  buf += d;
  for (let i; (i = buf.indexOf('\0')) >= 0; buf = buf.slice(i + 1)) {
    const m = JSON.parse(buf.slice(0, i));
    if (m.id) {
      pending.get(m.id)?.(m);
      pending.delete(m.id);
    } else if (m.method === 'Target.attachedToTarget') {
      sessions.set(m.params.sessionId, m.params.targetInfo);
      attach(m.params.sessionId);
    } else if (m.method === 'Target.detachedFromTarget') sessions.delete(m.params.sessionId);
    else if (m.method === 'Target.targetInfoChanged') for (const [k, t] of sessions) if (t.targetId === m.params.targetInfo.targetId) sessions.set(k, m.params.targetInfo);
  }
});
const find = (type, part) => [...sessions].reverse().find(([, t]) => t.type === type && t.url.includes(part))?.[0];

async function run() {
  await send('Target.setDiscoverTargets', { discover: true });
  await attach();
  const ext = await send('Extensions.loadUnpacked', { path: path.join(tmp, 'ext') });
  if (!ext.result) throw new Error(`확장 설치 실패: ${ext.error?.message}`);
  await sleep(1500);
  await send('Target.createTarget', { url: `chrome-extension://${ext.result.id}/app.html` });
  await sleep(2500);
  const app = find('page', `${ext.result.id}/app.html`);
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false }, app);
  const ev = async (js, session = app) => {
    const r = await send('Runtime.evaluate', { expression: js, awaitPromise: true, returnByValue: true, userGesture: true }, session);
    if (r.error || r.result.exceptionDetails) throw new Error(r.error?.message || r.result.exceptionDetails.exception?.description);
    return r.result.result.value;
  };
  const shot = async (name) => {
    const r = await send('Page.captureScreenshot', { format: 'png' }, app);
    fs.writeFileSync(path.join(OUT, `${name}.png`), Buffer.from(r.result.data, 'base64'));
    console.log('saved', `${lang}/${name}.png`);
  };
  const click = (sel) => ev(`document.querySelector(${JSON.stringify(sel)}).click(); 1`);
  const view = (v) => ev(`host.setView('${v}'); 1`);
  const ask = (text) => ev(`{ const p = document.querySelector('#prompt'); p.value = ${JSON.stringify(text)}; p.dispatchEvent(new Event('input', { bubbles: true })); p.blur(); } 1`);
  // 화면이 읽는 답변을 예시 글로 바꾼다 (그리는 것은 확장의 실제 코드)
  const setAnswers = (r) => ev(`{ const r = ${JSON.stringify(r)}; r.answers.forEach((a) => (a.color = state.services.find((s) => s.id === a.id).color)); host.getAnswers = async () => structuredClone(r); } 1`);

  await ev(`host.setSettings({ lang: '${lang}', onboarded: true }); 1`);
  await sleep(800);
  await ev('setTimeout(() => location.reload(), 50); 1');
  await sleep(4000);
  await ev(`host.openModels(${JSON.stringify(ids)}); 1`);
  await sleep(13000);
  for (const site of ['//chatgpt.com', 'www.perplexity.ai/', 'gemini.google.com', en ? 'chat.z.ai' : 'genspark.ai']) {
    const s = find('iframe', site);
    if (s) await ev("[...document.querySelectorAll('button')].find((b) => /^(비필수|필수 항목만|Reject|Necessary|Only necessary)/i.test(b.innerText.trim()))?.click(); 1", s);
  }
  await sleep(2000);

  await ask(Q);
  await sleep(500);
  await shot('01-ask-all');
  await ask('');

  await setAnswers(round);
  await view('compare');
  await sleep(1200);
  await shot('02-compare');
  await click('#compareTabs button[data-ctab="analysis"]');
  await sleep(800);
  await shot('03-analysis');
  await view('panels');

  // 예시 프로젝트를 브라우저 안 임시 폴더(OPFS)에 만들고, 폴더 고르기 창 대신 그 폴더를 준다
  await ev(`(async () => {
    const root = await (await navigator.storage.getDirectory()).getDirectoryHandle('demo-app', { create: true });
    for (const [file, text] of Object.entries(${JSON.stringify(files)})) {
      const parts = file.split('/');
      let dir = root;
      while (parts.length > 1) dir = await dir.getDirectoryHandle(parts.shift(), { create: true });
      const w = await (await dir.getFileHandle(parts[0], { create: true })).createWritable();
      await w.write(text);
      await w.close();
    }
    window.showDirectoryPicker = async () => root;
    document.querySelector('#projectBtn').click();
  })()`);
  await sleep(3500);
  await shot('05-roadmap-card');

  await setAnswers(code);
  await click('#changesBtn');
  await sleep(1500);
  await ev("[...document.querySelectorAll('#changesCols button')].filter((b) => /미리보기|Preview/.test(b.textContent))[1].click(); 1");
  await sleep(1200);
  await shot('04-patch-preview');
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const limit = setTimeout(() => (console.error('시간 초과'), chrome.kill()), 90e3);
  try {
    await Promise.race([run(), exited.then(() => Promise.reject(new Error('크롬이 먼저 닫혔습니다')))]);
  } catch (err) {
    console.error(err.message);
    process.exitCode = 1;
  }
  clearTimeout(limit);
  send('Browser.close');
  await Promise.race([exited, sleep(4000)]);
  chrome.kill();
  await sleep(500);
  fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
  process.exit();
})();
