'use strict';

// 확장 프로그램 아이콘을 누르면 Multitude LLM 탭을 연다. 이미 열려 있으면 그 탭으로 옮겨 간다.
//
// iframe 허용 규칙(앱 탭 안의 서비스 iframe에서만 X-Frame-Options·CSP를 지우는 세션 규칙)도 여기서만 걸고 지운다.
// 앱 탭(host.js)이 연결선(port)을 열고 "hello"를 보내면 규칙을 걸고, 그 화면의 연결이 끊기면(다른 주소로 이동·
// 닫기·새로고침) 즉시 지운다. 그래서 앱 탭을 떠난 뒤 그 탭에 뜬 다른 사이트가 AI 사이트를 iframe에 넣을 수 없다.
//   - 탭마다 "지금 주인인 화면 번호"를 기억해, 새로고침 때 옛 화면의 끊김이 새 화면의 규칙을 지우지 않게 한다.
//   - 규칙 작업은 한 줄로 세워(queue) 순서가 꼬이지 않게 한다.
//   - 백그라운드가 다시 깨어날 때마다 주인 없는 규칙(앱 화면이 없는 탭의 규칙)을 지운다.
//
// WebSocket 쿠키 규칙: 크롬은 확장 탭 안 iframe의 일반 요청에는 로그인 쿠키(SameSite=Lax)를 붙이지만 WebSocket 연결에는
// 붙이지 않는다. 그래서 Grok처럼 답변을 WebSocket으로 주고받는 사이트가 로그인이 안 된 연결로 보고 "네트워크에서 차단"
// 오류를 낸다. 앱 탭 + 서비스 도메인 + WebSocket 요청에 한해, 크롬이 그 사이트에 가진 쿠키를 그대로 붙이는 규칙을 건다.
// 쿠키가 바뀌면 다시 맞추고, 앱 화면이 사라지면 iframe 규칙과 함께 지운다. 쿠키 값은 이 세션 규칙(메모리)에만 있다.
//
// 화면 스크립트용 쿠키 복사(jsCookies 서비스, 지금은 Qwen): 확장 탭 안 iframe의 화면 스크립트는 document.cookie로
// SameSite=Lax/Strict 쿠키를 읽지 못해 로그인 쿠키가 없다고 보고 로그아웃 화면을 띄운다. 그 사이트의 (HttpOnly가 아닌)
// 쿠키를 이 확장 탭 안 iframe에서만 보이는 partitioned 쿠키로 복사해 둔다. 일반 탭의 그 사이트에는 영향이 없다.
// 화면 스크립트가 쓴 쿠키는 cookie-shim.js → cookie-bridge.js → 여기(mla:setCookie)로 와서 원래 쿠키에 반영한다.
//
// 토큰 다리(tokenBridge, 지금은 Qwen·Z.ai): Qwen 화면은 쿠키가 아니라 localStorage.token으로 로그인을 확인하는데, 확장 탭 안
// iframe의 저장소는 일반 탭과 분리될 수 있다. 서버가 같은 토큰을 넣어 두는 token 쿠키 값을 그 iframe에만 알려 주고,
// cookie-bridge.js가 iframe의 localStorage에 넣은 뒤 한 번 새로고침한다.
//
// 사이드탭 모드 (v0.19.0): 크롬 사이드 패널(sidepanel.html) 안의 iframe 요청은 어느 탭 소속도 아니라서(tabId -1)
// 앱 탭 규칙이 닿지 않는다. 사이드 패널이 연결선('mla-side')을 열어 두는 동안만, "탭 없음(-1) + 요청한 곳이 이 확장
// (또는 그 서비스 페이지 자신)"인 서비스 iframe 요청에 같은 규칙을 걸고, 사이드 패널이 모두 닫히면 바로 지운다.
// 페이지 본문은 오른쪽 클릭 메뉴 "사이드탭에서 묻기"나 단축키(Alt+Shift+S)를 누른 그 탭에서만, 그때 받은 한 번 권한으로 읽는다.

