import {
  $,
  esc,
  ic,
  btn,
  asset,
  templates,
  field,
  actions as A,
  forms,
  changes,
  modal,
  close,
  footer,
  ui,
  toast,
} from "./core.js";
import { decorate } from "./content.js";
import { page as originalPage, templatePath, contentModel } from "./site.js";
import {
  geo,
  v,
  commit,
  go,
  categories,
  uid,
  related,
  usable,
} from "./geo-state.js";

const copy = (x) => structuredClone(x);
const unique = (arr) => [...new Set(arr)];
const byId = (rows, id) => rows.find((row) => row.id === id);
const current = () => byId(geo().pages, v.grPage) || geo().pages[0];
const allQids = (p) => unique(p.blocks.flatMap((b) => b.qids));
const allFids = (p) => unique(p.blocks.flatMap((b) => b.fids));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function key(value) {
  let n = 0;
  for (const c of value) n = (Math.imul(n, 31) + c.codePointAt(0)) >>> 0;
  return n.toString(36);
}

const reasons = [
  "明确企业主体和业务范围，方便核对这项服务由谁提供。",
  "把型号、规格和适用条件放在同一处，方便选型时逐项比较。",
  "将产品特点和相应依据放在一起，说明不同选择之间的差异。",
  "从使用场景进入解决办法，方便按具体工况和需求查找产品。",
  "把实践过程与项目结果放在同一案例中，方便判断是否适用。",
  "逐项列出可核实的资质及适用范围，避免混淆证书主体。",
  "提供结果与测试条件，让读者了解数据适用的范围。",
  "把交付和服务条件放在决策入口旁，便于确认购买后的安排。",
  "保留反馈来源与适用情境，便于区分客户体验和产品规格。",
  "围绕决策中的常见疑问给出简洁答复，减少反复查找。",
];

// Sections are built exclusively from public evidence. Missing rows remain in
// the review panel, never as placeholders in the downloadable website.
function plan(g) {
  const { profile, questions } = g;
  const facts = g.facts.filter(usable);
  const pick = (...cats) => facts.filter((f) => cats.includes(f.cat));
  const productFacts = (n) => facts.filter((f) => f.product === n);
  const intro = pick(0).find((f) => f.title.includes("介绍"));
  const company = profile.short || profile.company;
  const contact = pick(0).filter((f) => /联系|电话|地址|邮箱/.test(f.title));
  const pages = [];
  function block(id, title, rows, options = {}) {
    const text = rows.map((f) => f.value).join("\n");
    const relevant = questions.filter((q) => rows.some((f) => related(q, f)));
    return {
      id,
      title,
      text,
      cat: rows[0]?.cat ?? 0,
      qids: relevant.map((q) => q.id),
      fids: rows.map((f) => f.id),
      fields: rows.map((f) => ({
        label: f.title,
        value: f.value,
        product: f.product || "",
      })),
      ...options,
    };
  }
  function grouped(rows) {
    return unique(rows.map((f) => f.cat)).map((c) =>
      block(
        "group-" + c,
        categories[c],
        rows.filter((f) => f.cat === c),
      ),
    );
  }
  function add(id, title, channel, items) {
    const blocks = items.filter(Boolean);
    if (blocks.length) pages.push({ id, title, channel, blocks });
  }
  const products = profile.products
    .map((p) => ({
      title: p.name,
      id: "product-" + key(p.name),
      rows: productFacts(p.name),
    }))
    .filter((p) => p.rows.length && p.title);
  const headline = profile.industry ? profile.industry + "产品与服务" : company;
  const featured = products.map(
    (p) => p.rows.find((f) => f.title.includes("介绍")) || p.rows[0],
  );
  const hero = block("hero", headline, intro ? [intro] : [], {
    format: "hero",
    text: intro?.value || company,
    reason: "首屏先说明业务定位，再引导访客进入产品和服务详情。",
  });
  const cards =
    products.length &&
    block("catalog", "产品与服务", featured, {
      format: "cards",
      links: products.map((p) => p.id),
      reason: "按产品分组展示主要用途，并提供各型号和服务的详情入口。",
    });
  const cases = pick(4),
    solutions = pick(3);
  const caseBlock =
    cases.length && block("projects", "客户案例", cases, { format: "cards" });
  const contactBlock =
    contact.length &&
    block("contact", "联系我们", contact, {
      reason: "将联系方式集中在决策入口，避免访客在多个页面寻找。",
    });
  const shared = (...cats) => pick(...cats).filter((f) => !f.product);
  add("index", "首页", "首页", [hero, cards, caseBlock, contactBlock]);
  add("products", "产品与服务", "产品与服务", [
    cards,
    ...grouped(shared(1, 2)),
  ]);
  for (const product of products) {
    const sections = grouped(product.rows);
    add(product.id, product.title, "产品与服务", sections);
  }
  add("solutions", "解决方案", "解决方案", [
    solutions.length && block("solution", "应用场景与解决方案", solutions),
    ...grouped(shared(6, 9)),
  ]);
  add("cases", "客户案例", "客户案例", [caseBlock, ...grouped(shared(8))]);
  add("about", "关于我们", "关于我们", [
    ...grouped(pick(0).filter((f) => !contact.includes(f))),
    ...grouped(shared(5)),
  ]);
  add("support", "服务支持", "服务支持", [...grouped(shared(7)), contactBlock]);
  // Assign a distinct copy to each page so editing a card on the home page
  // cannot overwrite the product catalog or the case library.
  return pages.map((p) => copy(p));
}

