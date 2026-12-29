'use strict';

// v0.38.2 (크롬 웹 스토어 "Sign in & send" 반려 대응):
// 로그인 탭에서 로그인하면 패널이 저절로 다시 열림 · 이용 동의 화면 안내 · 보내기 실패 원인(로그아웃 · 동의) 알림

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { SERVICES, servicesForCookieDomains } = require('../src/shared/services');
const { pageNeedsConsent } = require('../src/shared/page');
const i18n = require('../src/shared/i18n');

const read = (rel) => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');

test('servicesForCookieDomains: 쿠키 도메인 → 서비스 (상위 · 하위 도메인, 점 붙은 값, 최상위 도메인만은 무시)', () => {
  assert.deepEqual(servicesForCookieDomains(['.google.com']), ['gemini']);
  assert.deepEqual(servicesForCookieDomains(['chatgpt.com']), ['chatgpt']);
  assert.deepEqual(servicesForCookieDomains(['auth.qwen.ai']), ['qwen']);
  assert.deepEqual(servicesForCookieDomains(['www.perplexity.ai']), ['perplexity']);
  assert.deepEqual(servicesForCookieDomains(['CLAUDE.AI']), ['claude']);
  assert.deepEqual(servicesForCookieDomains(['com', '.ai', '', null, 3]), []);
  assert.deepEqual(servicesForCookieDomains('chatgpt.com'), []);
  assert.deepEqual(servicesForCookieDomains(['example.com']), []);
});

test('Duck.ai만 이용 동의 단서(consent)를 가지고, 문구 정규식이 올바르다', () => {
  const withConsent = SERVICES.filter((s) => s.consent).map((s) => s.id);
  assert.deepEqual(withConsent, ['duckai']);
  const re = new RegExp(SERVICES.find((s) => s.id === 'duckai').consent.text, 'i');
  for (const ok of ['I Agree', 'Agree and Continue', 'Get Started', '동의하고 계속하기', '동의합니다']) assert.ok(re.test(ok), ok);
  for (const no of ['물어보기', 'Send', '개인정보 보호정책 및 서비스 약관', 'I agree to nothing']) assert.ok(!re.test(no), no);
});

// pageNeedsConsent는 화면(DOM)을 읽는다. 필요한 만큼만 흉내 낸 가짜 화면으로 확인한다.
function fakePage({ buttons = [], inputVisible = true }) {
  const el = ({ text, shown = true, dialog = false }) => ({
    innerText: text,
    offsetWidth: shown ? 10 : 0,
    offsetHeight: shown ? 10 : 0,
    getClientRects: () => (shown ? [1] : []),
    getAttribute: () => null,
    closest: () => (dialog ? {} : null),
  });
  const btns = buttons.map(el);
  const input = el({ text: '', shown: inputVisible });
  globalThis.document = { querySelectorAll: (sel) => (sel === 'textarea' ? [input] : sel.includes('button') ? btns : []) };
  globalThis.getComputedStyle = () => ({ visibility: 'visible' });
}
const DUCK = SERVICES.find((s) => s.id === 'duckai');
const duckCfg = { consent: DUCK.consent, input: ['textarea'] };

test('pageNeedsConsent: 동의 버튼이 대화 상자 안에 있거나 입력창이 안 보일 때만 → 버튼 문구', (t) => {
  t.after(() => {
    delete globalThis.document;
    delete globalThis.getComputedStyle;
  });
  fakePage({ buttons: [{ text: '물어보기' }, { text: '개인정보 보호정책 및 서비스 약관' }] }); // 지금(2026-11) Duck.ai 첫 화면 — 동의 화면 없음
  assert.equal(pageNeedsConsent(duckCfg), false);
  fakePage({ buttons: [{ text: 'I Agree', dialog: true }] });
  assert.equal(pageNeedsConsent(duckCfg), 'I Agree');
  fakePage({ buttons: [{ text: 'Get Started' }], inputVisible: false });
  assert.equal(pageNeedsConsent(duckCfg), 'Get Started');
  fakePage({ buttons: [{ text: '확인' }] }); // 대화 상자 밖 + 입력창 보임 → 평범한 버튼이다
  assert.equal(pageNeedsConsent(duckCfg), false);
  fakePage({ buttons: [{ text: 'I Agree', dialog: true, shown: false }] }); // 숨은 버튼
  assert.equal(pageNeedsConsent(duckCfg), false);
  assert.equal(pageNeedsConsent({ input: ['textarea'] }), false); // consent 단서가 없는 서비스
  assert.equal(pageNeedsConsent({ consent: { text: '(' }, input: [] }), false); // 잘못된 정규식도 안전하게
});