importScripts('lib/shared/services.js');
// 화면 문구 사전 (v0.30.0): 오른쪽 클릭 메뉴 이름 · 사이드탭에 넘기는 오류 글. 사전 → i18n.js 순서로 읽는다.
// 언어 (v0.30.0): 앱 탭 설정 › 언어(prefs.lang)를 따른다. 'auto'면 크롬 표시 언어 (한국어 아니면 영어).
importScripts('lib/shared/i18n-ko.js', 'lib/shared/i18n-ko-ext.js', 'lib/shared/i18n-en.js', 'lib/shared/i18n-en-ext.js', 'lib/shared/i18n.js');
// 사이드탭: 본문 · PDF · 자막 가리기 (v0.37.0), 한 줄 종합을 로컬 LLM에 맡길 때 (사이드 패널 화면은 localhost로 직접 연결하지 못한다)
importScripts('lib/shared/page-read.js', 'lib/shared/local-llm.js');

const APP_URL = chrome.runtime.getURL('app.html');
const SIDE_URL = chrome.runtime.getURL('sidepanel.html');
const DOMAINS = [...new Set(MLA.services.SERVICES.flatMap((s) => s.hosts))];
const JS_COOKIE_HOSTS = MLA.services.SERVICES.filter((s) => s.jsCookies).flatMap((s) => s.hosts);
const PARTITION = { topLevelSite: `chrome-extension://${chrome.runtime.id}` };

// [쉽게 말하면] 크롬 확장의 "뒤에서 늘 대기하는 관리인"입니다 (화면이 없음).
//   - 확장 아이콘을 누르면 앱 탭을 열거나 그 탭으로 이동
//   - 앱 탭 안에서만 AI 사이트를 iframe으로 띄울 수 있게 규칙을 걸고, 탭을 떠나면 바로 지움 (다른 사이트가 악용하지 못하게)
//   - 로그인 쿠키가 필요한 곳에 붙도록 도움

// 확장 아이콘 클릭: 이미 열린 앱 탭이 있으면 그 탭으로, 없으면 새로 엽니다. → 앱 탭이 이미 열려 있었는지
async function openApp() {
  try {
    const [ctx] = await chrome.runtime.getContexts({ contextTypes: ['TAB'] });
    if (ctx && ctx.tabId >= 0 && ctx.documentUrl?.startsWith(APP_URL)) {
      await chrome.tabs.update(ctx.tabId, { active: true });
      await chrome.windows.update(ctx.windowId, { focused: true });
      return true;
    }
  } catch (err) {
    console.warn('[background] 열린 탭을 찾지 못했습니다:', err.message);
  }
  await chrome.tabs.create({ url: APP_URL });
  return false;
}
chrome.action.onClicked.addListener(() => openApp());

// ---------- 보고 있는 웹페이지로 질문 (v0.15.0) ----------
// 오른쪽 클릭 메뉴 두 개: 선택한 글 · 이 페이지 본문. 모든 사이트 권한은 받지 않는다 —
//   - 선택한 글은 메뉴가 넘겨주는 값(info.selectionText)을 그대로 쓴다 (페이지에 아무것도 넣지 않음)
//   - 페이지 본문은 "이 페이지 본문"을 고른 그때만, 메뉴 클릭으로 생긴 그 탭 한 번 권한(activeTab)으로 글을 읽는다
// 읽은 글은 브라우저를 닫으면 사라지는 저장소(storage.session)에 잠깐 두고 앱 탭을 열거나 앞으로 가져온다. 앱(host.js)이 받아서 지운다.
const ASK_KEY = 'mla:ask';
const ASK_MENUS = [
  { id: 'mla-ask-selection', key: 'ext.menu.askSelection', contexts: ['selection'] },
  { id: 'mla-ask-page', key: 'ext.menu.askPage', contexts: ['page', 'selection'] },
  { id: 'mla-side-page', key: 'ext.menu.sidePage', contexts: ['page', 'selection'] },
];
// 화면 언어 (v0.30.0): 서비스 워커는 localStorage가 없어 저장소에서 읽는다. 메뉴를 만들기 전에 끝나기를 기다린다.
const uiLangOf = (pref) => MLA.i18n.detectLang(MLA.i18n.normalizeLangPref(pref), chrome.i18n?.getUILanguage?.() || '');
const langReady = chrome.storage.local
  .get('prefs')
  .then((r) => MLA.i18n.setLang(uiLangOf(r?.prefs?.lang)))
  .catch(() => MLA.i18n.setLang(uiLangOf('auto')));
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local' || !changes.prefs) return;
  const next = uiLangOf(changes.prefs.newValue?.lang);
  if (next === MLA.i18n.getLang()) return;
  MLA.i18n.setLang(next);
  setupAskMenus(); // 오른쪽 클릭 메뉴 이름을 새 언어로
});
async function setupAskMenus() {
  await langReady;
  chrome.contextMenus.removeAll(() => {
    for (const { key, ...m } of ASK_MENUS) chrome.contextMenus.create({ ...m, title: MLA.i18n.t(key), documentUrlPatterns: ['http://*/*', 'https://*/*'] }, () => void chrome.runtime.lastError);
  });
}
chrome.runtime.onInstalled.addListener(setupAskMenus);
chrome.runtime.onStartup.addListener(setupAskMenus);

