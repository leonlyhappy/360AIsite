import {
  $,
  esc,
  ic,
  btn,
  field,
  select,
  model as m,
  ui as u,
  site,
  save,
  toast,
  modal,
  close,
  actions as A,
  forms,
  changes,
  date,
} from "./core.js";
const audiences = [
  "目标采购与决策人群",
  "股票投资与行情分析用户",
  "投顾服务与投资者教育用户",
  "存量客户与服务续费人群",
];
const audienceList = Array.from({ length: 12 }, (_, i) => audiences[i % 4]);
const scenes = [
  "官网搜索与方案评估",
  "产品功能与版本对比",
  "服务资质与安全核验",
  "转化咨询与售后支持",
];
const intents = ["了解产品能力", "比较方案优势", "获取转化入口"];
const desc = [
  [
    "",
    "关注股票行情、软件工具、投研数据、交易辅助和风险教育的用户。",
    "关注服务合规性、课程内容和投资者教育。",
    "关注版本更新、服务支持、培训资料、续费升级和长期效果。",
  ],
  [
    "用户通过搜索、AI 问答或同行推荐进入官网，比较产品和服务能力。",
    "用户核对核心功能、适用边界、版本差异、参数说明和交付方式。",
    "用户确认企业资质、合规信息、服务承诺、联系方式和可信证据。",
    "用户产生试用、报价、演示、培训、续费或人工咨询需求。",
  ],
  [
    "确认产品适配场景、核心功能、优势、参数和交付方式。",
    "对比同类产品、服务能力、资质背书、案例证据和长期价值。",
    "寻找下载、试用、报价、演示、咨询、客服或联系方式。",
  ],
];
const kinds = ["客群", "场景", "意图"];
function graph() {
  const [a, s, i] = u.levels,
    k = m.kb,
    p =
      k.products[a % k.products.length]?.name || k.short || k.company || "产品";
  const focus = [
    ["功能", "参数", "说明书", "应用"],
    ["优势", "同类对比", "资质", "客户评价"],
    ["报价", "联系方式", "售后", "咨询"],
  ][i][s];
  return [
    audienceList,
    scenes,
    intents,
    [
      p,
      k.company + " 官网",
      p + focus,
      p + " " + scenes[s],
      k.company + " " + p,
      (k.industry || k.short || p) + focus,
    ],
  ];
}
const summary = (j, i) =>
  j === 0 && i % 4 === 0
    ? m.kb.desc +
      (m.kb.company === "深圳市汇川技术股份有限公司" &&
      m.kb.desc.endsWith("智能机器人和数字能源。")
        ? "工业自动化产品包括变频器、伺服系统、PLC、HMI、CNC及工业机器人等。汇川技术围绕电机驱动、运动控制和工业通信等技术，为设备制造商与工业用户提供产品和解决方案。"
        : "")
    : desc[j][i % 4] ||
      "关注" + (m.kb.industry || "行业") + "的产品适用性、项目实施和售后支持。";
