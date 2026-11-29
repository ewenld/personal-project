// Second brain : lit docs/brain/entrees/*.md, vérifie les liens et écrit docs/brain/graph.json.
//   node scripts/brain.mjs          → vérifie et régénère graph.json
//   node scripts/brain.mjs --check  → vérifie seulement (échoue en cas d'erreur)
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export const BRAIN_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'docs', 'brain');

export const TYPES = ['décision', 'proposition', 'hypothèse', 'question'];
export const STATUTS = ['active', 'remplacée', 'annulée', 'en attente'];
export const DANS = ['prd', 'prototype', 'app', 'app-pr2'];

function parseValue(v) {
  v = v.trim();
  if (v.startsWith('[') && v.endsWith(']')) {
    return v.slice(1, -1).split(',').map((s) => s.trim()).filter(Boolean);
  }
  return v;
}

export function parseEntry(text, file = '') {
  const m = text.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!m) throw new Error(`${file} : en-tête --- manquant`);
  const meta = {};
  for (const line of m[1].split('\n')) {
    const i = line.indexOf(': ');
    if (i < 0) continue;
    meta[line.slice(0, i).trim()] = parseValue(line.slice(i + 2));
  }
  const body = m[2];
  const citation = body
    .split('\n')
    .filter((l) => l.startsWith('>') && !l.startsWith('> —'))
    .map((l) => l.replace(/^> ?/, ''))
    .join('\n')
    .trim();
  const texte = body
    .split('\n')
    .filter((l) => !l.startsWith('>') && !l.startsWith('# ') && !l.startsWith('_Pas de citation'))
    .join('\n')
    .trim();
  return { ...meta, citation, texte, fichier: file };
}

export function parseSources(text) {
  const rows = text.split('\n').filter((l) => /^\| S-/.test(l));
  return rows.map((l) => {
    const c = l.split('|').map((s) => s.trim());
    const lien = (c[4].match(/\((.*)\)/) || [])[1] || '';
    return { id: c[1], titre: c[2], date: c[3], lien, resume: c[5] };
  });
}

export function loadBrain(dir = BRAIN_DIR) {
  const sources = parseSources(readFileSync(join(dir, 'sources.md'), 'utf8'));
  const entrees = readdirSync(join(dir, 'entrees'))
    .filter((f) => f.endsWith('.md'))
    .sort()
    .map((f) => parseEntry(readFileSync(join(dir, 'entrees', f), 'utf8'), f));
  return { sources, entrees };
}

/** Renvoie la liste des erreurs (vide si tout va bien). */
export function checkBrain({ sources, entrees }) {
  const errors = [];
  const ids = new Set();
  const srcIds = new Set(sources.map((s) => s.id));
  const byId = new Map(entrees.map((e) => [e.id, e]));
  for (const e of entrees) {
    const where = e.fichier || e.id;
    if (!/^E-\d{3}$/.test(e.id || '')) errors.push(`${where} : id invalide (attendu E-123)`);
    if (e.fichier && e.fichier !== `${e.id}.md`) errors.push(`${where} : le fichier doit s'appeler ${e.id}.md`);
    if (ids.has(e.id)) errors.push(`${where} : id en double ${e.id}`);
    ids.add(e.id);
    for (const k of ['titre', 'type', 'statut', 'date', 'sujet', 'auteur', 'source']) {
      if (!e[k]) errors.push(`${where} : champ « ${k} » manquant`);
    }
    if (e.type && !TYPES.includes(e.type)) errors.push(`${where} : type inconnu « ${e.type} »`);
    if (e.statut && !STATUTS.includes(e.statut)) errors.push(`${where} : statut inconnu « ${e.statut} »`);
    if (e.date && !/^\d{4}-\d{2}-\d{2}/.test(e.date)) errors.push(`${where} : date invalide`);
    if (e.source && !srcIds.has(e.source)) errors.push(`${where} : source inconnue ${e.source} (à ajouter dans sources.md)`);
    for (const d of e.dans || []) if (!DANS.includes(d)) errors.push(`${where} : « dans » inconnu ${d}`);
    if (e.auteur === 'Ewen' && e.type === 'décision' && !e.citation && e.source !== 'S-origine') {
      errors.push(`${where} : une décision d'Ewen doit citer son message mot pour mot`);
    }
    for (const k of ['remplace', 'precise']) {
      for (const r of e[k] || []) {
        if (!byId.has(r)) errors.push(`${where} : ${k} ${r} n'existe pas`);
        else if (r === e.id) errors.push(`${where} : ${k} lui-même`);
      }
    }
  }
  // Une entrée remplacée doit porter le statut « remplacée » (ou « annulée »), et inversement.
  const remplacees = new Map();
  for (const e of entrees) for (const r of e.remplace || []) remplacees.set(r, e.id);
  for (const e of entrees) {
    const par = remplacees.get(e.id);
    if (par && !['remplacée', 'annulée'].includes(e.statut)) {
      errors.push(`${e.fichier || e.id} : remplacée par ${par} mais statut « ${e.statut} »`);
    }
    if (!par && ['remplacée', 'annulée'].includes(e.statut)) {
      errors.push(`${e.fichier || e.id} : statut « ${e.statut} » mais aucune entrée ne la remplace`);
    }
  }
  return errors;
}

export function buildGraph({ sources, entrees }) {
  const remplacePar = {};
  for (const e of entrees) for (const r of e.remplace || []) (remplacePar[r] ||= []).push(e.id);
  return {
    genere: new Date().toISOString().slice(0, 10),
    sources,
    entrees: entrees.map(({ fichier, ...e }) => ({ ...e, remplace_par: remplacePar[e.id] || [] })),
  };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const brain = loadBrain();
  const errors = checkBrain(brain);
  if (errors.length) {
    console.error(`Second brain : ${errors.length} erreur(s)\n- ` + errors.join('\n- '));
    process.exit(1);
  }
  if (!process.argv.includes('--check')) {
    writeFileSync(join(BRAIN_DIR, 'graph.json'), JSON.stringify(buildGraph(brain), null, 2) + '\n');
    // Vue graphe publiée en Artifact : https://claude.ai/artifact/Pio7zdmEj49zdikdwPfrt4 (republier vue/graphe.html).
    const tpl = readFileSync(join(BRAIN_DIR, 'vue', 'graphe.template.html'), 'utf8');
    const data = JSON.stringify(buildGraph(brain)).replace(/</g, '\\u003c');
    writeFileSync(join(BRAIN_DIR, 'vue', 'graphe.html'), tpl.replace('__DATA__', () => data));
  }
  console.log(`Second brain : ${brain.entrees.length} entrées, ${brain.sources.length} sources, OK`);
}