/** 그 탭의 본문 글 + 이미 떠 있는 자막 + 문서 종류 (메뉴 클릭으로 받은 한 번 권한으로). 앱 탭 · 확장 페이지는 읽지 않는다 */
async function readPageText(tabId) {
  const [res] = await chrome.scripting.executeScript({ target: { tabId }, func: MLA.pageRead.readPageNow });
  return res?.result || null;
}

// ---------- 사이드탭 (v0.19.0) ----------
// 사이드 패널은 사용자가 누른 그 순간에만 열 수 있어서, 기다리는 일(await) 전에 먼저 연다.
// 그다음 그 탭의 본문을 읽어 창마다의 칸(storage.session 'mla:side-ctx:<창 번호>')에 두면 사이드 패널이 가져간다.
const SIDE_CTX = (windowId) => `mla:side-ctx:${windowId}`;
async function sideAsk(tab) {
  try {
    if (!/^https?:/i.test(tab.url || '')) throw new Error(MLA.i18n.t('ext.bg.httpOnly'));
    const page = MLA.pageRead.pickContext(await readPageText(tab.id));
    if (!page) throw new Error(MLA.i18n.t('ext.bg.noPageText'));
    // PDF는 글을 여기서 읽지 않고 표시만 해 둔다 — 사이드 패널이 pdf.js로 읽는다 (v0.37.0)
    const ctx = { ...page, title: page.title || tab.title || '', url: page.url || tab.url, tabId: tab.id, at: Date.now() };
    await chrome.storage.session.set({ [SIDE_CTX(tab.windowId)]: ctx });
  } catch (err) {
    await chrome.storage.session.set({ [SIDE_CTX(tab.windowId)]: { error: err.message, tabId: tab.id, at: Date.now() } }).catch(() => {});
  }
}
function openSide(tab) {
  if (!tab || tab.windowId === undefined) return;
  chrome.sidePanel.open({ windowId: tab.windowId }).catch((err) => console.warn('[background] 사이드탭을 열지 못했습니다:', err.message));
  if (tab.id >= 0) sideAsk(tab);
}
chrome.commands.onCommand.addListener((command, tab) => {
  if (command === 'open-side-panel') openSide(tab);
});