function scores(j, i) {
  i %= 4;
  let h = [88, 86, 84][j] - i * (j === 1 ? 3 : 4),
    c = [64, 58, 62][j] + i * (3 + j);
  return `<div class="scores">热度 <meter min="0" max="100" value="${h}"></meter><b>${h}</b> 竞争 <meter min="0" max="100" value="${c}"></meter><b>${c}</b></div>`;
}
export function marketing() {
  if (!m.kb.company)
    return `<main class="empty">请先填写企业资料　${btn("go:knowledge", "官网知识库", "primary")}</main>`;
  if (u.detail != null) return detail(u.detail);
  const lists = graph();
  return `<main class="marketing"><div class="switch devices">${["营销策略", "营销洞察"].map((s) => btn("market:" + s, s, s === u.market ? "chosen" : "")).join("")}</div>
 ${
   u.market === "营销洞察"
     ? `<div class="grid insights">${audienceList.map((v, i) => `<section class="panel"><div class="row"><span class="rank">${i ? "TOP<br>" + i : ic("users")}</span><b>${v}</b></div><p>${esc(summary(0, i))}</p><div class="totals"><span><b>4</b>场景</span><span><b>12</b>意图</span><span><b>72</b>关键词</span></div>${scores(0, i)}${btn("insight:0:" + i, "查看客群详情页", "primary block")}</section>`).join("")}</div>`
     : `<div class="strategy">${lists
         .map(
           (
             list,
             j,
           ) => `<section class="panel"><b>${["核心客群", "核心场景", "关键意图", "意图词"][j]}</b>　<span class="badge blue">${list.length}个</span><div class="divide">${j === 3 ? "核心词" : "通用" + kinds[j]}</div>${j === 3 ? `<h4>${ic("search-chart")}　${intents[u.levels[2]]}</h4><div class="divide">提问词</div>` : ""}
 ${list.map((v, i) => `${i === 1 && j !== 3 ? `<div class="divide">细分${kinds[j]}</div>` : ""}<div tabindex="0" role="button" class="node ${u.levels[j] === i ? "selected" : ""}" data-act="node:${j}:${i}"><span class="rank">${i === 0 && j < 3 ? ic(["users", "layout", "search-chart"][j]) : "TOP<br>" + (j === 3 ? i + 1 : i)}</span><div>${u.levels[j] === i ? btn("insight:" + j + ":" + i, kinds[j] + "洞察", "primary mini right") : ""}<b>${esc(v)}</b>${j < 3 ? `<p>${esc(summary(j, i))}</p>${scores(j, i)}` : ""}</div></div>`).join("")}</section>`,
         )
         .join("")}</div>`
 }</main>`;
}
const pair = (label, value) =>
  `<div><small>${label}</small><p>${value}</p></div>`;
const section = (title, caption, body) =>
  `<section class="panel padded"><h3>${title}</h3><p>${caption}</p>${body}</section>`;
