import { geo, v, stages, usable, commit, go, uid } from "./geo-state.js";
import { hasRestrictedEvidence } from "./geo-delivery.js";
import {
  btn,
  ic,
  esc,
  actions as A,
  changes,
  ui,
  field,
  modal,
  footer,
  forms,
  close,
  toast,
} from "./core.js";

// Group questions by audience and decision stage. Keep the links to the
// original question IDs so that an obsolete brief can be reviewed explicitly.
const channels = [
  "行业垂直媒体",
  "专业技术社区",
  "问答知识平台",
  "行业协会与研究机构",
  "客户与合作伙伴平台",
  "专业测评媒体",
  "综合商业媒体",
];
const rationale = [
  "围绕具体行业和使用条件解释产品的适用范围。",
  "结合参数表解释技术条件，便于读者复核选型依据。",
  "从用户的实际疑问切入，给出便于查阅的原始出处。",
  "借助公开标准或研究厘清适用范围，引用前核对原始文件。",
  "由实际参与方补充项目过程、使用反馈和授权范围。",
  "说明测试方法、基准与局限，区分企业数据和独立验证。",
  "结合行业变化与企业信息，介绍企业面向的业务需求。",
];
function source(g, qs) {
  const ids = new Set(qs.map((q) => q.id));
  const allowed = new Set(g.facts.filter(usable).map((f) => f.id));
  let best,
    score = 0;
  for (const p of g.pages)
    for (const b of p.blocks) {
      const count = b.qids?.filter((id) => ids.has(id)).length || 0;
      if (!count || b.fids.some((id) => !allowed.has(id))) continue;
      const specific = p.id.startsWith("product-") && p.title === qs[0].product;
      const weight = count * 2 + (count && specific ? 1 : 0);
      if (weight > score) {
        score = weight;
        best = { page: p.id, block: b.id, quote: b.text };
      }
    }
  return best || { page: "", block: "", quote: "" };
}
const defaults = [0, 1, 4, 5, 2];
function makePlan(g) {
  const grouped = new Map();
  for (const q of g.questions) {
    const key = JSON.stringify([q.product, q.audience, q.stage]);
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push(q);
  }
  return [...grouped.values()].map((qs) => {
    const { product, audience, stage } = qs[0];
    const title = [
      qs[0].text,
      audience + "如何选择" + product,
      product + "在" + audience + "中的应用场景与实践案例",
      audience + "如何对比" + product + "与同类方案",
      audience + "采购" + product + "前的确认清单",
    ][stage];
    const hint = [
      "从业务痛点出发，说明何时需要考虑改善。",
      "列出适用工况与选型条件，说明不适用的场景。",
      "用可公开的项目细节说明产品解决了什么问题。",
      "在相同条件下比较指标，缺少数据时只列比较方法。",
      "整理交付、验收与售后问题，标明适用条件。",
    ][stage];
    return {
      id: uid(),
      product,
      audience,
      stage,
      title,
      hint,
      channel: defaults[stage],
      qids: qs.map((q) => q.id),
      ...source(g, qs),
    };
  });
}
export function strategy(g) {
  g.strategy = makePlan(g);
  g.mediaRevision = qRevision(g);
}
const qRevision = (g) => JSON.stringify(g.questions.map((q) => [q.id, q.text]));
export const mediaOutdated = (g) =>
  g.strategy &&
  (g.mediaRevision !== qRevision(g) ||
    g.strategy.some((t) =>
      t.page
        ? ref(g, t)?.text !== t.quote
        : source(
            g,
            g.questions.filter((q) => t.qids.includes(q.id)),
          ).page,
    ));
