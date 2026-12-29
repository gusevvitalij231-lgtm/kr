import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import { getRoute, orderScenes, prepareCatalog, searchStories } from "../assets/catalog.js";

const root = new URL("../", import.meta.url);
const files = ["stories", "characters", "tags", "sources", "interactions"];
const collections = await Promise.all(files.map(async name =>
  JSON.parse(await readFile(new URL(`data/${name}.json`, root), "utf8"))
));
const [stories, characters, tags, sources, interactions] = collections;
const catalog = prepareCatalog(...collections);
const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const sourceTypes = new Set(["fan", "official", "game", "poll"]);
const sceneStatuses = new Set(["sourced", "unchecked", "demo"]);
const positiveInt = value => Number.isInteger(value) && value > 0;
const definedText = value => typeof value === "string" && Boolean(value.trim());

function ids(items, label) {
  const found = new Set();
  for (const { id } of items) {
    assert.match(id ?? "", slug, `${label}: некорректный id ${id}`);
    assert(!found.has(id), `${label}: повтор id ${id}`);
    found.add(id);
  }
  return found;
}

function checkSources(references, label, required = false) {
  if (!required && references == null) return;
  assert(Array.isArray(references), `${label}: sources должен быть массивом`);
  assert(!required || references.length, `${label}: нужен источник`);
  for (const source of references) assert(Object.hasOwn(sources, source), `${label}: неизвестный источник ${source}`);
}

function checkUrl(url, label) {
  assert(["https:", "http:"].includes(new URL(url).protocol), `${label}: ожидается адрес HTTP или HTTPS`);
}

async function checkImage(value, label) {
  if (value == null) return;
  if (value.startsWith("./assets/") && !value.includes("..") && !value.includes("\\")) {
    await access(new URL(value, root));
  } else {
    checkUrl(value, label);
  }
}

function checkFact(item, label, format = definedText) {
  if (item == null) return;
  assert(format(item.value), `${label}: некорректное значение`);
  checkSources(item.sources, label, true);
}

ids(stories, "Истории");
const characterIds = ids(characters, "Фавориты");
ids(interactions.scenes, "Сцены");
for (const [id, source] of Object.entries(sources)) {
  assert.match(id, slug);
  assert(definedText(source.label) && sourceTypes.has(source.type), `${id}: проверьте название и тип источника`);
  checkUrl(source.url, id);
}
for (const [id, label] of Object.entries(tags)) {
  assert.match(id, slug);
  assert(definedText(label), `${id}: пустой тег`);
}

for (const story of stories) {
  assert(definedText(story.title) && definedText(story.genre) && definedText(story.description), `Заполните карточку ${story.id}`);
  assert(positiveInt(story.seasons), `${story.id}: проверьте число сезонов`);
  if (story.aliases) assert(story.aliases.every(definedText), `${story.id}: проверьте варианты названия`);
  checkSources(story.sources, story.id);
  if (story.coverSource) checkSources([story.coverSource], `${story.id}.coverSource`);
  await checkImage(story.cover, story.id);
  assert.equal(getRoute(`#/stories/${story.id}`).id, story.id);
}

