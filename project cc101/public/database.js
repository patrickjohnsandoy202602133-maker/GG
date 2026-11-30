const OPENDOTA = "https://api.opendota.com/api";
const CACHE_TTL = 12 * 60 * 60 * 1000;
const HERO_CACHE_KEY = "dota2hub.opendota.heroes.v3";
const ITEM_CACHE_KEY = "dota2hub.opendota.items.v3";

function readDatabaseCache(key) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const cache = JSON.parse(raw);
    return Array.isArray(cache.data) && Number.isFinite(cache.savedAt) ? cache : null;
  } catch {
    return null;
  }
}

function writeDatabaseCache(key, data) {
  try {
    localStorage.setItem(key, JSON.stringify({ savedAt: Date.now(), data }));
  } catch {
    return false;
  }
  return true;
}

async function requestJson(path) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 25000);
  try {
    const response = await fetch(`${OPENDOTA}/${path}`, {
      signal: controller.signal,
      headers: { Accept: "application/json" }
    });
    if (!response.ok) throw new Error(`OpenDota returned HTTP ${response.status} for ${path}.`);
    return await response.json();
  } catch (error) {
    if (error.name === "AbortError") throw new Error(`OpenDota request timed out for ${path}.`);
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

async function loadCachedDatabase(key, load) {
  const cached = readDatabaseCache(key);
  if (cached && Date.now() - cached.savedAt < CACHE_TTL) {
    return { data: cached.data, cached: true, stale: false };
  }
  try {
    const data = await load();
    writeDatabaseCache(key, data);
    return { data, cached: false, stale: false };
  } catch (error) {
    if (cached) return { data: cached.data, cached: true, stale: true, error };
    throw error;
  }
}

function titleCase(value) {
  return String(value || "")
    .split(/[_\s;]+/)
    .filter(Boolean)
    .map(word => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

function attributeName(value) {
  return ({ str: "Strength", agi: "Agility", int: "Intelligence", all: "Universal" })[value] || "Information unavailable";
}

function abilityAttributeText(attributes) {
  return (attributes || [])
    .filter(attribute => attribute.header && attribute.value !== undefined && !attribute.generated)
    .map(attribute => `${attribute.header} ${Array.isArray(attribute.value) ? attribute.value.join(" / ") : attribute.value}`)
    .join(" · ");
}

function normalizeHero(hero, heroAbilityIndex, abilityIndex) {
  const abilityKeys = heroAbilityIndex[hero.name]?.abilities || [];
  const abilities = abilityKeys
    .filter(key => key !== "generic_hidden")
    .map(key => {
      const ability = abilityIndex[key];
      if (!ability?.dname) return null;
      return {
        name: ability.dname,
        description: ability.desc || "",
        image: assetUrl(ability.img),
        attributes: abilityAttributeText(ability.attrib)
      };
    })
    .filter(Boolean);

  return {
    id: hero.id,
    slug: hero.name.replace(/^npc_dota_hero_/, ""),
    name: hero.localized_name || "Information unavailable",
    attribute: attributeName(hero.primary_attr),
    attack: hero.attack_type || "Information unavailable",
    roles: Array.isArray(hero.roles) ? hero.roles : [],
    complexity: "Information unavailable",
    description: "Information unavailable",
    image: assetUrl(hero.img),
    icon: assetUrl(hero.icon),
    stats: {
      str: hero.base_str,
      strGain: hero.str_gain,
      agi: hero.base_agi,
      agiGain: hero.agi_gain,
      int: hero.base_int,
      intGain: hero.int_gain,
      health: hero.base_health,
      mana: hero.base_mana,
      armor: hero.base_armor,
      attackMin: hero.base_attack_min,
      attackMax: hero.base_attack_max,
      moveSpeed: hero.move_speed,
      attackRange: hero.attack_range
    },
    abilities
  };
}

async function fetchHeroes() {
  const [heroes, heroAbilityIndex, abilityIndex] = await Promise.all([
    requestJson("heroStats"),
    requestJson("constants/hero_abilities"),
    requestJson("constants/abilities")
  ]);
  if (!Array.isArray(heroes) || !heroes.length || !heroAbilityIndex || !abilityIndex) {
    throw new Error("OpenDota returned an unexpected hero data format.");
  }
  return heroes.map(hero => normalizeHero(hero, heroAbilityIndex, abilityIndex))
    .filter(hero => hero.name !== "Information unavailable")
    .sort((a, b) => a.name.localeCompare(b.name));
}

function categoryForItem(itemKey, item) {
  if (item.qual) {
    const labels = {
      component: "Basic / component",
      secret_shop: "Secret Shop",
      consumable: "Consumable",
      "consumable;laning": "Consumable / laning",
      common: "Common",
      rare: "Rare",
      epic: "Epic",
      artifact: "Artifact"
    };
    return labels[item.qual] || titleCase(item.qual);
  }
  return itemKey.startsWith("recipe_") || / recipe$/i.test(item.dname || "")
    ? "Recipe"
    : "Other";
}

function normalizeItem(key, item, allItems) {
  const effects = Array.isArray(item.abilities) ? item.abilities : [];
  const details = effects.map(effect => effect.description).filter(Boolean);
  const notes = Array.isArray(item.notes) ? item.notes.join(" ") : (item.notes || "");
  const hints = Array.isArray(item.hint) ? item.hint.join(" ") : (item.hint || "");
  const attributes = (item.attrib || []).map(attribute => {
    const value = Array.isArray(attribute.value) ? attribute.value.join(" / ") : attribute.value;
    return attribute.display
      ? attribute.display.replace(/\{value\}/g, value ?? "")
      : `${attribute.header || attribute.key || ""} ${value ?? ""}`.trim();
  }).filter(Boolean);
  const components = Array.isArray(item.components)
    ? item.components.map(componentKey => allItems[componentKey]?.dname || "Information unavailable")
    : [];
  const cost = typeof item.cost === "number" && Number.isFinite(item.cost) ? item.cost : null;

  return {
    slug: key,
    name: item.dname || "Information unavailable",
    category: categoryForItem(key, item),
    price: cost,
    description: details[0] || notes || hints || item.lore || "",
    image: assetUrl(item.img),
    abilities: effects.map(effect => ({
      title: effect.title || effect.type || "",
      description: effect.description || ""
    })),
    attributes,
    components,
    notes,
    lore: item.lore || "",
    behavior: item.behavior || "",
    cooldown: item.cd,
    manaCost: item.mc,
    charges: item.charges
  };
}

async function fetchItems() {
  const source = await requestJson("constants/items");
  if (!source || typeof source !== "object" || Array.isArray(source)) {
    throw new Error("OpenDota returned an unexpected item data format.");
  }
  const items = Object.entries(source)
    .filter(([, item]) => item && typeof item === "object")
    .map(([key, item]) => normalizeItem(key, item, source))
    .sort((a, b) => a.name.localeCompare(b.name));
  if (!items.length) throw new Error("OpenDota returned no named items.");
  return items;
}

function showDatabaseStatus(target, text, retry) {
  target.replaceChildren(document.createTextNode(text));
  if (!retry) return;
  const button = document.createElement("button");
  button.type = "button";
  button.className = "api-retry";
  button.textContent = "Retry";
  button.addEventListener("click", retry);
  target.append(" ", button);
}

function setHeroRoleOptions(heroes) {
  const select = document.querySelector("#hero-role");
  if (!select) return;
  const roles = [...new Set(heroes.flatMap(hero => hero.roles))].sort((a, b) => a.localeCompare(b));
  select.replaceChildren(new Option("All roles", "all"), ...roles.map(role => new Option(role, role)));
}

function setItemCategoryOptions(items) {
  const select = document.querySelector("#item-category");
  if (!select) return;
  const categories = [...new Set(items.map(item => item.category))].sort((a, b) => a.localeCompare(b));
  select.replaceChildren(new Option("All categories", "all"), ...categories.map(category => new Option(category, category)));
}

function showLoadState(target, result) {
  if (target?.id === "hero-home-status") {
    target.replaceChildren();
    target.hidden = true;
    return;
  }
  if (result.stale) {
    showDatabaseStatus(target, "Using saved data: OpenDota could not be reached. Retry to refresh.");
  } else if (result.cached) {
    showDatabaseStatus(target, "Data loaded from saved browser data.");
  } else {
    showDatabaseStatus(target, "Data loaded from OpenDota.");
  }
}

let heroesLoading = false;
let itemsLoading = false;

async function refreshHeroes() {
  if (heroesLoading) return;
  heroesLoading = true;
  const status = document.querySelector("#hero-status, #hero-home-status");
  if (!status) {
    heroesLoading = false;
    return;
  }
  if (status.id === "hero-home-status") {
    status.replaceChildren();
    status.hidden = true;
  } else {
  showDatabaseStatus(status, "Loading the complete hero roster and ability data…");
  }
  try {
    const result = await loadCachedDatabase(HERO_CACHE_KEY, fetchHeroes);
    heroData.splice(0, heroData.length, ...result.data);
    setHeroRoleOptions(heroData);
    renderFeaturedHeroes();
    if (document.querySelector("#hero-grid")) renderHeroes();
    showLoadState(status, result);
  } catch (error) {
    heroData.splice(0);
    if (document.querySelector("#featured-heroes")) renderFeaturedHeroes();
    if (document.querySelector("#hero-grid")) renderHeroes();
    showDatabaseStatus(status, `Could not load hero data: ${error.message}`, refreshHeroes);
  } finally {
    heroesLoading = false;
  }
}

async function refreshItems() {
  if (itemsLoading) return;
  itemsLoading = true;
  const status = document.querySelector("#item-status");
  if (!status) {
    itemsLoading = false;
    return;
  }
  showDatabaseStatus(status, "Loading the complete item catalog…");
  try {
    const result = await loadCachedDatabase(ITEM_CACHE_KEY, fetchItems);
    itemData.splice(0, itemData.length, ...result.data);
    setItemCategoryOptions(itemData);
    renderItems();
    showLoadState(status, result);
  } catch (error) {
    itemData.splice(0);
    renderItems();
    showDatabaseStatus(status, `Could not load item data: ${error.message}`, refreshItems);
  } finally {
    itemsLoading = false;
  }
}

if (document.querySelector("#hero-status, #hero-home-status")) refreshHeroes();
if (document.querySelector("#item-status")) refreshItems();