function detail(j) {
  const lists = graph(),
    i = u.levels[j],
    n = lists[j][i],
    k = kinds[j],
    p = esc(lists[3][0]),
    description = esc(summary(j, i));
  const definition =
    pair(
      k + "名称",
      n + `　<span class="badge blue">${i ? "细分" : "通用"}${k}</span>`,
    ) +
    `<div class="cols">${pair(["核心特征描述", "场景描述", "意图详情"][j], description)}${j === 0 ? pair("采用原因与数据支撑", "由企业资料、产品描述、官网内容、行业属性和转化链路自动整理。") : j === 2 ? pair("承接动作", ["进入产品页、功能页或 FAQ", "查看解决方案、资质和客户案例", "进入咨询或联系页面"][i]) : ""}</div>`;
  const extra =
    j === 0
      ? section(
          "人群画像",
          "结构为模拟推演，用于辅助判断客群轮廓与消费特征",
          `<div class="grid"><div class="notice">年龄段占比<p>暂无数据</p></div><div class="notice">性别占比<p>暂无数据</p></div><div class="notice">消费 / 收入水平<div class="levels">${[1, 2, 3, 4, 5].map((l) => `<span class="${l === 3 ? "active" : ""}">L${l}</span>`).join("")}</div>当前定位　L3 中等</div></div>${pair("城市等级分布", "暂无数据")}`,
        )
      : j === 1
        ? section(
            "触发事件",
            "了解用户在何时、为何产生需求",
            `<div class="cols">${pair("触发时点", "暂无触发时点描述")}${pair("触发动因", "暂无触发动因描述")}</div>`,
          ) +
          section(
            "核心痛点分析",
            "",
            `<div class="cols">${pair("核心痛点", description)}${pair("潜在决策因素", "产品适配性、实施条件与服务保障")}</div>`,
          ) +
          section(
            "场景需求分析",
            "",
            `<div class="grid">${pair("功能性需求", intents[0] + "、" + intents[1])}${pair("情绪性需求", "获得可靠、明确的选型依据")}${pair("决策顾虑", "适用范围、交付和售后支持")}</div>`,
          )
        : "";
  const children =
    j === 2
      ? section(
          "意图词（词包）",
          "共 " + lists[3].length + " 个词",
          ["核心词", "提问词"]
            .map(
              (v, r) =>
                `<h4>${v}</h4><div class="row wrap">${(r ? lists[3].slice(1) : lists[3].slice(0, 1)).map((t, x) => btn("node:3:" + (x + r), esc(t) + ic("copy"), "word")).join("")}</div>`,
            )
            .join(""),
        )
      : section(
          j ? "场景意图" : "需求场景",
          "",
          `<div class="cols">${lists[j + 1].map((t, x) => `<div class="notice">${btn("insight:" + (j + 1) + ":" + x, "查看" + ic("chevron-right"), "link right")}<b>${t}</b><p>${esc(summary(j + 1, x))}</p>${scores(j + 1, x)}<small>${j ? "词 6　可复用" : "意图 3　词 18"}</small></div>`).join("")}</div>`,
        );
  return `<main class="wrapmain insight"><div class="row">${btn("backInsight", ic("back") + "返回", "quiet")} | <b>${n}</b></div><section class="notice blue"><b>${ic("spark")} AI摘要</b><p>${j === 2 ? `用清晰栏目、结构化事实和问答覆盖“${n}”搜索意图。` : `围绕${n}梳理${p}的产品能力、应用场景、可信证据和转化入口。`}</p></section>${section(k + "定义", "", definition)}${extra}${children}</main>`;
}
A.market = (s) => {
  u.market = s;
  u.render();
};
A.node = (j, i) => {
  if (+j === 3) {
    navigator.clipboard.writeText(graph()[3][i]).then(
      () => toast("已复制"),
      () => toast("复制失败，请手动复制"),
    );
    return;
  }
  const horizontal = $(".strategy").scrollLeft;
  const pos = Array.from(document.querySelectorAll(".strategy section")).map(
    (e) => e.scrollTop,
  );
  u.levels[+j] = +i;
  u.levels.fill(0, +j + 1);
  u.render();
  $(".strategy").scrollLeft = horizontal;
  document.querySelectorAll(".strategy section").forEach((el, k) => {
    if (k <= j) el.scrollTop = pos[k];
  });
};
A.insight = (j, i) => {
  (u.stack ??= []).push({
    detail: u.detail,
    levels: [...u.levels],
    y: scrollY,
    x: $(".strategy")?.scrollLeft,
    positions: [...document.querySelectorAll(".strategy section")].map(
      (el) => el.scrollTop,
    ),
  });
  u.levels.fill(0, +j + 1);
  u.detail = +j;
  u.levels[j] = +i;
  u.render();
  scrollTo(0, 0);
};
A.backInsight = () => {
  const { detail, levels, y, x, positions } = u.stack.pop();
  Object.assign(u, { detail, levels });
  u.render();
  scrollTo(0, y);
  if ($(".strategy")) {
    $(".strategy").scrollLeft = x;
    document
      .querySelectorAll(".strategy section")
      .forEach((el, i) => (el.scrollTop = positions[i]));
  }
};
const stats = (pairs) =>
  `<div class="grid stats">${pairs.map(([n, v]) => `<div class="notice">${n}<h3>${esc(v)}</h3></div>`).join("")}</div>`;
