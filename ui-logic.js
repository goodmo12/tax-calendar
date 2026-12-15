// 세무 신고 달력 - 화면 판단 로직 (순수 함수, DOM 없음, Node 로 테스트 가능)
// 날짜는 문자열 연산과 엔진의 weekday 로만 다룬다. 로컬 시간대 API(getDate 등) 금지.
// "오늘"은 반드시 엔진의 todayKst 로만 잡는다(toISOString 방식은 미국 저녁에 하루 어긋남).

import { QUESTIONS, weekday, todayKst, OPEN_CARRY_NOTE } from "./engine.js";

// ---------- 안내 문구: 화면에 나오는 문구는 여기 한 곳에서 고친다 ----------
export const TEXT = {
  inAppFirstIntent: "크롬에서 열면 파일 받기와 구글 캘린더 연결이 됩니다. 답하기 전에 먼저 여세요. 이 도구는 답을 저장하지 않아, 답한 뒤에 열면 처음부터 다시 답해야 합니다.",
  inAppFirstCopy: "Safari 등 다른 브라우저에서 여세요. 답하기 전에 먼저 여세요. 이 도구는 답을 저장하지 않아, 답한 뒤에 열면 처음부터 다시 답해야 합니다.",
  inAppNearIntent: "앱 안 브라우저에서는 파일 받기와 구글 캘린더 연결이 막힐 수 있습니다. 지금 크롬으로 넘어가면 답을 다시 해야 합니다.",
  inAppNearCopy: "앱 안 브라우저에서는 파일 받기와 구글 캘린더 연결이 막힐 수 있습니다. 맨 위 안내대로 다른 브라우저에서 여세요. 지금 넘어가면 답을 다시 해야 합니다.",
  inAppWarning: "앱 안 브라우저에서는 파일 받기와 구글 캘린더 연결이 막힐 수 있습니다.",
  inAppButton: "크롬으로 열기 (캘린더 등록용)",
  inAppIntentNote: "크롬이 없거나 열리지 않으면 앱 메뉴에서 '다른 브라우저로 열기'를 눌러 주세요.",
  inAppGuide: "이 앱에서는 자동으로 열리지 않을 수 있습니다. 앱 메뉴(···)에서 'Safari로 열기'나 '다른 브라우저로 열기'를 눌러 주세요. 메뉴가 안 보이면 아래 버튼으로 주소를 복사해 Safari나 크롬 주소창에 붙여넣으세요.",
  copyButton: "현재 주소 복사",
  copyDone: "주소를 복사했습니다. Safari나 크롬 주소창에 붙여넣어 주세요.",
  copyFail: "자동으로 복사하지 못했습니다. 아래 주소를 길게 눌러 복사해 주세요.",
  googleAlarmNote: "구글 캘린더 링크는 내 캘린더의 기본 알림을 따릅니다.",
  icsAlarmNote: ".ics 파일에는 일정마다 1주 전과 전날 오전 9시 알림 2개가 들어 있습니다.",
  reDownloadNote: "나중에 직원을 뽑거나 답이 달라지면 다시 골라 새로 받으세요. 이전 일정은 남을 수 있으니 직접 지워 주세요.",
  unknownTaxTypeNotice: "과세유형을 모르면 일반, 간이, 면세 일정이 모두 나옵니다. 사업자등록증에서 확인하세요.",
  corporateNotice: "법인사업자 일정은 이 달력에 없습니다. 국세청 안내나 세무 전문가에게 확인하세요.",
  privacy: "답은 저장하거나 전송하지 않습니다. 방문과 버튼 사용 횟수만 익명으로 셉니다(쿠키 없음). 자세히: https://secondbranch.kr/privacy-web.html",
  disclaimers: [
    "기한이 쉬는 날이면 다음 날로 미뤘습니다. 연달아 쉬면 또 미뤘습니다(일반적인 해석).",
    "임시공휴일은 넣지 않았습니다.",
    "최종 기한은 홈택스나 세무서에서 확인하세요.",
  ],
  loadError: "기한 데이터를 불러오지 못했습니다. 달력을 만들 수 없어 일정이 비어 보일 수 있으니 이 화면의 결과를 믿지 마세요. 페이지를 새로고침하거나, 파일을 직접 열었다면(file://) 로컬 서버로 띄워 주세요.",
};

// ---------- 질문 ----------
// 엔진 QUESTIONS 에 없는 질문 0(사업자 형태)은 화면이 처리한다. 허용값은 엔진에서 가져온다.
export const VALUE_LABELS = {
  general: "일반과세자",
  simplified: "간이과세자",
  exempt: "면세사업자",
  unknown: "모름",
  yes: "예",
  no: "아니오",
};

