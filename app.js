/* HOLY Sorten – Handy-App (PWA)
 *
 * Sorten, Fotos und Preise kommen live aus dem HOLY-Shop (de.holy.com),
 * die Namen auf den kleinen Packungen aus dem englischen Shop (uk.holy.com,
 * Zuordnung über die Artikelnummer). Bewertungen und Merkliste liegen nur
 * auf dem Gerät (localStorage); sichern/laden geht als JSON-Datei, im selben
 * Format wie die bewertungen.json der Windows-App.
 */
"use strict";

const SHOP_DE = "https://de.holy.com";
const SHOP_EN = "https://uk.holy.com";
const SHOP_TYPEN = {
  "01 - Energy Bundle": "Energy",
  "51 - Originals Bundle": "Energy",
  "02 - Iced Tea Bundle": "Iced Tea",
  "03 - Hydration Bundle": "Hydration",
  "32 - Milkshake Bundle": "Milkshake",
  "43 - Syrup Bundle": "Sirup", // Sorten stecken als Auswahl in der Sirup-Box
};
const ARTEN = ["Energy", "Iced Tea", "Hydration", "Milkshake", "Sirup"];
const ART_FARBE = {
  "Energy": "#FFEA23", "Iced Tea": "#FCB4D9", "Hydration": "#BFE6FF",
  "Milkshake": "#D9C9F2", "Sirup": "#A2E9C3", "Sonstiges": "#EEEAE2",
};
const STATUS = [
  ["alle", "Alle"], ["merk", "♥ Merkliste"], ["offen", "Noch offen"],
  ["bewertet", "Bewertet"], ["gut", "👍 Wieder kaufen"], ["neu", "Neu"],
  ["probe", "Als Einzelprobe"],
];
const URTEILE = [
  ["gut", "👍", "Wieder kaufen"], ["ok", "😐", "War okay"], ["schlecht", "👎", "Nicht mein Geschmack"],
];
const NEU_TAGE = 30;
const K_SORTEN = "holy.sorten.v1";
const K_BEW = "holy.bewertungen.v1";
const K_MERK = "holy.merkliste.v1";

// Geschmackswörter im deutschen Beschreibungstext (längere zuerst)
const GESCHMACK_WOERTER = [
  ["Kaffir-Limette", "Kaffir-Limette"], ["Himbeerbonbon", "Himbeerbonbon"],
  ["schwarze[rn]? Johannisbeere", "Schwarze Johannisbeere"],
  ["Energy-Geschmack", "klassischer Energy-Geschmack"],
  ["Zitrusfrücht\\w*", "Zitrusfrüchte"], ["Granatapfel", "Granatapfel"],
  ["Wassermelone", "Wassermelone"], ["Drachenfrucht", "Drachenfrucht"],
  ["Kaktusfeige", "Kaktusfeige"], ["Waldmeister", "Waldmeister"],
  ["Waldbeere\\w*", "Waldbeeren"], ["Weintraube", "Weintraube"],
  ["Blutorange", "Blutorange"], ["eiskalte Frische", "Eis-Frische"],
  ["Kaugummi", "Kaugummi"], ["Johannisbeere", "Johannisbeere"],
  ["Himbeere", "Himbeere"], ["Erdbeere", "Erdbeere"], ["Blaubeere", "Blaubeere"],
  ["Heidelbeere", "Heidelbeere"], ["Brombeere", "Brombeere"], ["Acai|Açaí", "Açaí"],
  ["Grapefruit", "Grapefruit"], ["Mandarine", "Mandarine"], ["Kalamansi", "Kalamansi"],
  ["Limette", "Limette"], ["Zitrone", "Zitrone"], ["Orange", "Orange"], ["Yuzu", "Yuzu"],
  ["Mango", "Mango"], ["Maracuja", "Maracuja"], ["Passionsfrucht", "Passionsfrucht"],
  ["Ananas", "Ananas"], ["Kokos\\w*", "Kokos"], ["Litschi", "Litschi"],
  ["Matcha", "Matcha"], ["Cola", "Cola"], ["Kirsche", "Kirsche"], ["Pfirsich", "Pfirsich"],
  ["Aprikose", "Aprikose"], ["Apfel", "Apfel"], ["Birne", "Birne"], ["Kiwi", "Kiwi"],
  ["Gurke", "Gurke"], ["Melone", "Melone"], ["Banane", "Banane"], ["Vanille", "Vanille"],
  ["Minze", "Minze"], ["Ingwer", "Ingwer"], ["Bonbon", "Bonbon"],
];