export function analytics() {
  const s = site();
  if (!s)
    return `<main class="empty">暂无官网　${btn("go:sites", "去创建官网", "primary")}</main>`;
  const published = !!s.online,
    start = date(new Date(Date.now() - 6 * 864e5));
  const visits = JSON.parse(
      localStorage.getItem(
        (published ? "published" : "preview") + ":" + s.id,
      ) || "[]",
    ).filter((x) => date(new Date(x.time)) >= start),
    views = visits.filter((x) => !x.lead);
  const name = esc(s.content.name),
    mobile = views.filter((x) => x.device === "移动端").length;
  return `<div class="headline"><div class="wrapmain"><div class="row between"><div><h2>数据分析</h2><p>当前官网：${name}，统计周期：${start} 至 ${date()}</p></div><div class="siteMenu">${btn("switchSite", "官网：" + shortName(s) + " <span>切换</span>", "user", 'aria-haspopup="menu" aria-expanded="false"')}<div role="menu" hidden>${[
    false,
    true,
  ]
    .map((flag) => {
      const group = m.sites
        .filter((x) => !!x.online === flag)
        .sort((a, b) => Number(!!a.domain) - Number(!!b.domain));
      const status = flag ? "已发布" : "未发布";
      return group.length
        ? `<small>${status}官网</small>${group.map((x) => btn("setSite:" + x.id, shortName(x) + `<span class="badge ${flag ? "green" : "soft"}">${status}</span>` + (s === x ? "<small>当前</small>" : ""), "quiet", `role="menuitem" title="${esc(x.content.name)}"`)).join("")}`
        : "";
    })
    .join(
      "",
    )}</div></div></div><div class="tabs" role="tablist" aria-label="数据分析导航">${["总览", "访问分析"].map((s, i) => btn("report:" + s, ic(i ? "chart-bars" : "layout") + s, u.report === s ? "on" : "", `role="tab" aria-selected="${u.report === s}"`)).join("")}</div></div></div>
 <main class="wrapmain report">${
   published
     ? `<section class="panel padded"><span class="badge green">已发布</span><h2>${name}</h2><p>本地发布版近 7 天的访问数据，仅统计当前浏览器。</p>${btn("visit", "打开本地发布版", "primary")} ${btn("refresh", "刷新")}</section>`
     : `<section class="panel padded"><span class="badge blue">官网尚未发布</span><h2>官网尚未发布，暂无正式访问数据</h2><p>当前官网「${name}」还未上线。你可以先用采集验证确认访问采集是否正常，这些数据不会计入正式数据分析。</p><div class="row wrap">${btn("openPreview", ic("external-link") + "打开官网预览", "primary")}${btn("refresh", ic("refresh") + "重新检测")}${btn("deploy:" + s.id, "去发布官网")}</div></section>
 <section class="panel padded"><h3>${ic("clock")}　采集验证</h3><p>这些数据仅用于确认官网访问采集是否正常，不会计入正式数据分析。</p><div class="notice">${views.length ? "已检测到预览访问" : "等待完成一次预览访问"}<p>打开官网预览并浏览页面后，再回到这里重新检测。</p></div>${stats(
   [
     [
       "最近访问时间",
       views.length ? new Date(views[0].time).toLocaleString() : "暂无",
     ],
     ["验证访问次数", views.length || "暂无"],
     ["访问来源", "测试访问"],
   ],
 )}</section>`
 }
 <section class="panel padded"><h3>${published ? u.report : "总览验证数据"}</h3>${published ? "" : "<p>这些数据用于确认预览访问是否能被正确识别，不计入正式上线后的统计。</p>"}${stats(
   [
     ["访问量 PV", views.length],
     ["访客数 UV", +!!views.length],
     ["转化次数", visits.length - views.length],
   ],
 )}<h3>最近${published ? "" : "预览"}页面</h3>${
   views
     .slice(0, u.report === "总览" ? 5 : 30)
     .map(
       (x) =>
         `<p>${esc(x.title)}　${x.device}　${new Date(x.time).toLocaleString()}</p>`,
     )
     .join("") || "<p>暂无最近预览页面</p>"
 }<h3>访问设备</h3><p>${views.length ? "移动端 " + mobile + "　PC端 " + (views.length - mobile) : "暂无设备数据"}</p></section></main>`;
}
function shortName(s) {
  const n = s.content.name;
  return esc(n.length > 10 ? n.slice(0, 10) + "…" : n);
}
A.switchSite = () => {
  let menu = $(".siteMenu [role=menu]");
  menu.hidden = !menu.hidden;
  menu.previousElementSibling.setAttribute("aria-expanded", !menu.hidden);
  if (!menu.hidden) {
    const left = menu.parentElement.getBoundingClientRect().left;
    menu.style.left =
      Math.min(0, innerWidth - left - menu.offsetWidth - 12) + "px";
  }
};
document.addEventListener("click", (e) => {
  if (
    !e.target.closest(".siteMenu") &&
    $(".siteMenu [role=menu]:not([hidden])")
  )
    A.switchSite();
});
document.addEventListener("keydown", (e) => {
  if (
    e.target.closest(".siteMenu") &&
    ["ArrowUp", "ArrowDown"].includes(e.key)
  ) {
    e.preventDefault();
    if ($(".siteMenu [role=menu]").hidden) A.switchSite();
    const options = [...document.querySelectorAll(".siteMenu [role=menuitem]")];
    const i = options.indexOf(e.target);
    options[
      i === -1
        ? 0
        : (i + (e.key === "ArrowDown" ? 1 : -1) + options.length) %
          options.length
    ]?.focus();
  }
  if (e.key === "Escape" && $(".siteMenu [role=menu]:not([hidden])")) {
    A.switchSite();
    $(".siteMenu button").focus();
  }
  if (["Enter", " "].includes(e.key) && e.target.matches(".node")) {
    e.preventDefault();
    e.target.click();
  }
});
A.setSite = (id) => {
  u.sid = id;
  close();
  u.render();
};
A.report = (r) => {
  u.report = r;
  u.render();
};
const types = [
  "全部",
  "企业知识库构建",
  "营销知识图谱生成",
  "AI Native 官网生成",
  "官网 GEO 优化",
  "官网 SEO 服务",
  "部署与上线",
  "数据统计服务",
  "AI 客服",
];
const days = {
  单日: 1,
  一周: 7,
  两周: 14,
  一个月: 30,
  半年: 183,
  一年: 365,
  全部: Infinity,
};
export function account() {
  const usage = u.page === "usage",
    logs = m.logs.filter(
      (x) =>
        (u.usage === "全部" || x.type === u.usage) &&
        Date.now() - Date.parse(x.time) < days[u.period] * 864e5,
    );
  return `<div class="headline"><div class="wrapmain slim">${btn("go:sites", ic("back") + "返回官网列表", "quiet")}<div class="row between"><div><h2>${usage ? "消耗明细" : "套餐权益说明"}</h2><p>${usage ? "查看当前登录账号的权益使用情况与操作记录" : "了解您当前套餐所包含的服务范围与可用权益。"}</p></div><div class="switch">${btn("go:entitlements", "权益说明", usage ? "" : "chosen")}${btn("go:usage", "消耗明细", usage ? "chosen" : "")}</div></div></div></div>
 <main class="wrapmain slim">${
   usage
     ? `<div class="panel padded"><div class="row wrap">${Object.keys(days)
         .map((t) => btn("period:" + t, t, t === u.period ? "active" : "quiet"))
         .join(
           "",
         )}</div><div class="row wrap tools">${types.map((t) => btn("usage:" + t, t, t === u.usage ? "primary" : "soft")).join("")}</div>${logs.map((x) => `<div class="notice">${esc(x.name)}　${x.op}<p>${x.type}　${new Date(x.time).toLocaleString()}</p></div>`).join("") || '<div class="empty">暂无消耗记录<p>当前筛选条件下没有可展示的消耗记录</p></div>'}</div>`
     : `<section class="panel padded">${ic("spark")} 您当前为　<b class="badge orange">专家版</b>　当前套餐</section><section class="panel padded"><h3>当前套餐权益</h3><p>专家版的服务权益范围如下</p><div class="notice">剩余可新建官网额度　${m.quota} 个</div></section>`
 }</main>`;
}
for (const k of ["usage", "period"])
  A[k] = (v) => {
    u[k] = v;
    u.render();
  };