export const QUESTION_META = {
  taxType: {
    label: "부가가치세 과세유형이 무엇인가요?",
    where: "사업자등록증에 적혀 있습니다.",
  },
  simplifiedIssuedInvoiceH1: {
    label: "2027년 1-6월에 세금계산서를 발급했거나 발급할 예정인가요?",
    help: "간이과세자도 이 기간에 발급했으면 7월에 신고합니다.",
  },
  hasEmployees: {
    label: "2026년이나 2027년에 직원(아르바이트와 일용직 포함)에게 급여를 준 적이 있거나 줄 예정인가요?",
    help: "2026년에만 급여를 줬어도 '예'입니다.",
    where: "급여대장, 4대보험, 아르바이트 내역으로 확인하세요. 일용직이나 3.3% 떼는 프리랜서가 있으면 '이 달력에 없는 일정'도 보세요.",
  },
  withholdingSemiannual: {
    label: "원천세를 반기(6개월)에 한 번 내는 승인을 받았나요?",
    help: "직전 연도 상시고용인원이 20명 이하(금융·보험업 제외)인 곳이 세무서 승인을 받으면 1월과 7월 두 번만 냅니다.",
    where: "승인받은 기억이 없으면 '아니오'입니다.",
  },
  diligentFiling: {
    label: "성실신고확인대상자인가요?",
    help: "종합소득세 신고 때 세무사 확인을 받아야 하는 사업자입니다(해당하면 기한이 한 달 늦음).",
    where: "세무사나 홈택스에서 확인하세요.",
  },
};

// 일정을 늦추거나 지우는 위험한 답. 확실할 때만 고르도록 그 답 옆에 안내를 붙인다.
const RISKY_NOTES = {
  taxType: { exempt: "'면세사업자'는 사업자등록증으로 확실할 때만. 부가세 일정이 빠집니다. 모르면 '모름'." },
  simplifiedIssuedInvoiceH1: { no: "'아니오'는 2027년 1-6월에 발급한 적도 예정도 없는 게 확실할 때만. 7월 신고 대신, 고지서가 오면 내는 일정이 나옵니다. 모르거나 7월 1일에 과세유형이 바뀌면 '모름'." },
  hasEmployees: { no: "'아니오'는 2026년이나 2027년에 급여를 준 적도 줄 예정도 없는 게 확실할 때만. 원천세와 지급명세서 일정이 빠집니다. 모르면 '예'." },
  withholdingSemiannual: { yes: "'예'는 세무서 승인을 받은 게 확실할 때만. 원천세가 매월이 아니라 1월과 7월 두 번만 보입니다. 모르면 '모름'." },
  diligentFiling: { yes: "'예'는 대상자인 게 확실할 때만. 종합소득세 기한이 한 달 늦게 보입니다. 모르면 '모름'." },
};

export function riskNote(key, value) {
  return RISKY_NOTES[key]?.[value] ?? null;
}

// 화면에 보이는 엔진 질문 키 목록(엔진 QUESTIONS 순서). 나중 질문은 앞 답에 따라 숨는다.
export function visibleQuestions(answers) {
  const a = answers ?? {};
  return Object.keys(QUESTIONS).filter((k) => {
    if (k === "simplifiedIssuedInvoiceH1") return a.taxType === "simplified" || a.taxType === "unknown" || a.taxType === undefined;
    if (k === "withholdingSemiannual") return a.hasEmployees === "yes";
    return true;
  });
}

// 질문의 선택지: 엔진이 허용하는 값만, 엔진 순서대로.
export function optionsFor(key) {
  return QUESTIONS[key].allowed.map((v) => ({ value: v, label: VALUE_LABELS[v] }));
}

// 숨겨진 질문의 답을 지운 새 객체. 지우지 않으면 예전 답이 엔진에 남아 일정이 어긋날 수 있다.
export function sanitizeAnswers(answers) {
  const vis = new Set(visibleQuestions(answers));
  const out = {};
  for (const [k, v] of Object.entries(answers ?? {})) {
    if (k in QUESTIONS && !vis.has(k)) continue;
    out[k] = v;
  }
  return out;
}

// 달력을 그릴 수 있는 상태인지. 직원 여부는 기본값이 없어 반드시 답해야 한다.
export function readiness(entity, answers) {
  if (entity !== "individual" && entity !== "corporate") return "need-entity";
  if (entity === "corporate") return "corporate";
  const v = answers?.hasEmployees;
  if (!QUESTIONS.hasEmployees.allowed.includes(v)) return "need-employees";
  return "ready";
}