// 한 줄 종합을 로컬 LLM에 부탁한다 (v0.37.0): 사이드 패널 화면에서만 받고, 설정의 localhost 주소 · 모델로만 보낸다 (글만 받음)
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (msg?.type !== 'mla:local-ask') return;
  if (sender.id !== chrome.runtime.id || !sender.url?.startsWith(SIDE_URL) || typeof msg.text !== 'string' || !msg.text.trim() || msg.text.length > 200000) return reply({ ok: false, error: 'bad' });
  chrome.storage.local
    .get('prefs')
    .then(({ prefs }) => {
      const local = prefs?.local;
      if (!local?.enabled) return { ok: false, error: MLA.i18n.t('ext.host.localOff') };
      return MLA.localLLM.askOnce({ fetchFn: (url, opts) => fetch(url, opts), getConfig: () => local, text: msg.text });
    })
    .then(reply, (err) => reply({ ok: false, error: err.message }));
  return true;
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (!ASK_MENUS.some((m) => m.id === info.menuItemId) || !tab || tab.id < 0) return;
  if (info.menuItemId === 'mla-side-page') return openSide(tab);
  if (!/^https?:/i.test(tab.url || '')) return;
  try {
    let ask;
    if (info.menuItemId === 'mla-ask-selection') {
      ask = { kind: 'selection', title: tab.title || '', url: tab.url, text: String(info.selectionText || '') };
    } else {
      const page = await readPageText(tab.id);
      if (!page || !page.text?.trim()) throw new Error(MLA.i18n.t('ext.bg.noPageText'));
      ask = { kind: 'page', title: page.title || tab.title || '', url: page.url || tab.url, text: page.text };
    }
    await chrome.storage.session.set({ [ASK_KEY]: { ...ask, at: Date.now() } });
    const wasOpen = await openApp();
    if (wasOpen) chrome.runtime.sendMessage({ type: 'mla:ask' }).catch(() => {}); // 열려 있던 앱 탭에 바로 알림 (새 탭이면 켜질 때 읽음)
  } catch (err) {
    console.warn('[background] 웹페이지 질문 실패:', err.message);
  }
});

// ---------- iframe 허용 규칙 ----------

const owners = new Map(); // tabId -> 지금 주인인 앱 화면 번호
const SIDE_TAB = -1; // 사이드 패널 iframe 요청의 탭 번호 (어느 탭 소속도 아님)
const SIDE_RULE_ID = 999999999; // 사이드 패널 iframe 규칙 번호 (탭 번호 · WebSocket 규칙 번호와 겹치지 않게)
const sidePages = new Set(); // 열려 있는 사이드 패널 화면 번호 (창마다 하나씩)
// WebSocket 쿠키 규칙 번호는 이 값 이상에서 비어 있는 번호를 쓴다. 탭 번호(= iframe 규칙 번호)도 이 값을 넘을 수 있어서,
// 번호 범위로는 WebSocket 규칙을 가려낼 수 없고 규칙 종류(resourceTypes)로 구분한다.
const WS_RULE_BASE = 1000000000;
// 규칙 번호는 메모리에 따로 두지 않고, 걸 때마다 크롬에 남아 있는 세션 규칙을 읽어서 고른다.
// (백그라운드가 잠들었다 깨면 메모리는 비지만 세션 규칙은 남아 있어서, 순번을 메모리에 두면 번호가 겹치거나 옛 규칙이 남는다)
let queue = Promise.resolve();
const serial = (fn) => (queue = queue.then(fn, fn).catch((err) => console.warn('[background] 규칙 작업 실패:', err.message)));

/**
 * 규칙 번호 = 탭 번호. 그 탭의 서비스 iframe 요청에서만 두 헤더를 지운다.
 * 사이드 패널(SIDE_TAB): 탭이 없는 요청이라, 요청한 곳이 이 확장(사이드 패널 화면)이나 서비스 페이지 자신인 것만.
 */
const ruleIdOf = (tabId) => (tabId === SIDE_TAB ? SIDE_RULE_ID : tabId);
const sideOnly = (tabId, domains) => (tabId === SIDE_TAB ? { initiatorDomains: domains } : {});
const addRule = (tabId) =>
  chrome.declarativeNetRequest.updateSessionRules({
    removeRuleIds: [ruleIdOf(tabId)],
    addRules: [
      {
        id: ruleIdOf(tabId),
        priority: 1,
        action: {
          type: 'modifyHeaders',
          responseHeaders: [
            { header: 'x-frame-options', operation: 'remove' },
            { header: 'content-security-policy', operation: 'remove' },
          ],
        },
        condition: { tabIds: [tabId], resourceTypes: ['sub_frame'], requestDomains: DOMAINS, ...sideOnly(tabId, [chrome.runtime.id, ...DOMAINS]) },
      },
    ],
  });