A.leads = (tab = "留资列表", filter = "全部", p = "1") => {
  u.leadFilter = filter;
  u.leadPage = p;
  const list = m.leads
    .map((x, i) => ({ ...x, i }))
    .filter((x) => filter === "全部" || x.source === filter);
  const sources = ["全部", ...new Set(m.leads.map((x) => x.source))];
  const rows = `<div class="row leadFilters">${sources.map((s, i) => btn("leadFilter:" + i, esc(s), s === filter ? "active" : "quiet")).join("")}</div>
 ${
   list
     .slice((p - 1) * 10, p * 10)
     .map((x) =>
       btn(
         "lead:" + x.i,
         `<span class="row"><b>${esc(x.name)}</b><span class="badge blue">${ic(x.sid ? "doc-list" : "bot")} ${x.sid ? "表单" : "客服"}</span><span class="push">${ic("chevron-right")}</span></span><span>${ic("phone-call")} ${esc((x.phone || x.email || "未填写").replace(/^(.{3}).+(.{4})$/, "$1****$2"))}　 ${esc(x.company || "未填写公司")}</span><span>${ic("message-square")} ${esc(x.body.slice(0, 36))}</span><small>${esc(x.time)}</small>`,
         "lead",
       ),
     )
     .join("") || '<p class="empty">暂无留资</p>'
 }<footer>共 ${list.length} 条　${p} / ${Math.ceil(list.length / 10) || 1}${btn("leadPage:-1", "上一页", "", +p === 1 ? "disabled" : "")}${btn("leadPage:1", "下一页", "", p * 10 >= list.length ? "disabled" : "")}</footer>`;
  modal(
    ic("bell") + " 留资提醒",
    `<div class="row leadTabs">${["留资列表", "通知设置"].map((t) => btn("leads:" + t, ic(t === "留资列表" ? "doc-list" : "gear") + t, t === tab ? "active" : "quiet")).join("")}${tab === "留资列表" ? btn("reloadLeads", ic("refresh"), "push quiet", 'aria-label="刷新"') : ""}</div><div class="padded">${tab === "留资列表" ? rows : channels()}</div>`,
    tab === "留资列表" ? "leads compact" : "leads",
    "点击列表中的留资条目即可查看完整详情",
  );
};
A.leadFilter = (i) =>
  A.leads("留资列表", ["全部", ...new Set(m.leads.map((x) => x.source))][i]);
