(() => {
  "use strict";

  const { cards, spreads: defaultSpreads, astrology: topics } = window.ARCANA_CONTENT;
  const byCard = new Map(cards.map(card => [card.id, card]));
  const byTopic = new Map(topics.map(topic => [topic.id, topic]));
  const collections = ["study", "studyNotes", "readings", "readingCards", "spreads", "meanings", "astrology", "charts", "tags", "plans", "resources"];
  const pages = [
    ["home", "首页", "MY UNIVERSE", "orbit"],
    ["tarot", "塔罗学院", "TAROT STUDY", "cards"],
    ["journal", "实战档案", "READING JOURNAL", "journal"],
    ["meanings", "我的牌意库", "PERSONAL CARD LIBRARY", "spark"],
    ["astro", "占星研究室", "ASTROLOGY", "moon"],
    ["archive", "知识档案", "KNOWLEDGE ARCHIVE", "archive"],
  ];
  const icons = {
    orbit: '<circle cx="12" cy="12" r="8"/><ellipse cx="12" cy="12" rx="12" ry="4" transform="rotate(-35 12 12)"/><circle cx="12" cy="12" r="1"/>',
    cards: '<rect x="7" y="3" width="13" height="17" rx="2"/><path d="M4 7v13a2 2 0 0 0 2 2h10m-2.5-15 3 4-3 4-3-4Z"/>',
    journal: '<path d="M5 20V5a2 2 0 0 1 2-2h13v16H7a2 2 0 0 0 0 4h13M9 8h7m-7 4h5"/>',
    spark: '<path d="M12 2c1.3 6 4 8.7 10 10-6 1.3-8.7 4-10 10-1.3-6-4-8.7-10-10 6-1.3 8.7-4 10-10Z"/>',
    moon: '<path d="M20.8 15.1a9 9 0 0 1-11.9-11.9 9 9 0 1 0 11.9 11.9ZM18 3v6m-3-3h6"/>',
    archive: '<rect x="3" y="4" width="18" height="5" rx="1"/><path d="M5 9v11h14V9m-9 4h4"/>',
    search: '<circle cx="10.7" cy="10.7" r="6.7"/><path d="m16 16 4.5 4.5"/>',
    lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18m-13 5h3"/>',
    close: '<path d="m6 6 12 12M18 6 6 18"/>',
    pen: '<path d="m15 5 4 4M4 20l4-1 12-12a2.8 2.8 0 0 0-4-4L4 15Z"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
    download: '<path d="M12 3v12m-4-4 4 4 4-4M4 16v5h16v-5"/>',
  };
  const studyStatuses = ["待学习", "学习中", "已掌握", "待复习"];
  const astroStatuses = ["待学习", "学习中", "已完成", "待复习"];
  const reviewStatuses = ["待复盘", "复盘中", "已复盘"];
  const maturity = ["初步理解", "正在积累", "多次出现相似表现", "已形成较稳定的个人理解", "需要重新修正"];
  const types = ["感情", "工作", "学业", "财富", "人际关系", "自我探索", "其他"];
  const orientations = ["正位", "逆位"];
  const suits = ["权杖", "圣杯", "宝剑", "星币"];
  const astroGroups = ["占星基础", "十大行星", "十二星座", "十二宫位", "行星相位", "本命星盘分析", "星盘案例库"];
  const imagePattern = /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/;
  const nav = document.querySelector("#navigation");
  const view = document.querySelector("#view");
  const modal = document.querySelector("#editor");
  const dialogContent = document.querySelector("#dialog-content");
  const onGoogle = Boolean(window.google?.script?.run);
  let state;
  let revision = 0;
  let route = ["home", "", ""];
  let activeFilters = {};
  let archiveQuery = "";
  let busy = false;
  let dbPromise;
  let toastTimer;
  let opener;

  function icon(name, size = 20) {
    return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name] || icons.spark}</svg>`;
  }

  function escapeHTML(value = "") {
    return String(value ?? "").replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
  }

  const e = escapeHTML;
  const lines = value => e(value).replace(/\r?\n/g, "<br>");
  const listText = value => Array.isArray(value) ? value.join("、") : value;
  const hash = (...parts) => "#" + parts.map(part => encodeURIComponent(part)).join("/");
  const timestamp = () => new Date().toISOString();
  const day = (date = new Date()) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  const sorted = (rows, key = "updatedAt") => [...rows].sort((a, b) => String(b[key] || "").localeCompare(String(a[key] || "")));
  const blankState = () => Object.fromEntries(collections.map(key => [key, []]));
  const uuid = prefix => `${prefix}-${crypto.randomUUID()}`;
  const spreads = () => [...defaultSpreads, ...state.spreads];
  const named = cardId => byCard.get(cardId)?.name || cardId;
  const chips = values => values.filter(Boolean).map(value => `<span class="chip">${e(value)}</span>`).join(" ");
  const tagNames = row => (row?.tagIds || []).map(id => state.tags.find(tag => tag.id === id)?.title).filter(Boolean);
  const tags = row => chips(tagNames(row));
  const getStudy = cardId => state.study.find(row => row.cardId === cardId);
  const getMeaning = cardId => state.meanings.find(row => row.cardId === cardId);
  const getTopic = topicId => state.astrology.find(row => row.topicId === topicId);
  const studyStatus = cardId => getStudy(cardId)?.status || studyStatuses[0];
  const relatedCases = cardId => new Set(state.readingCards.filter(row => row.cardId === cardId).map(row => row.readingId));
  const match = (query, ...values) => {
    const haystack = values.flat(Infinity).filter(Boolean).join(" ").toLocaleLowerCase();
    return String(query || "").trim().toLocaleLowerCase().split(/\s+/).every(term => haystack.includes(term));
  };

  function normalize(data) {
    if (!data || typeof data !== "object") throw new Error("备份格式不正确。");
    if (data.studyNotes === undefined && Array.isArray(data.study)) {
      const studyNotes = [];
      const study = data.study.map(source => {
        const row = { ...source };
        for (const [label, key] of studyFields) {
          if (String(row[key] ?? '').trim()) studyNotes.push({
            id: 'legacy-' + row.id + '-' + key, cardId: row.cardId, title: label,
            body: String(row[key]), labels: [label], legacy: true,
            createdAt: row.createdAt || row.updatedAt || '', updatedAt: row.updatedAt || ''
          });
          delete row[key];
        }
        return row;
      });
      data = { ...data, study, studyNotes };
    }
    const normalized = blankState();
    for (const key of collections) {
      if (!Array.isArray(data[key])) throw new Error(`备份缺少数据表 ${key}。`);
      const ids = new Set();
      for (const row of data[key]) {
        if (!row || typeof row.id !== "string" || !row.id || ids.has(row.id)) throw new Error(`数据表 ${key} 含无效或重复编号。`);
        ids.add(row.id);
        if (row.tagIds && !Array.isArray(row.tagIds)) throw new Error("标签数据格式不正确。");
      }
      normalized[key] = data[key];
    }
    const readings = new Set(normalized.readings.map(row => row.id));
    if (normalized.readingCards.some(row => !readings.has(row.readingId) || !byCard.has(row.cardId))) throw new Error("实战牌位引用了无效的记录或牌名。");
    for (const key of ["study", "meanings"]) {
      const references = normalized[key].map(row => row.cardId);
      if (references.some(id => !byCard.has(id)) || new Set(references).size !== references.length) throw new Error("同一张牌只能保留一条学习记录和一条个人牌义。");
    }
    if (normalized.studyNotes.some(n => !byCard.has(n.cardId) || typeof n.body !== 'string' || typeof n.title !== 'string' || !Array.isArray(n.labels) || n.labels.some(label => typeof label !== 'string'))) throw new Error('学习笔记格式不正确。');
    const topicReferences = normalized.astrology.map(row => row.topicId).filter(Boolean);
    if (topicReferences.some(id => !byTopic.has(id)) || new Set(topicReferences).size !== topicReferences.length) throw new Error("占星主题引用无效或重复。");
    if (normalized.spreads.some(row => !Array.isArray(row.positions) || !row.positions.length)) throw new Error("牌阵至少需要一个牌位。");
    if (normalized.charts.some(row => row.image && (!imagePattern.test(row.image) || row.image.length > 1398200))) throw new Error("星盘图片格式或大小无效。");
    return normalized;
  }

  function remote(method, ...args) {
    return new Promise((resolve, reject) => {
      window.google.script.run.withSuccessHandler(resolve).withFailureHandler(error => reject(new Error(error.message)))[method](...args);
    });
  }

  function database() {
    dbPromise ||= new Promise((resolve, reject) => {
      const request = indexedDB.open("the-arcana-archive", 1);
      request.onupgradeneeded = () => {
        request.result.createObjectStore("archive");
        request.result.createObjectStore("history", { keyPath: "revision" });
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(new Error("无法打开本机数据库，请检查浏览器存储权限。"));
      request.onblocked = () => reject(new Error("请关闭其他档案页面，再重新打开。"));
    });
    return dbPromise;
  }

  async function loadArchive() {
    if (onGoogle) return remote("loadArchive");
    const db = await database();
    return new Promise((resolve, reject) => {
      const request = db.transaction("archive").objectStore("archive").get("current");
      request.onsuccess = () => resolve(request.result || { state: blankState(), revision: 0 });
      request.onerror = () => reject(request.error);
    });
  }

  async function storeArchive(next, expected) {
    if (onGoogle) return remote("saveArchive", next, expected);
    const db = await database();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(["archive", "history"], "readwrite");
      const main = transaction.objectStore("archive");
      let failure;
      main.get("current").onsuccess = event => {
        const previous = event.target.result;
        if ((previous?.revision || 0) !== expected) {
          failure = new Error("档案已在其他页面更新。请先复制本次编辑内容，刷新后重试。");
          transaction.abort();
          return;
        }
        if (previous) transaction.objectStore("history").put(previous);
        main.put({ state: next, revision: expected + 1, date: timestamp() }, "current");
      };
      transaction.oncomplete = () => resolve({ revision: expected + 1 });
      transaction.onabort = () => reject(failure || transaction.error || new Error("保存失败，请检查本机存储空间。"));
    });
  }

  async function commit(next) {
    const valid = normalize(next);
    const saved = await storeArchive(valid, revision);
    state = saved.charts ? { ...valid, charts: saved.charts } : valid;
    revision = saved.revision;
  }

  function toast(message) {
    const target = document.querySelector("#toast");
    target.textContent = message;
    target.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { target.hidden = true; }, 4600);
  }

  function go(...parts) {
    if (onGoogle) {
      readRoute(hash(...parts), true);
      try { window.google.script.history?.push({}, { page: parts[0] }, hash(...parts).slice(1)); } catch { /* Sites embeds can block the history bridge. */ }
    } else {
      const target = hash(...parts);
      if (location.hash === target) readRoute(target, true);
      else location.hash = target;
    }
  }

  function readRoute(value, focus = false) {
    let next;
    try { next = value.replace(/^#/, "").split("/").map(decodeURIComponent); } catch { next = ["home"]; }
    if (!pages.some(([page]) => page === next[0])) next = ["home"];
    while (next.length < 3) next.push("");
    if (route.join("/") !== next.join("/")) activeFilters = {};
    route = next;
    if (state) render();
    if (focus) {
      view.focus({ preventScroll: true });
      window.scrollTo(0, 0);
    }
  }

  function link(title, parts, className = "", symbol = "") {
    return `<a class="${className}" href="${hash(...parts)}"${onGoogle ? ' data-route="true"' : ""}>${symbol ? icon(symbol, 17) : ""}${e(title)}</a>`;
  }

  function button(title, action, key = "", className = "button secondary", symbol = "") {
    return `<button type="button" class="${className}" data-action="${action}" data-key="${e(key)}">${symbol ? icon(symbol, 17) : ""}${e(title)}</button>`;
  }

  function heading(title, english, description = "", extra = "") {
    return `<header class="page-heading"><div><span class="eyebrow">${e(english)}</span><h1>${e(title)}</h1>${description ? `<p>${e(description)}</p>` : ""}</div>${extra ? `<div class="heading-actions">${extra}</div>` : ""}</header>`;
  }

  function sectionHeading(title, extra = "", english = "") {
    return `<div class="section-heading"><div>${english ? `<span class="eyebrow">${e(english)}</span>` : ""}<h2>${e(title)}</h2></div>${extra}</div>`;
  }

  function empty(message, extra = "") {
    return `<div class="empty"><span class="empty-mark" aria-hidden="true">✧</span><p>${e(message)}</p>${extra}</div>`;
  }

  function panel(title, content, extra = "") {
    return `<section class="panel"><div class="panel-head"><h2>${e(title)}</h2>${extra}</div><div class="panel-body">${content}</div></section>`;
  }

  function tabs(items, selected, page) {
    return `<nav class="tabs" aria-label="栏目">${items.map(([id, label]) => `<a class="tab${id === selected ? " active" : ""}" ${id === selected ? 'aria-current="page"' : ""} href="${hash(page, id)}"${onGoogle ? ' data-route="true"' : ""}>${e(label)}</a>`).join("")}</nav>`;
  }

  function table(headers, rows, emptyMessage) {
    if (!rows.length) return empty(emptyMessage);
    return `<div class="table-wrap" tabindex="0"><table class="list-table"><thead><tr>${headers.map(cell => `<th scope="col">${e(cell)}</th>`).join("")}</tr></thead><tbody>${rows.map(row => `<tr>${row.map(cell => `<td>${cell}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  }

  function optionList(items, selected, placeholder) {
    return [placeholder === undefined ? "" : `<option value="">${e(placeholder)}</option>`, ...items.map(item => {
      const [value, label] = Array.isArray(item) ? item : [item, item];
      return `<option value="${e(value)}" ${String(selected ?? "") === String(value) ? "selected" : ""}>${e(label)}</option>`;
    })].join("");
  }

  const cardOptions = () => cards.map(card => [card.id, `${card.name} · ${card.english}`]);
  const spreadOptions = () => spreads().map(spread => [spread.id, spread.title]);

  function filter(name, label, options, type = "search") {
    const value = activeFilters[name] || "";
    return `<label class="filter"><span>${e(label)}</span>${options ? `<select data-filter="${name}">${optionList(options, value, "全部")}</select>` : `<input data-filter="${name}" type="${type}" value="${e(value)}" ${type === "search" ? 'placeholder="输入关键词"' : ""}>`}</label>`;
  }

  function render() {
    const [page, section, id] = route;
    nav.innerHTML = pages.map(([key, title, , symbol]) =>
      `<a href="${hash(key)}" class="nav-link${page === key ? " active" : ""}" ${page === key ? 'aria-current="page"' : ""}${onGoogle ? ' data-route="true"' : ""}><span class="nav-icon">${icon(symbol, 17)}</span>${title}</a>`
    ).join("");
    const renderers = { home: homePage, tarot: tarotPage, journal: journalPage, meanings: meaningsPage, astro: astroPage, archive: archivePage };
    view.dataset.page = page;
    view.innerHTML = renderers[page](section, id);
    loadChartAttachment();
    document.title = `${pages.find(item => item[0] === page)[1]}｜秘仪档案馆`;
  }

  function mini(row, label, parts, details) {
    return `<div class="mini-row"><div>${link(label, parts)}<small>${e(details || row.date || "")}</small></div><span aria-hidden="true">✦</span></div>`;
  }

  function metric(label, value, symbol, detail = "", href = []) {
    return `<a class="stat-card" href="${hash(...href)}"${onGoogle ? ' data-route="true"' : ""}><span class="stat-icon">${icon(symbol, 18)}</span><span class="stat-value">${value}</span><span class="stat-label">${e(label)}</span>${detail ? `<small class="stat-note">${e(detail)}</small>` : ""}</a>`;
  }

  function homePage() {
    const reading = sorted(state.readings, "date")[0];
    const study = sorted(state.study)[0];
    const astro = sorted(state.astrology)[0];
    const learned = state.study.filter(row => row.status && row.status !== "待学习").length;
    const awaiting = state.readings.filter(row => row.reviewStatus !== "已复盘").length;
    const completed = state.astrology.filter(row => row.status === "已完成").length;
    const updated = [
      ...state.study.map(row => ({ ...row, label: named(row.cardId), target: ["tarot", "card", row.cardId] })),
      ...state.astrology.map(row => ({ ...row, label: row.title, target: ["astro", "note", row.id] })),
    ].sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)))[0];
    const today = new Date();
    const monday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - ((today.getDay() + 6) % 7));
    const sunday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6);
    const week = [...state.plans].filter(row => row.date >= day(monday) && row.date <= day(sunday)).sort((a, b) => a.date.localeCompare(b.date));
    const months = Array.from({ length: 6 }, (_, index) => {
      const date = new Date(today.getFullYear(), today.getMonth() - 5 + index, 1);
      const prefix = day(date).slice(0, 7);
      return { label: `${date.getMonth() + 1}月`, count: state.readings.filter(row => String(row.date).startsWith(prefix)).length };
    });
    const max = Math.max(1, ...months.map(month => month.count));
    const chapter = (title, row, label, target, detail, filler) =>
      `<section class="panel activity-panel"><div class="panel-head"><h3>${title}</h3></div><div class="panel-body">${row ? mini(row, label, target, detail) : empty(filler)}</div></section>`;
    return `<section class="hero">
      <div class="hero-art" aria-hidden="true"></div>
      <div class="hero-content"><p class="hero-kicker"><span aria-hidden="true">◇</span> MY UNIVERSE</p>
      <h1 class="hero-title">THE ARCANA<br>ARCHIVE</h1>
      <p class="hero-chinese">秘仪档案馆</p>
      <p class="hero-subtitle">A Personal Tarot &amp; Astrology Library</p>
      <p class="hero-welcome">欢迎回来，记录你的学习、洞见与实战。</p>
      <div class="hero-cta">${button("新建实战占卜", "reading", "", "button primary", "plus")}${link("浏览塔罗学院", ["tarot"], "button ghost")}</div></div>
    </section>
    <section class="home-section">${sectionHeading("档案概览", "", "OVERVIEW")}
      <div class="stats-grid">
        ${metric("塔罗学习进度", `${learned}<small> / 78</small>`, "cards", "已开始学习", ["tarot"])}
        ${metric("实战占卜", state.readings.length, "journal", "累计记录", ["journal"])}
        ${metric("个人牌意库", state.meanings.filter(hasPersonalMeaning).length, "spark", "已建立个人牌义", ["meanings"])}
        ${metric("占星学习进度", completed, "moon", "已完成的知识主题", ["astro"])}
        ${metric("待复盘占卜", awaiting, "clock", "尚未完成验证", ["journal", "review"])}
        ${metric("最近更新", updated ? `<small>${e(updated.label)}</small>` : "—", "pen", updated ? String(updated.updatedAt || "").slice(0, 10) : "还没有学习笔记", updated?.target || ["archive"])}
      </div>
    </section>
    <section class="home-section">${sectionHeading("快速记录", "", "QUICK ENTRY")}
      <div class="quick-grid">
        ${[["新增今日单牌", "daily", "spark"], ["新建实战占卜", "reading", "journal"], ["添加塔罗牌义", "meaning", "cards"], ["新建占星笔记", "astro-note", "moon"]].map(([label, action, symbol]) => button(label, action, "", "quick-action", symbol)).join("")}
      </div>
    </section>
    <section class="home-section">${sectionHeading("近期动态", "", "RECENT ACTIVITY")}
      <div class="activity-grid">
        ${chapter("最近一次占卜", reading, reading?.title, ["journal", "record", reading?.id], reading?.date, "暂无实战记录")}
        ${chapter("最近学习的塔罗牌", study, study && named(study.cardId), ["tarot", "card", study?.cardId], study?.status, "暂无塔罗学习笔记")}
        ${chapter("最近更新的占星笔记", astro, astro?.title, ["astro", "note", astro?.id], astro?.status, "暂无占星笔记")}
      </div>
    </section>
    <div class="content-grid home-section">
      ${panel("本周学习计划", week.length ? `<div class="mini-list">${week.map(row => mini(row, row.title, ["archive", "plans"], `${row.date} · ${row.status}`)).join("")}</div>` : empty("本周还没有学习计划。", button("添加任务", "plan", "", "button secondary", "plus")), link("查看计划", ["archive", "plans"], "text-link"))}
      ${panel("每月占卜记录", `<div class="month-chart" aria-label="近六个月占卜记录">${months.map(month => `<div class="month"><span>${month.count}</span><div class="month-track"><i style="--bar:${month.count ? month.count / max * 100 : 0}%"></i></div><small>${month.label}</small></div>`).join("")}</div>`)}
    </div>`;
  }

  function hasPersonalMeaning(row) {
    return ["understanding", "keywords", "love", "career", "study", "money", "relationships", "correction", "revision"].some(key => String(row[key] || "").trim());
  }

  function cardArt(card) {
    const image = card.image && (imagePattern.test(card.image) || /^(?:assets\/cards\/|https:\/\/)/.test(card.image)) ? e(card.image) : "";
    return `<div class="card-art" data-suit="${e(card.suit || "大阿尔卡那")}"><span class="card-art-frame"><small>${e(card.number)}</small><b aria-hidden="true">${e(card.glyph || "✧")}</b><small>${e(card.suit || "ARCANA")}</small></span>${image ? `<img loading="lazy" referrerpolicy="no-referrer" alt="${e(card.name)}牌面" src="${image}">` : ""}</div>`;
  }

  function detail(title, items) {
    return `<section class="detail-section"><h2>${e(title)}</h2><dl>${items.filter(([, value]) => value != null && value !== "").map(([label, value]) => `<div><dt>${e(label)}</dt><dd>${lines(listText(value))}</dd></div>`).join("") || '<div><dd class="muted">暂无内容</dd></div>'}</dl></section>`;
  }

  function cardCases(cardId) {
    const cases = state.readingCards.filter(slot => slot.cardId === cardId)
      .map(slot => ({ slot, reading: state.readings.find(row => row.id === slot.readingId) }))
      .filter(item => item.reading).sort((a, b) => String(b.reading.date || "").localeCompare(String(a.reading.date || "")));
    return `<section class="detail-section"><h2>关联实战案例</h2>${table(
      ["实战记录", "类型及牌位", "当时的解读", "现实结果及修正"],
      cases.map(({ slot, reading }) => [
        `${link(reading.title, ["journal", "record", reading.id], "text-link")}<small class="cell-meta">${e(reading.date)}</small>`,
        lines([reading.type, slot.name, slot.orientation].filter(Boolean).join(" · ")),
        lines(slot.interpretation || slot.firstReaction || "—"),
        lines([reading.outcome, reading.correction].filter(Boolean).join("\n") || "—"),
      ]), "这张牌还没有关联的实战记录。")}</section>`;
  }

  function tarotPage(section, id) {
    if (section === 'notes') return notebook();
    if (section === 'note') return notebook(id);
    if (section === "card") {
      const card = byCard.get(id);
      if (!card) return empty("找不到这张牌。", link("返回塔罗学院", ["tarot"], "button secondary"));
      const study = getStudy(id);
      const notes = state.studyNotes.filter(n => n.cardId === id);
      const domains = Object.entries(card.domains || {});
      const relatedTopics = topics.filter(topic => ["十大行星", "十二星座"].includes(topic.group) && String(card.astrology || "").includes(topic.title));
      return `${link("返回牌库", ["tarot"], "text-link breadcrumb")}
        ${heading(card.name, card.english, `${card.category} · ${card.suit || card.number} · ${studyStatus(id)}`, button("新建笔记", "new-note", id, "button primary", "pen") + link("全部学习笔记", ["tarot","notes"], "button secondary") + link("查看个人牌义", ["meanings", "card", id], "button secondary"))}
        <div class="detail-layout"><aside class="card-display">${cardArt(card)}<small>Rider–Waite–Smith<br>Pamela Colman Smith · 1909</small></aside>
        <div class="detail-stack">
          <section class="detail-section"><h2>学习笔记 · ${notes.length} 篇</h2><div class="row-actions">${button('学习状态与知识标签','study',id)}${tags(study)}</div>${noteList(notes)}</section>
          ${detail("基础信息", [["中文名", card.name], ["英文名", card.english], ["牌号", card.number], ["类别与花色", [card.category, card.suit].filter(Boolean).join(" · ")], ["数字或牌型", card.rank], ["元素", card.element], ["占星对应", card.astrology]])}
          ${relatedTopics.length ? `<section class="detail-section"><h2>关联占星知识</h2><div class="row-actions">${relatedTopics.map(topic => link(topic.title, ["astro", "topic", topic.id], "chip")).join(" ")}</div></section>` : ""}
          ${detail("视觉象征", typeof card.symbolism === "object" ? Object.entries(card.symbolism) : [["图像与含义", card.symbolism]])}
          ${detail("标准牌义", [["核心主题", card.theme], ["正位关键词", card.uprightKeywords], ["逆位关键词", card.reversedKeywords], ["正位", card.upright], ["逆位", card.reversed], ...domains])}
          ${detail("牌义推导", [["象征、牌型与正逆位", card.inference]])}

          ${cardCases(id)}
        </div></div>`;
    }
    const f = activeFilters;
    const list = cards.filter(card => (!f.category || f.category === card.category) && (!f.suit || f.suit === card.suit) &&
      (!f.rank || f.rank === card.rank) && (!f.status || f.status === studyStatus(card.id)) &&
      match(f.q, card.name, card.english, card.theme, f.orientation !== "逆位" ? listText(card.uprightKeywords) : "", f.orientation !== "正位" ? listText(card.reversedKeywords) : "", tagNames(getStudy(card.id))));
    return `${heading("塔罗学院", "TAROT STUDY", "按花色和牌型研习 78 张牌，整理标准牌义、象征和学习笔记。", link("全部学习笔记", ["tarot","notes"], "button primary", "journal"))}
      <div class="filter-bar">${filter("q", "牌名或关键词")}${filter("category", "类别", ["大阿尔卡那", "小阿尔卡那"])}${filter("suit", "花色", suits)}${filter("rank", "数字或牌型", [...new Set(cards.map(card => card.rank).filter(Boolean))])}${filter("orientation", "关键词方向", orientations)}${filter("status", "学习状态", studyStatuses)}</div>
      <div class="result-meta" aria-live="polite">共 ${list.length} 张牌</div>
      <div class="card-grid">${list.map(card => `<a class="tarot-card" href="${hash("tarot", "card", card.id)}"${onGoogle ? ' data-route="true"' : ""}>
        ${cardArt(card)}<div class="card-caption"><span class="card-meta">${e(card.suit || card.category)}</span><h2>${e(card.name)}</h2><small>${e(card.english)}</small><span class="chip">${e(studyStatus(card.id))}</span></div></a>`).join("")}</div>${list.length ? "" : empty("没有符合筛选条件的塔罗牌。")}`;
  }
  function readingDetail(row) {
    const slots = state.readingCards.filter(slot => slot.readingId === row.id);
    return `${link("返回实战档案", ["journal"], "text-link breadcrumb")}
      ${heading(row.title, "READING RECORD", [row.date, row.type, row.spreadTitle, row.reviewStatus].filter(Boolean).join(" · "), button("编辑记录", "reading", row.id, "button secondary", "pen") + button("补充复盘", "review", row.id, "button primary", "clock"))}
      <div class="detail-stack">
        ${detail("基本信息", [["占卜编号", row.id], ["核心问题", row.question], ["现实背景", row.context], ["牌阵", row.spreadTitle], ["标签", tagNames(row).join("、")]])}
        <section class="detail-section"><h2>牌位与单牌解读</h2>
        ${slots.map((slot, index) => `<article class="position-detail"><header><span class="chip">${index + 1} · ${e(slot.name)}</span><h3>${link(named(slot.cardId), ["tarot", "card", slot.cardId], "text-link")} <small>${e(slot.orientation)}</small></h3></header>
        ${detail("牌位记录", [["牌位含义", slot.meaning], ["第一反应", slot.firstReaction], ["基础牌义", slot.baseMeaning], ["结合牌位的解释", slot.interpretation], ["与问题背景的联系", slot.context], ["个人直觉", slot.intuition], ["关键词", slot.keywords]])}</article>`).join("") || empty("暂未填写牌位。")}</section>
        ${detail("整体解读", [["牌与牌之间的联系", row.connections], ["整体逻辑和故事线", row.story], ["最终判断", row.conclusion], ["行动建议", row.action], ["需要注意的事项", row.cautions]])}
        ${detail("后续复盘", [["复盘状态", row.reviewStatus], ["次日复盘", row.nextDay], ["实际发生的事情", row.outcome], ["与原解读一致的地方", row.matched], ["与原解读不一致的地方", row.unmatched], ["需要修正的牌义", row.correction], ["最终总结", row.summary]])}
      </div>`;
  }

  function journalPage(section, id) {
    if (section === "record") {
      const row = state.readings.find(item => item.id === id);
      return row ? readingDetail(row) : empty("找不到这条实战记录。", link("返回实战档案", ["journal"], "button secondary"));
    }
    const top = heading("实战档案", "TAROT READING JOURNAL", "记录实际抽牌、当时的判断和后续发生的事。", button("新建实战占卜", "reading", "", "button primary", "plus"));
    const menu = tabs([["", "占卜历史"], ["review", "待复盘"], ["spreads", "牌阵库"]], section, "journal");
    if (section === "spreads") {
      return top + menu + `<section class="detail-section"><div class="panel-head"><h2>牌阵模板</h2>${button("新建牌阵", "spread", "", "button primary", "plus")}</div><div class="content-grid spread-grid">
      ${spreads().map(spread => `<article class="panel"><div class="panel-head"><h3>${e(spread.title)}</h3>${chips([defaultSpreads.includes(spread) ? "预设" : "自定义", `${spread.positions.length} 个牌位`])}</div><div class="panel-body"><ol class="spread-positions">${spread.positions.map(slot => `<li><strong>${e(slot.name)}</strong><span>${lines(slot.meaning)}</span></li>`).join("")}</ol><div class="row-actions">
        ${button("使用牌阵", "reading-spread", spread.id)}${button(defaultSpreads.includes(spread) ? "复制并自定义" : "编辑牌阵", "spread", spread.id, "button ghost")}</div></div></article>`).join("")}</div></section>`;
    }
    const f = activeFilters;
    const eligible = sorted(state.readings, "date").filter(row =>
      (section !== "review" || row.reviewStatus !== "已复盘") &&
      (!f.from || row.date >= f.from) && (!f.to || row.date <= f.to) &&
      (!f.type || row.type === f.type) && (!f.spread || row.spreadId === f.spread) && (!f.review || row.reviewStatus === f.review) &&
      (!(f.card || f.orientation) || state.readingCards.some(slot => slot.readingId === row.id && (!f.card || slot.cardId === f.card) && (!f.orientation || slot.orientation === f.orientation))) &&
      match(f.q, row.title, row.question, row.context, tagNames(row)));
    return top + menu + `<div class="filter-bar">${filter("q", "搜索记录")}${filter("from", "起始日期", null, "date")}${filter("to", "截止日期", null, "date")}${filter("type", "问题类型", types)}${filter("spread", "牌阵", spreadOptions())}${filter("card", "塔罗牌", cardOptions())}${filter("orientation", "正逆位", orientations)}${filter("review", "复盘状态", reviewStatuses)}</div>
      <section class="detail-section"><div class="result-meta" aria-live="polite">${eligible.length} 条记录</div>
      ${table(["主题", "日期", "问题类型", "牌阵", "抽到的牌", "复盘"], eligible.map(row => [
        link(row.title, ["journal", "record", row.id], "text-link") + `<small class="cell-meta">${e(row.question || "")}</small>`, e(row.date), e(row.type), e(row.spreadTitle),
        state.readingCards.filter(slot => slot.readingId === row.id).map(slot => link(`${named(slot.cardId)} ${slot.orientation}`, ["tarot", "card", slot.cardId], "chip")).join(" "),
        button(row.reviewStatus || "待复盘", "review", row.id, "chip chip-button"),
      ]), state.readings.length ? "没有符合筛选条件的实战记录。" : "还没有实战记录。新建记录后，关联牌面会自动出现在塔罗学院。")}</section>`;
  }

  function meaningsPage(section, id) {
    if (section === "card") {
      const card = byCard.get(id);
      if (!card) return empty("找不到这张牌。", link("返回个人牌意库", ["meanings"], "button secondary"));
      const row = getMeaning(id);
      return `${link("返回个人牌意库", ["meanings"], "text-link breadcrumb")}
        ${heading(card.name, "PERSONAL CARD LIBRARY", row?.maturity || "尚未建立个人牌义", button(row ? "编辑个人牌义" : "添加个人牌义", "meaning", id, "button primary", "pen") + link("学习资料", ["tarot", "card", id], "button secondary"))}
        <div class="detail-layout"><aside class="card-display">${cardArt(card)}</aside><div class="detail-stack">
        ${detail("标准牌义", [["RWS 核心主题", card.theme], ["RWS 正位", card.upright], ["RWS 逆位", card.reversed], ["我的教材摘记", row?.standard], ["参考来源", row?.source]])}
        ${detail("个人观察", [["我的理解", row?.understanding], ["个人关键词", row?.keywords], ["成熟度", row?.maturity], ["标签", tagNames(row).join("、")]])}
        ${detail("领域牌义", [["感情", row?.love], ["事业", row?.career], ["学业", row?.study], ["财富", row?.money], ["人际关系", row?.relationships]])}
        ${detail("牌义修正", [["过去的理解", row?.previous], ["发现的问题", row?.correction], ["新的解释", row?.revision]])}
        ${cardCases(id)}</div></div>`;
    }
    const f = activeFilters;
    const visible = cards.map(card => ({ card, row: getMeaning(card.id), count: relatedCases(card.id).size }))
      .filter(({ card, row, count }) => (!f.suit || card.suit === f.suit) && (!f.maturity || (row?.maturity || "未建立") === f.maturity) &&
        (!f.cases || (f.cases === "3" ? count >= 3 : String(count) === f.cases)) &&
        (!f.saved || (f.saved === "已建立" ? row : !row)) &&
        match(f.q, card.name, card.english, row?.keywords, row?.understanding, tagNames(row)));
    return `${heading("我的牌意库", "PERSONAL CARD LIBRARY", "用多次实战检视自己的解释，在案例、标准解释与个人观察之间保留来路。", button("添加塔罗牌义", "meaning", "", "button primary", "plus"))}
      <div class="filter-bar">${filter("q", "牌名或个人关键词")}${filter("suit", "花色", suits)}${filter("maturity", "成熟度", ["未建立", ...maturity])}${filter("cases", "关联案例数", [["0","0 条"],["1","1 条"],["2","2 条"],["3","3 条及以上"]])}${filter("saved", "记录状态", ["已建立", "未建立"])}</div>
      <section class="detail-section"><div class="result-meta">${visible.length} 张牌 · ${state.meanings.filter(hasPersonalMeaning).length} 张有个人观察</div>
      ${table(["塔罗牌", "个人关键词", "成熟度", "案例数"], visible.map(({ card, row, count }) => [
        link(card.name, ["meanings", "card", card.id], "text-link") + `<small class="cell-meta">${e(card.english)}</small>`, lines(row?.keywords || "—"),
        chips([row?.maturity || "未建立"]), String(count),
      ]), "没有符合筛选条件的牌。")}</section>`;
  }

  function astroDetail(row, topic) {
    const title = topic?.title || row.title;
    const group = topic?.group || row.group;
    const topicId = topic?.id || row.topicId;
    return `${link("返回占星研究室", ["astro", group || "占星基础"], "text-link breadcrumb")}
      ${heading(title, "ASTROLOGY", `${group || "占星笔记"} · ${row?.status || "待学习"}`, button(row ? "编辑占星笔记" : "添加学习笔记", topicId ? "astro-topic" : "astro-note", topicId || row.id, "button primary", "pen"))}
      <div class="detail-stack">
      ${topic ? detail("参考知识", [["基础定义", topic.definition], ["核心关键词", topic.keywords], ["象征意义", topic.symbolism], ["详细解释", topic.explanation], ["相关知识", topic.related], ["常见误区", topic.mistakes], ["参考资料", topic.sources]]) : ""}
      ${detail("我的占星笔记", [["知识点名称", row?.title], ["状态", row?.status], ["基础定义", row?.definition], ["核心关键词", row?.keywords], ["象征意义", row?.symbolism], ["详细解释", row?.explanation], ["相关知识", row?.related], ["实际案例", row?.examples], ["我的理解", row?.understanding], ["常见误区", row?.mistakes], ["参考资料", row?.sources], ["标签", tagNames(row).join("、")]])}</div>`;
  }

  function chartDetail(row) {
    return `${link("返回星盘案例", ["astro", row.kind === "本命星盘" ? "本命星盘分析" : "星盘案例库"], "text-link breadcrumb")}
      ${heading(row.title, "CHART CASE", [row.type, row.date].filter(Boolean).join(" · "), button("编辑星盘记录", "chart", row.id, "button primary", "pen"))}
      <div class="detail-stack">${row.image || row.imageRef ? `<section class="detail-section"><h2>星盘图</h2><img class="chart-image" id="chart-image" alt="${e(row.title)}星盘图" ${imagePattern.test(row.image || "") ? `src="${e(row.image)}"` : `data-chart-id="${e(row.id)}"`}><p id="chart-image-status" role="status" ${row.image ? "hidden" : ""}>正在读取私有星盘图片…</p></section>` : ""}
      ${detail("本命星盘与案例基础", [["案例编号", row.id], ["案例类型", row.type], ["太阳星座", row.sun], ["月亮星座", row.moon], ["上升星座", row.rising], ["命主星", row.ruler], ["行星落座与位置", row.planetSigns], ["行星落宫", row.planetHouses], ["主要相位", row.aspects], ["宫位分布", row.houses], ["星盘整体结构", row.structure], ["关联知识", row.related], ["标签", tagNames(row).join("、")]])}
      ${detail("综合分析", [["整体分析", row.analysis], ["个人理解", row.understanding], ["学习心得", row.reflection]])}</div>`;
  }

  function astroPage(section, id) {
    if (section === "topic" && byTopic.has(id)) return astroDetail(getTopic(id), byTopic.get(id));
    if (section === "note") {
      const row = state.astrology.find(item => item.id === id);
      if (row) return astroDetail(row, byTopic.get(row.topicId));
    }
    if (section === "chart") {
      const row = state.charts.find(item => item.id === id);
      if (row) return chartDetail(row);
    }
    const group = astroGroups.includes(section) ? section : astroGroups[0];
    const top = heading("占星研究室", "ASTROLOGY", "研习行星、星座、宫位和相位，并保存本命星盘与案例。", button("新建占星笔记", "astro-note", astroGroups.slice(0, 5).includes(group) ? group : "", "button primary", "plus"));
    const menu = tabs(astroGroups.map(item => [item, item]), group, "astro");
    const f = activeFilters;
    if (group === "本命星盘分析" || group === "星盘案例库") {
      const natal = group === "本命星盘分析";
      const visible = sorted(state.charts).filter(row => (!natal || row.kind === "本命星盘") && match(f.q, row.title, row.type, row.analysis, row.sun, row.rising, tagNames(row)));
      return top + menu + `<div class="filter-bar">${filter("q", "搜索星盘")}${button(natal ? "新建本命星盘" : "新建星盘案例", "chart", natal ? "本命星盘" : "", "button primary", "plus")}</div>
        <section class="detail-section">${table(["案例", "日期", "类型", "标签"], visible.map(row => [link(row.title, ["astro", "chart", row.id], "text-link"), e(row.date), e(row.type), tags(row)]), "还没有符合条件的星盘记录。")}</section>`;
    }
    const combined = [
      ...topics.filter(topic => topic.group === group).map(topic => ({ topic, row: getTopic(topic.id) })),
      ...sorted(state.astrology).filter(row => !row.topicId && row.group === group).map(row => ({ row })),
    ].filter(({ topic, row }) => (!f.status || (row?.status || "待学习") === f.status) && match(f.q, topic?.title, topic?.keywords, row?.title, row?.keywords, row?.understanding, tagNames(row)));
    return top + menu + `<div class="filter-bar">${filter("q", "搜索知识点")}${filter("status", "学习状态", astroStatuses)}</div>
      <div class="content-grid astro-grid">${combined.map(({ topic, row }) => `<article class="panel"><div class="panel-head"><h2>${link(topic?.title || row.title, topic ? ["astro", "topic", topic.id] : ["astro", "note", row.id], "text-link")}</h2>${chips([row?.status || "待学习"])}</div><div class="panel-body"><p>${lines(topic?.definition || row.definition || row.understanding || "已建立主题笔记。")}</p>${chips([listText(topic?.keywords || row?.keywords), ...tagNames(row)])}</div></article>`).join("")}</div>${combined.length ? "" : empty("没有符合条件的占星知识。")}`;
  }

  function searchArchive(query, tagId) {
    const slotIndex = new Map();
    for (const slot of state.readingCards) {
      const values = slotIndex.get(slot.readingId) || [];
      values.push(named(slot.cardId), slot.name, slot.orientation, slot.interpretation, slot.keywords, slot.firstReaction);
      slotIndex.set(slot.readingId, values);
    }
    const record = (row, label, kind, target, secondary, extra = []) => ({
      label, kind, target, secondary, tagIds: row?.tagIds || [],
      haystack: [label, kind, secondary, ...Object.values(row || {}).filter(value => typeof value === "string" && !value.startsWith("data:")), tagNames(row), extra],
    });
    const all = [
      ...cards.map(card => record(getStudy(card.id), card.name, "塔罗牌", ["tarot", "card", card.id], card.english, [card.theme, card.uprightKeywords, card.reversedKeywords])),
      ...state.studyNotes.map(n => record(n, noteTitle(n), '学习笔记', ['tarot','note',n.id], named(n.cardId), n.labels)),
      ...state.meanings.map(row => record(row, named(row.cardId), "个人牌义", ["meanings", "card", row.cardId], row.keywords)),
      ...state.readings.map(row => record(row, row.title, "占卜记录", ["journal", "record", row.id], row.date, slotIndex.get(row.id))),
      ...spreads().map(row => record(row, row.title, "牌阵", ["journal", "spreads"], `${row.positions.length} 个牌位`, row.positions.flatMap(position => [position.name, position.meaning]))),
      ...topics.map(topic => record(getTopic(topic.id), topic.title, "占星知识", ["astro", "topic", topic.id], topic.group, [topic.definition, topic.keywords])),
      ...state.astrology.filter(row => !row.topicId).map(row => record(row, row.title, "占星笔记", ["astro", "note", row.id], row.group)),
      ...state.charts.map(row => record(row, row.title, "星盘案例", ["astro", "chart", row.id], row.type)),
      ...state.plans.map(row => record(row, row.title, "学习计划", ["archive", "plans"], row.date)),
      ...state.resources.map(row => record(row, row.title, "资料收藏", ["archive", "resources"], row.category)),
    ];
    return all.filter(hit => (!tagId || hit.tagIds.includes(tagId)) && match(query, hit.haystack));
  }

  function results(query, tagId) {
    if (!String(query || "").trim() && !tagId) return empty("输入牌名、关键词或案例主题开始搜索。");
    const hits = searchArchive(query, tagId);
    return `<div class="result-meta" aria-live="polite">${hits.length} 条匹配结果</div>
      ${table(["档案", "类别", "摘要"], hits.map(hit => [link(hit.label, hit.target, "text-link"), chips([hit.kind]), lines(hit.secondary || "—")]), "没有匹配的档案。")}`;
  }

  function safeExternal(url) {
    try { return ["http:", "https:"].includes(new URL(url).protocol) ? e(url) : ""; } catch { return ""; }
  }

  function archivePage(section, id) {
    const top = heading("知识档案", "KNOWLEDGE ARCHIVE", "搜索整个档案馆，用标签管理主题、学习计划和参考资料。");
    const menu = tabs([["", "全局搜索"], ["tags", "知识标签"], ["plans", "学习计划"], ["resources", "资料收藏"], ["backup", "备份与恢复"]], section === "tag" ? "tags" : section, "archive");
    let body;
    if (section === "plans") {
      body = `<div class="filter-bar">${filter("q", "搜索学习任务")}${filter("status", "学习状态", ["待开始", "进行中", "已完成", "待复习"])}${button("新建学习任务", "plan", "", "button primary", "plus")}</div>
        <section class="detail-section">${table(["学习主题", "日期", "状态", "待复习", "学习心得", "操作"], sorted(state.plans, "date").filter(row => (!activeFilters.status || row.status === activeFilters.status) && match(activeFilters.q, row.title, row.reflection, row.review, tagNames(row))).map(row => [e(row.title), e(row.date), chips([row.status]), lines(row.review || "—"), lines(row.reflection || "—"), button("编辑", "plan", row.id)]), "没有符合条件的学习任务。")}</section>`;
    } else if (section === "resources") {
      body = `<div class="filter-bar">${filter("q", "搜索学习资料")}${filter("category", "分类", ["书籍", "论文", "网站", "视频", "其他"])}${button("添加资料", "resource", "", "button primary", "plus")}</div>
        <section class="detail-section">${table(["资料名称", "分类", "关键词", "阅读状态", "心得", "操作"], sorted(state.resources).filter(row => (!activeFilters.category || row.category === activeFilters.category) && match(activeFilters.q, row.title, row.keywords, row.source, row.reflection, tagNames(row))).map(row => {
          const url = safeExternal(row.url);
          return [`${url ? `<a class="text-link" href="${url}" target="_blank" rel="noopener noreferrer">${e(row.title)}</a>` : e(row.title)}<small class="cell-meta">${e(row.source)}</small>`, e(row.category), e(row.keywords), chips([row.status]), lines(row.reflection || "—"), button("编辑", "resource", row.id)];
        }), "没有符合条件的资料。")}</section>`;
    } else if (section === "tags" || section === "tag") {
      const tag = state.tags.find(row => row.id === id);
      body = tag ? `${link("返回全部标签", ["archive", "tags"], "text-link breadcrumb")}<section class="detail-section"><div class="panel-head"><h2>${e(tag.title)}</h2>${button("编辑标签", "tag", tag.id)}</div><p>${lines(tag.description)}</p>${results("", tag.id)}</section>`
        : `<section class="detail-section"><div class="panel-head"><h2>自定义标签</h2>${button("新建标签", "tag", "", "button primary", "plus")}</div>
          ${table(["标签", "说明", "关联档案", "操作"], sorted(state.tags).map(row => [link(row.title, ["archive", "tag", row.id], "text-link"), lines(row.description), String(searchArchive("", row.id).length), button("编辑", "tag", row.id)]), "还没有标签。新建标签后，可在各类记录的编辑表单中选择。")}</section>`;
    } else if (section === "backup") {
      body = `<section class="detail-section"><h2>备份与恢复</h2><p>导出包含私人记录和星盘图片的 JSON。恢复时可将备份合并到当前档案，也可用历史备份中的同编号记录替换当前版本。</p><p class="muted">当前数据版本　${revision} · ${onGoogle ? "Google Sheets 和受限 Drive" : "本机浏览器 IndexedDB"}</p>
        <div class="row-actions">${button("导出完整备份", "export", "", "button primary", "download")}${button("从备份恢复", "import")}${onGoogle ? "" : button("查看本机历史版本", "versions")}</div></section>`;
    } else {
      body = `<section class="detail-section"><label class="field"><span>搜索整个档案</span><input type="search" id="archive-query" placeholder="例如：女祭司、行动建议、月亮" value="${e(archiveQuery)}"></label><div id="search-results">${results(archiveQuery)}</div></section>`;
    }
    return top + menu + body;
  }
  function field(label, name, value, options = {}) {
    const { values, type = "text", wide, required, placeholder, disabled } = options;
    const attributes = `name="${name}" ${required ? "required" : ""} ${disabled ? "disabled" : ""} ${placeholder ? `placeholder="${e(placeholder)}"` : ""}`;
    const control = values ? `<select ${attributes}>${optionList(values, value, placeholder)}</select>` :
      type === "textarea" ? `<textarea rows="3" maxlength="16000" ${attributes}>${e(value)}</textarea>` :
        `<input type="${type}" ${attributes} value="${e(value)}" maxlength="600">`;
    return `<label class="field${wide || type === "textarea" ? " wide" : ""}"><span>${e(label)}${required ? ' <span class="required-mark" aria-hidden="true">*</span>' : ""}</span>${control}</label>`;
  }

  function fields(row, specifications) {
    return specifications.map(([label, key]) => field(label, key, row[key], { type: "textarea" })).join("");
  }

  function tagFields(row) {
    if (!state.tags.length) return "";
    return `<fieldset class="tag-picker wide"><legend>知识标签</legend><div>${state.tags.map(tag => `<label class="chip"><input type="checkbox" name="tagIds" value="${e(tag.id)}" ${row.tagIds?.includes(tag.id) ? "checked" : ""}>${e(tag.title)}</label>`).join("")}</div></fieldset>`;
  }

  function formSection(title, content, open = true) {
    return `<details class="form-section" ${open ? "open" : ""}><summary>${e(title)}</summary><div class="form-grid">${content}</div></details>`;
  }

  function showDialog(title, content) {
    if (!modal.open) opener = document.activeElement;
    dialogContent.innerHTML = `<header class="modal-header"><h2 id="dialog-title">${e(title)}</h2><button type="button" class="icon-button" aria-label="关闭" data-action="close">${icon("close")}</button></header>${content}`;
    if (!modal.open) modal.showModal();
  }

  function showForm(title, action, key, content, saveLabel = "保存记录") {
    showDialog(title, `<form class="editor-form" data-edit="${action}" data-key="${e(key)}">
      <div class="modal-body">${content}</div>
      <footer class="modal-footer"><p class="form-error" role="alert" hidden></p><div class="row-actions">${button("取消", "close")}<button class="button primary" type="submit">${e(saveLabel)}</button></div></footer></form>`);
  }

  const interpretationFields = [["基础牌义", "baseMeaning"], ["结合牌位的具体解释", "interpretation"], ["与问题背景的联系", "context"], ["个人直觉", "intuition"], ["关键词", "keywords"]];
  const reviewFields = [["次日复盘", "nextDay"], ["实际发生的事情", "outcome"], ["与原先解读一致的地方", "matched"], ["与原先解读不一致的地方", "unmatched"], ["需要修正的牌义", "correction"], ["最终总结", "summary"]];
  const overallFields = [["所有牌之间的联系", "connections"], ["整体逻辑和故事线", "story"], ["最终判断", "conclusion"], ["行动建议", "action"], ["需要注意的事项", "cautions"]];
  const studyFields = [["我的第一印象", "firstImpression"], ["我的个人理解", "understanding"], ["偏僻牌义", "discoveries"], ["容易混淆的地方", "confusions"], ["尚未解决的问题", "questions"], ["学习总结", "summary"]];
  const studyLabels = ['牌意学习', ...studyFields.map(([label]) => label)];
  const noteLabels = () => [...new Set([...studyLabels, ...state.studyNotes.flatMap(n => n.labels)])];
  const noteTitle = n => n.title || n.body.split('\n')[0].slice(0, 36) || named(n.cardId);
  const noteDate = stamp => Number.isFinite(Date.parse(stamp)) ? new Date(stamp).toLocaleString('zh-CN', {hour12:false}) : '时间未记录';

  function noteList(notes, full = false) {
    return sorted(notes, 'createdAt').map(n => `<article class="study-entry">
      <small>${link(named(n.cardId), ['tarot','card',n.cardId], 'link')} · ${n.legacy ? '旧档案时间' : '创建于'} ${e(noteDate(n.createdAt))}${n.updatedAt && n.updatedAt !== n.createdAt ? ` · 更新于 ${e(noteDate(n.updatedAt))}` : ''}</small>
      <h3>${link(noteTitle(n), ['tarot','note',n.id], 'link')}</h3>
      <div class="chip-row">${chips(n.labels)}</div>
      <p>${e(full || n.body.length <= 180 ? n.body : n.body.slice(0,180)+'…')}</p>
      <div class="row-actions">${full ? button('下载 TXT','download-note',n.id) : link('阅读全文',['tarot','note',n.id],'button secondary')}${button('编辑','edit-note',n.id)}${full ? button('删除','delete-note',n.id) : ''}</div>
    </article>`).join('') || empty('这里还没有笔记。');
  }

  function notebook(id) {
    const back = link('全部学习笔记',['tarot','notes'],'button secondary');
    if (id) {
      const note = state.studyNotes.find(n => n.id === id);
      if (!note) return empty('找不到这篇笔记。',back);
      return heading('学习笔记','STUDY NOTE','',back + button('新建笔记','new-note',note.cardId,'button primary','pen')) + panel(named(note.cardId),noteList([note],true));
    }
    const f = activeFilters;
    const notes = state.studyNotes.filter(n => (!f.card || f.card === n.cardId) && (!f.label || n.labels.includes(f.label)) && match(f.q,named(n.cardId),n.title,n.body,n.labels));
    return heading('全部学习笔记','STUDY JOURNAL','按创建时间从新到旧排列。',link('返回塔罗学院',['tarot'],'button secondary') + button('新建笔记','new-note',f.card,'button primary','pen')) +
      `<div class="filter-bar">${filter('q','搜索标题、正文或标签')}${filter('card','塔罗牌',cardOptions())}${filter('label','笔记标签',noteLabels())}</div>` + panel(`共 ${notes.length} 篇`,noteList(notes));
  }

  function editNote(note,cardId) {
    const labels = noteLabels().map(label => `<label class="chip"><input type="checkbox" name="labels" value="${e(label)}" ${note?.labels.includes(label) ? 'checked' : ''}>${e(label)}</label>`).join('');
    showForm(note ? '编辑学习笔记' : '新建学习笔记','save-note',note?.id || '',`<div class="form-grid">
      ${cardId ? `<input type="hidden" name="cardId" value="${e(cardId)}"><strong class="wide">${e(named(cardId))}</strong>` : field('塔罗牌','cardId','',{values:cardOptions(),required:true,placeholder:'选择一张牌',wide:true})}
      ${field('标题（选填）','title',note?.title,{wide:true,placeholder:'留空时使用正文首行'})}
      <label class="field wide"><span>笔记正文 *</span><textarea name="body" rows="8" required placeholder="写下这一次的观察与思考…">${e(note?.body)}</textarea></label>
      <fieldset class="tag-picker wide"><legend>笔记标签 · 可多选，也可以不选</legend><div>${labels}</div></fieldset>
      ${field('添加自定义标签','custom','',{wide:true,placeholder:'多个用逗号分隔，保存后可再次选用'})}
    </div>`,'保存笔记');
  }

  async function saveNote(form,key,values,now) {
    const old = state.studyNotes.find(n => n.id === key);
    const {cardId,title,body,custom} = values;
    if (!body || !byCard.has(cardId)) throw new Error('请选择塔罗牌并填写笔记正文。');
    const labels = [...new Set([...new FormData(form).getAll('labels'), ...custom.split(/[,，、\n]/).map(s => s.trim()).filter(Boolean)])];
    const note = {...old,id:old?.id || uuid('note'),cardId,title,body,labels,createdAt:old ? old.createdAt : now,updatedAt:now};
    const study = {id:uuid('study'),createdAt:now,status:'学习中',cardId,...getStudy(cardId),updatedAt:now};
    await commit({...state,study:replace(state.study,study),studyNotes:replace(state.studyNotes,note)});
    closeDialog();
    if (route[1] === 'notes' && !old) activeFilters = {};
    render();
    toast('笔记已保存。');
  }

  function downloadNote(note) {
    const text = [noteTitle(note),named(note.cardId),noteDate(note.createdAt),note.labels.join('、'),'',note.body].join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\uFEFF',text],{type:'text/plain;charset=utf-8'}));
    a.download = `${named(note.cardId)}-${noteTitle(note).slice(0,40).replace(/[\\/:*?"<>|]/g,'_')}.txt`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href),30000);
  }
  const meaningFields = [["我的个人理解", "understanding"], ["个人关键词", "keywords"], ["感情", "love"], ["事业", "career"], ["学业", "study"], ["财富", "money"], ["人际关系", "relationships"]];
  const astroFields = [["基础定义", "definition"], ["核心关键词", "keywords"], ["象征意义", "symbolism"], ["详细解释", "explanation"], ["相关知识", "related"], ["实际案例", "examples"], ["我的理解", "understanding"], ["常见误区", "mistakes"], ["参考资料", "sources"]];
  const chartFields = [["行星落座与位置", "planetSigns"], ["行星落宫", "planetHouses"], ["主要相位", "aspects"], ["宫位分布", "houses"], ["星盘整体结构", "structure"], ["整体分析与综合解读", "analysis"], ["关联占星知识", "related"], ["个人理解", "understanding"], ["学习心得", "reflection"]];

  function position(slot = {}, simple = false) {
    const prefix = "slot-";
    return `<fieldset class="position-card" data-position data-id="${e(slot.id || "")}"><legend>牌位</legend><div class="form-grid">
      ${field("牌位名称", prefix + "name", slot.name, { required: true })}
      ${simple ? "" : field("塔罗牌", prefix + "cardId", slot.cardId, { values: cardOptions(), placeholder: "请选择塔罗牌", required: true })}
      ${simple ? "" : field("正逆位", prefix + "orientation", slot.orientation || orientations[0], { values: orientations })}
      ${field("牌位代表的含义", prefix + "meaning", slot.meaning, { wide: true })}
      ${simple ? "" : field("第一反应", prefix + "firstReaction", slot.firstReaction, { type: "textarea" })}
      ${simple ? "" : `<details class="position-notes wide" ${slot.interpretation ? "open" : ""}><summary>单牌解读</summary><div class="form-grid">${fields(Object.fromEntries(interpretationFields.map(([, key]) => [prefix + key, slot[key]])), interpretationFields.map(([label, key]) => [label, prefix + key]))}</div></details>`}
      <div class="row-actions wide">${button("移除牌位", "remove-position", "", "button ghost")}</div>
      </div></fieldset>`;
  }

  function slotEditor(positions, simple = false) {
    return `<div class="wide"><div id="position-list" data-simple="${simple}">${positions.map(slot => position(slot, simple)).join("")}</div>
      ${button("添加牌位", "add-position", "", "button secondary", "plus")}</div>`;
  }

  function openReading(key, mode = "reading") {
    const row = mode === "reading" ? state.readings.find(item => item.id === key) || {} : {};
    const requested = mode === "daily" ? (defaultSpreads.find(spread => spread.positions.length === 1) || { id: "", title: "今日单牌", positions: [{ name: "今日提示", meaning: "记录今日关注的主题" }] }) :
      mode === "reading-spread" ? spreads().find(spread => spread.id === key) : null;
    const slots = row.id ? state.readingCards.filter(slot => slot.readingId === row.id) : requested?.positions || [{ name: "牌位 1" }];
    const spreadId = row.spreadId || requested?.id || "";
    showForm(row.id ? "编辑实战记录" : mode === "daily" ? "新增今日单牌" : "新建实战占卜", "reading", row.id || "",
      formSection("基本信息", field("占卜主题", "title", row.title || (mode === "daily" ? "今日单牌" : ""), { required: true }) +
        field("占卜日期", "date", row.date || day(), { type: "date", required: true }) +
        field("问题类型", "type", row.type || (mode === "daily" ? "自我探索" : ""), { values: types, placeholder: "选择问题类型", required: true }) +
        field("使用牌阵", "spreadId", spreadId, { values: [["custom", "手动填写"], ...spreadOptions()], placeholder: "选择或手动添加牌位" }) +
        `<div class="wide row-actions">${button("载入所选牌阵的牌位", "apply-spread")}</div>` +
        field("牌阵名称", "spreadTitle", row.spreadTitle || requested?.title, { placeholder: "未选择模板时可填写" }) +
        fields(row, [["核心问题", "question"], ["现实背景", "context"]]) + tagFields(row)) +
      formSection("抽牌与单牌解读", slotEditor(slots)) +
      formSection("整体解读", fields(row, overallFields), false) +
      formSection("后续复盘", field("复盘状态", "reviewStatus", row.reviewStatus || reviewStatuses[0], { values: reviewStatuses }) + fields(row, reviewFields), false));
  }

  function openEditor(action, key) {
    if (["reading", "daily", "reading-spread"].includes(action)) return openReading(key, action);
    if (action === "review") {
      const row = state.readings.find(item => item.id === key);
      if (row) showForm("补充复盘", action, key, formSection(row.title, field("复盘状态", "reviewStatus", row.reviewStatus || reviewStatuses[0], { values: reviewStatuses }) + fields(row, reviewFields)));
    }
    if (action === "study") {
      const row = getStudy(key) || {};
      showForm("学习状态与知识标签", action, key, formSection(named(key), field("学习状态", "status", row.status || "学习中", { values: studyStatuses, required: true }) + tagFields(row)));
    }
    if (action === "meaning") {
      const row = getMeaning(key) || {};
      const card = byCard.get(key);
      showForm(row.id ? "编辑个人牌义" : "添加塔罗牌义", action, key,
        formSection("卡牌与参考资料", field("塔罗牌", "cardId", key, { values: cardOptions(), required: true, placeholder: "请选择塔罗牌", disabled: Boolean(card) }) +
          field("牌义成熟度", "maturity", row.maturity || maturity[0], { values: maturity }) +
          `<p class="wide editor-reference" id="meaning-reference">${card ? lines(card.theme) : "选择一张塔罗牌查看参考主题。"}</p>` +
          fields(row, [["教材或传统体系中的标准牌义", "standard"], ["教材与参考来源", "source"]]) + tagFields(row)) +
        formSection("个人观察与领域牌义", fields(row, meaningFields)) +
        formSection("牌义修正", fields(row, [["过去的理解", "previous"], ["后来发现的问题", "correction"], ["新的解释", "revision"]]), false));
    }
    if (action === "spread") {
      const row = state.spreads.find(item => item.id === key);
      const source = row || defaultSpreads.find(item => item.id === key) || {};
      showForm(row ? "编辑自定义牌阵" : "新建自定义牌阵", action, row?.id || "",
        formSection("牌阵资料", field("牌阵名称", "title", row?.title || (source.title ? `${source.title} · 自定义` : ""), { required: true, wide: true }) + tagFields(row || {})) +
        formSection("设置牌位", slotEditor(source.positions || [{ name: "牌位 1" }], true)));
    }
    if (action === "astro-note" || action === "astro-topic") {
      const topic = action === "astro-topic" ? byTopic.get(key) : null;
      const row = (topic ? getTopic(key) : state.astrology.find(item => item.id === key)) || {};
      showForm(row.id ? "编辑占星笔记" : "新建占星笔记", action, topic?.id || row.id || "",
        formSection("笔记信息", field("知识点名称", "title", row.title || topic?.title, { required: true, disabled: Boolean(topic) }) +
          field("知识分类", "group", row.group || topic?.group || (astroGroups.includes(key) ? key : astroGroups[0]), { values: astroGroups.slice(0, 5), disabled: Boolean(topic) }) +
          field("学习状态", "status", row.status || "学习中", { values: astroStatuses }) + tagFields(row)) +
        formSection("笔记正文", fields(row, astroFields)));
    }
    if (action === "chart") {
      const row = state.charts.find(item => item.id === key) || {};
      showForm(row.id ? "编辑星盘记录" : "新建星盘记录", action, row.id || "",
        formSection("案例信息", field("案例标题", "title", row.title, { required: true }) +
          field("日期", "date", row.date || day(), { type: "date", required: true }) +
          field("记录类别", "kind", row.kind || (key === "本命星盘" ? key : "练习案例"), { values: ["本命星盘", "练习案例"] }) +
          field("案例类型", "type", row.type, { placeholder: "例如：本命盘、行运、合盘" }) +
          `<label class="field wide"><span>星盘图片</span><input type="file" name="image" accept="image/jpeg,image/png,image/webp"><small>支持 JPG、PNG 与 WebP。保存前会压缩图片。</small></label>
          ${row.image || row.imageRef ? '<label class="wide"><input type="checkbox" name="clearImage"> 移除已保存的图片</label>' : ""}` + tagFields(row)) +
        formSection("本命星盘与解读", [["太阳星座", "sun"], ["月亮星座", "moon"], ["上升星座", "rising"], ["命主星", "ruler"]].map(([label, name]) => field(label, name, row[name])).join("") + fields(row, chartFields)));
    }
    if (action === "tag") {
      const row = state.tags.find(item => item.id === key) || {};
      showForm(row.id ? "编辑标签" : "新建自定义标签", action, key,
        formSection("标签资料", field("标签名称", "title", row.title, { required: true }) + field("说明", "description", row.description, { type: "textarea" })));
    }
    if (action === "plan") {
      const row = state.plans.find(item => item.id === key) || {};
      showForm(row.id ? "编辑学习任务" : "新建学习任务", action, key,
        formSection("任务内容", field("学习主题", "title", row.title, { required: true }) + field("学习日期", "date", row.date || day(), { type: "date", required: true }) +
          field("学习状态", "status", row.status || "待开始", { values: ["待开始", "进行中", "已完成", "待复习"] }) + fields(row, [["学习心得", "reflection"], ["待复习内容", "review"]]) + tagFields(row)));
    }
    if (action === "resource") {
      const row = state.resources.find(item => item.id === key) || {};
      showForm(row.id ? "编辑资料" : "添加学习资料", action, key,
        formSection("资料信息", field("名称", "title", row.title, { required: true }) + field("来源", "source", row.source) +
          field("链接", "url", row.url, { type: "url", placeholder: "https://" }) + field("分类", "category", row.category, { values: ["书籍", "论文", "网站", "视频", "其他"] }) +
          field("关键词", "keywords", row.keywords) + field("阅读状态", "status", row.status || "待读", { values: ["待读", "阅读中", "已读", "待复习"] }) +
          field("学习心得", "reflection", row.reflection, { type: "textarea" }) + tagFields(row)));
    }
  }

  function formValues(form) {
    const data = new FormData(form);
    const values = Object.fromEntries([...data.entries()].filter(([key, value]) => !key.startsWith("slot-") && key !== "tagIds" && typeof value === "string").map(([key, value]) => [key, value.trim()]));
    if (form.querySelector("[name=tagIds]")) values.tagIds = data.getAll("tagIds");
    return values;
  }

  function slotValues(form) {
    return [...form.querySelectorAll("[data-position]")].map(slot => {
      const values = Object.fromEntries([...slot.querySelectorAll("[name^='slot-']")].map(input => [input.name.slice(5), input.value.trim()]));
      if (!values.name) throw new Error("请填写每一个牌位的名称。");
      return { ...values, id: slot.dataset.id || uuid("slot") };
    });
  }

  function replace(rows, row) {
    return rows.some(item => item.id === row.id) ? rows.map(item => item.id === row.id ? row : item) : [...rows, row];
  }

  async function compressImage(file) {
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) throw new Error("请选择 JPG、PNG 或 WebP 图片。");
    if (file.size > 30 * 1024 * 1024) throw new Error("请先将星盘图片缩小到 30 MB 以下。");
    const image = await createImageBitmap(file).catch(() => { throw new Error("无法读取这张星盘图片。"); });
    const canvas = document.createElement("canvas");
    try {
      let scale = Math.min(1, 1800 / Math.max(image.width, image.height));
      for (let attempt = 0; attempt < 5; attempt += 1) {
        canvas.width = Math.max(1, Math.round(image.width * scale));
        canvas.height = Math.max(1, Math.round(image.height * scale));
        const context = canvas.getContext("2d");
        context.fillStyle = "#fff";
        context.fillRect(0, 0, canvas.width, canvas.height);
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        const result = canvas.toDataURL("image/jpeg", 0.9 - attempt * 0.07);
        if (imagePattern.test(result) && result.length <= 1398200) return result;
        scale *= 0.8;
      }
      throw new Error("压缩后的图片仍然过大，请先缩小尺寸。");
    } finally { image.close(); }
  }

  async function saveForm(form) {
    const action = form.dataset.edit;
    const key = form.dataset.key;
    const values = formValues(form);
    const now = timestamp();
    const next = { ...state };
    if (action === 'save-note') return saveNote(form,key,values,now);
    const tableName = { reading: "readings", review: "readings", study: "study", meaning: "meanings", spread: "spreads", "astro-note": "astrology", "astro-topic": "astrology", chart: "charts", tag: "tags", plan: "plans", resource: "resources" }[action];
    let existing = state[tableName].find(row => row.id === key);
    if (action === "study") {
      values.cardId = key;
      existing = getStudy(key);
    }
    if (action === "meaning") {
      values.cardId = key || values.cardId;
      existing = getMeaning(values.cardId);
      if (!key && existing) throw new Error("这张牌已有一条个人牌义。请在该牌的详情页编辑原记录。");
    }
    if (action === "astro-topic") {
      const topic = byTopic.get(key);
      values.topicId = key;
      values.title = topic.title;
      values.group = topic.group;
      existing = getTopic(key);
    }
    if ("title" in values && !values.title) throw new Error("请填写名称或标题。");
    if (action === "tag" && state.tags.some(row => row.id !== existing?.id && row.title.toLowerCase() === values.title.toLowerCase())) throw new Error("已存在同名标签。");
    const row = { ...existing, ...values, id: existing?.id || uuid(action), createdAt: existing?.createdAt || now, updatedAt: now };
    if (action === "reading") {
      const slots = slotValues(form);
      if (!slots.length || slots.some(slot => !slot.cardId)) throw new Error("至少添加一个牌位，并为每个牌位选择塔罗牌。");
      const template = spreads().find(spread => spread.id === row.spreadId);
      row.spreadId = template?.id || "";
      if (template && existing?.spreadId !== template.id && row.spreadTitle === existing?.spreadTitle) row.spreadTitle = template.title;
      row.spreadTitle ||= template?.title || "自定义牌位";
      next.readingCards = state.readingCards.filter(slot => slot.readingId !== row.id).concat(slots.map(slot => ({ ...slot, readingId: row.id })));
    }
    if (action === "spread") {
      row.positions = slotValues(form).map(({ name, meaning }) => ({ name, meaning }));
      if (!row.positions.length) throw new Error("牌阵至少需要一个牌位。");
    }
    if (action === "chart") {
      const file = form.elements.image.files[0];
      if (values.clearImage || file) {
        delete row.image;
        delete row.imageRef;
      }
      delete row.clearImage;
      if (file) row.image = await compressImage(file);
    }
    if (action === "resource" && row.url && !safeExternal(row.url)) throw new Error("资料链接应以 http:// 或 https:// 开头。");
    next[tableName] = replace(state[tableName], row);
    await commit(next);
    const destinations = {
      reading: ["journal", "record", row.id], review: ["journal", "record", row.id],
      study: ["tarot", "card", row.cardId], meaning: ["meanings", "card", row.cardId],
      spread: ["journal", "spreads"], "astro-note": ["astro", "note", row.id], "astro-topic": ["astro", "topic", row.topicId],
      chart: ["astro", "chart", row.id], tag: ["archive", "tag", row.id], plan: ["archive", "plans"], resource: ["archive", "resources"],
    };
    closeDialog();
    go(...destinations[action]);
    toast("已保存到档案。");
  }
  function closeDialog() {
    if (modal.open) modal.close();
  }

  function searchDialog() {
    showDialog("搜索档案馆", `<div class="modal-body"><label class="field"><span>关键词</span><input id="modal-query" type="search" placeholder="搜索牌名、案例或知识点" autocomplete="off"></label><div id="modal-results">${results("")}</div></div>
      <footer class="modal-footer"><div class="row-actions">${button("在知识档案查看", "full-search")}</div></footer>`);
    document.querySelector("#modal-query").focus();
  }

  async function exportBackup() {
    const payload = onGoogle ? await remote("exportArchive") : { state, revision };
    const file = new Blob([JSON.stringify({ format: "arcana-archive", version: 1, exportedAt: timestamp(), ...payload }, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(file);
    const a = document.createElement("a");
    a.href = url;
    a.download = `arcana-archive-${day()}-v${payload.revision}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    toast("已导出档案备份。");
  }

  function mergeBackup(source, overwrite) {
    const next = { ...state };
    const compareKey = {
      study: row => row.cardId,
      meanings: row => row.cardId,
      astrology: row => row.topicId || row.id,
    };
    const importedReadings = new Set();
    for (const key of collections.filter(item => item !== "readingCards")) {
      const identify = compareKey[key] || (row => row.id);
      const rows = new Map(state[key].map(row => [identify(row), row]));
      for (const row of source[key]) {
        if (!rows.has(identify(row)) || overwrite) {
          rows.set(identify(row), row);
          if (key === "readings") importedReadings.add(row.id);
        }
      }
      next[key] = [...rows.values()];
    }
    next.readingCards = state.readingCards.filter(slot => !importedReadings.has(slot.readingId))
      .concat(source.readingCards.filter(slot => importedReadings.has(slot.readingId)));
    return next;
  }

  let pendingBackup;
  function inspectBackup(source, title) {
    pendingBackup = normalize(source);
    const total = collections.filter(key => key !== "readingCards").reduce((sum, key) => sum + pendingBackup[key].length, 0);
    showForm(title, "restore", "", `<div class="form-grid"><p class="wide">备份包含 ${total} 条记录及 ${pendingBackup.readingCards.length} 个占卜牌位。</p>
      ${field("恢复方式", "restoreMode", "merge", { values: [["merge", "仅导入当前没有的记录"], ["overwrite", "同时用备份替换同编号或同一主题的记录"]], wide: true })}</div>`, "确认恢复");
  }

  async function versions() {
    const db = await database();
    const rows = await new Promise((resolve, reject) => {
      const request = db.transaction("history").objectStore("history").getAllKeys();
      request.onsuccess = () => resolve(request.result.reverse());
      request.onerror = () => reject(request.error);
    });
    showDialog("本机历史版本", `<div class="modal-body"><p>每次保存都保留上一个版本。选择一个版本可查看并恢复其中的记录。</p>
      ${table(["版本", "操作"], rows.map(number => [`版本 ${number}`, button("查看此版本", "restore-version", number)]), "目前还没有历史版本。")}</div>`);
  }

  async function openVersion(key) {
    const db = await database();
    const previous = await new Promise((resolve, reject) => {
      const request = db.transaction("history").objectStore("history").get(Number(key));
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    if (previous) inspectBackup(previous.state, `恢复本机版本 ${key}`);
  }

  function updatePositions() {
    document.querySelectorAll("[data-position]").forEach((element, index) => {
      element.querySelector("legend").textContent = `牌位 ${index + 1}`;
    });
  }

  function loadChartAttachment() {
    const image = document.querySelector("[data-chart-id]");
    if (!onGoogle || !image) return;
    const status = document.querySelector("#chart-image-status");
    remote("loadChartImage", image.dataset.chartId).then(result => {
      const src = typeof result === "string" ? result : result?.image;
      if (!imagePattern.test(src || "")) throw new Error("没有找到私有星盘图片。");
      if (image.isConnected) {
        image.src = src;
        status.hidden = true;
      }
    }).catch(error => { if (status.isConnected) status.textContent = error.message; });
  }

  document.addEventListener("click", async event => {
    const routeLink = event.target.closest("a[href^='#']");
    if (routeLink?.classList.contains("skip-link")) {
      event.preventDefault();
      view.focus();
      return;
    }
    if (routeLink && routeLink.getAttribute("href") !== "#view" && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
      if (modal.contains(routeLink)) closeDialog();
      if (onGoogle) {
        event.preventDefault();
        go(...routeLink.hash.slice(1).split("/").map(decodeURIComponent));
      }
      return;
    }
    const target = event.target.closest("[data-action]");
    if (!target || !state) return;
    const { action, key } = target.dataset;
    try {
      if (action === 'new-note') return editNote(null,key);
      if (['edit-note','download-note','delete-note'].includes(action)) {
        const note = state.studyNotes.find(n => n.id === key);
        if (!note || busy) return;
        if (action === 'edit-note') return editNote(note,note.cardId);
        if (action === 'download-note') return downloadNote(note);
        if (!confirm('确定删除这篇笔记吗？此操作不可撤销。')) return;
        await commit({...state,studyNotes:state.studyNotes.filter(n => n.id !== key)});
        go('tarot','card',note.cardId);
        return;
      }
      if (action === "close") {
        if (!busy) closeDialog();
      } else if (action === "search") searchDialog();
      else if (action === "full-search") {
        archiveQuery = document.querySelector("#modal-query").value;
        closeDialog();
        go("archive");
      } else if (action === "add-position") {
        const list = document.querySelector("#position-list");
        list.insertAdjacentHTML("beforeend", position({ name: `牌位 ${list.children.length + 1}` }, list.dataset.simple === "true"));
        list.lastElementChild.querySelector("[name='slot-name']").focus();
        updatePositions();
      } else if (action === "remove-position") {
        target.closest("[data-position]").remove();
        updatePositions();
      } else if (action === "apply-spread") {
        const form = target.closest("form");
        const spread = spreads().find(item => item.id === form.elements.spreadId.value);
        if (!spread) throw new Error("请先选择一套牌阵。");
        const previous = slotValues(form);
        const list = document.querySelector("#position-list");
        if (previous.some(slot => slot.cardId) && !window.confirm("载入模板会重新排列未保存的牌位。要继续吗？")) return;
        list.innerHTML = spread.positions.map(slot => position(slot)).join("");
        form.elements.spreadTitle.value = spread.title;
        updatePositions();
      } else if (action === "export") {
        target.disabled = true;
        try { await exportBackup(); } finally { target.disabled = false; }
      } else if (action === "import") document.querySelector("#import-file").click();
      else if (action === "versions") await versions();
      else if (action === "restore-version") await openVersion(key);
      else {
        openEditor(action, key);
        updatePositions();
      }
    } catch (error) { toast(error.message); }
  });

  function updateSearchInput(event) {
    if (event.isComposing) return;
    const target = event.target;
    if (target.matches("[data-filter]")) {
      activeFilters[target.dataset.filter] = target.value;
      const caret = target.type === "search" ? target.selectionStart : null;
      render();
      const replacement = view.querySelector(`[data-filter="${target.dataset.filter}"]`);
      replacement?.focus({ preventScroll: true });
      if (caret !== null) replacement?.setSelectionRange(caret, caret);
    }
    if (target.id === "archive-query") {
      archiveQuery = target.value;
      document.querySelector("#search-results").innerHTML = results(archiveQuery);
    }
    if (target.id === "modal-query") document.querySelector("#modal-results").innerHTML = results(target.value);
  }
  document.addEventListener("input", updateSearchInput);
  document.addEventListener("compositionend", updateSearchInput);

  document.addEventListener("change", async event => {
    const target = event.target;
    if (target.matches("form[data-edit='meaning'] select[name='cardId']")) {
      const card = byCard.get(target.value);
      document.querySelector("#meaning-reference").textContent = card?.theme || "选择一张塔罗牌查看参考主题。";
    }
    if (target.id !== "import-file") return;
    const file = target.files[0];
    target.value = "";
    if (!file) return;
    try {
      if (file.size > 100 * 1024 * 1024) throw new Error("请使用 100 MB 以下的备份文件。");
      const backup = JSON.parse(await file.text());
      if (backup.format !== "arcana-archive" || backup.version !== 1) throw new Error("请使用秘仪档案馆导出的 JSON 备份。");
      inspectBackup(backup.state, "从备份恢复");
    } catch (error) { toast(error.message); }
  });

  document.addEventListener("submit", async event => {
    const form = event.target.closest("form[data-edit]");
    if (!form) return;
    event.preventDefault();
    if (busy) return;
    busy = true;
    const submit = form.querySelector("[type=submit]");
    const errorNode = form.querySelector(".form-error");
    submit.disabled = true;
    errorNode.hidden = true;
    try {
      if (form.dataset.edit === "restore") {
        await commit(mergeBackup(pendingBackup, form.elements.restoreMode.value === "overwrite"));
        pendingBackup = null;
        closeDialog();
        go("archive", "backup");
        toast("备份记录已恢复。");
      } else await saveForm(form);
    } catch (error) {
      errorNode.textContent = error.message || "保存失败，请重试。";
      errorNode.hidden = false;
    } finally {
      busy = false;
      submit.disabled = false;
    }
  });

  document.addEventListener("invalid", event => {
    const details = event.target.closest("details");
    if (details) details.open = true;
  }, true);

  document.addEventListener("error", event => {
    if (event.target.matches?.(".card-art img")) event.target.hidden = true;
  }, true);

  modal.addEventListener("cancel", event => { if (busy) event.preventDefault(); });
  modal.addEventListener("close", () => { if (opener?.isConnected) opener.focus(); });
  window.addEventListener("hashchange", () => {
    if (location.hash !== "#view") readRoute(location.hash, true);
  });
  document.addEventListener("keydown", event => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k" && state && !modal.open) {
      event.preventDefault();
      searchDialog();
    }
  });

  async function start() {
    document.querySelectorAll("[data-icon]").forEach(node => { node.innerHTML = icon(node.dataset.icon, 17); });
    try {
      const loaded = await loadArchive();
      state = normalize(loaded.state);
      revision = loaded.revision;
      document.querySelector("#storage-status").textContent = onGoogle ? "私人 Google 档案" : "本机私有";
      if (onGoogle && window.google.script.url) {
        readRoute(location.hash);
        try { window.google.script.history?.setChangeHandler(event => readRoute(event.location.hash || event.location.parameter?.page || "home", true)); } catch { /* The route can still render inside an embed. */ }
        try { window.google.script.url.getLocation(target => readRoute(target.hash || target.parameter?.page || "home")); } catch { /* Keep the current route. */ }
      } else readRoute(location.hash);
    } catch (error) {
      document.querySelector("#storage-status").textContent = "档案读取失败";
      view.innerHTML = `<section class="detail-section" role="alert"><h1>无法读取档案</h1><p>${e(error.message)}</p><p>请确认浏览器允许本机存储，或使用档案所有者的 Google 账号重新打开。</p></section>`;
    }
  }

  start();
})();