// 법인을 고르면 개인용 단(「이 달력에 없는 일정」, 「꼭 읽어 주세요」의 제목과 세 줄)을 숨기고 법인 안내만 남긴다. 개인정보 줄은 남긴다(방문 세기는 그대로이므로).
export function showIndividualPanels(entity) {
  return entity !== "corporate";
}

export function showUnknownTaxTypeNotice(answers) {
  return (answers?.taxType ?? QUESTIONS.taxType.default) === "unknown";
}

// ---------- 날짜 표기 (문자열 연산 + 엔진 weekday 만) ----------
const WD = ["일", "월", "화", "수", "목", "금", "토"];

export function formatDate(iso, { year = false } = {}) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) throw new Error("날짜 형식 오류: " + iso);
  return (year ? m[1] + "년 " : "") + Number(m[2]) + "월 " + Number(m[3]) + "일(" + WD[weekday(iso)] + ")";
}

function dayNumber(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) throw new Error("날짜 형식 오류: " + iso);
  return Math.round(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / 86400000);
}

export function daysUntil(todayIso, iso) {
  return dayNumber(iso) - dayNumber(todayIso);
}

export function dueLabel(todayIso, iso) {
  const n = daysUntil(todayIso, iso);
  if (n === 0) return "오늘";
  if (n === 1) return "내일";
  if (n > 1) return n + "일 남음";
  return "지남";
}

// 이월이 일어난 항목만 문구가 나온다(아니면 null).
export function shiftText(ev) {
  if (!ev.shifted) return null;
  return "법정 기한 " + formatDate(ev.statutoryDate) + " → 휴일이라 " + formatDate(ev.deadline);
}

// 기한이 다음 해로 넘어가는 회차(엔진이 openCarry 표식을 붙임)만 한 줄 안내가 나온다(아니면 null).
export function openCarryText(ev) {
  return ev.openCarry ? OPEN_CARRY_NOTE : null;
}

// 엔진이 이월 시 끝에 붙이는 안내는 shiftText·openCarryText 와 겹치므로 화면에서는 뺀다.
export function displayNotes(ev) {
  const notes = ev.notes ?? [];
  return ev.shifted || ev.openCarry ? notes.slice(0, -1) : notes.slice();
}

// ---------- 다음 기한 / 묶기 ----------
// 기한 당일은 지남이 아니라 오늘이다.
export function eventState(todayIso, deadline) {
  if (deadline < todayIso) return "past";
  if (deadline === todayIso) return "today";
  return "future";
}

// 묶을 규칙: 매월 반복(monthly) 또는 말일 여러 건(monthEnds 2건 이상)
export function groupableRuleIds(rulesFile) {
  const ids = new Set();
  for (const r of rulesFile.rules) {
    if (r.monthly || (Array.isArray(r.monthEnds) && r.monthEnds.length > 1)) ids.add(r.id);
  }
  return ids;
}

// events: 엔진 deadlinesFor 결과(날짜순). now: 테스트용으로 주입(없으면 현재). 오늘은 todayKst 로만.
export function buildView(events, rulesFile, now) {
  const today = todayKst(now);
  const nextEv = events.find((e) => e.deadline >= today);
  const nextDate = nextEv ? nextEv.deadline : null;
  const groupable = groupableRuleIds(rulesFile);
  const names = new Map(rulesFile.rules.map((r) => [r.id, r.name]));
  const items = [];
  const groups = new Map();
  for (const ev of events) {
    const entry = { event: ev, state: eventState(today, ev.deadline), isNext: ev.deadline === nextDate };
    if (!groupable.has(ev.ruleId)) {
      items.push({ type: "single", ...entry });
      continue;
    }
    let g = groups.get(ev.ruleId);
    if (!g) {
      g = { type: "group", ruleId: ev.ruleId, title: names.get(ev.ruleId) ?? ev.ruleId, kind: ev.kind, entries: [] };
      groups.set(ev.ruleId, g);
      items.push(g);
    }
    g.entries.push(entry);
  }
  for (const g of groups.values()) {
    g.hasNext = g.entries.some((e) => e.isNext);
    g.nextEntry = g.entries.find((e) => e.state !== "past") ?? null;
    g.allPast = g.nextEntry === null;
  }
  const nextEvents = events.filter((e) => e.deadline === nextDate);
  const year = rulesFile.calendarYear;
  const range = rangeStatus(today, year, nextDate);
  return { today, nextDate, nextEvents, items, range, rangeNotice: rangeNotice(range, today, year), nextTitle: nextTitle(range, year, nextDate, today) };
}

