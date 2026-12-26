import { readFileSync } from 'node:fs';
import {
  byMostRecent,
  formatPeriod,
  type MasterProfile,
  type ResumeDesign,
  type TailoredResume,
} from '@shift/shared';

/** À changer avec le gabarit ou son style : chaque PDF enregistre la version utilisée. */
export const TEMPLATE_VERSION = '3';

const LATIN =
  'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+20AC,U+2122,U+2212';
const LATIN_EXT =
  'U+0100-0130,U+0132-0151,U+0154-02BA,U+1E00-1E9F,U+1EF2-1EFF,U+20A0-20AB,U+20AD-20C4';

function fontFace(subset: string, weight: number, range: string): string {
  const file = `../../assets/fonts/source-sans-3-${subset}-${String(weight)}-normal.woff2`;
  const data = readFileSync(new URL(file, import.meta.url)).toString('base64');
  return `@font-face{font-family:"Source Sans 3";font-weight:${String(weight)};src:url(data:font/woff2;base64,${data}) format("woff2");unicode-range:${range}}`;
}

const FONTS = [400, 600]
  .flatMap((weight) => [fontFace('latin', weight, LATIN), fontFace('latin-ext', weight, LATIN_EXT)])
  .join('\n');

/* Ligatures désactivées : « fi » doit rester deux lettres pour un logiciel de tri. */
const STYLE = `
:root { --section: 16pt; --entry: 8pt; --item: 2pt; --line: 1.4; }
@page { size: A4; margin: 16mm 18mm; }
* { box-sizing: border-box; margin: 0; padding: 0; }
body { font: 400 10.5pt/var(--line) "Source Sans 3"; color: #1c2126; font-variant-ligatures: none; }
h1 { font-size: 22pt; font-weight: 600; line-height: 1.15; }
h2 { font-size: 12pt; font-weight: 600; color: #23465c; margin-top: var(--section); padding-bottom: 2pt;
  border-bottom: 0.5pt solid #c3ccd2; }
h3 { font-size: 10.5pt; font-weight: 600; }
h2, h3, .meta { break-after: avoid; }
a { color: inherit; text-decoration: none; }
article { margin-top: var(--entry); }
.meta, .contact { color: #505b64; }
.contact { margin-top: 4pt; }
h2 + p, h2 + ul { margin-top: 6pt; }
ul { list-style-position: outside; padding-left: 12pt; }
li { break-inside: avoid; margin-top: var(--item); }
p { orphans: 2; widows: 2; }
`;

/**
 * Ajouts à `STYLE`. Le HTML reste le même : l'ordre de lecture ne dépend pas du design. Pas de grille
 * CSS : Chromium la coupe mal entre deux pages et en ajoute une. Un titre positionné a un `z-index`
 * négatif, sinon il est écrit dans le PDF après le contenu de sa section.
 */
const DESIGN_STYLES: Record<ResumeDesign, string> = {
  CLASSIC: '',
  MODERN: `
@page { margin: 14mm 16mm; }
header { padding: 14pt 16pt; border-radius: 4pt; background: #17594f; color: #fff; }
header .contact { color: #e0eeeb; }
h2 { font-size: 13pt; color: #17594f; padding-bottom: 0; border-bottom: 0; }
h2 + p, h2 + ul, h2 + article { margin-top: 4pt; }
li::marker { color: #17594f; }
`,
  EDITORIAL: `
:root { --section: 14pt; }
body { font-size: 10pt; }
header { padding-bottom: 10pt; border-bottom: 1.5pt solid #1c2126; }
h1 { font-size: 28pt; line-height: 1.05; }
h3 { font-size: 11pt; }
section { position: relative; z-index: 0; padding-left: 32mm; margin-top: var(--section); }
h2 { position: absolute; z-index: -1; left: 0; width: 27mm; font-size: 10.5pt; line-height: 14pt;
  color: #8a3324; margin-top: 0; padding-bottom: 0; border-bottom: 0; }
h2 + p, h2 + article { margin-top: 0; }
`,
};