function snapshotFacts(g, ids) {
  g.materialSnapshot ??= {};
  for (const f of g.facts) {
    if (ids.has(f.id) && usable(f))
      g.materialSnapshot[f.id] = JSON.stringify([f.title, f.value]);
  }
}

function change(pageId, before, after, blockId = "", index = 0) {
  return {
    id: uid(),
    pageId,
    blockId,
    index,
    title: (after || before).title,
    before: copy(before),
    after: copy(after),
    state: "pending",
  };
}

function priorPage(g, p) {
  const original = g.original?.data;
  if (!original) return null;
  const product =
    p.id.startsWith("product-") &&
    original.products?.find((x) => x.name === p.title);
  const texts = {
    products: original.products?.map((x) =>
      [x.name, x.body].filter(Boolean).join("　"),
    ),
    cases: original.cases?.map((x) =>
      [x.name, x.body].filter(Boolean).join("　"),
    ),
    about: [original.desc],
    support: [original.phone, original.address],
  };
  const entries = product ? [product.body, product.params] : texts[p.id];
  const text = entries?.filter(Boolean).join("\n");
  if (!text) return null;
  const sourceIds = allFids(p);
  const available = g.facts.filter(
    (f) => sourceIds.includes(f.id) && usable(f),
  );
  // Do not reintroduce old content that no longer has public evidence.
  const pieces = product
    ? [product.body, product.params]
    : p.id === "products" || p.id === "cases"
      ? original[p.id].map((x) => x.body)
      : entries;
  if (
    p.id === "products" &&
    original.products.some((x) => !available.some((f) => f.product === x.name))
  )
    return null;
  if (
    p.id === "cases" &&
    original.cases.some((x) => !available.some((f) => f.title === x.name))
  )
    return null;
  if (pieces.filter(Boolean).some((x) => !available.some((f) => f.value === x)))
    return null;
  return {
    ...p,
    blocks: [
      {
        id: "original",
        title: p.title,
        text,
        fids: available
          .filter((f) => pieces.includes(f.value))
          .map((f) => f.id),
        qids: [],
        fields: [],
        reason: "保留原有资料的表述，未应用这次提出的结构化展示。",
      },
    ],
  };
}

function initialReviews(g) {
  if (g.isNew) return [];
  const data = g.original?.data || {};
  const hero = g.pages[0].blocks[0];
  const originalHero =
    !g.original?.native && !g.original?.external && g.original?.data
      ? new DOMParser()
          .parseFromString(originalPage(copy(g.original)), "text/html")
          .querySelector("#home")
      : null;
  const prior = {
    ...hero,
    title:
      originalHero?.querySelector("h1")?.textContent ||
      g.original?.copy?.title ||
      g.original?.title ||
      data.company ||
      "首页",
    text:
      originalHero?.querySelector("p")?.textContent ||
      g.original?.copy?.subtitle ||
      g.original?.subtitle ||
      data.desc ||
      "",
    fields: [],
    fids: hero.fids,
    qids: [],
  };
  if (!hero.fids.length) prior.text = hero.text;
  const decisions = [];
  if (prior.title !== hero.title || prior.text !== hero.text)
    decisions.push(change("index", prior, hero, hero.id));
  for (const [i, p] of g.pages.entries()) {
    if (p.id === "index") continue;
    // Matched original content can be restored. A genuinely new page may
    // be removed without introducing broken links in the catalog.
    decisions.push(change(p.id, priorPage(g, p), p, "", i));
  }
  return decisions;
}

export function generate(g) {
  g.pages = plan(g);
  g.grBase = copy(g.pages);
  g.reviews = initialReviews(g);
  g.materialSnapshot = {};
  snapshotFacts(g, new Set(g.pages.flatMap(allFids)));
  return g.pages;
}

export function pendingUpdates(g) {
  if (!g.pages.length || !g.grBase) return [];
  const next = plan(g);
  const blocked = new Set(
    g.pages
      .filter((p) =>
        allFids(p).some((id) => !g.facts.some((f) => usable(f) && f.id === id)),
      )
      .map((p) => p.id),
  );
  return unique([...next, ...g.grBase, ...g.pages].map((p) => p.id)).filter(
    (id) => blocked.has(id) || !same(byId(next, id), byId(g.grBase, id)),
  );
}

export function acceptChanges(g) {
  for (const r of g.reviews || [])
    if (r.state === "pending") r.state = "accepted";
}

function checkpoint(g) {
  g.grUndo = {
    pages: copy(g.pages),
    reviews: copy(g.reviews),
    t: g.t,
    grBase: copy(g.grBase),
    materialSnapshot: copy(g.materialSnapshot),
  };
}

// A customer explicitly requests the refresh. Unchanged local text survives
// partial refreshes. Review decisions always refer to the last visible page.
function refreshPages(g, ids, full) {
  const next = plan(g);
  checkpoint(g);
  for (const id of ids) {
    const old = byId(g.pages, id),
      prior = byId(g.grBase, id),
      page = byId(next, id);
    const index = old ? g.pages.indexOf(old) : g.pages.length;
    if (page && old && !full) {
      for (const [i, b] of page.blocks.entries()) {
        const local = byId(old.blocks, b.id);
        if (
          local &&
          local.fids.every((id) =>
            g.facts.some((f) => f.id === id && usable(f)),
          ) &&
          same(byId(prior?.blocks || [], b.id), b)
        )
          page.blocks[i] = copy(local);
      }
    }
    if (same(old, page)) continue;
    g.reviews = g.reviews.filter((r) => r.pageId !== id);
    g.reviews.push(change(id, old, page, "", index));
    if (old) g.pages.splice(index, 1);
    if (page) g.pages.splice(index, 0, page);
  }
  const pristine = plan(g);
  g.grBase = g.grBase
    .filter((p) => !ids.includes(p.id))
    .concat(pristine.filter((p) => ids.includes(p.id)));
  const updated = new Set(
    g.pages.filter((p) => ids.includes(p.id)).flatMap(allFids),
  );
  snapshotFacts(g, updated);
}