// 달력 연도(rules.calendarYear)와 오늘의 관계: before 이면 올해 남은 기한이 이 달력에 없고, ended 이면 달력의 기한이 다 지났다.
export function rangeStatus(todayIso, year, nextDate) {
  if (todayIso < year + "-01-01") return "before";
  if (nextDate === null) return "ended";
  return "in";
}

export function rangeNotice(range, todayIso, year) {
  if (range === "before") {
    return "올해(" + todayIso.slice(0, 4) + "년)에 남은 기한(직원이 있으면 매월 10일 원천세 등)은 이 달력에 없으니 홈택스나 세무서에서 확인하세요.";
  }
  if (range === "ended") {
    return "이 달력의 " + year + "년 기한은 모두 지났습니다. 이 달력은 끝났습니다. 이후 기한은 홈택스나 세무서에서 확인하세요.";
  }
  return null;
}

export function nextTitle(range, year, nextDate, todayIso) {
  if (!nextDate) return null;
  const head = range === "before" ? year + "년 기한 중 다음 기한: " : "다음 기한: ";
  return head + formatDate(nextDate, { year: true }) + " (" + dueLabel(todayIso, nextDate) + ")";
}

// 묶음 접힘 줄에 보일 요약: 회차 수와 다음 회차 날짜
export function groupSummaryText(g) {
  const next = g.nextEntry ? "다음 회차 " + formatDate(g.nextEntry.event.deadline) : "모든 회차 지남";
  return g.entries.length + "회 반복 | " + next;
}

// ---------- 인앱 브라우저 감지 (UA 기반이라 완벽하지 않음: 막지 말고 안내만) ----------
const IN_APP_RE = /NAVER|KAKAOTALK|Instagram|FBAN|FBAV|\bLine\/|DaumApps|; wv\)/;
export function isInAppBrowser(ua) {
  return IN_APP_RE.test(String(ua ?? ""));
}

// 플랫폼: "android" | "ios" | "other". (아이패드가 데스크톱 UA 를 쓰면 other 로 떨어진다 - 안내+복사로 처리됨)
export function detectPlatform(ua) {
  const s = String(ua ?? "");
  if (/Android/i.test(s)) return "android";
  if (/iPhone|iPad|iPod/.test(s)) return "ios";
  return "other";
}

// 인앱 -> 크롬 탈출 표식. 웹뷰와 크롬은 별개 방문자라 방문이 두 번 세지므로, 표식이 있으면 방문 측정(visit-count.js)이 방문을 건너뛴다.
// 기존 쿼리(utm 포함)는 그대로 두고 표식만 붙인다. 이미 있으면 다시 붙이지 않는다.
export const FROM_PARAM = "tf_from";
export function withInAppMark(search) {
  const s = search ?? "";
  if (new URLSearchParams(s).has(FROM_PARAM)) return s;
  return (s === "" || s === "?" ? "?" : s + "&") + FROM_PARAM + "=inapp";
}

// iOS 등 주소 복사용 URL(표식 포함, 해시는 버림). loc: { origin, pathname, search } (location 그대로 가능)
export function inAppCopyUrl(loc) {
  return loc.origin + loc.pathname + withInAppMark(loc.search);
}

// 안드로이드 크롬 intent 링크. 해시(#...)는 intent 문법과 충돌하므로 버린다.
// loc: { host, pathname, search } (location 객체 그대로 넘겨도 됨)
export function chromeIntentUrl(loc) {
  return "intent://" + loc.host + loc.pathname + withInAppMark(loc.search) + "#Intent;scheme=https;package=com.android.chrome;end";
}

// 인앱 탈출 화면 결정. 인앱이 아니면 null. 자동 이동은 하지 않고 버튼/안내만 만든다.
// 안드로이드 -> { kind: "intent", href } / 그 외(iOS 등) -> { kind: "copy" } (메뉴 안내 + 주소 복사)
export function inAppEscape(ua, loc) {
  if (!isInAppBrowser(ua)) return null;
  if (detectPlatform(ua) === "android") return { kind: "intent", href: chromeIntentUrl(loc) };
  return { kind: "copy" };
}

// inAppEscape 결과 하나로 문구를 고른다: first = 맨 위 안내, near = 다음 기한·등록 영역의 한 줄.
export function inAppTexts(esc) {
  if (!esc) return null;
  return esc.kind === "intent"
    ? { first: TEXT.inAppFirstIntent, near: TEXT.inAppNearIntent }
    : { first: TEXT.inAppFirstCopy, near: TEXT.inAppNearCopy };
}
