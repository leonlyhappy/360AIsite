import { geo, v, go, record } from "./geo-state.js";
import { siteHTML, acceptChanges } from "./geo-rebuild.js";
import { zipSite, hasRestrictedEvidence } from "./geo-delivery.js";
import {
  ui,
  site,
  save,
  esc,
  ic,
  btn,
  actions as A,
  forms,
  toast,
  modal,
  close,
  snapshot,
  footer,
  field,
  download,
  date,
} from "./core.js";

const host = () => geo().host || site().domain || "example.com";
const stamp = (g) =>
  JSON.stringify([
    g.pages,
    g.t,
    host(),
    g.profile.company,
    g.profile.industry,
    g.profile.short,
  ]);
let cache;
export function invalidate() {
  cache = null;
}
export function audit() {
  const g = geo(),
    key = stamp(g);
  if (cache?.key === key) return cache;
  const { company, short, industry } = g.profile,
    origin = "https://" + host() + "/";
  const files = {},
    checks = [],
    urls = [],
    index = [];
  for (const p of g.pages) {
    const path = p.id + ".html",
      url = origin + path;
    let html = siteHTML(g.pages, p.id, g.t, { company, short, industry });
    const description =
      p.blocks
        .find((b) => b.text?.trim())
        ?.text?.trim()
        .slice(0, 130) || p.title;
    const schema = {
      "@context": "https://schema.org",
      "@type": "WebPage",
      name: p.title,
      url,
      description,
      inLanguage: "zh-CN",
      publisher: { "@type": "Organization", name: company, url: origin },
    };
    if (p.id === "about") schema["@type"] = "AboutPage";
    if (p.id === "products") schema["@type"] = "CollectionPage";
    if (p.id.startsWith("product-")) {
      const service = /服务|酒店|教育|培训|咨询|租赁|师承/.test(
        industry + p.title,
      );
      schema.mainEntity = {
        "@type": service ? "Service" : "Product",
        name: p.title,
        description,
      };
      if (service) schema.mainEntity.provider = schema.publisher;
      else
        schema.mainEntity.brand = { "@type": "Brand", name: short || company };
    }
    const meta =
      '<!--geo-meta--><link rel="canonical" href="' +
      esc(url) +
      '"><meta name="description" content="' +
      esc(description) +
      '"><script type="application/ld+json">' +
      JSON.stringify(schema).replaceAll("<", "\\u003c") +
      "</script><!--/geo-meta-->";
    files[path] = html
      .replace(
        /<link [^>]*rel="canonical"[^>]*>|<meta [^>]*name="description"[^>]*>/gi,
        "",
      )
      .replace("</head>", () => meta + "</head>");
    const doc = new DOMParser().parseFromString(files[path], "text/html");
    let valid = false;
    try {
      valid =
        JSON.parse(
          doc.querySelector('script[type="application/ld+json"]')?.textContent,
        )?.url === url;
    } catch {}
    const links = [...doc.querySelectorAll("a[href]")]
      .map((a) => a.getAttribute("href").split("#")[0])
      .filter((a) => /\.html$/.test(a));
    const result = [
      !!doc.querySelector("h1") && !!doc.body.textContent.trim(),
      !!doc.title &&
        !!doc.querySelector('meta[name="description"]') &&
        !!doc.querySelector("link[rel=canonical]"),
      valid,
      links.every((l) => g.pages.some((x) => l === x.id + ".html")),
      [...doc.images].every((img) => img.hasAttribute("alt")),
    ];
    checks.push({
      id: p.id,
      title: p.title,
      path,
      result,
      ok: result.every(Boolean),
    });
    urls.push("  <url><loc>" + esc(url) + "</loc></url>");
    index.push("- [" + p.title + "](" + url + ")");
  }
  files["sitemap.xml"] =
    '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    urls.join("\n") +
    "\n</urlset>";
  files["robots.txt"] =
    "User-agent: *\nAllow: /\nSitemap: " + origin + "sitemap.xml\n";
  files["llms.txt"] = "# " + company + "\n\n## 官网导航\n\n" + index.join("\n");
  return (cache = { files, checks, key });
}
export const checkLabels = [
  "HTML 正文",
  "标题与描述",
  "结构化数据",
  "内部链接",
  "图片说明",
];
export function techView() {
  const { files, checks } = audit(),
    s = site();
  const path = Object.hasOwn(files, v.techPath) ? v.techPath : "robots.txt";
  const sync = s.online?.geoSynced;
  return `<div class="gz-box gz-pad">
    <div class="gz-line"><div><h2>网站技术检查</h2><p>对当前方案的静态 HTML 逐页检查，适用于所有 AI 平台。未测试线上抓取情况。</p></div>
    ${btn("gtRun", ic("refresh") + "重新检查")}${btn("gtDeliver:zip", ic("download") + "下载官网代码", "primary")}</div>
    <div class="gz-checks">${checkLabels
      .map((label, i) => {
        const n = checks.filter((c) => c.result[i]).length;
        return `<section><small>${label}</small><b>${n} <small>/ ${checks.length} 页</small></b><i style="--n:${(100 * n) / checks.length}%"></i></section>`;
      })
      .join("")}</div>
    <div class="gz-line"><h3>逐页检查</h3><small>${sync ? "上次发布同步于 " + new Date(sync).toLocaleString() : "通过平台发布时自动同步技术文件"}</small></div>
    <div class="gz-scroll">${checks.map((c) => `<div class="gz-line gz-checkrow"><b>${esc(c.title)}</b><small>${esc(c.path)}</small><span class="${c.ok ? "gz-green" : "gz-warn"}">${c.ok ? ic("check-circle") + " 检查通过" : "需检查 " + checkLabels.filter((_, i) => !c.result[i]).join("、")}</span>${btn("gtCode:" + c.path, "查看代码", "link")}</div>`).join("")}</div>
    </div>
    <div class="gz-box gz-pad">
    <div class="gz-line"><div><h3>技术文件</h3><p>${host() === "example.com" ? "正在使用示例域名，请在导出前设置正式域名。" : "生成地址　https://" + esc(host())}</p></div>${btn("gtDomain", "设置导出域名")}</div>
    ${[
      ["robots.txt", "爬虫访问规则"],
      ["sitemap.xml", "全部页面地址"],
      ["llms.txt", "AI 内容索引"],
    ]
      .map(
        ([name, desc]) =>
          `<div class="gz-line gz-checkrow"><b>${name}</b><small>${desc}</small>${btn("gtCode:" + name, "查看文件", "link")}${btn("gtDownload:" + name, ic("download") + "下载", "mini")}</div>`,
      )
      .join("")}
    <details class="gz-code" ${v.techPath ? "open" : ""}><summary>查看代码 · ${esc(path)}</summary><pre>${esc(files[path].replaceAll("><", ">\n<"))}</pre>
    ${s.online?.geoFiles?.[path] && s.online.geoFiles[path] !== files[path] ? "<details><summary>对照上次发布的代码</summary><pre>" + esc(s.online.geoFiles[path].replaceAll("><", ">\n<")) + "</pre></details>" : ""}</details></div>`;
}
A.gtCode = (path) => {
  v.techPath = path;
  go(4);
  document.querySelector(".gz-code")?.scrollIntoView({ block: "center" });
};
A.gtRun = () => {
  invalidate();
  ui.render();
  toast("已检查当前方案的所有页面");
};
A.gtDownload = (path) => download(path, audit().files[path]);
A.gtDomain = () =>
  modal(
    "设置导出域名",
    '<form id="gtDomain">' +
      field(
        "host",
        "域名",
        host() === "example.com" ? "" : host(),
        "text",
        'placeholder="www.example.com" required',
      ) +
      "<p>用于代码包内的页面地址和站点地图。平台发布时以实际配置为准。</p>" +
      footer() +
      "</form>",
  );
