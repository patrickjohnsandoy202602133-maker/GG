const heroData = [];

const itemData = [];

const imageBase = "https://cdn.cloudflare.steamstatic.com/apps/dota2/images/dota_react/";
const assetUrl = path => path ? new URL(path, "https://cdn.cloudflare.steamstatic.com").href : "";
const heroImage = hero => hero.image || `${imageBase}heroes/${hero.slug}.png`;
const heroRender = hero => `https://cdn.cloudflare.steamstatic.com/apps/dota2/videos/dota_react/heroes/renders/${hero.slug}.png`;
const itemImage = item => item.image || `${imageBase}items/${item.slug}.png`;
function escapeText(value){return String(value).replace(/[&<>"']/g,char=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));}
function imageFallback(image,label,backupUrl=""){
  let backupUsed=false;
  image.classList.add("image-loading");
  image.addEventListener("load",()=>image.classList.remove("image-loading"),{once:true});
  image.onerror=()=>{
    if(backupUrl&&!backupUsed){backupUsed=true;image.src=backupUrl;return;}
    image.onerror=null;
    image.classList.remove("image-loading");
    image.src="data:image/svg+xml;charset=UTF-8,"+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="320" height="200"><rect width="100%" height="100%" fill="#262629"/><text x="50%" y="52%" fill="#c7a86a" font-family="Arial" font-size="16" text-anchor="middle">${label}</text></svg>`);
  };
  if(!image.getAttribute("src"))image.onerror();
  else if(image.complete){if(image.naturalWidth)image.classList.remove("image-loading");else image.onerror();}
}

const featuredNames=["Axe","Crystal Maiden","Juggernaut","Pudge"];
const featuredContainer=document.querySelector("#featured-heroes");
function renderFeaturedHeroes(){
  if(!featuredContainer)return;
  const featured=featuredNames.map(name=>heroData.find(hero=>hero.name===name)).filter(Boolean);
  featuredContainer.innerHTML=featured.map(hero=>`<a class="feature-hero" href="heroes.html?hero=${encodeURIComponent(hero.name)}#hero-directory" aria-label="View ${escapeText(hero.name)} profile"><img src="${heroImage(hero)}" alt="" loading="lazy"><span class="feature-hero-info"><small>${escapeText(hero.attribute)} · ${escapeText(hero.attack)}</small><strong>${escapeText(hero.name)}</strong><span>${escapeText(hero.roles.slice(0,2).join(" / ")||"Information unavailable")}</span></span></a>`).join("");
  featuredContainer.querySelectorAll("img").forEach(img=>imageFallback(img,"HERO"));
}

const heroGrid=document.querySelector("#hero-grid");
const heroSearch=document.querySelector("#hero-search");
const heroAttribute=document.querySelector("#hero-attribute");
const heroRole=document.querySelector("#hero-role");
const heroDetail=document.querySelector("#hero-detail");
const heroSort=document.querySelector("#hero-sort");
let linkedHeroHandled=false;
let currentHeroName=null;
const unavailable="Information unavailable";
function scrollToHeroPanel(panel){
  const top=window.scrollY+panel.getBoundingClientRect().top-100;
  window.scrollTo({top:Math.max(0,top),behavior:"smooth"});
}
function displayValue(value,suffix=""){
  return value===null||value===undefined||value===""?unavailable:`${escapeText(value)}${suffix}`;
}
function displayApiValue(value){
  return value===null||value===undefined||value===false||value===""?unavailable:escapeText(Array.isArray(value)?value.join(" / "):value);
}
function renderHeroes(){
  if(!heroGrid)return;
  const query=heroSearch.value.trim().toLowerCase();
  const list=heroData.filter(hero=>(hero.name.toLowerCase().includes(query)||hero.roles.some(role=>role.toLowerCase().includes(query)))&&(heroAttribute.value==="all"||hero.attribute===heroAttribute.value)&&(heroRole.value==="all"||hero.roles.includes(heroRole.value)));
  list.sort((a,b)=>a.name.localeCompare(b.name)*(heroSort.value==="za"?-1:1));
  document.querySelector("#hero-count").textContent=`${list.length} / ${heroData.length} HEROES`;
  heroGrid.innerHTML=list.length?list.map(hero=>`<button class="hero-tile" type="button" aria-label="View ${escapeText(hero.name)} profile" data-hero="${escapeText(hero.name)}"><img src="${heroImage(hero)}" alt="" loading="lazy" decoding="async"><span class="hero-tile-info"><strong>${escapeText(hero.name)}</strong><span>${escapeText(hero.attribute)} · ${escapeText(hero.roles.slice(0,2).join(" / ")||unavailable)}</span></span></button>`).join(""):`<p class="empty-state">${heroData.length?"No heroes match those filters. Try another name, attribute, or role.":"Hero data has not loaded."}</p>`;
  heroGrid.querySelectorAll("img").forEach(img=>imageFallback(img,"HERO"));
  if(!linkedHeroHandled&&heroData.length){
    const requestedHero=new URLSearchParams(location.search).get("hero");
    const hero=heroData.find(entry=>entry.name===requestedHero);
    if(hero){linkedHeroHandled=true;showHero(hero.name,{navigate:false});}
  }
}
function showHero(name,options={}){
  const h=heroData.find(hero=>hero.name===name);if(!h)return;
  currentHeroName=h.name;
  if(options.navigate!==false){
    const url=new URL(location.href);
    url.searchParams.set("hero",h.name);
    url.hash="hero-detail";
    history.pushState({heroProfile:h.name},"",url);
  }else if(location.hash!=="#hero-detail"){
    const url=new URL(location.href);
    url.hash="hero-detail";
    history.replaceState(history.state,"",url);
  }
  const heroIndex=heroData.findIndex(hero=>hero.name===h.name);
  const previousHero=heroData[(heroIndex-1+heroData.length)%heroData.length];
  const nextHero=heroData[(heroIndex+1)%heroData.length];
  document.querySelector("#hero-directory").classList.add("hidden");
  heroDetail.classList.remove("hidden");
  const stats=h.stats||{};
  const abilities=h.abilities||[];
  heroDetail.innerHTML=`<div class="hero-detail-actions"><button class="detail-back" data-back="heroes">← Back to hero list</button><a class="detail-back" href="index.html">Return to homepage ↗</a></div><div class="hero-profile-banner"><img class="hero-profile-art" src="${heroRender(h)}" alt="${escapeText(h.name)} artwork" loading="eager" decoding="async"><div class="hero-profile-copy"><span class="eyebrow">${escapeText(h.attribute)} HERO</span><h3>${escapeText(h.name)}</h3><p class="detail-meta">${escapeText(h.attack)} ATTACK · ${escapeText(h.roles.join(" / ")||unavailable)}</p></div></div><div class="hero-showcase-nav"><button type="button" data-hero-step="-1">← ${escapeText(previousHero.name)}</button><span>HERO ${heroIndex+1} / ${heroData.length}</span><button type="button" data-hero-step="1">${escapeText(nextHero.name)} →</button></div><div class="hero-profile-copy-block"><h4 class="detail-subheading">Biography & lore</h4><p class="hero-description">${escapeText(h.description||unavailable)} · Lore: ${escapeText(h.lore||unavailable)}</p></div><div class="hero-stats"><span><b>Complexity</b>${escapeText(h.complexity||unavailable)}</span><span><b>Base strength</b>${displayValue(stats.str)} (${displayValue(stats.strGain," / level")})</span><span><b>Base agility</b>${displayValue(stats.agi)} (${displayValue(stats.agiGain," / level")})</span><span><b>Base intelligence</b>${displayValue(stats.int)} (${displayValue(stats.intGain," / level")})</span><span><b>Base health</b>${displayValue(stats.health)}</span><span><b>Base mana</b>${displayValue(stats.mana)}</span><span><b>Base armor</b>${displayValue(stats.armor)}</span><span><b>Attack damage</b>${displayValue(stats.attackMin)}–${displayValue(stats.attackMax)}</span><span><b>Movement speed</b>${displayValue(stats.moveSpeed)}</span><span><b>Attack range</b>${displayValue(stats.attackRange)}</span></div><h4 class="detail-subheading">Abilities</h4><div class="ability-list">${abilities.length?abilities.map((ability,index)=>`<button class="ability ability-button" type="button" data-ability="${index}" aria-pressed="false"><img class="ability-icon" src="${ability.image||""}" alt="" loading="lazy" decoding="async"><span><b>${escapeText(ability.name)}</b><span>${escapeText(ability.description||unavailable)}</span>${ability.attributes?`<small>${escapeText(ability.attributes)}</small>`:""}</span></button>`).join(""):`<p>${escapeText(unavailable)}</p>`}</div><div class="ability-detail" id="ability-detail" aria-live="polite"><p>Select an ability to inspect its available details.</p></div>`;
  const profileArt=heroDetail.querySelector(".hero-profile-art");
  if(profileArt)imageFallback(profileArt,"DOTA 2",heroImage(h));
  heroDetail.querySelectorAll(".ability-icon").forEach(img=>imageFallback(img,"DOTA 2"));
  if(options.scroll!==false)scrollToHeroPanel(heroDetail);
}
function hideHero(options={}){
  currentHeroName=null;
  heroDetail.classList.add("hidden");
  document.querySelector("#hero-directory").classList.remove("hidden");
  if(options.updateUrl!==false){
    const url=new URL(location.href);
    url.searchParams.delete("hero");
    url.hash="hero-directory";
    history.replaceState(null,"",url);
  }
  if(options.scroll!==false)scrollToHeroPanel(document.querySelector("#hero-directory"));
}
if(heroGrid){
  heroSearch.addEventListener("input",renderHeroes);heroAttribute.addEventListener("change",renderHeroes);heroRole.addEventListener("change",renderHeroes);heroSort.addEventListener("change",renderHeroes);renderHeroes();
  document.querySelector("#hero-reset").addEventListener("click",()=>{heroSearch.value="";heroAttribute.value="all";heroRole.value="all";heroSort.value="az";renderHeroes();});
  heroGrid.addEventListener("click",event=>{const heroCard=event.target.closest("[data-hero]");if(heroCard)showHero(heroCard.dataset.hero);});
  heroDetail.addEventListener("click",event=>{
    if(event.target.closest('[data-back="heroes"]')){
      if(history.state?.heroProfile)history.back();
      else hideHero();
      return;
    }
    const stepButton=event.target.closest("[data-hero-step]");
    if(stepButton&&currentHeroName){
      const currentIndex=heroData.findIndex(hero=>hero.name===currentHeroName);
      const nextIndex=(currentIndex+Number(stepButton.dataset.heroStep)+heroData.length)%heroData.length;
      showHero(heroData[nextIndex].name);
      return;
    }
    const abilityButton=event.target.closest("[data-ability]");
    if(abilityButton&&currentHeroName){
      const hero=heroData.find(entry=>entry.name===currentHeroName);
      const ability=hero.abilities[Number(abilityButton.dataset.ability)];
      if(!ability)return;
      heroDetail.querySelectorAll("[data-ability]").forEach(button=>button.setAttribute("aria-pressed",String(button===abilityButton)));
      document.querySelector("#ability-detail").innerHTML=`<div class="ability-detail-heading"><img class="ability-icon" src="${ability.image||""}" alt="" loading="lazy" decoding="async"><div><span class="eyebrow">ABILITY DETAILS</span><h4>${escapeText(ability.name)}</h4></div></div><p>${escapeText(ability.description||unavailable)}</p><p class="detail-meta">MANA COST · ${unavailable} &nbsp; COOLDOWN · ${unavailable}</p>${ability.attributes?`<p>${escapeText(ability.attributes)}</p>`:""}`;
      const detailIcon=document.querySelector("#ability-detail .ability-icon");
      if(detailIcon)imageFallback(detailIcon,"DOTA 2");
    }
  });
  window.addEventListener("popstate",()=>{
    const requestedHero=new URLSearchParams(location.search).get("hero");
    if(requestedHero&&heroData.some(hero=>hero.name===requestedHero))showHero(requestedHero,{navigate:false,scroll:false});
    else if(currentHeroName)hideHero({updateUrl:false,scroll:false});
  });
}

const itemGrid=document.querySelector("#item-grid");
const itemSearch=document.querySelector("#item-search");
const itemCategory=document.querySelector("#item-category");
const itemPrice=document.querySelector("#item-price");
const itemSort=document.querySelector("#item-sort");
const itemDetail=document.querySelector("#item-detail");
function renderItems(){
  if(!itemGrid)return;
  const query=itemSearch.value.trim().toLowerCase();
  const list=itemData.filter(item=>`${item.name} ${item.slug} ${item.description} ${item.category}`.toLowerCase().includes(query)&&(itemCategory.value==="all"||item.category===itemCategory.value)&&priceMatches(item.price,itemPrice.value));
  list.sort((a,b)=>itemSort.value==="price-asc"?(a.price??Infinity)-(b.price??Infinity)||a.name.localeCompare(b.name):itemSort.value==="price-desc"?(b.price??-Infinity)-(a.price??-Infinity)||a.name.localeCompare(b.name):a.name.localeCompare(b.name));
  document.querySelector("#item-count").textContent=`${list.length} / ${itemData.length} ITEMS`;
  itemGrid.innerHTML=list.length?list.map(item=>`<button class="item-card" data-item="${escapeText(item.slug)}"><img class="item-icon" src="${item.image||""}" alt="${escapeText(item.name)}" loading="lazy"><span class="item-card-copy"><strong>${escapeText(item.name)}</strong><span>${escapeText(item.category)}</span><span class="item-card-description">${escapeText(item.description||unavailable)}</span><span class="item-price">${item.price===null?unavailable:`◈ ${item.price.toLocaleString()} gold`}</span></span></button>`).join(""):`<p class="empty-state">${itemData.length?"No items match those filters. Try another name, category, or price range.":"Item data has not loaded."}</p>`;
  itemGrid.querySelectorAll("img").forEach(img=>imageFallback(img,"ITEM"));
}
function priceMatches(price,range){
  if(range==="all")return true;
  if(price===null)return false;
  if(range==="0-499")return price<500;
  if(range==="500-1999")return price>=500&&price<2000;
  if(range==="2000-3999")return price>=2000&&price<4000;
  return price>=4000;
}
function showItem(name){
  const item=itemData.find(entry=>entry.slug===name);if(!item)return;
  itemDetail.classList.remove("hidden");
  const effects=item.abilities||[];
  const components=item.components?.length?item.components.map(name=>`<li>${escapeText(name)}</li>`).join(""):`<li>${escapeText(unavailable)}</li>`;
  itemDetail.innerHTML=`<button class="detail-back" data-back="items">← Back to item list</button><div class="detail-content"><img class="detail-portrait" src="${item.image||""}" alt="${escapeText(item.name)}"><div><span class="eyebrow">${escapeText(item.category.toUpperCase())} ITEM</span><h3>${escapeText(item.name)}</h3><p class="detail-meta">SHOP PRICE · ${item.price===null?unavailable:`${item.price.toLocaleString()} GOLD`}</p><p class="detail-meta">TARGETING · ${displayApiValue(item.behavior)} · COOLDOWN · ${displayApiValue(item.cooldown)} · MANA COST · ${displayApiValue(item.manaCost)}</p><p><b>Description:</b> ${escapeText(item.description||unavailable)}</p><h4 class="detail-subheading">Effects & abilities</h4>${effects.length?effects.map(effect=>`<p class="item-effect"><b>${escapeText(effect.title||effect.type||"Effect")}:</b> ${escapeText(effect.description||unavailable)}</p>`).join(""):`<p>${escapeText(unavailable)}</p>`}${item.attributes.length?`<h4 class="detail-subheading">Attributes</h4><ul class="item-attributes">${item.attributes.map(attribute=>`<li>${escapeText(attribute)}</li>`).join("")}</ul>`:""}<h4 class="detail-subheading">Components / recipe</h4><ul class="item-attributes">${components}</ul>${item.notes?`<p><b>Notes:</b> ${escapeText(item.notes)}</p>`:""}${item.lore?`<p><b>Lore:</b> ${escapeText(item.lore)}</p>`:""}</div></div>`;
  imageFallback(itemDetail.querySelector("img"),"ITEM");itemDetail.scrollIntoView({behavior:"smooth",block:"start"});
}
if(itemGrid){
  itemSearch.addEventListener("input",renderItems);itemCategory.addEventListener("change",renderItems);itemPrice.addEventListener("change",renderItems);itemSort.addEventListener("change",renderItems);renderItems();
  document.querySelector("#item-reset").addEventListener("click",()=>{itemSearch.value="";itemCategory.value="all";itemPrice.value="all";itemSort.value="az";renderItems();});
  itemGrid.addEventListener("click",event=>{const itemCard=event.target.closest("[data-item]");if(itemCard)showItem(itemCard.dataset.item);});
  itemDetail.addEventListener("click",event=>{if(event.target.closest('[data-back="items"]')){itemDetail.classList.add("hidden");itemGrid.scrollIntoView({behavior:"smooth",block:"start"});}});
}

const galleryImages=[
  {title:"Axe",category:"heroes",src:`${imageBase}heroes/axe.png`},
  {title:"Crystal Maiden",category:"heroes",src:`${imageBase}heroes/crystal_maiden.png`},
  {title:"Juggernaut",category:"heroes",src:`${imageBase}heroes/juggernaut.png`},
  {title:"Lina",category:"heroes",src:`${imageBase}heroes/lina.png`},
  {title:"Pudge",category:"heroes",src:`${imageBase}heroes/pudge.png`},
  {title:"Mirana",category:"heroes",src:`${imageBase}heroes/mirana.png`},
  {title:"Dota 2 gameplay",category:"gameplay",src:"https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/570/ss_ad8eee787704745ccdecdfde3a5cd2733704898d.1920x1080.jpg"},
  {title:"Dota 2 gameplay",category:"gameplay",src:"https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/570/ss_7ab506679d42bfc0c0e40639887176494e0466d9.1920x1080.jpg"},
  {title:"Dota 2 gameplay",category:"gameplay",src:"https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/570/ss_c9118375a2400278590f29a3537769c986ef6e39.1920x1080.jpg"},
  {title:"The International · official artwork",category:"esports",src:"https://cdn.steamstatic.com/apps/dota2/images/dpc/social_generic.jpg"},
  {title:"Dota 2 hero artwork",category:"world",src:"https://cdn.cloudflare.steamstatic.com/apps/dota2/images/dota_react//home/heroes_full.jpg"},
  {title:"Dota 2 hero artwork",category:"world",src:"https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/570/page_bg_raw.jpg"}
];
const galleryGrid=document.querySelector("#gallery-grid");
function renderGallery(filter="all"){
  if(!galleryGrid)return;
  const entries=galleryImages.map((item,index)=>({...item,index})).filter(item=>filter==="all"||item.category===filter);
  galleryGrid.innerHTML=entries.map(item=>`<button class="gallery-image" data-gallery-index="${item.index}" aria-label="View ${escapeText(item.title)}"><img src="${item.src}" alt="${escapeText(item.title)}" loading="lazy"><span>${escapeText(item.title)}</span></button>`).join("");
  galleryGrid.querySelectorAll("img").forEach(img=>imageFallback(img,"DOTA 2 ART"));
}
const lightbox=document.querySelector("#lightbox"),lightboxImage=document.querySelector("#lightbox-image"),lightboxCaption=document.querySelector("#lightbox-caption");
let galleryCurrent=0;
function openLightbox(index){galleryCurrent=index;const item=galleryImages[galleryCurrent];lightboxImage.src=item.src;lightboxImage.alt=item.title;lightboxCaption.textContent=item.title;lightbox.classList.remove("hidden");document.querySelector(".lightbox-close").focus();}
function stepLightbox(step){galleryCurrent=(galleryCurrent+step+galleryImages.length)%galleryImages.length;openLightbox(galleryCurrent);}
if(galleryGrid){
  renderGallery();
  document.querySelectorAll("[data-gallery-filter]").forEach(button=>button.addEventListener("click",()=>{document.querySelectorAll("[data-gallery-filter]").forEach(entry=>entry.classList.toggle("active",entry===button));renderGallery(button.dataset.galleryFilter);}));
  galleryGrid.addEventListener("click",event=>{const button=event.target.closest("[data-gallery-index]");if(button)openLightbox(Number(button.dataset.galleryIndex));});
  document.querySelector(".lightbox-close").addEventListener("click",()=>lightbox.classList.add("hidden"));
  document.querySelector(".lightbox-prev").addEventListener("click",()=>stepLightbox(-1));document.querySelector(".lightbox-next").addEventListener("click",()=>stepLightbox(1));
  lightbox.addEventListener("click",event=>{if(event.target===lightbox)lightbox.classList.add("hidden");});
  document.addEventListener("keydown",event=>{if(lightbox.classList.contains("hidden"))return;if(event.key==="Escape")lightbox.classList.add("hidden");if(event.key==="ArrowLeft")stepLightbox(-1);if(event.key==="ArrowRight")stepLightbox(1);});
}

const menuToggle=document.querySelector(".menu-toggle"),mainNav=document.querySelector(".main-nav");
menuToggle.addEventListener("click",()=>{const isOpen=mainNav.classList.toggle("open");menuToggle.setAttribute("aria-expanded",String(isOpen));menuToggle.setAttribute("aria-label",isOpen?"Close navigation":"Open navigation");});
mainNav.querySelectorAll("a").forEach(link=>link.addEventListener("click",()=>{mainNav.classList.remove("open");menuToggle.setAttribute("aria-expanded","false");menuToggle.setAttribute("aria-label","Open navigation");}));
const topButton=document.querySelector("#back-to-top");
window.addEventListener("scroll",()=>topButton.classList.toggle("visible",window.scrollY>500),{passive:true});
topButton.addEventListener("click",()=>window.scrollTo({top:0,behavior:"smooth"}));