const heroAssets = [
  "037fec6d2906c3.jpeg",
  "f31adf5ec0c001.png",
  "6217f9490d46ba.png",
  "e7842743e68f96.png",
  "images/hero.jpg",
  "images/clearpath-hero.webp",
  "images/daosui-school.webp",
  "images/youjia-home.webp",
  "original/shangtu-rental.webp",
  "images/hero.webp",
  "images/pinming-tea.webp",
  "images/yunjing-hotel.webp",
];
const cardImages = [
  "4148617133f79b.jpeg",
  "5fef67260080bf.jpeg",
  "4183de0659641c.jpeg",
  "8ba045085fd0bc.jpeg",
  "62c7118d55e433.jpeg",
  "710ec4911d0ad2.jpeg",
];
const picture = (t, file) => asset + "templates/" + t + "/assets/" + file;

function websiteStyle(t) {
  const serif = [3, 4, 7, 9, 10, 11].includes(t);
  const center = [2, 4, 7, 9, 10, 11].includes(t);
  const split = [1, 3, 5, 6, 8].includes(t);
  return `
*{box-sizing:border-box}
:root{--accent:${templates[t]?.[4] || "#1258d1"};--ink:${serif ? "#392f23" : "#10233e"};--gutter:max(5%, (100vw - 1200px) / 2);--radius:${serif ? "0" : "8px"}}
body{margin:0;color:var(--ink);font:16px/1.75 "PingFang SC","Microsoft YaHei",sans-serif;overflow-wrap:anywhere;background:${serif ? "#fffcf7" : "#fff"}}
a{color:inherit;text-decoration:none}a:hover{color:var(--accent)}
h1,h2,h3,p{margin:0}h1,h2,h3,.logo{line-height:1.34;font-family:${serif ? '"Songti SC",serif' : "inherit"};font-weight:${serif ? 550 : 680}}
header,nav,.links,footer,.logo{display:flex;align-items:center;gap:clamp(15px,2.2vw,32px)}
header,footer{justify-content:space-between;padding:19px var(--gutter)}
.logo{gap:10px;font-size:clamp(17px,2vw,22px);max-width:40%}
.logo i{width:27px;height:26px;background:var(--accent);clip-path:polygon(23% 0,54% 0,31% 100%,0 100%,23% 0,68% 0,100% 0,77% 100%,45% 100%,68% 0);flex:none}
nav{font-size:14px;flex-wrap:wrap}nav a[aria-current]{color:var(--accent);font-weight:650}
.lead{display:grid;align-items:center;isolation:isolate;position:relative;min-height:clamp(340px,36vw,540px);padding:54px var(--gutter);
background:var(--ink);color:white}
.lead img,.lead:before{position:absolute;width:100%;height:100%;object-fit:cover;inset:0;z-index:-2}
.lead:before{content:"";z-index:-1;background:${center ? "linear-gradient(#0002,#07172eaa)" : "linear-gradient(90deg,#061933ed,#0a203e9f 48%,#0a203e15)"}}
.lead .intro{max-width:640px;width:${center ? "100%" : "64%"};${center ? "text-align:center;margin:auto" : ""}}
.lead h1{font-size:clamp(30px,4vw,60px);letter-spacing:.01em}
.lead p{color:#ffffffea;line-height:1.9;margin-top:16px;font-size:clamp(14px,1.4vw,17px)}
.links{flex-wrap:wrap;margin-top:28px;gap:12px;${center ? "justify-content:center" : ""}}
.links a{font-size:14px;padding:10px 22px;background:var(--accent);color:white;border-radius:var(--radius)}
.links a+a{background:#ffffff11;border:1px solid #fff9}.links a:hover{filter:brightness(1.2)}
${
  split
    ? `
.lead{grid-template-columns:1fr 1fr;gap:5%;background:color-mix(in srgb,var(--accent) 8%,white);color:var(--ink)}
.lead img{position:static;aspect-ratio:4/3;border-radius:var(--radius);order:2;max-height:460px}
.lead .intro{width:auto}.lead p{color:var(--ink)}.lead h1{font-size:clamp(25px,3.6vw,50px)}
.lead:before{content:none}.links a+a{color:var(--accent);border-color:var(--accent)}`
    : ""
}
section:not(.lead),.banner{padding:40px var(--gutter) 46px}
section:not(.lead)+section{border-top:1px solid #e4e9ef}
h2{font-size:clamp(22px,2.6vw,36px);margin-bottom:22px;${center ? "text-align:center;" : ""}}
.banner{background:color-mix(in srgb,var(--accent) 7%,white);padding-block:36px}.banner small{color:var(--accent)}
.banner h1{font-size:clamp(27px,3.3vw,48px);margin-top:6px}
.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(238px,100%),1fr));gap:20px}
article{display:flex;flex-direction:column;border:1px solid #dfe7ef;border-radius:var(--radius);overflow:hidden;max-width:550px}
article img{width:100%;aspect-ratio:2/1;object-fit:cover}article h3{font-size:19px;margin:20px 22px 10px}
article p{margin:0 22px 20px;font-size:15px}article a{display:block;margin:auto 22px 22px;color:var(--accent);font-size:14px}
p{white-space:pre-line;color:#445368}table{width:100%;border-collapse:collapse;text-align:left;font-size:15px}
th,td{padding:14px;vertical-align:top;border-bottom:1px solid #e3eaf2;white-space:pre-line}
th{width:27%;background:#f6f8fb;font-weight:550}caption{text-align:left}
footer{background:var(--ink);color:white;font-size:13px;flex-wrap:wrap}
@media(max-width:820px){header{display:grid;gap:12px;padding-block:14px}.logo{max-width:none}nav{gap:12px;font-size:13px}.lead .intro{width:auto}.lead{padding-block:38px}.cards{gap:12px}}
@media(max-width:600px){.lead{grid-template-columns:minmax(0,1fr);padding-block:34px}.lead img{max-height:100%}section:not(.lead){padding-block:28px}th,td{padding:10px}.links a{padding:9px 14px}}
`;
}