/** 그 탭의 규칙(iframe 규칙 + WebSocket 쿠키 규칙)을 모두 지운다 */
// 그 탭의 iframe 허용 규칙을 지웁니다.
async function removeRule(tabId) {
  const rules = await chrome.declarativeNetRequest.getSessionRules();
  const ids = rules.filter((r) => r.id === tabId || r.condition?.tabIds?.[0] === tabId).map((r) => r.id);
  if (ids.length) await chrome.declarativeNetRequest.updateSessionRules({ removeRuleIds: ids });
}

/** 서비스 도메인마다, 크롬이 가진 쿠키를 그 탭의 WebSocket 요청에 붙이는 규칙을 새로 건다 */
/** 쓰고 있는 번호(usedIds)를 피해 WS_RULE_BASE부터 비어 있는 번호 n개를 고른다 */
function freeWsRuleIds(usedIds, n) {
  const used = new Set(usedIds);
  const out = [];
  for (let id = WS_RULE_BASE; out.length < n; id++) if (!used.has(id)) out.push(id);
  return out;
}
globalThis.freeWsRuleIds = freeWsRuleIds; // 테스트용

/** 그 탭(또는 사이드 패널)의 WebSocket 쿠키 규칙 번호들 */
const wsRuleIdsOf = (rules, tabId) => rules.filter((r) => r.condition?.resourceTypes?.[0] === 'websocket' && r.condition?.tabIds?.[0] === tabId).map((r) => r.id);

async function syncWsCookies(tabId) {
  const addRules = [];
  for (const host of DOMAINS) {
    let cookies = [];
    try {
      cookies = (await chrome.cookies.getAll({ url: `https://${host}/` })).filter((c) => !c.partitionKey);
    } catch {}
    if (!cookies.length) continue;
    const value = cookies.map((c) => `${c.name}=${c.value}`).join('; ');
    addRules.push({
      id: 0, // 아래에서 비어 있는 번호로 채운다
      priority: 2,
      action: { type: 'modifyHeaders', requestHeaders: [{ header: 'cookie', operation: 'set', value }] },
      condition: { tabIds: [tabId], resourceTypes: ['websocket'], requestDomains: [host], ...sideOnly(tabId, DOMAINS) },
    });
  }
  // 이 탭의 옛 규칙은 지우고(번호 재사용 가능), 다른 탭 · 사이드 패널이 쓰는 번호는 피한다
  const rules = await chrome.declarativeNetRequest.getSessionRules();
  const removeRuleIds = wsRuleIdsOf(rules, tabId);
  const ids = freeWsRuleIds(rules.map((r) => r.id).filter((id) => !removeRuleIds.includes(id)), addRules.length);
  addRules.forEach((r, i) => (r.id = ids[i]));
  if (removeRuleIds.length || addRules.length) await chrome.declarativeNetRequest.updateSessionRules({ removeRuleIds, addRules });
}

// ---------- 화면 스크립트용 쿠키 복사 (jsCookies) ----------

const sameCookie = (a, b) => a.name === b.name && a.domain === b.domain && a.path === b.path;

/** jsCookies 서비스의 쿠키를 확장 탭 칸(partitioned)에 맞춰 복사하고, 원래 쿠키가 사라진 복사본은 지운다 */
// 화면 스크립트가 직접 읽는 로그인 쿠키(Qwen 등)를 앱 탭 안에서도 읽히는 칸에 복사합니다.
async function mirrorJsCookies() {
  for (const host of JS_COOKIE_HOSTS) {
    const url = `https://${host}/`;
    const [all, parted] = await Promise.all([chrome.cookies.getAll({ url }), chrome.cookies.getAll({ url, partitionKey: PARTITION })]);
    // HttpOnly는 화면 스크립트가 원래 못 읽고, SameSite=None은 iframe에서도 이미 읽힌다
    const src = all.filter((c) => !c.partitionKey && !c.httpOnly && c.sameSite !== 'no_restriction');
    const copies = parted.filter((c) => c.partitionKey?.topLevelSite === PARTITION.topLevelSite);
    for (const c of src) {
      const have = copies.find((m) => sameCookie(m, c));
      if (have && have.value === c.value && have.expirationDate === c.expirationDate) continue;
      await chrome.cookies.set({
        url: `https://${host}${c.path}`,
        name: c.name,
        value: c.value,
        path: c.path,
        ...(c.hostOnly ? {} : { domain: c.domain }),
        secure: true,
        sameSite: 'no_restriction',
        ...(c.session ? {} : { expirationDate: c.expirationDate }),
        partitionKey: PARTITION,
      });
    }
    for (const m of copies) {
      if (!src.some((c) => sameCookie(c, m))) await chrome.cookies.remove({ url: `https://${host}${m.path}`, name: m.name, partitionKey: m.partitionKey });
    }
  }
}

