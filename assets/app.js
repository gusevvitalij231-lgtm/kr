import { getRoute, orderScenes, searchStories, prepareCatalog } from "./catalog.js";

const main = document.querySelector("main");
const navigation = document.querySelector(".navigation");
const unknown = "Нет данных";
const sourceTypes = { fan: "Фанатский гайд", official: "Официальный источник", game: "Материал игры", poll: "Опрос" };
const sceneStatuses = { sourced: "По источнику", unchecked: "Требует проверки", demo: "Тестовая запись" };
const routeTypes = { limited: "Особая ветка", encounter: "Отдельный эпизод" };
const sceneMarks = { watched: "Просмотрено", bought: "Куплено" };
const markPrefix = "romance-club:scene:";
const sessionMarks = new Map();
const profileFields = [
  ["age", "Возраст", value => typeof value === "number" ? `${value} г.` : value],
  ["height", "Рост", value => `${value} см`],
  ["birthday", "День рождения"],
  ["zodiac", "Знак зодиака"],
  ["origin", "Происхождение"]
];
let catalog;

const entities = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const h = value => String(value ?? "").replace(/[&<>"']/g, character => entities[character]);
const icon = value => `<span aria-hidden="true">${value}</span>`;
const storiesHref = "#/";
const storyHref = id => `#/stories/${encodeURIComponent(id)}`;
const characterHref = id => `#/favorites/${encodeURIComponent(id)}`;

function compareHref(left = "", right = "") {
  const params = new URLSearchParams();
  if (left) params.set("left", left);
  if (right) params.set("right", right);
  return `#/compare${params.size ? `?${params}` : ""}`;
}

function safeUrl(value) {
  if (typeof value !== "string") return "";
  try {
    const url = new URL(value, document.baseURI);
    if (url.protocol === "https:" || url.protocol === "http:") return h(url.href);
  } catch {
    return "";
  }
  return "";
}

function countText(count, words) {
  const rule = new Intl.PluralRules("ru").select(count);
  return `${count} ${words[{ one: 0, few: 1, many: 2 }[rule] ?? 2]}`;
}

const storyCount = count => countText(count, ["история", "истории", "историй"]);
const characterCount = count => countText(count, ["фаворит", "фаворита", "фаворитов"]);
const seasonCount = count => countText(count, ["сезон", "сезона", "сезонов"]);
const sceneCount = count => countText(count, ["сцена", "сцены", "сцен"]);

function citations(ids = []) {
  const sources = [...new Set(ids)].map(id => catalog.sources[id]).filter(source => source && safeUrl(source.url));
  if (!sources.length) return "";
  return `<ul class="citations" aria-label="Источники">${sources.map(source =>
    `<li><a href="${safeUrl(source.url)}" target="_blank" rel="noopener noreferrer">${h(source.label)} ${icon("↗")}</a>
      <span class="source-type">${h(sourceTypes[source.type] ?? "Источник")}</span></li>`
  ).join("")}</ul>`;
}

function fact(item, format = value => value) {
  if (item?.value == null) return `<span class="unknown">${unknown}</span>`;
  return `${h(format(item.value))}${citations(item.sources)}`;
}

function episode(item) {
  if (!item) return `<span class="unknown">${unknown}</span>`;
  return `${h(item.season)} сезон, ${h(item.episode)} серия${citations(item.sources)}`;
}

function art(story, className = "") {
  const image = safeUrl(story.cover);
  return `<div class="art theme-${h(story.theme)} ${className}" aria-hidden="true">
    <span class="art-fallback">✧</span>${image ? `<img src="${image}" alt="" decoding="async" loading="lazy" referrerpolicy="no-referrer">` : ""}
  </div>`;
}

function portrait(character, className = "") {
  const image = safeUrl(character.portrait);
  const monogram = [...character.name][0].toLocaleUpperCase("ru");
  return `<div class="portrait tone-${h(character.tone)} ${className}">
    <span class="portrait-monogram" aria-hidden="true">${h(monogram)}</span>
    ${image ? `<img src="${image}" alt="Портрет — ${h(character.name)}" decoding="async" loading="lazy" referrerpolicy="no-referrer">` : ""}
  </div>`;
}

function tags(ids = []) {
  const names = ids.map(id => catalog.tags[id]).filter(Boolean);
  return names.length
    ? `<ul class="tags" aria-label="Субъективные теги ветки">${names.map(name => `<li>${h(name)}</li>`).join("")}</ul>`
    : `<span class="unknown">${unknown}</span>`;
}

function breadcrumbs(items) {
  return `<nav class="crumbs" aria-label="Хлебные крошки"><ol>
    <li><a href="${storiesHref}">Истории</a></li>
    ${items.map(([label, href]) => `<li>${href ? `<a href="${href}">${h(label)}</a>` : `<span aria-current="page">${h(label)}</span>`}</li>`).join("")}
  </ol></nav>`;
}

function storyCard(story) {
  return `<article class="story-card">
    <a class="story-link" href="${storyHref(story.id)}">
      <div class="story-cover">${art(story)}<span class="genre-chip">${h(story.genre)}</span></div>
      <div class="story-body">
        <p class="story-meta">${icon("✓")} Завершена <span aria-hidden="true">·</span> ${seasonCount(story.seasons)}</p>
        <h3>${h(story.title)}</h3>
        <p class="story-description">${h(story.description)}</p>
        <div class="story-bottom"><span>${characterCount(catalog.byStory.get(story.id)?.length ?? 0)}</span>
          <span class="circle-arrow" aria-hidden="true">↗</span></div>
      </div>
    </a>
  </article>`;
}

function fillStories(query = "") {
  const stories = searchStories(catalog.stories, query);
  document.querySelector("#search-result").textContent = storyCount(stories.length);
  document.querySelector("#story-grid").innerHTML = stories.map(storyCard).join("");
  document.querySelector("#no-stories").hidden = stories.length > 0;
  document.querySelector("#clear-search").hidden = !query;
}

function homePage() {
  main.innerHTML = `<section class="hero" aria-labelledby="hero-title">
    <div class="hero-content">
      <p class="eyebrow hero-label">${icon("✧")} Личная энциклопедия</p>
      <h1 id="hero-title">Истории, где<br>выбирает <em>сердце</em>.</h1>
      <p>Завершённые новеллы «Клуба Романтики», их фавориты и моменты, которые меняют отношения.</p>
      <button class="button button-primary hero-button" type="button" data-jump="catalog">Открыть каталог ${icon("↓")}</button>
    </div>
  </section>
  <section id="catalog" class="catalog" aria-labelledby="catalog-title" tabindex="-1">
    <div class="catalog-heading">
      <div class="catalog-title"><h2 id="catalog-title">Завершённые истории</h2><span id="search-result" class="result-pill" aria-live="polite"></span></div>
      <div class="search-wrap">
        <label class="sr-only" for="story-search">Поиск по названию истории</label>
        <span class="search-icon" aria-hidden="true"></span>
        <input id="story-search" type="search" placeholder="Поиск по названию" autocomplete="off">
        <button id="clear-search" class="clear-search" type="button" aria-label="Очистить поиск" hidden>×</button>
      </div>
    </div>
    <div id="story-grid" class="story-grid"></div>
    <div id="no-stories" class="notice" hidden><h3>Истории не найдены</h3><p>Попробуйте другое название или сократите запрос.</p></div>
  </section>
  <aside class="compare-banner">
    <div class="banner-mark" aria-hidden="true">⇄</div>
    <div><h2>Кого выбирает сердце?</h2><p>Поставьте рядом двух фаворитов и сравните их характеры и романтические ветки.</p></div>
    <a class="button button-outline" href="#/compare">Сравнить фаворитов ${icon("↗")}</a>
  </aside>`;
  const search = document.querySelector("#story-search");
  search.addEventListener("input", () => fillStories(search.value));
  document.querySelector("#clear-search").addEventListener("click", () => {
    search.value = "";
    fillStories();
    search.focus();
  });
  fillStories();
}

function characterCard(character) {
  const routeType = routeTypes[character.routeType];
  return `<article class="character-card">
    <a href="${characterHref(character.id)}">
      ${portrait(character, "card-portrait")}
      <div class="character-body">
        <div><h3>${h(character.name)}</h3><p>${h(character.subtitle)}</p>${routeType ? `<p class="route-label">${routeType}</p>` : ""}</div>
        <span class="circle-arrow" aria-hidden="true">↗</span>
      </div>
    </a>
  </article>`;
}

function storyPage(story) {
  const characters = catalog.byStory.get(story.id) ?? [];
  main.innerHTML = `${breadcrumbs([[story.title]])}
    <section class="story-hero">
      <div class="story-hero-copy">
        <p class="eyebrow">${h(story.genre)} <span aria-hidden="true">·</span> ${seasonCount(story.seasons)}</p>
        <h1>${h(story.title)}</h1>
        <p class="lead">${h(story.description)}</p>
        ${citations([...story.sources ?? [], story.coverSource].filter(Boolean))}
      </div>
      ${art(story, "detail-art")}
    </section>
    <section class="section-block" aria-labelledby="favorites-title">
      <div class="catalog-title"><h2 id="favorites-title">Фавориты истории</h2><span class="result-pill">${characterCount(characters.length)}</span></div>
      ${characters.length ? `<div class="character-grid">${characters.map(characterCard).join("")}</div>`
        : `<p class="notice">Для этой истории ещё нет профилей.</p>`}
    </section>`;
}

function profilePlot(plot = {}) {
  return `<dl class="fact-grid">
      <div><dt>Первое появление</dt><dd>${episode(plot.appearance)}</dd></div>
      <div><dt>Первое романтическое взаимодействие</dt><dd>${episode(plot.firstRomance)}</dd></div>
      ${plot.romanceMilestone ? `<div><dt>${h(plot.romanceMilestone.label)}</dt><dd>${episode(plot.romanceMilestone)}</dd></div>` : ""}
      <div><dt>Особенности характера</dt><dd>${fact(plot.traits)}</dd></div>
      <div><dt>Интересы и предпочтения</dt><dd>${fact(plot.interests)}</dd></div>
    </dl>
    ${plot.facts?.length ? `<h3 class="subheading">Факты и особенности</h3><ul class="fact-list">${plot.facts.map(item => `<li>${fact(item)}</li>`).join("")}</ul>` : ""}`;
}

function profileRomance(romance = {}) {
  const details = [
    ["Отношения с героиней", romance.description],
    ["Поведение в отношениях", romance.behavior],
    ["Особенности ветки", romance.features]
  ];
  return `<p class="muted note">Описание ветки и поведения — редакционная интерпретация по источникам.</p>
    <dl class="fact-grid romance-details">${details.map(([label, value]) => `<div><dt>${label}</dt><dd>${value ? h(value) : `<span class="unknown">${unknown}</span>`}</dd></div>`).join("")}</dl>
    ${citations(romance.sources)}
    <h3 class="subheading">Теги ветки</h3>
    <p class="muted note">Субъективные характеристики романтической линии.</p>
    ${tags(romance.tags)}`;
}

function markKey(sceneId, mark) {
  return `${markPrefix}${sceneId}:${mark}`;
}

function readSceneMark(sceneId, mark) {
  const key = markKey(sceneId, mark);
  if (sessionMarks.has(key)) return sessionMarks.get(key);
  try {
    return localStorage.getItem(key) === "1";
  } catch {
    return false;
  }
}

function writeSceneMark(sceneId, mark, checked) {
  const key = markKey(sceneId, mark);
  try {
    if (checked) localStorage.setItem(key, "1");
    else localStorage.removeItem(key);
    sessionMarks.delete(key);
    return true;
  } catch {
    sessionMarks.set(key, checked);
    return false;
  }
}

function updateMarkSummary() {
  const summary = main.querySelector("#scene-mark-summary");
  if (!summary) return;
  const inputs = [...main.querySelectorAll("input[data-scene-mark]")];
  const counts = Object.entries(sceneMarks).map(([mark, label]) => {
    const group = inputs.filter(input => input.dataset.sceneMark === mark);
    return `${label} ${group.filter(input => input.checked).length} из ${group.length}`;
  });
  summary.textContent = counts.join(" · ");
}

function sceneTimeline(character) {
  const scenes = orderScenes(catalog.byCharacter.get(character.id) ?? []);
  const coverage = catalog.coverage[character.id];
  const statusText = coverage?.status === "complete"
    ? "Полнота списка проверена по указанным источникам."
    : "Подборка известных сцен. Полнота списка ещё не проверена.";
  if (!scenes.length) return '<p class="muted">Алмазные сцены ещё не занесены в энциклопедию.</p>';
  return `<p class="muted">${statusText}</p>${citations(coverage?.sources)}
    <p id="scene-mark-summary" class="scene-mark-summary" role="status"></p>
    <p id="scene-mark-feedback" class="muted note" role="status" hidden></p>
    <ol class="timeline">${scenes.map(scene => `<li>
      <span class="timeline-dot" aria-hidden="true"></span>
      <div class="scene-card">
        <div class="scene-top">
          <div><p class="eyebrow scene-episode">${h(scene.season)} сезон <span aria-hidden="true">·</span> ${h(scene.episode)} серия</p>
          <h3>${h(scene.title)}</h3></div>
          <span class="diamond-price">${icon("◇")} ${scene.diamonds == null ? "Цена неизвестна" : countText(scene.diamonds, ["алмаз", "алмаза", "алмазов"])}</span>
        </div>
        ${scene.conditions ? `<p><strong>Условия.</strong> ${h(scene.conditions)}</p>` : ""}
        ${scene.consequences ? `<p><strong>Последствия.</strong> ${h(scene.consequences)}</p>` : ""}
        <div class="scene-source"><span class="verification ${scene.status === "sourced" ? "" : "pending"}">${h(sceneStatuses[scene.status] ?? sceneStatuses.unchecked)}</span>
        ${citations(scene.sources)}</div>
        <fieldset class="scene-marks">
          <legend class="sr-only">Отметки сцены «${h(scene.title)}»</legend>
          ${Object.entries(sceneMarks).map(([mark, label]) => `<label>
            <input type="checkbox" data-scene-id="${h(scene.id)}" data-scene-mark="${mark}"${readSceneMark(scene.id, mark) ? " checked" : ""}>
            ${label}
          </label>`).join("")}
        </fieldset>
      </div>
    </li>`).join("")}</ol>`;
}

function profilePopularity(item) {
  if (!item?.sources?.some(id => ["official", "poll"].includes(catalog.sources[id]?.type))) {
    return '<p class="muted">Достоверные результаты опросов или официальная статистика пока не добавлены.</p>';
  }
  return `<p>${h(item.summary)}</p>${item.method ? `<p class="muted">${h(item.method)}</p>` : ""}${citations(item.sources)}`;
}

function profilePage(character) {
  const story = catalog.storyById.get(character.storyId);
  main.innerHTML = `${breadcrumbs([[story.title, storyHref(story.id)], [character.name]])}
    <section class="profile-hero">
      ${portrait(character, "profile-portrait")}
      <div class="profile-intro">
        <p class="eyebrow">${h(story.title)}</p>
        <h1>${h(character.name)}</h1>
        <p class="lead">${h(character.subtitle)}${routeTypes[character.routeType] ? ` · ${routeTypes[character.routeType]}` : ""}</p>
        ${citations([...character.sources ?? [], character.portraitSource].filter(Boolean))}
        <a class="button button-primary" href="${compareHref(character.id)}">${icon("⇄")} Добавить к сравнению</a>
      </div>
    </section>
    <div class="profile-layout">
      <nav class="section-nav" aria-label="Разделы профиля">
        <button type="button" data-jump="about">Основная информация</button>
        <button type="button" data-jump="plot">Сюжет</button>
        <button type="button" data-jump="romance">Романтическая линия</button>
        <button type="button" data-jump="diamonds">Алмазные сцены</button>
        <button type="button" data-jump="popularity">Популярность</button>
      </nav>
      <div class="profile-sections">
        <section id="about" class="panel" tabindex="-1"><h2>Основная информация</h2>
          <dl class="fact-grid">${profileFields.map(([key, label, format]) => `<div><dt>${label}</dt><dd>${fact(character.profile?.[key], format)}</dd></div>`).join("")}</dl>
          ${character.profile?.facts?.length ? `<h3 class="subheading">Интересные факты</h3><ul class="fact-list">${character.profile.facts.map(item => `<li>${fact(item)}</li>`).join("")}</ul>` : ""}
        </section>
        <section id="plot" class="panel" tabindex="-1"><h2>Информация из сюжета</h2><p class="muted note">В профиле могут встречаться спойлеры.</p>${profilePlot(character.plot)}</section>
        <section id="romance" class="panel" tabindex="-1"><h2>Романтическая линия</h2>${profileRomance(character.romance)}</section>
        <section id="diamonds" class="panel" tabindex="-1"><h2>Алмазные взаимодействия</h2>${sceneTimeline(character)}</section>
        <section id="popularity" class="panel" tabindex="-1"><h2>Популярность</h2>${profilePopularity(character.popularity)}</section>
      </div>
    </div>`;
  updateMarkSummary();
}

function selectOptions(selected) {
  return `<option value="">Выберите фаворита</option>${catalog.stories.map(story => {
    const characters = catalog.byStory.get(story.id) ?? [];
    if (!characters.length) return "";
    return `<optgroup label="${h(story.title)}">${characters.map(character =>
      `<option value="${h(character.id)}"${character.id === selected ? " selected" : ""}>${h(character.name)}</option>`
    ).join("")}</optgroup>`;
  }).join("")}`;
}

function comparePortrait(id) {
  const character = catalog.characterById.get(id);
  if (!character) return "";
  return `<a class="compare-person" href="${characterHref(id)}">
    ${portrait(character, "mini-portrait")}
    <div><h2>${h(character.name)}</h2><p>${h(catalog.storyById.get(character.storyId).title)}</p></div>
    ${icon("↗")}</a>`;
}

function comparedScenes(character) {
  const scenes = (catalog.byCharacter.get(character.id) ?? []).filter(scene => scene.status === "sourced");
  return scenes.length ? sceneCount(scenes.length) : `<span class="unknown">${unknown}</span>`;
}

function comparisonTable(left, right) {
  const rows = [
    ...profileFields.map(([field, label, format]) => [label, character => fact(character.profile?.[field], format)]),
    ["Особенности характера", character => fact(character.plot?.traits)],
    ["Теги ветки", character => tags(character.romance?.tags)],
    ["Поведение в отношениях", character => h(character.romance?.behavior ?? unknown)],
    ["Особенности ветки", character => h(character.romance?.features ?? unknown)],
    ["Алмазные сцены по источникам", comparedScenes]
  ];
  return `<table class="comparison-table">
    <caption class="sr-only">Сопоставление характеристик и романтических веток</caption>
    <colgroup><col class="criteria-column"><col><col></colgroup>
    <thead><tr><th scope="col">Параметр</th><th scope="col">${h(left.name)}</th><th scope="col">${h(right.name)}</th></tr></thead>
    <tbody>${rows.map(([label, value]) => `<tr><th scope="row">${label}</th><td>${value(left)}</td><td>${value(right)}</td></tr>`).join("")}</tbody>
  </table>
  <p class="muted note comparison-note">Теги субъективны. Число сцен показывает объём записей со ссылками на источники.</p>`;
}

function comparePage(params) {
  const requestedLeft = params.get("left");
  const requestedRight = params.get("right");
  const left = catalog.characterById.has(requestedLeft) ? requestedLeft : "";
  const right = catalog.characterById.has(requestedRight) && left !== requestedRight ? requestedRight : "";
  main.innerHTML = `${breadcrumbs([["Сравнение"]])}
    <section class="compare-heading"><h1>Сравнение фаворитов</h1>
      <p class="lead">Выберите двух персонажей из любой истории и посмотрите, чем отличаются их романтические ветки.</p>
    </section>
    <div class="compare-selectors">
      <div class="selector-card"><label for="compare-left">Первый фаворит</label>
        <select id="compare-left">${selectOptions(left)}</select><div id="compare-left-person"></div></div>
      <button id="swap" class="swap-button" type="button" aria-label="Поменять фаворитов местами">⇄</button>
      <div class="selector-card"><label for="compare-right">Второй фаворит</label>
        <select id="compare-right">${selectOptions(right)}</select><div id="compare-right-person"></div></div>
    </div>
    <p id="compare-status" class="sr-only" role="status"></p><div id="comparison-result"></div>`;
  const leftSelect = document.querySelector("#compare-left");
  const rightSelect = document.querySelector("#compare-right");
  const swap = document.querySelector("#swap");

  function update(syncUrl) {
    const leftId = leftSelect.value;
    const rightId = rightSelect.value;
    for (const [select, excluded] of [[leftSelect, rightId], [rightSelect, leftId]]) {
      for (const option of select.options) option.disabled = Boolean(excluded) && option.value === excluded;
    }
    document.querySelector("#compare-left-person").innerHTML = comparePortrait(leftId);
    document.querySelector("#compare-right-person").innerHTML = comparePortrait(rightId);
    swap.disabled = !leftId || !rightId;
    const complete = Boolean(leftId && rightId);
    document.querySelector("#comparison-result").innerHTML = complete
      ? comparisonTable(catalog.characterById.get(leftId), catalog.characterById.get(rightId))
      : '<div class="notice compare-empty"><span aria-hidden="true">♡</span><h2>Сравнение появится здесь</h2><p>Выберите двух разных фаворитов.</p></div>';
    document.querySelector("#compare-status").textContent = complete ? "Сравнение обновлено." : "Выберите двух разных фаворитов.";
    if (syncUrl) history.replaceState(null, "", compareHref(leftId, rightId));
  }

  leftSelect.addEventListener("change", () => update(true));
  rightSelect.addEventListener("change", () => update(true));
  swap.addEventListener("click", () => {
    const previousLeft = leftSelect.value;
    leftSelect.value = rightSelect.value;
    rightSelect.value = previousLeft;
    update(true);
  });
  update(false);
}

function missingPage() {
  main.innerHTML = `<div class="notice missing"><h1>Страница не найдена</h1>
    <p>Возможно, история или профиль были переименованы.</p><a class="button button-primary" href="${storiesHref}">К каталогу</a></div>`;
}

function render(focusPage = false) {
  const route = getRoute(window.location.hash);
  const story = route.page === "story" && catalog.storyById.get(route.id);
  const character = route.page === "favorite" && catalog.characterById.get(route.id);
  for (const link of navigation.querySelectorAll("a")) {
    const active = route.page === "compare" ? "compare" : "catalog";
    if (active === link.dataset.nav) link.setAttribute("aria-current", route.page === "home" || active === "compare" ? "page" : "true");
    else link.removeAttribute("aria-current");
  }
  if (route.page === "home") homePage();
  else if (route.page === "compare") comparePage(route.params);
  else if (story) storyPage(story);
  else if (character) profilePage(character);
  else missingPage();
  document.title = route.page === "home" ? "Энциклопедия фаворитов · Romance Club" : `${main.querySelector("h1").textContent} · Romance Club`;
  window.scrollTo({ top: 0, behavior: "instant" });
  if (focusPage) main.focus({ preventScroll: true });
}

document.querySelector(".skip").addEventListener("click", event => {
  event.preventDefault();
  main.focus();
});

main.addEventListener("error", event => {
  if (event.target instanceof HTMLImageElement) event.target.hidden = true;
}, true);

main.addEventListener("click", event => {
  const button = event.target.closest("[data-jump]");
  const section = button && document.getElementById(button.dataset.jump);
  if (section) {
    const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
    section.focus({ preventScroll: true });
    section.scrollIntoView({ behavior: reducedMotion ? "instant" : "smooth" });
  }
});

main.addEventListener("change", event => {
  const input = event.target;
  if (!(input instanceof HTMLInputElement) || !input.matches("[data-scene-mark]")) return;
  const saved = writeSceneMark(input.dataset.sceneId, input.dataset.sceneMark, input.checked);
  const feedback = main.querySelector("#scene-mark-feedback");
  if (!saved) {
    feedback.textContent = "Хранилище браузера недоступно. Отметка сохранена до перезагрузки.";
    feedback.hidden = false;
  }
  updateMarkSummary();
});

window.addEventListener("storage", event => {
  if (event.key !== null && !event.key.startsWith(markPrefix)) return;
  for (const input of main.querySelectorAll("input[data-scene-mark]")) {
    input.checked = readSceneMark(input.dataset.sceneId, input.dataset.sceneMark);
  }
  updateMarkSummary();
});

try {
  const files = ["stories", "characters", "tags", "sources", "interactions"];
  const collections = await Promise.all(files.map(async file => {
    const response = await fetch(new URL(`../data/${file}.json`, import.meta.url));
    if (!response.ok) throw new Error(`${file}.json: HTTP ${response.status}`);
    return response.json();
  }));
  catalog = prepareCatalog(...collections);
  render();
  window.addEventListener("hashchange", () => render(true));
} catch (error) {
  console.error(error);
  main.innerHTML = `<div class="notice missing"><h1>Энциклопедия не загрузилась</h1>
    <p>Откройте сайт через HTTP или HTTPS и проверьте доступность файлов данных.</p>
    <button class="button button-primary" type="button" id="retry">Загрузить снова</button></div>`;
  document.querySelector("#retry").addEventListener("click", () => location.reload());
}