export function siteHTML(pages, pageId, t, profile) {
  const p = byId(pages, pageId) || pages[0];
  if (!p) return "";
  const brand = profile.short || profile.company;
  const link = (id, label) =>
    byId(pages, id)
      ? `<a href="${esc(id)}.html"${id === p.id ? ' aria-current="page"' : ""}>${esc(label)}</a>`
      : "";
  const nav = pages
    .filter((row) => !row.id.startsWith("product-"))
    .map((row) => link(row.id, row.title))
    .join("");
  function renderSection(b) {
    const fieldRows = b.fields || [];
    let inner = "";
    if (b.format === "hero") {
      const image =
        t === 0 &&
        !/工业|机械|电机|制造|能源/.test(profile.industry + profile.company)
          ? asset + "hero-home.jpg"
          : picture(t, heroAssets[t]);
      const target = byId(pages, "products") || pages[1];
      return `<section id="${esc(b.id)}" class="lead"><img src="${esc(image)}" alt="${esc(brand)}"><div class="intro"><h1>${esc(b.title)}</h1><p>${esc(b.text)}</p><div class="links">${target ? link(target.id, "了解" + target.title + "　→") : ""}${target?.id !== "support" ? link("support", "联系我们") : ""}</div></div></section>`;
    }
    if (b.format === "cards" && fieldRows.length) {
      inner =
        '<div class="cards">' +
        fieldRows
          .map((f, i) => {
            const image =
              t === 0 && /工业|制造|机械/.test(profile.industry)
                ? `<img src="${picture(0, cardImages[(i + (b.id === "projects" ? 3 : 0)) % 6])}" loading="lazy" alt="${esc(f.product || f.label)}">`
                : "";
            return `<article>${image}<h3>${esc(b.id === "projects" ? f.label : f.product || f.label)}</h3><p>${esc(f.value)}</p>${link(b.links?.[i], "查看详情　→")}</article>`;
          })
          .join("") +
        "</div>";
    } else if (fieldRows.length > 1 || b.cat === 1 || b.cat === 6) {
      inner =
        "<table><tbody>" +
        fieldRows
          .map(
            (f) =>
              `<tr><th scope="row">${esc([f.product, f.label].filter(Boolean).join(" · "))}</th><td>${esc(f.value)}</td></tr>`,
          )
          .join("") +
        "</tbody></table>";
    } else inner = `<p>${esc(b.text)}</p>`;
    return `<section id="${esc(b.id)}"><h2>${esc(b.title)}</h2>${inner}</section>`;
  }
  const base =
    p.id === "index"
      ? ""
      : `<div class="banner"><small>${link("index", "首页")}　/　${esc(p.channel)}</small><h1>${esc(p.title)}</h1></div>`;
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(p.title)} · ${esc(brand)}</title><meta name="description" content="${esc(
    p.blocks
      .map((b) => b.text)
      .join(" ")
      .slice(0, 155),
  )}"><style>${websiteStyle(t)}</style></head><body><header><a class="logo" href="index.html"><i></i>${esc(brand)}</a><nav>${nav}</nav></header><main>${base}${p.blocks.map(renderSection).join("")}</main><footer><span>${esc(profile.company)}</span>${link("index", "返回首页 ↑")}</footer></body></html>`;
}

const tool = (action, icon, label, cls = "") =>
  btn(action, (icon ? ic(icon) : "") + label, cls);
const primary = (action, title) => btn(action, title, "primary");
const tags = ["待确认", "已采纳", "已拒绝"];
const stateNames = ["pending", "accepted", "rejected"];
const tabNames = ["官网预览", "网站架构", "本页设计说明"];
const reason = (b) =>
  b.reason || reasons[b.cat] || "补充与访客需求有关的内容。";
