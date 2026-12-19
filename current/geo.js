import {
  $,
  model,
  ui,
  site,
  btn,
  ic,
  actions as A,
  esc,
  templates,
  close,
  modal,
  save,
  toast,
  forms,
  build,
  empty,
  field,
  footer,
} from "./core.js";
import {
  steps,
  geo,
  v,
  go,
  reset,
  hooks,
  covered,
  record,
  uid,
} from "./geo-state.js";
import { initialProfile, questionsView } from "./geo-questions.js";
import { syncFacts, factsView } from "./geo-facts.js";
import { generate, rebuildView, pendingUpdates } from "./geo-rebuild.js";
import { techView, audit } from "./geo-tech.js";
import { strategy, mediaView, mediaOutdated } from "./geo-media.js";
import { drawer, answers } from "./geo-assist.js";
import { hasModel, request } from "./geo-provider.js";
import "./geo-search.js";

const icons = [
  "layout",
  "search-chart",
  "db",
  "site-window",
  "code-xml",
  "newspaper",
];
const pct = (n, total) =>
  total ? ((n * 100) / total).toFixed(1).replace(/\.0$/, "") + "%" : "—";
const stepIcon = (i) =>
  '<i class="gz-icon gz-tone' + i + '">' + ic(icons[i]) + "</i>";
const name = (s) =>
  s.geoNew && s.geo?.profile.company ? s.geo.profile.company : s.content.name;

Object.assign(hooks, {
  initialProfile,
  generate,
  strategy,
  sync(g, s) {
    const key = JSON.stringify([g.profile, g.questions]);
    if (key !== g.lastSync) {
      syncFacts(g, s);
      g.lastSync = key;
    }
  },
});
function newSite(name) {
  const s = {
    id: uid(),
    history: [],
    step: 0,
    geoNew: true,
    content: build({ ...empty(), company: "" }, 0, name),
  };
  model.sites.unshift(s);
  return s;
}
export function enterGeo(id) {
  const s =
    model.sites.find((x) => x.id === (id || model.geoSite)) ||
    model.sites[0] ||
    newSite("新建官网");
  reset(s, id && s.geo?.pages.length ? 3 : 0);
  document.title = "GEO 优化工作台 · 360智网";
}
A.gzSites = () =>
  modal(
    "切换官网",
    `<p>不同官网分别保存目标问题、语料、重构方案和对话。</p>${model.sites.map((s, i) => btn("gzSite:" + s.id, "<span>" + esc(name(s)) + "<small>" + (s.domain ? esc(s.domain) + " · " : "") + "官网 " + (i + 1) + " · " + (s.geo?.questions.length ? s.geo.questions.length + " 个目标问题" : "待生成问题") + "</small></span>" + ic(s === site() ? "check-circle" : "chevron-right"), "gz-option")).join("")}<footer>${btn("gzNew", ic("plus") + "从零新建或导入外部官网", "primary")}</footer>`,
    "gz-modal",
  );
A.gzNew = () =>
  modal(
    "新增官网",
    '<form id="gzNew">' +
      field("name", "官网名称", "", "text", 'required maxlength="80"') +
      field(
        "url",
        "外部官网地址（选填）",
        "",
        "text",
        'placeholder="https://www.example.com"',
      ) +
      "<p>留空即可从零新建，已有网站可在下一步读取资料。</p>" +
      footer("开始优化") +
      "</form>",
  );