const ref = (g, t) => {
  const b = g.pages
    .find((p) => p.id === t.page)
    ?.blocks.find((b) => b.id === t.block);
  return hasRestrictedEvidence(g, b?.fids) ? undefined : b;
};
function choice(name, items, selected, all) {
  return `<select aria-label="${all}" name="${name}"><option value="">${all}</option>${items.map((x, i) => `<option value="${i}" ${String(i) === String(selected) ? "selected" : ""}>${esc(x)}</option>`).join("")}</select>`;
}
export function mediaView() {
  const g = geo(),
    plan = g.strategy || [],
    products = [...new Set(plan.map((t) => t.product))];
  const pool = plan.filter(
    (t) =>
      (!v.gmProduct || products[v.gmProduct] === t.product) &&
      (!v.gmChannel || t.channel === Number(v.gmChannel)),
  );
  return `<div class="gz-box gz-pad">
    <div class="gz-line"><div><h2>外部媒体策略</h2><p>按决策阶段规划选题，标明可引用的官网内容与待补充的证据。</p></div>
    ${btn("gmReset", ic("refresh") + "更新策略")}${btn("gmNew", ic("plus") + "新增选题", "primary")}</div>
    ${mediaOutdated(g) ? '<div class="notice">目标问题或官网引用已变化，请复核选题，或更新策略以同步内容。</div>' : ""}
    <div class="gz-media-summary"><b>${ic("spark")} 选题安排</b>
    <p>围绕 ${products.length} 个产品，规划 ${new Set(plan.map((t) => t.channel)).size} 类信源、${plan.length} 个选题。优先使用已公开的产品信息，再通过客户实践和独立测试补充证据。</p>
    <small>转载同一篇官网资料仍属于同一来源。涉及效果、对比或客户反馈时，请核对独立依据及授权。</small></div>
    <div class="gz-line gz-filters">${choice("gmProduct", products, v.gmProduct, "全部产品")}${choice("gmChannel", channels, v.gmChannel, "全部媒体类型")}
    ${btn("gmClear", "重置", "quiet")}<small>共 ${pool.length} 个选题</small></div>
    ${
      stages
        .map((stage, i) => {
          const rows = pool.filter((t) => t.stage === i);
          if (!rows.length) return "";
          return `<section class="gz-media"><h3><small>0${i + 1}</small> ${stage} <small>· ${rows.length} 个选题</small></h3>
        ${rows.map((t) => `<div class="gz-line gz-topic"><div><b>${esc(t.title)}</b><p>${esc(t.product)} · ${esc(t.audience)}</p></div><span>${channels[t.channel]}</span><small class="${ref(g, t)?.text === t.quote ? "gz-green" : "gz-warn"}">${!t.page ? "缺少对应页面" : ref(g, t)?.text === t.quote ? "已关联官网" : "引用待复核"}</small>${btn("gmOpen:" + t.id, "查看策略" + ic("chevron-right"), "link")}</div>`).join("")}</section>`;
        })
        .join("") || '<p class="empty">当前筛选下没有选题</p>'
    }</div>`;
}
for (const name of ["gmProduct", "gmChannel"])
  changes[name] = (el) => {
    v[name] = el.value;
    ui.render();
  };
A.gmClear = () => {
  v.gmProduct = v.gmChannel = "";
  ui.render();
};
A.gmOpen = (id) => {
  const g = geo(),
    t = g.strategy?.find((x) => x.id === id);
  if (!t) return toast("此选题已更新");
  const p = g.pages.find((p) => p.id === t.page),
    b = ref(g, t);
  const facts = g.facts.filter((f) => usable(f) && b?.fids?.includes(f.id));
  v.topic = id;
  modal(
    esc(t.title),
    `<p>${esc(t.product)} · ${esc(t.audience)} · ${stages[t.stage]}</p>
    <h3>${channels[t.channel]}</h3><p>${rationale[t.channel]}</p>
    <h3>内容角度</h3><p>${esc(t.hint)}</p><h3>建议引用</h3>
    ${b ? `<p>标明来源并链接至「${esc(p.title)}」的「${esc(b.title)}」板块。</p><div class="notice">${esc(b.text?.slice(0, 230))} ${btn("gLocatePage:" + p.id + ":" + b.id, "查看原页", "link")}</div>${facts.map((f) => btn("gLocateFact:" + f.id, esc(f.title), "mini")).join(" ")}` : "<p>当前官网缺少对应内容，补充可公开的证据后再安排引用。</p>"}
    <h3>关联目标问题</h3>${g.questions
      .filter((q) => t.qids.includes(q.id))
      .map((q) => btn("gQuestion:" + q.id, esc(q.text), "gz-option"))
      .join("")}
    <footer>${btn("gmRemove:" + id, "删除", "danger")}${btn("gmEdit:" + id, "调整选题", "primary")}</footer>`,
    "gz-modal",
  );
};
A.gmReset = () =>
  modal(
    "更新媒体策略",
    "<p>按最新问题和官网内容重新规划选题。可以保留手动修改的选题。</p><footer>" +
      btn("close", "取消") +
      btn("gmRefresh:replace", "全部重建") +
      btn("gmRefresh:keep", "保留手动调整", "primary") +
      "</footer>",
  );