const shortList = (items, empty, render) => {
  const list = items.map(render);
  return !list.length
    ? `<p>${empty}</p>`
    : list.slice(0, 3).join("") +
        (list.length > 3
          ? `<details><summary>查看更多（${list.length - 3}）</summary>${list.slice(3).join("")}</details>`
          : "");
};
function design(g, p) {
  const selected = byId(p.blocks, v.grBlock) || p.blocks[0];
  const qs = g.questions.filter((q) => selected.qids.includes(q.id));
  const fs = g.facts.filter((f) => selected.fids.includes(f.id));
  const gaps = g.facts.filter(
    (f) => !usable(f) && qs.some((q) => related(q, f)),
  );
  const format =
    selected.format === "hero"
      ? "首屏摘要"
      : selected.format === "cards"
        ? "分类卡片"
        : selected.fields?.length > 1 || [1, 6].includes(selected.cat)
          ? "规格表"
          : "正文段落";
  return `<aside class="gr-side gr-design">
    <h3>${esc(p.title)}</h3>
    <div class="gr-chips">${p.blocks.map((b, i) => btn("grBlock:" + b.id, i + 1 + " " + esc(b.title), b === selected ? "gr-current" : "")).join("")}</div>
    <div class="gr-spot"><div class="gr-row"><b>${esc(selected.title)}</b>${tool("grEdit:" + selected.id, "edit", "编辑", "mini")}</div>
      <p>${esc(reason(selected))}</p>
      <small>${format}　·　${selected.fields?.length ? unique(selected.fields.map((x) => esc(x.label))).join("、") : "标题、正文"}</small>
    </div>
    <h4>关联提问词 <small>${qs.length}</small></h4>
    ${shortList(qs, "此板块暂未关联提问词。", (q) => btn("gQuestion:" + q.id, esc(q.text) + ic("chevron-right"), "gr-reference"))}
    <h4>语料与出处 <small>${fs.length}</small></h4>
    ${shortList(fs, "当前使用站点信息或手动输入的内容。", (f) => btn("gLocateFact:" + f.id, `<span>${esc(f.title)}<small>${esc(f.source)}${!usable(f) ? " · 暂不可公开" : ""}</small></span>` + ic("chevron-right"), "gr-reference"))}
    ${gaps.length ? `<h4>可补充的依据 <small>${gaps.length}</small></h4>${shortList(gaps, "", (f) => btn("gLocateFact:" + f.id, esc([f.product, f.title].filter(Boolean).join(" · ")) + ic("chevron-right"), "gr-reference"))}` : ""}
  </aside>`;
}
function tree(g, p) {
  const groups = unique(g.pages.map((x) => x.channel));
  return `<aside class="gr-side gr-tree"><div class="gr-row"><h3>全站页面</h3><small>${g.pages.length} 页</small></div>
  ${groups
    .map((channel) => {
      const pages = g.pages.filter((x) => x.channel === channel);
      return `<div>${pages
        .map((x) => {
          const active = x === p;
          return btn(
            "grPage:" + x.id,
            ic(x.id === "index" ? "home" : "file") +
              `<span>${esc(x.title)}</span>` +
              (active ? ic("chevron-right") : ""),
            (active ? "gr-current " : "") +
              (x.title !== channel ? "gr-indent" : ""),
          );
        })
        .join("")}</div>`;
    })
    .join("")}
  <div class="gr-spot">
    <b>${esc(p.title)}</b><p>${p.blocks.length} 个板块 · ${allFids(p).length} 条语料 · ${allQids(p).length} 个关联问题</p>
    ${btn("grView:2", "查看本页设计 " + ic("arrow"), "link")}
  </div></aside>`;
}
function originalFrame(g, p) {
  const c = g.original;
  if (!c?.data)
    return '<div class="gr-empty">尚未读取原官网页面，无法还原原页。</div>';
  if (c.external)
    return `<div class="gr-frame"><div class="gr-label">原官网文字摘录 · 仅比较已读取内容</div><div style="padding:20px;white-space:pre-line;overflow:auto;overflow-wrap:anywhere">${esc(c.external)}</div></div>`;
  const older = c.geoFiles?.[p.id + ".html"];
  const hint = older
    ? "原版页面"
    : p.id === "index"
      ? "原官网首页"
      : "原站参考 · 可浏览相关内容";
  const body =
    c.native && !older
      ? `src="${templatePath(c.t)}"`
      : `srcdoc="${esc(older || originalPage(copy(c)))}"`;
  return `<div class="gr-frame"><div class="gr-label">${ic("history")}${hint}</div>
  <iframe class="gr-original" title="优化前官网" ${body}></iframe></div>`;
}
function comparison(g, p) {
  const changes = g.reviews.filter((r) => r.pageId === p.id),
    proposed = changes[changes.length - 1];
  const first = p.blocks[0];
  const old = proposed?.before?.text || proposed?.before?.blocks?.[0].text;
  const before = old || (p.id === "index" ? g.original?.subtitle : "");
  return `<div class="gr-comparison">
    <div class="gr-row"><h3>改动说明 · ${esc(p.title)}</h3>${btn("grReview", "逐项处理" + ic("chevron-right"), "link")}</div>
    <div class="gr-diff"><div><small>优化前</small><p>${esc(before || "未匹配到对应原页，左侧展示原官网供参考。")}</p></div>
    <div><small>当前方案</small><p>${esc([first.title, first.text].filter(Boolean).join(" · "))}</p></div>
    <div><small>设计依据</small><p>${esc(reason(first))}</p></div></div></div>`;
}