forms.gzNew = ({ name, url }) => {
  if (!name.trim()) return toast("请输入官网名称");
  if (!model.quota) return toast("当前没有剩余建站额度");
  model.quota--;
  const s = newSite(name.trim());
  A.gzSite(s.id);
  geo().profile.url = url.trim();
  save();
  ui.render();
};
A.gzSite = (id) => {
  close();
  if (id === ui.sid) return;
  const s = model.sites.find((s) => s.id === id);
  if (!s) return;
  history.replaceState(null, "", "#geo");
  reset(s);
  ui.render();
  scrollTo(0, 0);
};
A.gTab = (n) => {
  if (+n === 2) v.gf = undefined;
  go(n);
};
A.gResume = () => {
  v.guide = true;
  go(geo().last || 1);
};
A.gDone = () => {
  geo().finished = true;
  record(geo(), "完成首次五步引导");
  go(0);
  toast("方案已保存，可随时回到各环节继续优化");
};
A.gUpdate = () => {
  go(3);
  A.grUpdate();
};
A.gReview = () => {
  go(3);
  A.grReview();
};
A.gzFail = () => {
  const failed = audit().checks.find((c) => !c.ok);
  if (failed) v.techPath = failed.path;
  go(4);
};
function stats() {
  const g = geo(),
    q = g.questions.length,
    n = g.facts.length,
    p = g.pages.length;
  const count = (k) => g.facts.filter((f) => f.status === k).length;
  const coverage = g.questions.filter(covered).length;
  const checks = p ? audit().checks : [];
  return {
    q,
    n,
    p,
    coverage,
    checks,
    ok: checks.filter((c) => c.ok).length,
    ready: count("ready"),
    missing: count("missing"),
    review: count("review"),
    changes: g.reviews?.filter((x) => x.state === "pending").length || 0,
    changed: pendingUpdates(g).length,
    topics: g.strategy?.length || 0,
    stale: mediaOutdated(g),
  };
}
function tasks(d) {
  const g = geo(),
    rows = [];
  const add = (action, title, desc, label) =>
    rows.push({ action, title, desc, label });
  if (!g.finished && g.pages.length)
    add(
      "gResume",
      "继续" + steps[g.last],
      "上次停留在第 " + g.last + " 步，可从这里接着完成首次优化。",
      "继续引导",
    );
  if (d.ok < d.p)
    add(
      "gzFail",
      d.p - d.ok + " 个页面需要技术检查",
      "检查当前方案的正文、标题、结构化数据和内部链接。",
      "查看异常",
    );
  if (d.review)
    add(
      "gfFilter:review",
      d.review + " 条语料待核实",
      "核对原始出处和公开范围后，才能用于官网内容。",
      "核实语料",
    );
  if (d.changed)
    add(
      "gUpdate",
      d.changed + " 个页面可更新",
      "目标问题或语料已变化。选择需要更新的页面，其他内容保持不变。",
      "查看更新",
    );
  if (d.changes)
    add(
      "gReview",
      d.changes + " 项官网改动待确认",
      "对照原站查看改动原因，选择保留原有内容或采纳优化方案。",
      "逐项确认",
    );
  if (d.missing)
    add(
      "gfFilter:missing",
      d.missing + " 项语料待补充",
      "优先补充关联问题较多的资料，帮助完善官网回答。",
      "查看缺口",
    );
  if (d.p && d.q > d.coverage)
    add(
      "gzSearch:gaps",
      d.q - d.coverage + " 个问题未关联官网内容",
      "从目标问题查看所需证据，确认是否需要补充资料。",
      "查看问题",
    );
  if (d.stale)
    add(
      "gTab:5",
      "媒体策略需要复核",
      "目标问题或引用内容有变化，建议核对相应选题。",
      "复核策略",
    );
  if (!d.q)
    add(
      "gqEditProfile",
      "先确认产品与客群",
      "系统将根据业务资料推导目标问题。可调整产品、客群和本次推广重点。",
      "核对资料",
    );
  if (!rows.length)
    add(
      "gTab:3",
      "当前没有待办",
      "可以预览官网，或切换到其他环节继续优化。",
      "预览官网",
    );
  return rows;
}
function overview() {
  const g = geo(),
    d = stats(),
    s = site(),
    [main, ...others] = tasks(d);
  const metrics = [
    [
      "目标问题",
      d.q,
      new Set(g.questions.map((q) => q.product)).size +
        " 个产品 · " +
        new Set(g.questions.map((q) => q.audience)).size +
        " 类客群",
    ],
    ["语料完整度", pct(d.ready, d.n), d.ready + " / " + d.n + " 项已整理"],
    [
      "官网内容覆盖率",
      d.p ? pct(d.coverage, d.q) : "—",
      d.coverage + " 个问题已关联页面",
    ],
    [
      "技术检查",
      d.p ? d.ok + " / " + d.p : "—",
      d.p ? "页面通过静态检查" : "等待生成官网",
    ],
    [
      "媒体选题",
      d.topics,
      new Set(g.strategy?.map((t) => t.channel)).size + " 类媒体",
    ],
  ];
  const rowLabel = ["管理问题", "完善语料", "预览方案", "查看检查", "查看策略"];
  const rowText = [
    d.q ? d.q + " 个目标问题覆盖五个决策阶段" : "核对企业信息与目标客群",
    d.n
      ? d.missing + " 项待补充，" + d.review + " 项待核实"
      : "生成问题后梳理所需证据",
    d.p
      ? d.p + " 个页面，" + d.changes + " 项改动待确认"
      : "使用可公开的语料生成官网方案",
    d.p
      ? "已检查 " + d.p + " 个页面，" + (d.p - d.ok) + " 个需处理"
      : "检查 HTML、结构化数据和站点地图",
    d.stale
      ? "有引用或选题待复核"
      : d.topics
        ? d.topics + " 个选题，可按媒体类型筛选"
        : "根据官网内容规划媒体类型与选题",
  ];
  const preview = d.p ? audit().files["index.html"] : null;
  return `<div class="gz-top">
    <section class="gz-box gz-preview">
    <div class="gz-line"><h3>${preview ? "官网方案预览" : "首次优化进度"}</h3><small>${preview ? esc(templates[g.t][2]) + " · " + d.p + " 个页面" : "第 " + g.last + " 步 / 5"}</small></div>
    ${preview ? `<button class="gz-screen" type="button" data-act="gTab:3" aria-label="进入完整官网预览"><iframe inert tabindex="-1" sandbox title="官网方案缩略图" srcdoc="${esc(preview)}"></iframe></button>` : `<div class="gz-start"><b>${steps[g.last]}</b><p>${d.q ? "已生成 " + d.q + " 个目标问题，可随时继续。" : "从业务资料开始，确认目标产品与客群。"}</p>${btn("gResume", "继续优化 " + ic("arrow"), "primary")}</div>`}
    <div class="gz-line"><small>${s.online ? "线上版本与当前方案独立保存" : "当前为本地草稿"}${g.downloaded ? "　·　上次导出 " + esc(g.downloaded) : ""}</small>${preview ? btn("gTab:3", "查看完整页面 " + ic("arrow"), "link") : ""}</div></section>
    <section class="gz-box gz-todo"><div class="gz-line"><h3>${ic("spark")} 优化建议</h3><small>按当前官网内容整理</small></div>
    <section class="gz-first"><b>${esc(main.title)}</b><p>${esc(main.desc)}</p>${btn(main.action, main.label + " " + ic("arrow"), "primary")}</section>
    <div class="gz-tasklist">${others.map((t) => btn(t.action, "<span>" + esc(t.title) + "</span><small>" + t.label + " " + ic("chevron-right") + "</small>", "gz-option")).join("")}</div></section>
  </div>
  <section class="gz-box gz-kpis">${metrics.map(([label, value, desc], i) => btn(i === 2 && d.p ? "gzCoverage" : "gTab:" + (i + 1), `<span>${label}${ic("chevron-right")}</span><b>${value}</b><small>${desc}</small>`)).join("")}</section>
  <div class="gz-bottom"><section class="gz-box gz-list"><h3>优化管理</h3>${rowText.map((text, i) => btn("gTab:" + (i + 1), `${stepIcon(i + 1)}<span><b>${steps[i + 1]}</b><small>${text}</small></span><small>${rowLabel[i]} ${ic("chevron-right")}</small>`, "gz-option")).join("")}</section>
  <section class="gz-box gz-list"><h3>最近优化记录</h3>${
    g.logs.length
      ? g.logs
          .slice(0, 6)
          .map(
            (item) =>
              `<div class="gz-log"><time>${new Date(item.time).toLocaleString("zh-CN", { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" })}</time>${esc(item.text)}</div>`,
          )
          .join("")
      : "<p>完成操作后，这里会记录每次变化。</p>"
  }</section></div>`;
}
A.gzCoverage = () => {
  const g = geo();
  modal(
    "官网内容覆盖率",
    `<p>按关联到当前方案板块的目标问题去重统计，不代表 AI 平台实际提及或引用。</p>
  ${g.profile.products
    .map((p) => {
      const q = g.questions.filter((x) => x.product === p.name),
        n = q.filter(covered).length;
      return `<div class="gz-line gz-checkrow"><b>${esc(p.name)}</b><small>${n} / ${q.length}</small>${pct(n, q.length)}</div>`;
    })
    .join("")}
  <footer>${btn("gzSearch:gaps", "查看未覆盖问题", "primary")}</footer>`,
    "gz-modal",
  );
};
const renderers = [
  overview,
  questionsView,
  factsView,
  rebuildView,
  techView,
  mediaView,
];
function content(g, i) {
  const needs =
    !g.questions.length && i > 1 ? 1 : !g.pages.length && i > 3 ? 3 : 0;
  if (needs)
    return `<div class="gz-box gz-empty">${stepIcon(i)}<h2>${steps[i]}</h2><p>${needs === 1 ? "请先确认业务信息并生成目标问题。" : "生成官网方案后，可基于具体页面开展" + steps[i] + "。"}</p>${btn("gTab:" + needs, needs === 1 ? "去确认业务信息" : "生成官网方案", "primary")}</div>`;
  return renderers[i]();
}
export function geoView() {
  const g = geo(),
    s = site(),
    i = v.step,
    guide = v.guide;
  const status = s.online
    ? s.dirty
      ? "草稿有更新"
      : "已有发布版"
    : s.content.geoFiles
      ? "草稿待发布"
      : "未发布";
  const topActions = guide
    ? btn("gTab:0", "保存并退出引导", "quiet")
    : g.pages.length
      ? btn("gtDeliver:zip", ic("download") + "下载代码") +
        btn("gzApply", "应用方案" + ic("chevron-down"), "primary")
      : "";
  return `<main class="gz ${guide ? "gz-guide" : ""}">
  <div class="gz-toolbar"><div class="gz-title"><h1>${guide ? "GEO 优化向导" : "GEO 优化工作台"}</h1>
  ${btn("gzSites", ic("globe") + "<span>" + esc(name(s)) + "</span>" + ic("chevron-down"), "gz-switch", 'aria-label="切换官网"')} ${guide ? "" : '<small class="gz-status">' + status + "</small>"}</div>
  <div class="gz-tools">${btn("gzSearch", ic("search-chart") + "<span>搜索问题、语料、页面…</span><kbd>⌘ K</kbd>", "gz-search", 'aria-label="全局搜索"')}${topActions}</div></div>
  <div class="${guide ? "gz-steps" : "gz-tabs"}" role="navigation" aria-label="GEO 优化环节">
  ${steps.map((step, k) => (guide && !k ? "" : btn("gTab:" + k, (guide ? "<i>" + (i > k ? "✓" : k) + "</i>" : ic(icons[k])) + step, i === k ? "gz-current" : i > k ? "gz-prev" : "", i === k ? 'aria-current="step"' : ""))).join("")}</div>
  <div class="gz-content">${content(g, i)}</div>
  ${guide && g.questions.length && !(v.gqEditing && i === 1) ? `<div class="gz-guidefoot"><small>第 ${i} 步，共 5 步</small>${i > 1 ? btn("gTab:" + (i - 1), "上一步") : ""}${i === 5 ? btn("gDone", "完成并进入工作台 " + ic("arrow"), "primary") : btn("gTab:" + (i + 1), "下一步 · " + steps[i + 1] + ic("arrow"), "primary")}</div>` : ""}
  </main>${drawer()}`;
}
A.gzApply = () =>
  modal(
    "应用重构方案",
    `<p>查看草稿后再决定是否发布。所有操作仅保存在当前浏览器。</p><div class="gz-dialoglist">${btn("gtDeliver:apply", "应用到官网草稿")}${btn("gtDeliver:deploy", "应用并配置发布", "primary")}${btn("gtDeliver:zip", "下载静态代码包")}${site().online ? btn("visit", "查看已发布版本") : ""}</div>`,
  );
export function afterGeo() {
  const tab = document.querySelector(
    ".gz-steps .gz-current,.gz-tabs .gz-current",
  );
  if (tab) {
    const bar = tab.parentElement;
    bar.scrollLeft =
      tab.getBoundingClientRect().left -
      bar.getBoundingClientRect().left +
      bar.scrollLeft -
      (bar.clientWidth - tab.offsetWidth) / 2;
  }
  const preview = $(".gz-screen");
  if (preview) {
    const fit = () =>
      preview.style.setProperty("--scale", preview.clientWidth / 1280);
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(preview);
    ui.geoCleanup = () => observer.disconnect();
  }
  const log = $(".gz-chatlog");
  if (log) log.scrollTop = log.scrollHeight;
}
forms.gzChat = async ({ message, model: useModel }, form) => {
  if (!message.trim()) return;
  const g = geo();
  let reply;
  if (hasModel && useModel) {
    const input = form.elements.message;
    if (input.disabled) return;
    input.disabled = true;
    form.setAttribute("aria-busy", "true");
    input.value = "模型正在回复…";
    try {
      const text = await request("chat", {
        message: message.trim(),
        step: steps[v.step],
        questions: g.questions.length,
        missing: g.facts.filter((f) => f.status === "missing").length,
        pages: g.pages.length,
      });
      if (!text || typeof text !== "string") throw Error();
      reply = { text };
    } catch {
      if (form.isConnected) toast("模型暂时不可用，可取消勾选并使用本地助手");
      return;
    } finally {
      input.disabled = false;
      input.value = message;
      form.removeAttribute("aria-busy");
    }
    if (!form.isConnected || geo() !== g) return;
  } else reply = answers(message.trim(), tasks(stats())[0]);
  g.chat.push({ from: true, text: message.trim() }, reply);
  g.chat = g.chat.slice(-40);
  save();
  ui.render();
  $("#gzChat input")?.focus();
};