const storyIndex = new Map(stories.map(story => [story.id, story]));
for (const character of characters) {
  const { id, storyId, profile = {}, plot = {}, romance = {}, popularity } = character;
  const story = storyIndex.get(storyId);
  assert(story, `${id}: неизвестная история ${storyId}`);
  assert(definedText(character.name), `${id}: отсутствует имя`);
  assert.equal(getRoute(`#/favorites/${id}`).id, id);
  checkSources(character.sources, id);
  if (character.portraitSource) checkSources([character.portraitSource], `${id}.portraitSource`);
  assert(character.routeType == null || ["limited", "encounter"].includes(character.routeType), `${id}: проверьте тип ветки`);
  await checkImage(character.portrait, id);
  checkFact(profile.age, `${id}.age`, value => positiveInt(value) || definedText(value));
  checkFact(profile.height, `${id}.height`, positiveInt);
  for (const field of ["birthday", "zodiac", "origin"]) checkFact(profile[field], `${id}.${field}`);
  for (const field of ["traits", "interests"]) checkFact(plot[field], `${id}.${field}`);
  for (const item of [...(profile.facts ?? []), ...(plot.facts ?? [])]) checkFact(item, `${id}.facts`);
  if (plot.romanceMilestone) assert(definedText(plot.romanceMilestone.label), `${id}: нужна подпись события`);
  for (const item of [plot.appearance, plot.firstRomance, plot.romanceMilestone].filter(Boolean)) {
    assert(positiveInt(item.season) && item.season <= story.seasons && positiveInt(item.episode), `${id}: некорректный номер серии`);
    checkSources(item.sources, id, true);
  }
  checkSources(romance.sources, `${id}.romance`);
  for (const tag of romance.tags ?? []) assert(Object.hasOwn(tags, tag), `${id}: неизвестный тег ${tag}`);
  if (popularity) {
    assert(definedText(popularity.summary), `${id}: пустое описание популярности`);
    checkSources(popularity.sources, id, true);
    assert(popularity.sources.some(source => ["official", "poll"].includes(sources[source].type)),
      `${id}: нужен официальный источник или опрос`);
  }
}

const sceneSlots = new Set();
const characterIndex = new Map(characters.map(character => [character.id, character]));
for (const scene of interactions.scenes) {
  const character = characterIndex.get(scene.characterId);
  assert(character, `${scene.id}: неизвестный фаворит`);
  const story = storyIndex.get(character.storyId);
  assert([scene.season, scene.episode, scene.order].every(positiveInt) && scene.season <= story.seasons,
    `${scene.id}: проверьте сезон, серию и порядок`);
  assert(scene.diamonds == null || positiveInt(scene.diamonds), `${scene.id}: цена должна быть положительным числом или null`);
  assert(definedText(scene.title) && sceneStatuses.has(scene.status), `${scene.id}: проверьте название и статус`);
  checkSources(scene.sources, scene.id, scene.status === "sourced");
  for (const id of [scene.characterId, ...(scene.alsoCharacterIds ?? [])]) {
    assert(characterIndex.get(id)?.storyId === story.id, `${scene.id}: участники должны принадлежать одной истории`);
    const slot = [id, scene.season, scene.episode, scene.order].join("/");
    assert(!sceneSlots.has(slot), `${scene.id}: две сцены занимают одну позицию ${slot}`);
    sceneSlots.add(slot);
  }
}

for (const [id, entry] of Object.entries(interactions.coverage)) {
  assert(characterIds.has(id) && ["partial", "complete"].includes(entry.status), `${id}: проверьте полноту списка`);
  checkSources(entry.sources, id, entry.status === "complete");
  if (entry.status === "complete") {
    const scenes = catalog.byCharacter.get(id) ?? [];
    assert(scenes.length && scenes.every(scene => scene.status === "sourced"), `${id}: полный список должен состоять из сцен со ссылками`);
  }
}
await checkImage("./assets/images/hero.jpg", "Главная");

assert.deepEqual(getRoute("#/compare?left=mimi&right=rob").params.get("right"), "rob");
assert.equal(getRoute("#/incorrect").page, "missing");
assert.equal(getRoute("#/").page, "home");
assert.deepEqual(searchStories([{ title: "Тёмная легенда" }], "  ЛЕГЕНДА тЕмная  ").map(story => story.title), ["Тёмная легенда"]);
const ordered = orderScenes([{ season: 2, episode: 1, order: 1 }, { season: 1, episode: 3, order: 2 }, { season: 1, episode: 3, order: 1 }]);
assert.deepEqual(ordered.map(scene => [scene.season, scene.episode, scene.order]), [[1, 3, 1], [1, 3, 2], [2, 1, 1]]);
console.log(`Данные и маршруты проверены (${catalog.stories.length} историй, ${catalog.characterById.size} профилей, ${interactions.scenes.length} сцен).`);