export function rebuildView() {
  const g = geo(),
    p = current();
  if (!p) return "<p>请先确认目标问题和可公开的语料。</p>";
  v.grPage = p.id;
  v.grBlock = byId(p.blocks, v.grBlock)?.id || p.blocks[0].id;
  const tab = v.grView || 0,
    compare = !g.isNew && v.grCompare;
  const pending = g.reviews.filter((r) => r.state === "pending");
  const changes = pendingUpdates(g);
  const blocks = g.pages.flatMap((x) => x.blocks);
  const nQuestions = unique(blocks.flatMap((b) => b.qids)).filter((id) =>
    byId(g.questions, id),
  ).length;
  const fields = blocks.reduce((sum, b) => sum + (b.fields?.length || 1), 0);
  return `<div class="gr-root ${v.grFull ? "gr-full" : ""}">
    <div class="gr-heading gr-row">
      <div class="gr-row gr-tabs">${tabNames.map((name, i) => tool("grView:" + i, ["eye", "layout", "doc-list"][i], name, i === tab ? "gr-current" : "")).join("")}</div>
      <div class="gr-row">
        ${tool("grUpdate", "refresh", changes.length ? "可更新 " + changes.length + " 页" : "更新方案")}
        ${g.isNew ? "" : tool("grCompare", "history", compare ? "退出对比" : "对比原站", compare ? "active" : "")}
        ${tool("grReview", "list", "改动清单" + (pending.length ? " · " + pending.length : ""))}
        ${pending.length ? primary("grAcceptAll", "全部采纳") : ""}
      </div>
    </div>
    <details class="gr-summary" ${v.grSummary ? "open" : ""}>
      <summary>${ic("chart-bars")} 优化成果总览 <span>${g.pages.length} 个页面　·　${blocks.length} 个板块　·　${nQuestions} 个关联问题</span>${ic("chevron-down")}</summary>
      <div class="gr-row"><div><b>${fields} 个字段　·　${g.facts.filter((f) => !usable(f)).length} 条语料待补充、核实或授权</b>
      <p>按当前方案统计，关联数包含待确认的改动。仅展示有依据的内容，未覆盖的问题可在目标关键词中查看。</p></div>
      ${btn("grView:1", "查看页面明细", "link")}</div>
    </details>
    <div class="gr-row gr-toolbar">
      <div class="gr-row">
        <select name="grPage" aria-label="选择预览页面">${g.pages.map((x) => `<option value="${esc(x.id)}" ${p === x ? "selected" : ""}>${esc(x.title)}</option>`).join("")}</select>
        ${tool("grTemplates", "layout", "切换模板", "quiet")}
        ${tool("grEditList", "edit", "编辑板块", "quiet")}
      </div>
      <div class="gr-row">
        ${g.grUndo ? btn("grUndo", ic("back") + "撤回", "quiet") : ""}
        ${tool("grDevice", v.grMobile ? "site-window" : "phone", v.grMobile ? "电脑端" : "移动端", "quiet")}
        ${tool("grFull", v.grFull ? "close" : "external-link", v.grFull ? "退出全屏" : "全屏", "quiet")}
      </div>
    </div>
    <div class="gr-layout ${tab === 1 ? "gr-nav-open" : tab === 2 ? "gr-info-open" : ""}">${tab === 1 ? tree(g, p) : ""}
      <div class="gr-work">
        <div class="gr-browsers ${compare ? "gr-split" : ""} ${v.grMobile ? "gr-mobile" : ""}">
          ${compare ? originalFrame(g, p) : ""}
          <div class="gr-frame">
            ${compare ? `<div class="gr-label gr-proposed">${ic("spark")} 优化后 · ${esc(p.title)}</div>` : ""}
            <iframe class="gr-preview" title="重构后的官网" srcdoc="${esc(siteHTML(g.pages, p.id, g.t, g.profile).replace("<head>", '<head><meta http-equiv="Content-Security-Policy" content="script-src &#39;none&#39;">'))}"></iframe>
          </div>
        </div>
        ${compare ? comparison(g, p) : ""}
      </div>${tab === 2 ? design(g, p) : ""}
    </div>
    <div class="gr-row gr-bottom"><small>当前模板　${esc(templates[g.t][2])}</small><small>修改仅保存在方案内，应用后可在官网后台发布。</small></div>
  </div>`;
}