test('page.js의 동의 확인은 읽기만 한다 (누르지 않음 — 이용 약관 동의는 사용자가 직접)', () => {
  const src = pageNeedsConsent.toString();
  assert.doesNotMatch(src, /\.click\(|dispatchEvent|submit/);
});

test('content.js: 보내기 전 동의 화면 · 입력창이 없을 때 로그아웃을 code로 알리고, 동의 확인 요청을 받는다', () => {
  const src = read('extension/content.js');
  assert.match(src, /cfg\.consent && pageNeedsConsent\(cfg\)\) return \{ ok: false, [^}]*code: 'needs-consent' \}/);
  assert.match(src, /cfg\.loggedOut && pageIsLoggedOut\(cfg\)\) return \{ ok: false, [^}]*code: 'logged-out' \}/);
  assert.match(src, /'mla:consent': \(\{ cfg \}\) => pageNeedsConsent\(cfg\)/);
  for (const f of ['extension/host.js', 'extension/sidepanel.js']) {
    assert.match(read(f), /loggedOut: svc\.loggedOut \|\| null/, f);
    assert.match(read(f), /consent: svc\.consent \|\| null/, f);
  }
});

test('background.js: AI 사이트 쿠키가 바뀌면 도메인 이름만 화면에 알린다 (쿠키 값은 보내지 않음)', () => {
  const src = read('extension/background.js');
  assert.match(src, /chrome\.runtime\.sendMessage\(\{ type: 'mla:cookieChanged', domains \}\)/);
  assert.doesNotMatch(src, /mla:cookieChanged'[^)]*value/);
});

test('앱 탭 · 사이드탭: "로그인 탭"을 누른 패널만, 연 직후 · 너무 잦은 경우를 빼고 자동으로 다시 연다', () => {
  const panels = read('extension/host-panels.js');
  const side = read('extension/sidepanel.js');
  for (const [name, src] of [['host-panels', panels], ['sidepanel', side]]) {
    assert.match(src, /msg\?\.type !== 'mla:cookieChanged' \|\| sender\.id !== chrome\.runtime\.id \|\| sender\.tab/, name);
    assert.match(src, /servicesForCookieDomains\(msg\.domains\)/, name);
    assert.match(src, /p\.loginArmedUntil < now \|\| now - p\.loadedAt < AUTO_SETTLE_MS \|\| now - p\.autoAt < AUTO_GAP_MS/, name);
    assert.match(src, /if \(!out\) p\.loginArmedUntil = 0/, name);
  }
  assert.match(panels, /visibilitychange/);
  assert.match(read('extension/host.js'), /action === 'login'\) \{\s+[^\n]*\n\s+X\.armLogin\(pid\);/);
  assert.match(side, /p\.loginArmedUntil = Date\.now\(\) \+ LOGIN_ARM_MS;\s+chrome\.tabs\.create/);
});

test('새 안내 글: 두 언어 모두 있고, "↻를 누르세요" 안내는 자동 연결 안내로 바뀌었다', () => {
  for (const lang of i18n.LANGS) {
    const s = i18n.strings[lang];
    for (const k of ['page.err.logged-out', 'page.err.needs-consent', 'ui.login.consent', 'ext.side.consentNeeded']) assert.ok(s[k], `${lang}: ${k}`);
  }
  i18n.setLang('en');
  assert.match(i18n.t('ext.side.loginTabTitle'), /reconnects by itself/);
  assert.match(i18n.t('ext.host.hintChat'), /Duck\.ai works without sign-in/);
  assert.equal(i18n.pageError({ ok: false, error: 'x', code: 'logged-out' }).error, i18n.t('page.err.logged-out'));
  i18n.setLang('ko');
  assert.match(i18n.t('ext.side.loginTabTitle'), /저절로 다시 연결/);
});

// ---------- 패널 안에서 로그인 화면이 막힐 때 (v0.46.1) ----------
// extension/host-panels.js를 가짜 화면(document · chrome · MLA)에서 실제로 돌려 본다.
const LOGIN_MS = 10;
const HELLO_MS = 60;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const BLOCKED_KO = '"로그인 탭"에서 로그인하세요 — 이 화면은 패널 안에서 열 수 없습니다 (돌아가려면 ↻)';

function loadPanels(t) {
  const sent = [];
  const onMessage = [];
  const page = { respond: async () => false, iframe: null };
  const X = {
    LOGIN_CHECK_MS: LOGIN_MS,
    HELLO_TIMEOUT_MS: HELLO_MS,
    tabId: 1,
    panels: new Map(),
    barIds: new Map(),
    rounds: { resetPanel() {} },
    framesEl: { append() {} },
    sendPanel: (id, patch) => sent.push({ id, ...patch }),
    log() {},
    probePanel() {},
  };
  const context = {
    MLA: { extHost: X, services: require('../src/shared/services'), i18n },
    chrome: {
      runtime: { id: 'ext', onMessage: { addListener: (fn) => onMessage.push(fn) } },
      tabs: { sendMessage: (tabId, msg, opts) => page.respond(msg, opts) },
      browsingData: { removeServiceWorkers: async () => {} },
    },
    document: {
      createElement: () => {
        const listeners = {};
        page.iframe = { dataset: {}, addEventListener: (type, fn) => (listeners[type] = fn), remove() {}, load: () => listeners.load() };
        return page.iframe;
      },
      addEventListener() {},
    },
    crypto: { randomUUID: () => 'page-id' },
    setInterval: () => 0, // 실제 타이머를 남기지 않는다
    setTimeout,
    clearTimeout,
    URL,
    console,
  };
  vm.runInNewContext(read('extension/host-panels.js'), context);
  const hello = (frameId) => {
    for (const fn of onMessage) fn({ type: 'mla:hello' }, { id: 'ext', tab: { id: 1 }, frameId, url: 'https://chatgpt.com/' });
  };
  t.after(() => {
    for (const id of [...X.panels.keys()]) X.closePanel(id);
    i18n.setLang('ko');
  });
  i18n.setLang('ko');
  return { X, sent, page, hello };
}

/** 패널을 열고 연결까지 마친 뒤, 지금까지의 전송 기록을 비운다. */
async function connected(t) {
  const h = loadPanels(t);
  h.X.openPanel(h.X.svcOf('chatgpt'));
  h.hello(7);
  h.page.iframe.load();
  await sleep(LOGIN_MS * 3);
  h.sent.length = 0;
  return h;
}

const panelOf = (h) => h.X.panels.get('chatgpt');
const guidance = (h) => h.sent.filter((m) => m.error !== undefined || m.login === 'needs-login');
const gone = async () => {
  throw new Error('Could not establish connection. Receiving end does not exist.');
};

test('연결된 패널이 응답하지 않으면 안내한다 (옛 주소로 다시 열지 않는다)', async (t) => {
  const h = await connected(t);
  const asked = [];
  h.page.respond = async (msg, opts) => {
    asked.push({ type: msg.type, cfg: JSON.stringify(msg.cfg), frameId: opts.frameId });
    return gone();
  };
  h.page.iframe.load();
  await sleep(HELLO_MS * 3);
  assert.deepEqual(asked, [{ type: 'mla:loggedOut', cfg: '{"loggedOut":{}}', frameId: 7 }]);
  assert.equal(panelOf(h).frameId, null);
  assert.deepEqual(guidance(h), [
    { id: 'chatgpt', login: 'needs-login' },
    { id: 'chatgpt', error: BLOCKED_KO },
  ]);
  assert.ok(!h.sent.some((m) => m.loading === true), '다시 열면 안내가 지워진다');
});

test('응답하면 그대로 둔다', async (t) => {
  const h = await connected(t);
  const asked = [];
  h.page.respond = async (msg) => {
    asked.push(msg.type);
    return false;
  };
  h.page.iframe.load();
  await sleep(HELLO_MS * 2);
  assert.deepEqual(asked, ['mla:loggedOut']);
  assert.equal(panelOf(h).frameId, 7);
  assert.ok(!h.sent.some((m) => m.login !== undefined || m.error !== undefined));
});

/** 확인 요청이 나간 채 답이 없는 상태를 만든다 → 거절시키는 함수 */
async function checking(h) {
  let reject;
  h.page.respond = () => new Promise((_, r) => (reject = r));
  h.page.iframe.load();
  await sleep(LOGIN_MS * 3);
  assert.equal(typeof reject, 'function', '확인 요청이 나가야 한다');
  h.page.respond = async () => false;
  return () => reject(new Error('gone'));
}

test('확인 중 navigate하면 옛 결과를 버린다', async (t) => {
  const h = await connected(t);
  const fail = await checking(h);
  await h.X.navigate('chatgpt', 'https://chatgpt.com/');
  fail();
  await sleep(LOGIN_MS);
  assert.deepEqual(guidance(h), []);
});

test('확인 중 새 hello가 오면 옛 결과를 버린다', async (t) => {
  const h = await connected(t);
  const fail = await checking(h);
  h.hello(7); // 같은 iframe 안의 새 문서는 frameId가 같다
  fail();
  await sleep(LOGIN_MS * 3);
  assert.equal(panelOf(h).frameId, 7);
  assert.deepEqual(guidance(h), []);
});

test('확인 중 load가 다시 일어나거나 패널이 닫히면 옛 결과를 버린다', async (t) => {
  const h = await connected(t);
  let fail = await checking(h);
  h.page.iframe.load();
  fail();
  await sleep(LOGIN_MS * 3);
  assert.equal(panelOf(h).frameId, 7);
  assert.deepEqual(guidance(h), []);
  fail = await checking(h);
  h.X.closePanel('chatgpt');
  fail();
  await sleep(LOGIN_MS);
  assert.deepEqual(guidance(h), []);
});

test('화면: 머리줄에서 잘린 오류 글은 마우스를 올리면 전부 보이고, 주소가 다시 오면 지운다', () => {
  const src = read('src/renderer/renderer.js');
  assert.match(src, /p\.url\.textContent = url;\s+p\.url\.title = '';/);
  assert.match(src, /p\.url\.textContent = p\.url\.title = t\('ui\.panel\.error', \{ error \}\);/);
});

test('두 언어에 문구가 있다', () => {
  assert.equal(i18n.strings.ko['ext.host.blockedInPanel'], BLOCKED_KO);
  assert.equal(i18n.strings.en['ext.host.blockedInPanel'], 'Sign in from "Login tab" — this page can\'t open inside the panel (press ↻ to go back)');
});