/** document.cookie에 쓰는 문자열("이름=값; Path=/; Max-Age=…")을 나눈다 */
function parseCookieWrite(raw) {
  const [pair, ...attrs] = raw.split(';');
  const eq = pair.indexOf('=');
  const out = { name: eq < 0 ? '' : pair.slice(0, eq).trim(), value: (eq < 0 ? pair : pair.slice(eq + 1)).trim() };
  for (const attr of attrs) {
    const i = attr.indexOf('=');
    const key = (i < 0 ? attr : attr.slice(0, i)).trim().toLowerCase();
    const val = i < 0 ? '' : attr.slice(i + 1).trim();
    if (key === 'path' && val.startsWith('/')) out.path = val;
    else if (key === 'domain' && val) out.domain = val.toLowerCase();
    else if (key === 'max-age' && /^-?\d+$/.test(val)) out.maxAge = Number(val);
    else if (key === 'expires' && !Number.isNaN(Date.parse(val))) out.expires = Date.parse(val) / 1000;
    else if (key === 'samesite') out.sameSite = { strict: 'strict', lax: 'lax' }[val.toLowerCase()];
  }
  return out;
}

/** 화면 스크립트가 쓴 쿠키를 그 사이트의 원래 쿠키에 반영한다. 보낸 페이지 도메인과 그 상위 도메인 쿠키만 받는다. */
// 앱 탭 안의 사이트가 쓴 쿠키를 원래 쿠키에도 반영합니다. 그 사이트 도메인의 쿠키만 받아 줍니다.
async function applyCookieWrite(pageUrl, raw) {
  const host = pageUrl.hostname;
  const c = parseCookieWrite(raw);
  if (!c.name && !c.value) return;
  const domain = c.domain?.replace(/^\./, '');
  if (domain && domain !== host && !(host.endsWith(`.${domain}`) && domain.includes('.'))) return;
  // Path가 없으면 브라우저처럼 페이지 주소의 폴더를 쓴다
  const path = c.path || pageUrl.pathname.replace(/\/[^/]*$/, '') || '/';
  const url = `https://${host}${path}`;
  const now = Date.now() / 1000;
  const expirationDate = c.maxAge !== undefined ? now + c.maxAge : c.expires;
  // 일반 탭의 document.cookie처럼, 이름·도메인·경로가 같은 HttpOnly 쿠키는 덮어쓰거나 지우지 않는다
  // (확장 API는 HttpOnly도 바꿀 수 있어서, 막지 않으면 페이지 스크립트가 로그인 세션 쿠키를 바꿀 수 있다).
  const existing = (await chrome.cookies.getAll({ url, name: c.name }).catch(() => [])).filter((x) => !x.partitionKey);
  if (expirationDate !== undefined && expirationDate <= now) {
    // 지우기는 주소에 맞는 쿠키 중 하나를 고르므로, 그 이름의 HttpOnly 쿠키가 하나라도 있으면 지우지 않는다
    if (existing.some((x) => x.httpOnly)) return;
    return chrome.cookies.remove({ url, name: c.name });
  }
  const wantDomain = domain ? `.${domain}` : host;
  if (existing.some((x) => x.httpOnly && x.path === path && x.domain === wantDomain)) return;
  await chrome.cookies.set({
    url,
    name: c.name,
    value: c.value,
    path,
    ...(domain ? { domain: `.${domain}` } : {}),
    secure: true, // https 페이지가 쓴 쿠키다
    sameSite: c.sameSite || 'unspecified',
    ...(expirationDate !== undefined ? { expirationDate } : {}),
  });
}