// ---------------------------------------------------------------- Zustand
const zustand = {
  sorten: laden(K_SORTEN, { stand: null, sorten: [] }),
  bewertungen: laden(K_BEW, {}),          // key -> Bewertung
  merk: new Set(laden(K_MERK, [])),
  art: "Alle",
  status: "alle",
  suche: "",
  sortierung: "shop",
  abrufLaeuft: false,
};

function laden(k, leer) {
  try { return JSON.parse(localStorage.getItem(k)) ?? leer; } catch { return leer; }
}
function speichern() {
  localStorage.setItem(K_SORTEN, JSON.stringify(zustand.sorten));
  localStorage.setItem(K_BEW, JSON.stringify(zustand.bewertungen));
  localStorage.setItem(K_MERK, JSON.stringify([...zustand.merk]));
}

// ---------------------------------------------------------------- Hilfen
const $ = (s) => document.querySelector(s);
const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (z) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[z]));
const schluessel = (name, art) => `${art}|${name.trim().toLowerCase()}`;
const euro = (p) => Number(p).toLocaleString("de-DE", { style: "currency", currency: "EUR" });
const heute = () => new Date().toISOString().slice(0, 10);

function vergleichbar(t) {
  return t.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
}
function ohneKlammer(t) { return vergleichbar(t.replace(/\(.*?\)/g, "")); }
function aehnlich(a, b) {               // 1 - Levenshtein / Länge
  if (a === b) return 1;
  const m = a.length, n = b.length;
  if (!m || !n) return 0;
  let vor = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const akt = [i];
    for (let j = 1; j <= n; j++) {
      akt[j] = Math.min(vor[j] + 1, akt[j - 1] + 1, vor[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    vor = akt;
  }
  return 1 - vor[n] / Math.max(m, n);
}
function englischAnders(s) {
  return s.englisch && aehnlich(ohneKlammer(s.englisch), ohneKlammer(s.name)) < 0.9;
}
function textAusHtml(html) {
  const d = new DOMParser().parseFromString(html || "", "text/html");
  return (d.body.textContent || "").replace(/\[[^\]]*\][^.!?]*/g, " ").replace(/\s+/g, " ").trim();
}
function kurztext(html) {
  const saetze = textAusHtml(html).match(/[^.!?]+[.!?]+/g) || [];
  let t = "";
  for (const s of saetze) {
    if ((t + s).length > 240) break;
    t += s;
  }
  return t.trim();
}
function geschmackAusText(html, eigenerName) {
  let text = textAusHtml(html);
  if (eigenerName) text = text.split(eigenerName).join(" ");
  const belegt = new Array(text.length).fill(false);
  const funde = [];
  for (const [muster, wort] of GESCHMACK_WOERTER) {
    const re = new RegExp(muster, "gi");
    let m;
    while ((m = re.exec(text))) {
      const vorher = text[m.index - 1] || " ";
      if (/[A-Za-zÄÖÜäöüß-]/.test(vorher)) continue;       // nur Wortanfang
      const ende = m.index + m[0].length;
      if (belegt.slice(m.index, ende).some(Boolean)) continue;
      belegt.fill(true, m.index, ende);
      if (!funde.some((f) => f.wort === wort)) funde.push({ pos: m.index, wort });
    }
  }
  const w = funde.sort((a, b) => a.pos - b.pos).map((f) => f.wort).slice(0, 3);
  return w.length > 1 ? w.slice(0, -1).join(", ") + " & " + w.at(-1) : (w[0] || null);
}
function teeBasis(handle, englisch) {
  const t = `${handle} ${englisch || ""}`.toLowerCase();
  if (/hibiscus|hibiskus/.test(t)) return "mit Hibiskustee";
  if (/black-tea|black tea|darjeeling|schwarzer/.test(t)) return "mit schwarzem Tee";
  if (/green-tea|green tea|grüner|gruner/.test(t)) return "mit grünem Tee";
  if (/rooibos/.test(t)) return "mit Rooibos";
  return null;
}
function bildUrl(src, breite) {
  if (!src) return null;
  return src + (src.includes("?") ? "&" : "?") + "width=" + breite;
}
function ohneLimited(t) { t = (t || "").trim(); return /^limited /i.test(t) ? t.slice(8) : t; }
function hatSortenAuswahl(p) {
  return (p.options || []).some((o) => ["flavor", "flavour", "geschmack", "sorte"].includes((o.name || "").toLowerCase()));
}
function istNeu(s) {
  return s.seit && (Date.now() - new Date(s.seit).getTime()) / 864e5 <= NEU_TAGE;
}
function bewertung(s) { return zustand.bewertungen[s.key]; }
function istBewertet(b) { return b && (b.sterne > 0 || b.urteil); }
function hatProbe(s) { return (s.packungen || []).some((p) => /^1 portion/i.test(p.titel) && p.da); }

// ---------------------------------------------------------------- Shop-Abruf
async function produkte(basis) {
  const alle = [];
  for (let seite = 1; seite <= 10; seite++) {
    const r = await fetch(`${basis}/products.json?limit=250&page=${seite}`, { cache: "no-store" });
    if (!r.ok) throw new Error(`Shop antwortet mit ${r.status}`);
    const liste = (await r.json()).products || [];
    if (!liste.length) break;       // erst eine leere Seite heißt „fertig“ – volle Seiten haben oft < 250
    alle.push(...liste);
  }
  return alle;
}

async function sortenAbrufen() {
  const englisch = {};
  try {
    for (const p of await produkte(SHOP_EN)) {
      for (const v of p.variants || []) {
        if (v.sku && !(v.sku in englisch)) englisch[v.sku] = ohneLimited(hatSortenAuswahl(p) ? v.title : p.title);
      }
    }
  } catch { /* ohne englische Namen geht es auch */ }

  const gefunden = new Map();
  for (const p of await produkte(SHOP_DE)) {
    const art = SHOP_TYPEN[p.product_type];
    const name = ohneLimited(p.title);
    if (!art || !name || (p.tags || []).includes("hide_product") || name.includes("MHD")) continue;
    const bild = p.images?.[0]?.src || null;
    const beschreibung = kurztext(p.body_html);

    if (hatSortenAuswahl(p)) {                         // Sirup-Box: jede Auswahl = Sorte
      for (const v of p.variants || []) {
        const sorte = (v.title || "").trim();
        if (!sorte || sorte === "Default Title") continue;
        const key = schluessel(sorte, art);
        if (gefunden.has(key)) continue;
        gefunden.set(key, {
          key, name: sorte, art, englisch: englisch[v.sku] || null, geschmack: null, tee: null,
          originals: false, handle: p.handle, bild: v.featured_image?.src || bild, beschreibung,
          packungen: [{ titel: "3er Box (mit 2 weiteren Sorten)", preis: v.price, da: v.available, id: v.id }],
        });
      }
      continue;
    }
    const key = schluessel(name, art);
    if (gefunden.has(key)) continue;
    const en = (p.variants || []).map((v) => englisch[v.sku]).find(Boolean) || null;
    const ohneZusatz = name.replace(/\s*\(.*?\)/g, "");
    gefunden.set(key, {
      key, name, art, englisch: en,
      geschmack: art === "Energy" ? geschmackAusText(p.body_html, ohneZusatz) : null,
      tee: art === "Iced Tea" ? teeBasis(p.handle, en) : null,
      originals: p.product_type === "51 - Originals Bundle",
      handle: p.handle, bild, beschreibung,
      packungen: (p.variants || []).map((v) => ({ titel: v.title, preis: v.price, da: v.available, id: v.id })),
    });
  }
  if (!gefunden.size) throw new Error("Der Shop hat keine Sorten geliefert.");
  return [...gefunden.values()];
}

function uebernehmen(abgerufen) {
  // Eine ganz neue Art (oder der allererste Abruf) wird still übernommen,
  // sonst wäre jede ihrer Sorten „NEU“.
  const bekannteArten = new Set(zustand.sorten.sorten.map((s) => s.art));
  const bekannt = new Map(zustand.sorten.sorten.map((s) => [s.key, s]));
  const neue = [];
  const reihenfolge = [];
  for (const s of abgerufen) {
    const alt = bekannt.get(s.key);
    if (alt) {
      Object.assign(alt, s, { seit: alt.seit, imShop: true });
      reihenfolge.push(alt);
      continue;
    }
    const wirklichNeu = bekannteArten.has(s.art);
    const sorte = { ...s, seit: wirklichNeu ? heute() : null, imShop: true };
    reihenfolge.push(sorte);
    bekannt.set(s.key, sorte);
    if (wirklichNeu) neue.push(sorte);
  }
  // Sorten, die aus dem Shop verschwunden sind, bleiben (hinten) erhalten
  const imAbruf = new Set(abgerufen.map((s) => s.key));
  for (const s of zustand.sorten.sorten) {
    if (!imAbruf.has(s.key)) { s.imShop = false; reihenfolge.push(s); }
  }
  zustand.sorten = { stand: new Date().toISOString(), sorten: reihenfolge };
  speichern();
  return neue;
}

async function aktualisieren(still) {
  if (zustand.abrufLaeuft) return;
  zustand.abrufLaeuft = true;
  $("#aktualisieren").classList.add("dreht");
  ansage("Sorten werden aus dem HOLY-Shop geladen …");
  try {
    const neue = uebernehmen(await sortenAbrufen());
    zeichnen();
    if (neue.length) {
      ansage(`${neue.length} neue Sorte${neue.length > 1 ? "n" : ""} im Shop!`, "neu");
      hinweis(`<h2>Neu im Shop</h2>
        <ul class="hinweis-liste">${neue.map((s) => `<li><b>${esc(anzeigeName(s))}</b> · ${esc(s.art)}</li>`).join("")}</ul>
        <button class="knopf knopf-gelb breit" data-schliessen>Ansehen</button>`);
      zustand.status = "neu";
      zeichnen();
    } else {
      ansageStand();
      if (!still) toast("Alles aktuell – keine neuen Sorten");
    }
  } catch (e) {
    ansage(zustand.sorten.sorten.length ? "Shop nicht erreichbar – letzte bekannte Liste" : "Shop nicht erreichbar", "fehler");
    if (!still) toast("Der HOLY-Shop war nicht erreichbar");
  } finally {
    zustand.abrufLaeuft = false;
    $("#aktualisieren").classList.remove("dreht");
  }
}

// ---------------------------------------------------------------- Anzeige
function anzeigeName(s) { return s.originals ? s.name.replace(/\s*\(.*?\)/g, "") : s.name; }
function artText(s) { return s.originals ? "Originals · ohne Koffein" : s.art; }
function unterzeile(s) {
  const t = [];
  if (s.geschmack) t.push(s.geschmack);
  if (s.tee) t.push(s.tee);
  if (englischAnders(s)) t.push(`Packung: „${s.englisch}“`);
  return t.join(" · ");
}
function sterneText(n) {
  return "★".repeat(n) + `<span class="leer">${"★".repeat(5 - n)}</span>`;
}

function ansage(text, art) {
  const a = $("#ansage");
  a.textContent = text;
  a.className = "ansage" + (art ? " " + art : "");
}
function ansageStand() {
  const st = zustand.sorten.stand;
  ansage(st ? `${zustand.sorten.sorten.length} Sorten · Stand ${new Date(st).toLocaleString("de-DE",
    { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })} Uhr` : "Noch keine Sorten geladen");
}
let toastUhr;
function toast(text) {
  const t = $("#toast");
  t.textContent = text;
  t.hidden = false;
  clearTimeout(toastUhr);
  toastUhr = setTimeout(() => (t.hidden = true), 2600);
}

function passt(s) {
  const b = bewertung(s);
  if (zustand.art !== "Alle" && s.art !== zustand.art) return false;
  switch (zustand.status) {
    case "merk": if (!zustand.merk.has(s.key)) return false; break;
    case "offen": if (istBewertet(b)) return false; break;
    case "bewertet": if (!istBewertet(b)) return false; break;
    case "gut": if (b?.urteil !== "gut") return false; break;
    case "neu": if (!istNeu(s)) return false; break;
    case "probe": if (!hatProbe(s)) return false; break;
  }
  const q = zustand.suche.trim().toLowerCase();
  if (q) {
    const heu = [s.name, s.englisch, s.geschmack, s.tee, s.art, b?.notiz].filter(Boolean).join(" ").toLowerCase();
    if (!heu.includes(q)) return false;
  }
  return true;
}

function sortiert(liste) {
  const l = [...liste];
  const sv = zustand.sortierung;
  if (sv === "name") l.sort((a, b) => anzeigeName(a).localeCompare(anzeigeName(b), "de"));
  if (sv === "note") l.sort((a, b) => (bewertung(b)?.sterne || 0) - (bewertung(a)?.sterne || 0));
  if (sv === "neu") l.sort((a, b) => (bewertung(b)?.datum || "").localeCompare(bewertung(a)?.datum || ""));
  return l;
}

function karteHtml(s) {
  const b = bewertung(s);
  const merk = zustand.merk.has(s.key);
  const preis = s.packungen?.[0];
  const labels = [];
  if (b?.urteil) { const u = URTEILE.find((x) => x[0] === b.urteil); labels.push(`<span class="label grau">${u[1]} ${u[2]}</span>`); }
  if (hatProbe(s)) labels.push(`<span class="label">Einzelprobe</span>`);
  if (s.imShop === false) labels.push(`<span class="label grau">nicht mehr im Shop</span>`);
  return `
  <article class="karte" data-key="${esc(s.key)}">
    <div class="karte-bild" style="background:${ART_FARBE[s.art] || ART_FARBE.Sonstiges}">
      ${s.bild ? `<img loading="lazy" alt="" src="${esc(bildUrl(s.bild, 360))}">` : `<span class="ohne-bild">HOLY</span>`}
      ${istNeu(s) && !istBewertet(b) ? `<span class="marke">NEU</span>` : ""}
    </div>
    <div class="karte-text">
      <div class="sterne-klein${b?.sterne ? "" : " offen"}">${b?.sterne ? sterneText(b.sterne) : "Noch nicht bewertet"}</div>
      <div class="art">${esc(artText(s))}</div>
      <h3 class="name">${esc(anzeigeName(s))}</h3>
      ${labels.length ? `<div class="labels">${labels.join("")}</div>` : ""}
      ${unterzeile(s) ? `<p class="unter">${esc(unterzeile(s))}</p>` : ""}
      <div class="karte-fuss">
        <span class="preis">${preis ? euro(preis.preis) : ""}</span>
        <button class="rund${merk ? " an" : ""}" data-merk="${esc(s.key)}" aria-label="Merkliste">${merk ? "♥" : "♡"}</button>
      </div>
    </div>
  </article>`;
}

function zeichnen() {
  // Kategorien
  const anzahlArt = (a) => zustand.sorten.sorten.filter((s) => a === "Alle" || s.art === a).length;
  $("#arten").innerHTML = ["Alle", ...ARTEN].map((a) =>
    `<button class="pille" data-art="${a}" aria-pressed="${zustand.art === a}">${a}${anzahlArt(a) ? "" : ""}</button>`).join("");
  $("#status").innerHTML = STATUS.map(([k, t]) => {
    const n = k === "merk" ? ` (${zustand.merk.size})` : "";
    return `<button class="pille" data-status="${k}" aria-pressed="${zustand.status === k}">${t}${n}</button>`;
  }).join("");

  const liste = sortiert(zustand.sorten.sorten.filter(passt));
  $("#raster").innerHTML = liste.map(karteHtml).join("");
  $("#leer").hidden = liste.length > 0 || !zustand.sorten.sorten.length;
  $("#anzahl").textContent = `${liste.length} Sorte${liste.length === 1 ? "" : "n"}`;

  const alle = zustand.sorten.sorten.length;
  const bew = Object.values(zustand.bewertungen).filter(istBewertet);
  const mitSternen = bew.filter((b) => b.sterne > 0);
  const schnitt = mitSternen.length ? (mitSternen.reduce((x, b) => x + b.sterne, 0) / mitSternen.length) : 0;
  $("#statistik").textContent = alle
    ? `${bew.length} von ${alle} Sorten bewertet` + (schnitt ? ` · Ø ${schnitt.toFixed(1).replace(".", ",")} ★` : "")
    : "Sorten werden geladen …";
}

// ---------------------------------------------------------------- Sorte öffnen
let offen = null;   // { sorte, entwurf }

function sorteOeffnen(key) {
  const s = zustand.sorten.sorten.find((x) => x.key === key);
  if (!s) return;
  const b = bewertung(s);
  blattAuf("#sorte-huelle");   // zuerst: schließt ein anderes Blatt und setzt `offen` zurück
  offen = {
    sorte: s,
    entwurf: {
      sterne: b?.sterne || 0, urteil: b?.urteil || null,
      geschmack: b?.geschmack ?? 5, suesse: b?.suesse ?? 5, loeslich: b?.loeslich ?? 5,
      notiz: b?.notiz || "",
    },
  };
  sorteZeichnen();
  $("#sorte").scrollTop = 0;
}

function sorteZeichnen() {
  const { sorte: s, entwurf: e } = offen;
  const b = bewertung(s);
  const merk = zustand.merk.has(s.key);
  const fakten = [];
  if (englischAnders(s)) fakten.push(`<li>Auf der Packung: <b>${esc(s.englisch)}</b></li>`);
  if (s.geschmack) fakten.push(`<li>Geschmack: <b>${esc(s.geschmack)}</b></li>`);
  if (s.tee) fakten.push(`<li>Basis: <b>${esc(s.tee.replace(/^mit /, ""))}</b></li>`);
  const regler = [["geschmack", "Geschmack"], ["suesse", "Süße"]];
  if (s.art !== "Sirup") regler.push(["loeslich", "Löslichkeit"]);

  $("#sorte").innerHTML = `
    <button class="schliessen" data-schliessen aria-label="Schließen">✕</button>
    <div class="sorte-bild" style="background:${ART_FARBE[s.art] || ART_FARBE.Sonstiges}">
      ${s.bild ? `<img alt="" src="${esc(bildUrl(s.bild, 800))}">` : ""}
    </div>
    <div class="sorte-inhalt">
      <div class="art">${esc(artText(s))}${istNeu(s) ? " · <b>NEU</b>" : ""}</div>
      <h2 class="name">${esc(anzeigeName(s))}</h2>
      ${fakten.length ? `<ul class="fakten">${fakten.join("")}</ul>` : ""}
      ${s.beschreibung ? `<p class="beschreibung">${esc(s.beschreibung)}</p>` : ""}

      ${s.packungen?.length ? `<div class="packungen">${s.packungen.map((p) =>
        `<span class="packung${p.da ? "" : " weg"}">${esc(p.titel)} · ${euro(p.preis)}</span>`).join("")}</div>` : ""}

      <div class="knopf-reihe">
        <button class="knopf ${merk ? "knopf-rosa" : "knopf-weiss"}" id="s-merk">${merk ? "♥ Gemerkt" : "♡ Will ich probieren"}</button>
        <a class="knopf knopf-gelb" href="${SHOP_DE}/products/${encodeURIComponent(s.handle)}" target="_blank" rel="noopener">Im Shop ↗</a>
      </div>

      <h3 class="abschnitt">Deine Bewertung</h3>
      <div class="urteile">${URTEILE.map(([k, emo, t]) =>
        `<button class="urteil ${k}" data-urteil="${k}" aria-pressed="${e.urteil === k}"><span>${emo}</span>${t}</button>`).join("")}</div>

      <div class="sterne-gross" role="radiogroup" aria-label="Gesamtnote">${[1, 2, 3, 4, 5].map((n) =>
        `<button data-stern="${n}" class="${n <= e.sterne ? "an" : ""}" aria-label="${n} Sterne">★</button>`).join("")}</div>

      ${regler.map(([k, t]) => `
        <label class="regler">${t}
          <input type="range" min="1" max="10" step="1" value="${e[k]}" data-regler="${k}">
          <output id="out-${k}">${e[k]}</output>
        </label>`).join("")}

      <textarea id="s-notiz" placeholder="Notiz (z. B. mit Sprudel super, zu süß …)">${esc(e.notiz)}</textarea>
      <button class="knopf knopf-schwarz breit" id="s-speichern">Bewertung speichern</button>
      ${istBewertet(b) ? `<button class="loeschen" id="s-loeschen">Bewertung löschen</button>` : ""}
    </div>`;
}

function sorteEreignis(ev) {
  if (!offen) return;
  const { sorte: s, entwurf: e } = offen;
  const t = ev.target.closest("button, input");
  if (!t) return;
  if (t.dataset.urteil) {
    e.urteil = e.urteil === t.dataset.urteil ? null : t.dataset.urteil;
    document.querySelectorAll("[data-urteil]").forEach((x) => x.setAttribute("aria-pressed", x.dataset.urteil === e.urteil));
  } else if (t.dataset.stern) {
    const n = Number(t.dataset.stern);
    e.sterne = e.sterne === n ? 0 : n;
    document.querySelectorAll("[data-stern]").forEach((x) => x.classList.toggle("an", Number(x.dataset.stern) <= e.sterne));
  } else if (t.id === "s-merk") {
    merkUmschalten(s.key);
    sorteZeichnenBehalten();
  } else if (t.id === "s-speichern") {
    e.notiz = $("#s-notiz").value.trim();
    if (!e.sterne && !e.urteil) { toast("Bitte Sterne oder 👍/😐/👎 wählen"); return; }
    zustand.bewertungen[s.key] = {
      name: s.name, art: s.art, sterne: e.sterne, urteil: e.urteil,
      geschmack: e.geschmack, suesse: e.suesse, loeslich: e.loeslich,
      nochmal: e.urteil === "gut", notiz: e.notiz,
      datum: bewertung(s)?.datum || heute(),
    };
    zustand.merk.delete(s.key);        // probiert -> von der Merkliste runter
    speichern();
    zeichnen();
    blattZu();
    toast("Gespeichert ✔");
  } else if (t.id === "s-loeschen") {
    if (!confirm(`Bewertung von „${anzeigeName(s)}“ löschen?`)) return;
    delete zustand.bewertungen[s.key];
    speichern();
    zeichnen();
    blattZu();
    toast("Bewertung gelöscht");
  }
}
function sorteZeichnenBehalten() {      // neu zeichnen, ohne Eingaben zu verlieren
  offen.entwurf.notiz = $("#s-notiz")?.value ?? offen.entwurf.notiz;
  const pos = $("#sorte").scrollTop;
  sorteZeichnen();
  $("#sorte").scrollTop = pos;
}

function merkUmschalten(key) {
  if (zustand.merk.has(key)) { zustand.merk.delete(key); toast("Von der Merkliste genommen"); }
  else { zustand.merk.add(key); toast("Auf die Merkliste gesetzt ♥"); }
  speichern();
  zeichnen();
}

// ---------------------------------------------------------------- Blätter
let offenesBlatt = null;
function blattAuf(sel) {
  blattZu();
  offenesBlatt = $(sel);
  offenesBlatt.hidden = false;
  document.body.style.overflow = "hidden";
}
function blattZu() {
  if (offenesBlatt) offenesBlatt.hidden = true;
  offenesBlatt = null;
  offen = null;
  document.body.style.overflow = "";
}
function hinweis(html) {
  $("#hinweis").innerHTML = html;
  blattAuf("#hinweis-huelle");
}

// ---------------------------------------------------------------- Sichern / Laden
async function sichern() {
  const liste = Object.values(zustand.bewertungen).filter(istBewertet);
  const datei = new File([JSON.stringify(liste, null, 2)], `holy-bewertungen-${heute()}.json`, { type: "application/json" });
  try {
    if (navigator.canShare?.({ files: [datei] })) {
      await navigator.share({ files: [datei], title: "HOLY-Bewertungen" });
      return;
    }
  } catch (e) { if (e.name === "AbortError") return; }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(datei);
  a.download = datei.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

async function datenLaden(datei) {
  try {
    const liste = JSON.parse(await datei.text());
    if (!Array.isArray(liste)) throw new Error();
    let n = 0;
    for (const b of liste) {
      if (!b?.name || !b?.art) continue;
      const art = b.art === "Syrup" ? "Sirup" : b.art;
      const key = schluessel(b.name, art);
      zustand.bewertungen[key] = {
        name: b.name, art, sterne: Number(b.sterne) || 0,
        urteil: b.urteil || (b.nochmal === true ? "gut" : null),
        geschmack: b.geschmack ?? 5, suesse: b.suesse ?? 5, loeslich: b.loeslich ?? 5,
        nochmal: !!b.nochmal, notiz: b.notiz || "", datum: b.datum || heute(),
      };
      // Sorte, die der Shop (noch) nicht kennt, trotzdem anzeigen
      if (!zustand.sorten.sorten.some((s) => s.key === key)) {
        zustand.sorten.sorten.push({ key, name: b.name, art, englisch: null, geschmack: null, tee: null,
          originals: false, handle: "", bild: null, beschreibung: "", packungen: [], seit: null, imShop: false });
      }
      n++;
    }
    speichern();
    zeichnen();
    blattZu();
    toast(`${n} Bewertung${n === 1 ? "" : "en"} geladen`);
  } catch {
    toast("Die Datei konnte nicht gelesen werden");
  }
}

// ---------------------------------------------------------------- Start
function start() {
  document.addEventListener("click", (ev) => {
    const z = ev.target;
    if (z.closest("[data-schliessen]") || z.classList.contains("blatt-huelle")) { blattZu(); return; }
    const art = z.closest("[data-art]");
    if (art) { zustand.art = art.dataset.art; zeichnen(); window.scrollTo({ top: $(".filter").offsetTop - 60 }); return; }
    const st = z.closest("[data-status]");
    if (st) { zustand.status = zustand.status === st.dataset.status ? "alle" : st.dataset.status; zeichnen(); return; }
    const merk = z.closest("[data-merk]");
    if (merk) { merkUmschalten(merk.dataset.merk); return; }
    const karte = z.closest(".karte");
    if (karte) { sorteOeffnen(karte.dataset.key); return; }
  });
  $("#sorte").addEventListener("click", sorteEreignis);
  $("#sorte").addEventListener("input", (ev) => {
    const k = ev.target.dataset?.regler;
    if (k && offen) { offen.entwurf[k] = Number(ev.target.value); $("#out-" + k).textContent = ev.target.value; }
  });
  $("#suche").addEventListener("input", (ev) => { zustand.suche = ev.target.value; zeichnen(); });
  $("#sortierung").addEventListener("change", (ev) => { zustand.sortierung = ev.target.value; zeichnen(); });
  $("#aktualisieren").addEventListener("click", () => aktualisieren(false));
  $("#menu-auf").addEventListener("click", () => {
    const st = zustand.sorten.stand;
    $("#menu-info").textContent = `${zustand.sorten.sorten.length} Sorten bekannt` +
      (st ? ` · zuletzt aktualisiert ${new Date(st).toLocaleString("de-DE")}` : "");
    blattAuf("#menu-huelle");
  });
  $("#menu-aktualisieren").addEventListener("click", () => { blattZu(); aktualisieren(false); });
  $("#sichern").addEventListener("click", sichern);
  $("#laden").addEventListener("click", () => $("#laden-datei").click());
  $("#laden-datei").addEventListener("change", (ev) => { if (ev.target.files[0]) datenLaden(ev.target.files[0]); ev.target.value = ""; });
  document.addEventListener("keydown", (ev) => { if (ev.key === "Escape") blattZu(); });

  zeichnen();
  ansageStand();
  aktualisieren(true);

  if ("serviceWorker" in navigator && location.protocol !== "file:") {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  }
}

start();