A.gmRefresh = (mode) => {
  const g = geo(),
    saved = mode === "keep" ? g.strategy.filter((t) => t.edited) : [];
  strategy(g);
  for (const t of saved) {
    const item = g.strategy.find(
      (r) =>
        r.product === t.product &&
        r.audience === t.audience &&
        r.stage === t.stage,
    );
    if (!item || t.custom) g.strategy.push(t);
    else
      Object.assign(item, {
        title: t.title,
        channel: t.channel,
        hint: t.hint,
        edited: true,
      });
  }
  v.gmProduct = v.gmChannel = "";
  close();
  commit("更新媒体策略");
};
A.gmRemove = (id) => {
  if (confirm("删除此选题？")) {
    geo().strategy = geo().strategy.filter((t) => t.id !== id);
    close();
    commit("删除媒体选题");
  }
};
A.gmNew = () => A.gmEdit("");
A.gmEdit = (id = "", hint = "") => {
  const g = geo(),
    t = g.strategy.find((t) => t.id === id);
  v.topic = id;
  const refs = g.pages.flatMap((p) =>
    p.blocks
      .filter((b) => !hasRestrictedEvidence(g, b.fids))
      .map((b) => ({
        id: p.id + "|" + b.id,
        name: p.title + " · " + b.title,
      })),
  );
  modal(
    t ? "调整选题" : "新增选题",
    `<form id="gmForm">
    ${field("title", "选题", t?.title || "", "text", "required maxlength=160")}
    <label>建议媒体类型<select name="channel">${channels.map((x, i) => `<option value="${i}" ${t?.channel === i ? "selected" : ""}>${x}</option>`).join("")}</select></label>
    ${!t ? '<label>关联目标问题<select name="question">' + g.questions.map((q) => '<option value="' + q.id + '">' + esc(q.text) + "</option>").join("") + "</select></label>" : ""}
    <label>引用板块<select name="ref"><option value="">按问题匹配</option>${refs.map((r) => `<option value="${r.id}" ${r.id === t?.page + "|" + t?.block ? "selected" : ""}>${esc(r.name)}</option>`).join("")}</select></label>
    ${field("hint", "内容角度", hint || t?.hint || "", "area", "required")}${footer("保存选题")}</form>`,
    "gz-modal",
  );
};
forms.gmForm = ({ title, channel, hint, question, ref: link }) => {
  if (!title.trim() || !hint.trim()) return toast("请填写选题和内容角度");
  const g = geo(),
    q = g.questions.find((q) => q.id === question);
  let t = g.strategy.find((t) => t.id === v.topic);
  if (!t) {
    t = {
      id: uid(),
      custom: true,
      product: q.product,
      stage: q.stage,
      audience: q.audience,
      qids: [q.id],
    };
    g.strategy.push(t);
  }
  Object.assign(t, {
    title: title.trim(),
    channel: +channel,
    hint: hint.trim(),
    edited: true,
  });
  if (link) {
    [t.page, t.block] = link.split("|");
    t.quote = ref(g, t)?.text;
  } else
    Object.assign(
      t,
      source(
        g,
        g.questions.filter((q) => t.qids.includes(q.id)),
      ),
    );
  close();
  v.gmProduct = v.gmChannel = "";
  commit("调整媒体选题 · " + title.trim());
};