const TOKEN_BRIDGES = new Map(
  MLA.services.SERVICES.filter((s) => s.tokenBridge).map((s) => [new URL(s.url).hostname, s.tokenBridge]),
);

/** 앱 탭 안 서비스 iframe(content script)이 보낸 메시지인지 확인하고 그 페이지 주소를 돌려준다 */
// 사이드 패널 안 iframe은 탭이 없다(sender.tab 없음) — 사이드 패널이 열려 있을 때만 받는다.
function appFrameUrl(sender, hosts) {
  if (sender.id !== chrome.runtime.id) return null;
  if (sender.tab ? !(sender.frameId > 0) || !owners.has(sender.tab.id) : !sidePages.size) return null;
  try {
    const url = new URL(sender.url);
    return url.protocol === 'https:' && hosts.includes(url.hostname) ? url : null;
  } catch {
    return null;
  }
}

// 토큰 다리(tokenBridge): 그 사이트 자신의 iframe에만, 크롬이 가진 그 사이트의 토큰 쿠키 값을 알려 준다.
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (msg?.type !== 'mla:tokenBridge') return;
  const url = appFrameUrl(sender, [...TOKEN_BRIDGES.keys()]);
  if (!url) return reply(null);
  const bridge = TOKEN_BRIDGES.get(url.hostname);
  (async () => {
    for (const name of bridge.cookies) {
      const c = await chrome.cookies.get({ url: `https://${url.hostname}/`, name });
      if (c?.value) return { storage: bridge.storage, value: c.value, preferCookie: !!bridge.preferCookie };
    }
    return null;
  })().then(reply, () => reply(null));
  return true;
});

chrome.runtime.onMessage.addListener((msg, sender) => {
  if (msg?.type !== 'mla:setCookie' || typeof msg.raw !== 'string') return;
  const pageUrl = appFrameUrl(sender, JS_COOKIE_HOSTS); // 앱 탭 안의 jsCookies 서비스 iframe에서 온 것만
  if (!pageUrl) return;
  serial(() => applyCookieWrite(pageUrl, msg.raw.slice(0, 8192)));
});

// 사이트가 쿠키를 바꾸면(로그인·토큰 갱신) 열려 있는 앱 탭의 WebSocket 쿠키 규칙과 화면 스크립트용 복사본을 다시 맞춘다.
// 앱 탭 · 사이드탭에도 "이 도메인의 쿠키가 바뀌었다"고 알린다 — "로그인 탭"에서 로그인을 마치면 그 패널이 저절로 다시 열린다 (v0.38.2).
// 쿠키 값은 보내지 않고 도메인 이름만 보낸다.
let cookieTimer = null;
const changedDomains = new Set();
chrome.cookies.onChanged.addListener(({ cookie }) => {
  if (cookie.partitionKey) return; // 우리가 만든 복사본(또는 다른 칸) 변화
  const domain = cookie.domain.replace(/^\./, '');
  if ((!owners.size && !sidePages.size) || !DOMAINS.some((h) => h === domain || h.endsWith(`.${domain}`) || domain.endsWith(`.${h}`))) return;
  changedDomains.add(domain);
  clearTimeout(cookieTimer);
  cookieTimer = setTimeout(() => {
    serial(mirrorJsCookies);
    for (const tabId of owners.keys()) serial(() => syncWsCookies(tabId));
    if (sidePages.size) serial(() => syncWsCookies(SIDE_TAB));
    const domains = [...changedDomains];
    changedDomains.clear();
    chrome.runtime.sendMessage({ type: 'mla:cookieChanged', domains }).catch(() => {}); // 받을 화면이 없으면 실패 — 괜찮다
  }, 300);
});