function draw() {
  if (v.grFull && v.step !== 3) v.grFull = false;
  ui.render();
}
function rememberScroll() {
  v.grScroll = $(".gr-preview")?.contentWindow?.scrollY || 0;
  v.grSummary = $(".gr-summary")?.open;
}
A.gLocatePage = (pageId, blockId) => {
  v.grPage = pageId;
  v.grBlock = blockId;
  v.grFocus = blockId;
  v.grScroll = 0;
  v.grView = blockId ? 2 : 0;
  v.grCompare = v.grFull = false;
  go(3);
};
A.grPage = (id) => {
  v.grPage = id;
  v.grScroll = 0;
  v.grBlock = v.grFocus = undefined;
  draw();
};
changes.grPage = (el) => A.grPage(el.value);
A.grView = (tab) => {
  rememberScroll();
  v.grView = Number(tab);
  draw();
};
A.grBlock = (id) => {
  v.grBlock = v.grFocus = id;
  draw();
};
A.grDevice = () => {
  rememberScroll();
  v.grMobile = !v.grMobile;
  draw();
};
A.grFull = () => {
  rememberScroll();
  v.grFull = !v.grFull;
  draw();
};
A.grCompare = () => {
  rememberScroll();
  v.grCompare = !v.grCompare;
  draw();
};
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && v.grFull && $(".gr-full") && !$("#modal").open)
    A.grFull();
});
document.addEventListener(
  "load",
  (e) => {
    const frame = e.target;
    if (
      !frame.matches?.("iframe.gr-preview,iframe.gr-original") ||
      !frame.isConnected
    )
      return;
    const d = frame.contentDocument,
      w = frame.contentWindow;
    if (!d?.body || !w) return;
    const g = geo();
    if (!g) return;
    const p = current();
    if (!p) return;
    d.addEventListener("keydown", (event) => {
      if (v.grFull && event.key === "Escape") A.grFull();
    });
    if (frame.matches(".gr-original")) {
      const old = g.original;
      if (old.native && !old.geoFiles) decorate(w, contentModel(copy(old)));
      if (!old.native) {
        const mapped = { support: "contact", index: "home" };
        const key = p.id.startsWith("product-")
          ? "products-" +
            Math.max(
              0,
              g.profile.products.findIndex((x) => x.name === p.title),
            )
          : mapped[p.id] || p.id;
        if (d.getElementById(key)) w.openSection?.(key);
      }
      d.addEventListener("submit", (event) => event.preventDefault(), true);
      return;
    }
    d.addEventListener("click", (event) => {
      const a = event.target.closest("a");
      if (a) {
        event.preventDefault();
        const id = a.getAttribute("href").split(".")[0];
        if (byId(g.pages, id)) A.grPage(id);
      } else if (v.grView === 2) {
        const section = event.target.closest("section[id]");
        if (section) A.grBlock(section.id);
      }
    });
    if (v.grView === 2) {
      const style = d.createElement("style");
      style.textContent =
        "section[id]{cursor:pointer}section[id]:hover,.focus{outline:3px solid #2864e9;outline-offset:-3px}";
      d.head.append(style);
      d.getElementById(v.grBlock)?.classList.add("focus");
    }
    if (v.grFocus) {
      const section = d.getElementById(v.grFocus);
      if (section) w.scrollTo(0, Math.max(0, section.offsetTop - 10));
      v.grFocus = undefined;
    } else w.scrollTo(0, v.grScroll || 0);
  },
  true,
);

// A review item represents one independent edit to a section or whole page.
const summaryOf = (x) =>
  x
    ? (x.blocks || [x])
        .map((b) => [b.title, b.text].filter(Boolean).join(" · "))
        .join("\n")
    : "无";
const reviewReason = (r) => {
  const block = r.after?.blocks?.[0] || r.after;
  return block ? reason(block) : "已无可公开的相关信息，建议移出当前方案。";
};
A.grReview = () => {
  const g = geo(),
    pending = g.reviews.filter((r) => r.state === "pending").length;
  const y = $(".gr-list")?.scrollTop || 0;
  const reviews = g.reviews
    .map((r) => {
      const mode = r.before ? (r.after ? "修改" : "移除") : "新增";
      return `<div class="gr-review">
      <div class="gr-row"><b>${mode}${r.blockId ? "板块" : "页面"} · ${esc(r.title)}</b>
        <div class="gr-row"><small>${tags[stateNames.indexOf(r.state)]}</small>
        ${
          r.state === "pending"
            ? btn("grDecide:" + r.id + ":rejected", "拒绝", "mini") +
              btn("grDecide:" + r.id + ":accepted", "采纳", "mini primary")
            : btn("grDecide:" + r.id + ":pending", "重新选择", "mini")
        }</div></div>
      <p>${esc(reviewReason(r))}</p>
      <details><summary>查看改动内容</summary><small>原内容</small><p>${esc(summaryOf(r.before))}</p><small>建议方案</small><p>${esc(summaryOf(r.after))}</p></details>
    </div>`;
    })
    .join("");
  modal(
    "优化改动清单",
    `<p>当前方案包含 ${pending} 项待确认的改动。拒绝后将恢复原内容或移除新增项。</p>
    <div class="gr-list">${reviews || "暂无待处理的改动。"}</div><footer>${btn("close", "返回方案")}${pending ? primary("grAcceptAll", "全部采纳") : ""}</footer>`,
    "gr-dialog",
  );
  $(".gr-list").scrollTop = y;
};
A.grDecide = (id, status) => {
  const g = geo(),
    r = byId(g.reviews, id);
  if (!r) return;
  checkpoint(g);
  r.state = status;
  const content = copy(status === "rejected" ? r.before : r.after);
  const items = r.blockId ? byId(g.pages, r.pageId)?.blocks : g.pages;
  if (items) {
    const index = items.findIndex((x) => x.id === (r.blockId || r.pageId));
    if (index !== -1) items.splice(index, 1);
    if (content) items.splice(Math.min(items.length, r.index), 0, content);
  }
  commit(
    (status === "rejected"
      ? "拒绝"
      : status === "accepted"
        ? "采纳"
        : "重新查看") +
      "改动 · " +
      r.title,
  );
  A.grReview();
};
A.grAcceptAll = () => {
  const g = geo(),
    count = g.reviews.filter((r) => r.state === "pending").length;
  if (!count) return toast("暂无待确认改动");
  close();
  checkpoint(g);
  acceptChanges(g);
  commit("采纳 " + count + " 项官网改动");
  toast("已采纳，尚未发布");
};
A.grTemplates = () => {
  const g = geo();
  modal(
    "选择官网模板",
    `<p>保留重构后的内容，套用模板的配色、主图和版式。请在发布前核对示例配图。</p>
    <div class="gr-templates">${templates
      .map(([src, , name], i) =>
        btn(
          "grChoose:" + i,
          `<img src="${asset + src}" alt=""><span>${esc(name)} ${g.t === i ? ic("check-circle") : ""}</span>`,
          i === g.t ? "gr-current" : "",
        ),
      )
      .join("")}</div>`,
    "gr-dialog gr-wide",
  );
};
A.grChoose = (id) => {
  const g = geo();
  close();
  if (g.t === Number(id)) return;
  checkpoint(g);
  g.t = Number(id);
  commit("切换视觉模板 · " + templates[g.t][2]);
};
A.grUndo = () => {
  const g = geo();
  if (!g.grUndo) return;
  Object.assign(g, g.grUndo);
  delete g.grUndo;
  commit("撤回上次重构修改");
};
A.grUpdate = () => {
  const g = geo(),
    changes = pendingUpdates(g),
    future = plan(g);
  const options = unique([
    ...changes,
    ...g.pages.map((p) => p.id),
    ...future.map((p) => p.id),
  ]);
  modal(
    "更新官网方案",
    `<p>${changes.length ? "有 " + changes.length + " 个页面的语料或关联问题发生变化。" : "暂无需要同步的资料变化。可按当前内容重新生成。"}请选择需要更新的页面，生成后可逐项查看差异。</p>
    <form id="grUpdate">
      <div class="gr-list">${options
        .map((id) => {
          const page =
            byId(future, id) || byId(g.pages, id) || byId(g.grBase, id);
          return `<label class="gr-update"><input type="checkbox" name="pageIds" value="${esc(id)}" ${changes.length ? (changes.includes(id) ? "checked" : "") : current().id === id ? "checked" : ""}>
          <span>${esc(page.title)}</span><small>${!byId(future, id) ? "移除" : !byId(g.pages, id) ? "新增" : changes.includes(id) ? "资料有变化" : ""}</small></label>`;
        })
        .join("")}</div>
      <label class="gr-update"><input type="checkbox" name="grOverwrite">重新生成所选页，覆盖手动调整的板块</label>
      <p>默认仅更新受影响的板块。勾选全部页面并重新生成可替换全站方案。上线版本不会改变。</p>
      ${footer("生成更新预览", btn("grCheckAll", "全选"))}
    </form>`,
    "gr-dialog",
  );
};
A.grCheckAll = () =>
  $("#grUpdate")
    .querySelectorAll("[name=pageIds]")
    .forEach((n) => (n.checked = true));