forms.gtDomain = ({ host }) => {
  const d = host
    .trim()
    .replace(/^https?:\/\//, "")
    .replace(/\/$/, "");
  if (!/^(?:[a-z\d](?:[a-z\d-]*[a-z\d])?\.)+[a-z]{2,}$/i.test(d))
    return toast("请填写正确的域名，不含路径");
  geo().host = d;
  save();
  close();
  ui.render();
};
function evidenceIds(g) {
  return [
    ...new Set(g.pages.flatMap((p) => p.blocks.flatMap((b) => b.fids || []))),
  ];
}
A.gtDeliver = (mode) => {
  const g = geo();
  if (hasRestrictedEvidence(g, evidenceIds(g)))
    return modal(
      "请核实公开范围",
      "<p>方案仍引用已删除、待核实或未授权公开的语料。请先更新相关页面。</p>" +
        btn("gUpdate", "查看更新", "primary"),
    );
  const count = g.reviews?.filter((r) => r.state === "pending").length || 0;
  const actions = {
    zip: "下载静态官网",
    apply: "应用到官网草稿",
    deploy: "应用并配置发布",
  };
  modal(
    actions[mode],
    `<p>当前方案包含 ${g.pages.length} 个页面。${count ? "继续将一并采纳 " + count + " 项待确认改动。" : ""}</p><p>${mode === "zip" ? "导出 HTML、图片、技术文件和部署说明。" + (host() === "example.com" ? "当前域名为 example.com。" : "") : "旧版将保存在版本管理中。应用草稿不会自动发布。"}</p><footer>${btn("close", "取消")}${count ? btn("gReview", "逐项查看") : ""}${btn("gtConfirm:" + mode, (count ? "采纳并" : "") + (mode === "zip" ? "下载" : "应用"), "primary")}</footer>`,
  );
};
A.gtConfirm = async (mode) => {
  const g = geo(),
    s = site(),
    files = structuredClone(audit().files);
  close();
  if (mode === "zip") {
    const before = stamp(g);
    try {
      await zipSite(files, g.profile.short || g.profile.company);
    } catch (e) {
      return toast(e.message);
    }
    if (site() !== s || before !== stamp(g)) return;
    g.downloaded = date();
    record(g, "导出静态官网代码包");
  } else {
    snapshot(s, "应用 GEO 方案前");
    s.content.geoFiles = files;
    s.content.geoFactIds = evidenceIds(g);
    delete s.content.geoSynced;
    s.content.t = g.t;
    if (s.geoNew) {
      const { company, short, desc, phone, address, industry } = g.profile;
      Object.assign(s.content.data, {
        company,
        short,
        desc,
        phone,
        address,
        industry,
      });
      s.content.name = (short || company) + "官网";
      s.geoNew = false;
    }
    record(g, "已将 " + g.pages.length + " 个页面应用到官网草稿");
  }
  acceptChanges(g);
  save(mode === "zip" ? "已生成代码包" : "已应用到官网草稿");
  ui.render();
  if (mode === "deploy") A.deploy(s.id);
};