A.leadPage = (i) => A.leads("留资列表", u.leadFilter, String(+u.leadPage + +i));
A.reloadLeads = () => A.leads("留资列表", u.leadFilter, u.leadPage);
A.lead = (i) => {
  let x = m.leads[i];
  modal(
    btn("reloadLeads", ic("back"), "quiet", 'aria-label="返回列表"') +
      " 留资详情",
    `<dl>${Object.entries({
      姓名: x.name,
      手机号: x.phone || "未填写",
      ...(x.email ? { 邮箱: x.email } : {}),
      公司: x.company || "未填写公司",
      意向: x.body,
      来源: x.sid ? "表单" : "客服",
      所属官网: x.source,
      时间: x.time,
    })
      .map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`)
      .join("")}</dl>`,
    "leads compact",
  );
};
function channels() {
  return `<h2>留资通知</h2><p>站内通知会自动记录所有官网留资。此处仅模拟群提醒，请使用示例地址。</p>${btn("leads:通知设置", "刷新配置")}<div class="cols">${[
    "飞书",
    "企业微信",
  ]
    .map((n, i) => {
      let x = m.channels[i] || {};
      return `<form id="channel${i}" class="panel padded"><h3>${n}群机器人</h3><p>访客提交留资后，向${n}群发送${i ? " Markdown " : "卡片"}通知。</p><label class="notice"><input type="checkbox" name="enabled" ${x.enabled ? "checked" : ""}> 启用${n}通知</label>${field("url", "Webhook 地址", "", "url", `placeholder="${x.url ? "已配置，留空保留" : "https://example.com/demo"}"`)}${i ? "" : field("key", "签名密钥", "", "password", 'placeholder="留空则保留" autocomplete="off"')}<button class="primary">保存配置</button> ${btn("testChannel:" + i, "测试发送")}<div class="notice">通道状态　${x.enabled ? "已启用" : "已关闭"}<p>Webhook　${x.url ? "已配置" : "未配置"}</p>最近状态　${esc(x.status || "--")}</div></form>`;
    })
    .join("")}</div>`;
}
for (let i = 0; i < 2; i++)
  forms["channel" + i] = (v) => {
    const url = !!(v.url || m.channels[i]?.url);
    if (v.enabled && !url) return toast("请填写示例 Webhook 地址");
    m.channels[i] = { url, enabled: !!v.enabled, status: "已保存" };
    save("仅保存本地开关和配置状态");
    A.leads("通知设置");
  };
A.testChannel = (i) => {
  if (!m.channels[i]?.enabled) return toast("请先启用并保存配置");
  m.channels[i].status = "本地模拟成功";
  save("模拟完成，未发送外部通知");
  A.leads("通知设置");
};