/** 앱 화면이 없는 탭의 규칙을 지운다 (백그라운드가 자는 사이 앱 탭을 떠난 경우 대비) */
// 주인(열린 앱 탭)이 없는 규칙을 정리합니다 (관리인이 다시 깨어날 때마다).
async function sweepStaleRules() {
  const rules = await chrome.declarativeNetRequest.getSessionRules();
  if (!rules.length) return;
  const contexts = await chrome.runtime.getContexts({ contextTypes: ['TAB', 'SIDE_PANEL'] });
  const appTabs = new Set(contexts.filter((c) => c.documentUrl?.startsWith(APP_URL)).map((c) => c.tabId));
  if (contexts.some((c) => c.documentUrl?.startsWith(SIDE_URL))) appTabs.add(SIDE_TAB); // 사이드 패널이 열려 있으면 그 규칙은 둔다
  const stale = rules.filter((r) => !appTabs.has(r.condition?.tabIds?.[0])).map((r) => r.id);
  if (stale.length) await chrome.declarativeNetRequest.updateSessionRules({ removeRuleIds: stale });
}
globalThis.sweepStaleRules = sweepStaleRules; // 테스트용

// 앱 탭이 연결되면 규칙을 걸고, 연결이 끊기면(닫기·새로고침·다른 주소) 바로 지웁니다.
chrome.runtime.onConnect.addListener((port) => {
  if (port.name === 'mla-side') return connectSide(port);
  if (port.name !== 'mla-app') return;
  const tabId = port.sender?.tab?.id;
  const fromApp = port.sender?.url?.startsWith(APP_URL);
  if (typeof tabId !== 'number' || tabId < 0 || !fromApp) return port.disconnect();
  let pageId = null;

  port.onMessage.addListener((msg) => {
    if (msg?.type === 'hello' && typeof msg.pageId === 'string') {
      pageId = msg.pageId;
      owners.set(tabId, pageId);
      serial(async () => {
        await addRule(tabId);
        await syncWsCookies(tabId).catch((err) => console.warn('[background] WebSocket 쿠키 규칙 실패:', err.message));
        await mirrorJsCookies().catch((err) => console.warn('[background] 쿠키 복사 실패:', err.message));
        try {
          port.postMessage({ type: 'ready' });
        } catch {} // 그사이 화면이 사라졌으면 끊김 처리에서 지운다
      });
    }
    // msg.type === 'ping': 백그라운드가 잠들지 않게 하는 신호. 할 일은 없다.
  });

  port.onDisconnect.addListener(() => {
    if (pageId === null || owners.get(tabId) !== pageId) return; // 새 화면이 이미 주인이면 그대로 둔다
    owners.delete(tabId);
    serial(() => removeRule(tabId));
  });
});

// 사이드 패널(창마다 하나)이 연결되면 탭 없는(-1) 규칙을 걸고, 마지막 사이드 패널이 닫히면 지웁니다.
function connectSide(port) {
  const fromSide = port.sender?.url?.startsWith(SIDE_URL) && !port.sender?.tab;
  if (!fromSide) return port.disconnect();
  let pageId = null;
  port.onMessage.addListener((msg) => {
    if (msg?.type !== 'hello' || typeof msg.pageId !== 'string') return;
    pageId = msg.pageId;
    sidePages.add(pageId);
    serial(async () => {
      await addRule(SIDE_TAB);
      await syncWsCookies(SIDE_TAB).catch((err) => console.warn('[background] WebSocket 쿠키 규칙 실패:', err.message));
      await mirrorJsCookies().catch((err) => console.warn('[background] 쿠키 복사 실패:', err.message));
      try {
        port.postMessage({ type: 'ready' });
      } catch {}
    });
  });
  port.onDisconnect.addListener(() => {
    if (pageId === null) return;
    sidePages.delete(pageId);
    if (!sidePages.size) serial(() => removeRule(SIDE_TAB));
  });
}

chrome.tabs.onRemoved.addListener((tabId) => {
  owners.delete(tabId);
  serial(() => removeRule(tabId));
});

// 백그라운드가 (다시) 시작될 때마다 점검한다.
serial(sweepStaleRules);