forms.grUpdate = (_, form) => {
  const g = geo(),
    data = new FormData(form),
    ids = data.getAll("pageIds");
  if (!ids.length) return toast("请选择至少一个页面");
  close();
  refreshPages(g, ids, data.has("grOverwrite"));
  v.grPage = ids.find((id) => byId(g.pages, id)) || g.pages[0].id;
  v.grBlock = undefined;
  v.grScroll = 0;
  if (v.step !== 3) go(3);
  commit("刷新 " + ids.length + " 个页面的重构方案");
  toast("已生成预览，尚未发布");
};
A.grEditList = () => {
  const p = current();
  modal(
    "编辑页面板块",
    `<p>${esc(p.title)}</p>${p.blocks.map((b) => btn("grEdit:" + b.id, esc(b.title) + ic("edit"), "gr-pick block")).join("")}`,
    "gr-dialog",
  );
};
A.grEdit = (id = v.grBlock, titleOverride = "") => {
  const p = current(),
    b = byId(p.blocks, id) || p.blocks[0];
  v.grBlock = b.id;
  const rows =
    b.format !== "hero" && b.fields.length
      ? b.fields
      : [{ label: "正文", value: b.text }];
  modal(
    "编辑板块",
    `<p>${esc(p.title)}　/　${esc(b.title)}</p><form id="grEdit">
    ${field("grTitle", "板块标题", titleOverride || b.title, "text", "required maxlength=100")}
    ${rows.map((f, i) => field("grValue" + i, esc([f.product, f.label].filter(Boolean).join(" · ")), f.value, "area", "required")).join("")}
    <p>仅修改当前页面。请确认内容可以公开，修改不会回写原始语料。</p>
    ${footer("预览修改")}
  </form>`,
    "gr-dialog",
  );
};
forms.grEdit = (data) => {
  const g = geo(),
    p = current(),
    b = byId(p.blocks, v.grBlock);
  if (!b) return;
  if (Object.values(data).some((x) => !x.trim()))
    return toast("请输入完整内容");
  const after = copy(b);
  after.title = data.grTitle.trim();
  if (after.format === "hero" || !after.fields.length)
    after.text = data.grValue0.trim();
  else {
    after.fields.forEach((f, i) => (f.value = data["grValue" + i].trim()));
    after.text = after.fields.map((f) => f.value).join("\n");
  }
  if (after.text === b.text && after.title === b.title) return close();
  after.manual = true;
  close();
  checkpoint(g);
  const pageReview = g.reviews.find((r) => r.pageId === p.id && !r.blockId);
  if (pageReview) {
    if (pageReview.state !== "pending") pageReview.before = copy(p);
    pageReview.after = copy(p);
  }
  const prev = g.reviews.find((r) => r.pageId === p.id && r.blockId === b.id);
  const index = p.blocks.indexOf(b);
  if (pageReview) {
    pageReview.after.blocks[index] = copy(after);
    pageReview.state = "pending";
  } else if (prev) {
    if (prev.state !== "pending") prev.before = copy(b);
    prev.after = copy(after);
    prev.state = "pending";
    prev.title = after.title;
  } else g.reviews.push(change(p.id, b, after, b.id, index));
  p.blocks[index] = after;
  v.grFocus = b.id;
  commit("编辑板块 · " + after.title);
  toast("预览已更新，可在改动清单中确认");
};