/** Après le style du design : espacements resserrés, puis texte et espacements réduits ensemble. */
function tightStyle(zoom: number): string {
  return `
@page { margin: 9mm 12mm; }
:root { --section: 8pt; --entry: 5pt; --item: 1pt; --line: 1.25; }
body { zoom: ${String(zoom)}; }
/* Réduite, une puce déborderait à gauche de la page imprimable et serait rognée. */
ul { padding-left: 14pt; }
`;
}

export function escape(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function section(title: string, body: string[]): string {
  return body.length ? `<section><h2>${title}</h2>\n${body.join('\n')}\n</section>` : '';
}

function list(items: string[]): string {
  return `<ul>${items.map((item) => `<li>${escape(item)}</li>`).join('')}</ul>`;
}

function entry(title: string, meta: string, bullets: { text: string }[], stack: string[]): string {
  return [
    `<article><h3>${escape(title)}</h3>`,
    meta && `<p class="meta">${escape(meta)}</p>`,
    bullets.length ? list(bullets.map(({ text }) => text)) : '',
    stack.length ? `<p class="meta">Technologies : ${escape(stack.join(', '))}</p>` : '',
    '</article>',
  ].join('');
}

/** Page aux coordonnées du candidat, commune au CV et à la lettre. */
export function renderPage(
  title: string,
  contact: MasterProfile['contact'],
  design: ResumeDesign,
  body: string,
  style = '',
): string {
  const details = [contact.email, contact.phone, contact.location].filter((item) => item !== null);
  const links = contact.links.map(
    (link) => `<a href="${escape(link)}">${escape(link.replace(/^https?:\/\/|\/$/g, ''))}</a>`,
  );
  return `<!doctype html>
<html lang="fr">
<head><meta charset="utf-8"><title>${title} ${escape(contact.fullName)}</title>
<style>${FONTS}${STYLE}${DESIGN_STYLES[design]}${style}</style></head>
<body>
<header><h1>${escape(contact.fullName)}</h1>
<p class="contact">${[...details.map(escape), ...links].join(' | ')}</p></header>
${body}
</body>
</html>`;
}

/**
 * Fonction pure (ADR-004). Employeurs, intitulés, dates et diplômes viennent du profil ; seuls les
 * textes de `resume` ont été rédigés par le modèle.
 */
export function renderResumeHtml(
  profile: MasterProfile,
  resume: TailoredResume,
  design: ResumeDesign,
  zoom: number | null = null,
): string {
  const experiences = profile.experiences.toSorted(byMostRecent).flatMap((experience) => {
    const chosen = resume.experiences.find(({ experienceId }) => experienceId === experience.id);
    if (!chosen) return [];
    const meta = [experience.location, formatPeriod(experience)].filter((item) => item !== null);
    const title = `${experience.title}, ${experience.company}`;
    return entry(title, meta.join(' | '), chosen.bullets, experience.stack);
  });
  const projects = resume.projects.flatMap(({ projectId, bullets }) => {
    const project = profile.projects.find(({ id }) => id === projectId);
    return project ? entry(project.name, project.url ?? '', bullets, project.stack) : [];
  });
  const skills = resume.skillIds.flatMap(
    (skillId) => profile.skills.find(({ id }) => id === skillId)?.name ?? [],
  );
  const education = profile.education
    .toSorted(byMostRecent)
    .map((item) => entry(`${item.degree}, ${item.school}`, formatPeriod(item), [], []));
  const languages = profile.languages.map(
    ({ name, level }) => `${name} (${level === 'NATIVE' ? 'langue maternelle' : level})`,
  );
  const line = (items: string[]) => (items.length ? [`<p>${escape(items.join(', '))}</p>`] : []);

  return renderPage(
    'CV',
    profile.contact,
    design,
    `${section('Profil', line([resume.summary.map(({ text }) => text).join(' ')].filter(Boolean)))}
${section('Expérience', experiences)}
${section('Projets', projects)}
${section('Compétences', line(skills))}
${section('Formation', education)}
${section('Langues', line(languages))}`,
    zoom === null ? '' : tightStyle(zoom),
  );
}
