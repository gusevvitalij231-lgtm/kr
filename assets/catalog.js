export function getRoute(hash) {
  const [path = "", query = ""] = hash.replace(/^#/, "").split(/\?(.*)/s, 2);
  if (path === "/" || path === "") return { page: "home" };
  if (path === "/compare") return { page: "compare", params: new URLSearchParams(query) };
  const match = /^\/(stories|favorites)\/([a-z0-9]+(?:-[a-z0-9]+)*)$/.exec(path);
  if (!match) return { page: "missing" };
  return { page: match[1] === "stories" ? "story" : "favorite", id: match[2] };
}

function normalize(value) {
  return value.normalize("NFKC").toLocaleLowerCase("ru").replaceAll("ё", "е")
    .replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

export function searchStories(stories, query) {
  const words = normalize(query).split(" ").filter(Boolean);
  return stories.filter(story => {
    const title = normalize([story.title, ...(story.aliases ?? [])].join(" "));
    return words.every(word => title.includes(word));
  });
}

export function orderScenes(scenes) {
  return [...scenes].sort((a, b) => a.season - b.season || a.episode - b.episode || a.order - b.order);
}

function groupBy(items, key) {
  const groups = new Map();
  for (const item of items) {
    const id = item[key];
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id).push(item);
  }
  return groups;
}

export function prepareCatalog(allStories, allCharacters, tags, sources, interactions) {
  const stories = allStories.filter(story => story.status === "completed");
  const storyById = new Map(stories.map(story => [story.id, story]));
  const characters = allCharacters.filter(character => storyById.has(character.storyId));
  const sceneLinks = interactions.scenes.flatMap(scene =>
    [scene.characterId, ...(scene.alsoCharacterIds ?? [])].map(characterId => ({ ...scene, characterId }))
  );
  return {
    stories, storyById, tags, sources,
    characterById: new Map(characters.map(character => [character.id, character])),
    byStory: groupBy(characters, "storyId"),
    byCharacter: groupBy(sceneLinks, "characterId"),
    coverage: interactions.coverage
  };
}
