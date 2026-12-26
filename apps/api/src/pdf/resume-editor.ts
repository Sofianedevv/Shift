import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { init, type WrappedPdfiumModule } from '@embedpdf/pdfium';
import type { MasterProfile } from '@shift/shared';
import { namedSkills } from '../facts/facts.js';
import { fold } from '../facts/terms.js';
import { RunError } from '../queues/run-error.js';

export type ZoneKind = 'headline' | 'summary' | 'achievement' | 'skills';

/** Texte du CV importé que l'on peut réécrire sur place. */
export type Zone = {
  /** Identifiant du fait du profil, ou `cv.…` pour un texte que ce profil n'a pas. */
  id: string;
  kind: ZoneKind;
  text: string;
  /** Estimation donnée au modèle ; `misfit` fait foi. */
  maxChars: number;
  /** Caractères courants que la police du CV n'a pas. */
  forbiddenChars: string;
};

export type ZoneEdit = { zoneId: string; text: string };

/**
 * `object` vaut 0 pour une espace déduite de la position des lettres. `isJoined` : la lettre partage le
 * dessin de la précédente, comme le « i » d'une ligature « ti ».
 */
type Letter = {
  isJoined: boolean;
  char: string;
  object: number;
  x: number;
  y: number;
  right: number;
  size: number;
};
type Line = { from: number; to: number; x: number; y: number; right: number; size: number };
type Page = {
  handle: number;
  letters: Letter[];
  lines: Line[];
  /** Texte sans espaces ni casse, et l'indice de la lettre d'où vient chaque caractère. */
  flat: string;
  origin: number[];
};
type Area = Omit<Zone, 'forbiddenChars'> & {
  page: Page;
  from: number;
  to: number;
  rows: { x: number; y: number }[];
  right: number;
  center: number | null;
  font: number;
  fontSize: number;
  matrix: number[];
  space: number;
};

/** Mode de rendu 2 du format PDF. */
const FILL_AND_STROKE = 2;

const COMMON_CHARS =
  'abcdefghijklmnopqrstuvwxyzàâçèéêëîïôùûœABCDEFGHIJKLMNOPQRSTUVWXYZÉ0123456789’/.,:;·–+#%&()';

const CONTACT = /@|https?:|www\.|\d{2}[ .]?\d{2}[ .]?\d{2}/;
const LABEL = /^[^:,]{2,40}:\s*/;
const SEPARATOR = /\s*[,·•|;]\s*/;
const HEADINGS = new Set(
  [
    'profil',
    'profil professionnel',
    'à propos',
    'résumé',
    'présentation',
    'contact',
    'coordonnées',
    'compétences',
    'compétences techniques',
    'expérience',
    'expériences',
    'expérience professionnelle',
    'expériences professionnelles',
    'formation',
    'formations',
    'projets',
    'langues',
    'curriculum vitae',
    'cv',
  ].map(squash),
);

/** Forme comparable d'un texte, quelles que soient ses coupures de ligne. */
function squash(text: string): string {
  return fold(text.normalize('NFKC'))
    .replace(/[’‘]/g, "'")
    .replace(/[\s\p{Cc}\p{Cf}\p{Cn}-]/gu, '');
}

function sorted(text: string): string {
  return Array.from(text).sort().join('');
}

function sum(values: number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

let engine: Promise<WrappedPdfiumModule> | undefined;

async function startEngine(): Promise<WrappedPdfiumModule> {
  const path = createRequire(import.meta.url).resolve('@embedpdf/pdfium/pdfium.wasm');
  const pdfium = await init({ wasmBinary: new Uint8Array(await readFile(path)).buffer });
  pdfium.PDFiumExt_Init();
  return pdfium;
}

/**
 * Réécrit des textes d'un CV en PDF sans toucher au reste : même police, même place, et l'ancien texte
 * est retiré du fichier. Seules les zones repérées ici sont modifiables (ADR-004).
 */
export class ResumeEditor {
  private readonly allocations: number[] = [];
  private readonly pages: Page[] = [];
  private readonly areas = new Map<string, Area>();
  /** Caractères que chaque police du CV sait écrire : un PDF n'embarque que ceux qu'il utilise. */
  private readonly charsets = new Map<number, Set<string>>();
  private document = 0;

  private constructor(private readonly pdfium: WrappedPdfiumModule) {}

  static async open(file: Uint8Array, profile: MasterProfile): Promise<ResumeEditor> {
    const editor = new ResumeEditor(await (engine ??= startEngine()));
    try {
      editor.load(file);
      editor.findZones(profile);
      return editor;
    } catch (error) {
      editor.close();
      throw error;
    }
  }

  get zones(): Zone[] {
    return [...this.areas.values()].map((area) => ({
      id: area.id,
      kind: area.kind,
      text: area.text,
      maxChars: area.maxChars,
      forbiddenChars: Array.from(COMMON_CHARS)
        .filter((char) => {
          const written = this.adapt(char, area);
          return this.missingIn(written, this.fontFor(written, area)).length > 0;
        })
        .join(''),
    }));
  }

  get pageCount(): number {
    return this.pages.length;
  }

  /** Motif pour lequel `text` ne peut pas prendre la place de la zone. */
  misfit({ zoneId, text }: ZoneEdit): string | null {
    const area = this.areas.get(zoneId);
    if (!area) return `zone inconnue : ${zoneId}`;
    const written = this.adapt(text, area);
    const missing = this.missingIn(written, this.fontFor(written, area));
    if (missing.length > 0) {
      return `caractères absents de la police du CV : ${missing.join(' ')}`;
    }
    return this.wrap(written, area) === null
      ? `trop long : ${String(area.maxChars)} caractères au plus`
      : null;
  }

  /** Rend le PDF modifié, après l'avoir relu : tout autre écart de texte annule l'opération. */
  apply(edits: ZoneEdit[]): Uint8Array {
    let expected = this.pages.map(({ flat }) => flat).join('');
    for (const edit of edits) {
      const area = this.areas.get(edit.zoneId);
      const reason = this.misfit(edit);
      if (!area || reason !== null) {
        throw new RunError(`Réécriture impossible dans votre CV : ${reason ?? 'zone inconnue'}.`);
      }
      expected = expected.replace(squash(area.text), '') + squash(edit.text);
      this.write(area, this.adapt(edit.text, area));
    }
    for (const { handle } of this.pages) this.pdfium.FPDFPage_GenerateContent(handle);
    const file = this.save();

    const check = new ResumeEditor(this.pdfium);
    try {
      check.load(file);
      const actual = check.pages.map(({ flat }) => flat).join('');
      if (
        sorted(actual) !== sorted(expected) ||
        !edits.every(({ text }) => actual.includes(squash(text)))
      ) {
        throw new RunError(
          'Votre CV n’a pas pu être modifié sans abîmer son texte. Créez plutôt un autre CV.',
        );
      }
    } finally {
      check.close();
    }
    return file;
  }

  close(): void {
    for (const { handle } of this.pages) this.pdfium.FPDF_ClosePage(handle);
    if (this.document !== 0) this.pdfium.FPDF_CloseDocument(this.document);
    for (const pointer of this.allocations) this.pdfium.pdfium.wasmExports.free(pointer);
  }

  private allocate(size: number): number {
    const pointer = this.pdfium.pdfium.wasmExports.malloc(size);
    this.allocations.push(pointer);
    return pointer;
  }

  /** Lit `count` nombres écrits par PDFium dans un tampon provisoire. */
  private read(
    type: 'float' | 'double' | 'i32',
    count: number,
    fill: (...pointers: number[]) => unknown,
  ): number[] {
    const { wasmExports, getValue } = this.pdfium.pdfium;
    const width = type === 'double' ? 8 : 4;
    const buffer = wasmExports.malloc(width * count);
    const pointers = Array.from({ length: count }, (_, index) => buffer + index * width);
    fill(...pointers);
    const values = pointers.map((pointer) => getValue(pointer, type));
    wasmExports.free(buffer);
    return values;
  }

  private load(file: Uint8Array): void {
    const { pdfium } = this;
    const pointer = this.allocate(file.length);
    pdfium.pdfium.HEAPU8.set(file, pointer);
    this.document = pdfium.FPDF_LoadMemDocument(pointer, file.length, '');
    if (this.document === 0)
      throw new RunError('Votre CV en PDF est illisible. Importez-en un autre dans votre profil.');
    for (let index = 0; index < pdfium.FPDF_GetPageCount(this.document); index++) {
      this.pages.push(this.readPage(pdfium.FPDF_LoadPage(this.document, index)));
    }
  }

  private readPage(handle: number): Page {
    const { pdfium } = this;
    const text = pdfium.FPDFText_LoadPage(handle);
    const page: Page = { handle, letters: [], lines: [], flat: '', origin: [] };
    for (let index = 0; index < pdfium.FPDFText_CountChars(text); index++) {
      const char = String.fromCodePoint(pdfium.FPDFText_GetUnicode(text, index));
      const object = pdfium.FPDFText_GetTextObject(text, index);
      const [x = 0, y = 0] = this.read('double', 2, (left = 0, bottom = 0) =>
        pdfium.FPDFText_GetCharOrigin(text, index, left, bottom),
      );
      const [, right = 0] = this.read('double', 4, (a = 0, b = 0, c = 0, d = 0) =>
        pdfium.FPDFText_GetCharBox(text, index, a, b, c, d),
      );
      const [scale = 1] =
        object === 0
          ? []
          : this.read('float', 6, (pointer = 0) => pdfium.FPDFPageObj_GetMatrix(object, pointer));
      const size = pdfium.FPDFText_GetFontSize(text, index) * scale;
      const previous = page.letters.at(-1);
      const isJoined = object !== 0 && previous?.object === object && previous.x === x;
      page.letters.push({ char, object, x, y, right, size, isJoined });
      for (const unit of squash(char)) {
        page.flat += unit;
        page.origin.push(index);
      }
      if (object === 0) continue;
      const line = page.lines.at(-1);
      if (
        line &&
        Math.abs(line.y - y) < 1 &&
        x - line.right < 1.5 * size &&
        (isJoined || x >= line.right - size / 2)
      ) {
        line.to = index;
        line.right = Math.max(line.right, right);
      } else page.lines.push({ from: index, to: index, x, y, right, size });
    }
    pdfium.FPDFText_ClosePage(text);
    // Une ligature ne prouve pas que la police a chacune de ses lettres.
    page.letters.forEach(({ char, object, isJoined }, index) => {
      if (object === 0 || isJoined || page.letters[index + 1]?.isJoined) return;
      this.charsetOf(pdfium.FPDFTextObj_GetFont(object)).add(char);
    });
    return page;
  }

  private charsetOf(font: number): Set<string> {
    const charset = this.charsets.get(font) ?? new Set<string>();
    this.charsets.set(font, charset);
    return charset;
  }

  private missingIn(text: string, font: number): string[] {
    const charset = this.charsetOf(font);
    return [...new Set(text.replaceAll(' ', ''))].filter((char) => !charset.has(char));
  }

  /**
   * Police de la zone, ou celle de graisse normale de la même famille si elle seule a tous les
   * caractères : un titre en gras n'embarque que les siens.
   */
  private fontFor(text: string, { font }: Area): number {
    if (this.missingIn(text, font).length === 0) return font;
    const { family, isBold } = this.styleOf(font);
    const regular = [...this.charsets.keys()].find((other) => {
      const style = this.styleOf(other);
      return (
        isBold &&
        !style.isBold &&
        style.family === family &&
        this.missingIn(text, other).length === 0
      );
    });
    return regular ?? font;
  }

  private styleOf(font: number): { family: string; isBold: boolean } {
    const { pdfium } = this;
    const size = 200;
    const pointer = pdfium.pdfium.wasmExports.malloc(size);
    pdfium.FPDFFont_GetBaseFontName(font, pointer, size);
    const name = pdfium.pdfium.UTF8ToString(pointer).replace(/^[A-Z]{6}\+/, '');
    pdfium.pdfium.wasmExports.free(pointer);
    return {
      family: name.replace(/[-,]?(bold|semibold|medium|regular|roman|mt|ps)+$/gi, ''),
      isBold: /bold/i.test(name),
    };
  }

  private findZones(profile: MasterProfile): void {
    for (const { id, achievements } of profile.experiences) {
      for (const { id: part, text } of achievements) this.findText(`${id}.${part}`, text);
    }
    for (const { id, description, achievements } of profile.projects) {
      this.findText(id, description);
      for (const { id: part, text } of achievements) this.findText(`${id}.${part}`, text);
    }
    this.findSkills(profile);
    const [first] = this.pages;
    if (!first) return;
    this.findSummary(first);
    this.findHeadline(first, profile);
  }

  private findText(id: string, text: string): void {
    const wanted = squash(text);
    for (const page of this.pages) {
      const at = page.flat.indexOf(wanted);
      const from = page.origin[at];
      const to = page.origin[at + wanted.length - 1];
      if (at < 0 || from === undefined || to === undefined) continue;
      this.addArea(id, 'achievement', page, from, to);
      return;
    }
  }

  private findSkills(profile: MasterProfile): void {
    const known = new Set(namedSkills(profile).map(squash));
    let count = 0;
    for (const page of this.pages) {
      const seen = new Set<Line>();
      for (const line of page.lines) {
        if (seen.has(line) || this.isTaken(page, line)) continue;
        const lines = this.paragraph(page, line, (next) => LABEL.test(this.textOf(page, next)));
        const last = lines.at(-1) ?? line;
        const label = LABEL.exec(this.textOf(page, line))?.[0].trimEnd() ?? '';
        const from = this.skip(page, line.from, squash(label).length);
        const text = this.textOf(page, { from, to: last.to });
        const names = text.replace(/\.$/, '').split(SEPARATOR);
        const familiar = names.filter((name) => known.has(squash(name))).length;
        if (names.length < 3 || text.includes('(') || familiar < 0.7 * names.length) continue;
        for (const part of lines) seen.add(part);
        count++;
        this.addArea(`cv.skills-${String(count)}`, 'skills', page, from, last.to);
      }
    }
  }

  /** Premier paragraphe d'au moins 100 caractères, placé au-dessus de toute réalisation. */
  private findSummary(page: Page): void {
    const tops = [...this.areas.values()]
      .filter((area) => area.page === page && area.kind === 'achievement')
      .map(({ rows }) => rows[0]?.y ?? 0);
    const floor = Math.max(0, ...tops);
    for (const line of page.lines.toSorted((a, b) => b.y - a.y)) {
      if (line.y <= floor) return;
      if (this.isTaken(page, line) || this.isFixed(page, line)) continue;
      const last = this.paragraph(page, line).at(-1) ?? line;
      if (this.textOf(page, { from: line.from, to: last.to }).length < 100) continue;
      this.addArea('cv.summary', 'summary', page, line.from, last.to);
      return;
    }
  }

  /** Titre professionnel : parmi les trois lignes sous le nom, la première qui en a la forme. */
  private findHeadline(page: Page, profile: MasterProfile): void {
    const words = profile.contact.fullName.split(/\s+/).map(squash);
    const named = page.lines.filter((line) => {
      const text = squash(this.textOf(page, line));
      return words.every((word) => text.includes(word)) || words.includes(text);
    });
    const size = Math.max(...named.map((line) => line.size));
    const name = named.filter((line) => line.size > size - 1).toSorted((a, b) => a.y - b.y)[0];
    if (!name) return;
    const line = page.lines
      .filter(({ x, right, y }) => y < name.y - 1 && x < name.right && right > name.x)
      .toSorted((a, b) => b.y - a.y)
      .slice(0, 3)
      .find((candidate) => {
        const text = this.textOf(page, candidate);
        return (
          !this.isTaken(page, candidate) &&
          !this.isFixed(page, candidate) &&
          !/\d/.test(text) &&
          text.length >= 4 &&
          text.length <= 90 &&
          squash(text) !== squash(profile.contact.location ?? '')
        );
      });
    if (!line) return;
    const last = this.paragraph(page, line).at(-1) ?? line;
    const middle = (name.x + name.right) / 2;
    const isCentered =
      line.x > Math.min(...page.lines.map(({ x }) => x)) + 15 &&
      Math.abs((line.x + line.right) / 2 - middle) < 4;
    this.addArea('cv.headline', 'headline', page, line.from, last.to, isCentered ? middle : null);
  }

  private isFixed(page: Page, line: Line): boolean {
    const text = this.textOf(page, line);
    return CONTACT.test(text) || HEADINGS.has(squash(text));
  }

  private isTaken(page: Page, { from, to }: Pick<Line, 'from' | 'to'>): boolean {
    return [...this.areas.values()].some(
      (area) => area.page === page && area.from <= to && area.to >= from,
    );
  }

  /** `line` et les lignes qui la prolongent : même marge, même corps, interligne serré. */
  private paragraph(page: Page, line: Line, stop?: (next: Line) => boolean): Line[] {
    const lines = [line];
    for (;;) {
      const last = lines.at(-1) ?? line;
      const next = page.lines.find(
        ({ x, y, size }) =>
          Math.abs(x - line.x) < 1 &&
          Math.abs(size - line.size) < 0.5 &&
          y < last.y - 1 &&
          last.y - y < 1.7 * size,
      );
      if (!next || this.isTaken(page, next) || this.isFixed(page, next) || stop?.(next)) {
        return lines;
      }
      lines.push(next);
    }
  }

  private textOf(page: Page, { from, to }: Pick<Line, 'from' | 'to'>): string {
    return page.letters
      .slice(from, to + 1)
      .map(({ char }) => char)
      .join('')
      .replace(/\s+/g, ' ')
      .trim();
  }

  /** Indice de la lettre qui suit `count` lettres visibles. */
  private skip(page: Page, from: number, count: number): number {
    return page.origin[page.origin.indexOf(from) + count] ?? from;
  }

  private addArea(
    id: string,
    kind: ZoneKind,
    page: Page,
    from: number,
    to: number,
    center: number | null = null,
  ): void {
    const { pdfium } = this;
    if (this.isTaken(page, { from, to })) return;
    const letters = page.letters.slice(from, to + 1).filter(({ object }) => object !== 0);
    // Un texte rangé dans un objet composé ne se retire pas de la page.
    const objects = new Set(
      Array.from({ length: pdfium.FPDFPage_CountObjects(page.handle) }, (_, index) =>
        pdfium.FPDFPage_GetObject(page.handle, index),
      ),
    );
    if (!letters.every(({ object }) => objects.has(object))) return;
    // Deux zones dans le même objet s'écraseraient l'une l'autre.
    const used = new Set(
      [...this.areas.values()].flatMap((area) =>
        area.page === page
          ? page.letters.slice(area.from, area.to + 1).map(({ object }) => object)
          : [],
      ),
    );
    if (letters.some(({ object }) => used.has(object))) return;

    // La police la plus employée ; un mot en gras au milieu d'une phrase perd donc sa graisse.
    const uses = new Map<number, Letter[]>();
    for (const letter of letters) {
      const font = pdfium.FPDFTextObj_GetFont(letter.object);
      uses.set(font, [...(uses.get(font) ?? []), letter]);
    }
    const [main] = [...uses].toSorted(([, a], [, b]) => b.length - a.length);
    const model = main?.[1][0];
    if (!main || !model) return;
    const [font] = main;
    const [fontSize = 0] = this.read('float', 1, (pointer = 0) =>
      pdfium.FPDFTextObj_GetFontSize(model.object, pointer),
    );
    const matrix = this.read('float', 6, (pointer = 0) =>
      pdfium.FPDFPageObj_GetMatrix(model.object, pointer),
    );
    const [a = 0, b = 0, c = 0] = matrix;
    // Un texte incliné ou vertical ne se remet pas en page ici.
    if (Math.abs(b) > 0.001 || Math.abs(c) > 0.001 || a <= 0) return;

    const rest = this.restOf(page, from, to, { fontSize, matrix });
    if (rest.some((piece) => this.missingIn(piece.text, piece.font).length > 0)) return;

    const rows: { x: number; y: number }[] = [];
    for (const { x, y } of letters) {
      const row = rows.at(-1);
      if (!row || Math.abs(row.y - y) > 1) rows.push({ x, y });
    }
    const [firstRow] = rows;
    if (!firstRow) return;
    const margin = page.lines.find((line) => line.from <= from && line.to >= from)?.x ?? firstRow.x;
    const column = page.lines.filter(({ x }) => center !== null || Math.abs(x - margin) < 15);
    const longest = Math.max(...column.map(({ right }) => right));
    // Des lignes courtes ne disent pas où finit la colonne : sans rien à sa droite, elle va
    // jusqu'à une marge égale à celle de gauche.
    const widest = page.lines.some(({ x }) => x > longest)
      ? longest
      : Math.max(
          longest,
          pdfium.FPDF_GetPageWidthF(page.handle) - Math.min(...page.lines.map(({ x }) => x)),
        );
    const obstacles = page.lines
      .filter(
        (line) =>
          line.x > firstRow.x + 1 &&
          !(line.from <= to && line.to >= from) &&
          rows.some(({ y }) => Math.abs(y - line.y) < line.size),
      )
      .map(({ x }) => x - model.size);
    const right = Math.min(widest, ...obstacles);

    const text = this.textOf(page, { from, to });
    const area: Area = {
      id,
      kind,
      text,
      maxChars: 0,
      page,
      from,
      to,
      rows,
      right,
      center,
      font,
      fontSize,
      matrix,
      space: 0.25 * fontSize * a,
    };
    // L'espace n'est souvent pas dans la police : sa largeur se déduit des mots voisins.
    const gaps = page.letters.slice(from, to).flatMap(({ char }, index) => {
      const before = page.letters[from + index - 1];
      const after = page.letters[from + index + 1];
      if (char !== ' ' || !before?.object || !after?.object || before.y !== after.y) return [];
      return [after.x - before.x - this.widthOf(before.char, font, area)];
    });
    const usual = gaps.filter((gap) => gap > 0).toSorted((x, y) => x - y);
    area.space = usual[Math.floor(usual.length / 2)] ?? area.space;

    const average = (this.widthOf(text.replaceAll(' ', ''), font, area) + 1) / text.length;
    const spaces = (area.space * (text.split(' ').length - 1)) / text.length;
    const room =
      center === null
        ? sum(rows.map(({ x }) => right - x))
        : 2 * Math.min(center - Math.min(...page.lines.map(({ x }) => x)), widest - center);
    area.maxChars = Math.max(text.length, Math.floor((0.95 * room) / (average + spaces)));
    this.areas.set(id, area);
  }

  private widthOf(
    text: string,
    font: number,
    { fontSize, matrix }: Pick<Area, 'fontSize' | 'matrix'>,
  ): number {
    const widths = Array.from(text, (char) => {
      const [width = 0] = this.read('float', 1, (pointer = 0) =>
        this.pdfium.FPDFFont_GetGlyphWidth(font, char.codePointAt(0) ?? 0, fontSize, pointer),
      );
      return width;
    });
    return sum(widths) * (matrix[0] ?? 1);
  }

  /** Emploie l'apostrophe et le tiret que la police possède. */
  private adapt(text: string, area: Area): string {
    const charset = this.charsetOf(this.fontFor(text, area));
    const variants = [
      ['’', "'"],
      ['–', '-'],
    ] as const;
    let written = text.replace(/\s+/g, ' ').trim();
    for (const [curly, plain] of variants) {
      if (!charset.has(curly)) written = written.replaceAll(curly, plain);
      else if (!charset.has(plain)) written = written.replaceAll(plain, curly);
    }
    return written;
  }

  /** Répartit les mots sur les lignes de la zone ; nul s'ils n'y tiennent pas. */
  private wrap(text: string, area: Area): { text: string; x: number; y: number }[][] | null {
    const { rows, right, center, space } = area;
    const font = this.fontFor(text, area);
    // Marge d'un pour cent : l'original peut avoir des lettres un peu plus serrées.
    const limit = right + 0.01 * (right - (rows[0]?.x ?? 0));
    const lines: { text: string; x: number; y: number }[][] = [];
    let cursor = Infinity;
    for (const word of text.split(' ')) {
      const width = this.widthOf(word, font, area);
      if (cursor + width > limit) {
        const row = rows[lines.length];
        if (!row) return null;
        lines.push([]);
        cursor = row.x;
        if (center === null && cursor + width > limit) return null;
      }
      const y = rows[lines.length - 1]?.y ?? 0;
      lines.at(-1)?.push({ text: word, x: cursor, y });
      cursor += width + space;
    }
    if (center === null) return lines;
    // Une ligne centrée grandit des deux côtés, sans dépasser les marges de la page.
    const margin = Math.min(...area.page.lines.map(({ x }) => x));
    const words = text.split(' ');
    const width =
      sum(words.map((word) => this.widthOf(word, font, area))) + space * (words.length - 1);
    const left = center - width / 2;
    const y = rows[0]?.y ?? 0;
    if (rows.length > 1 || left < margin || center + width / 2 > limit) return null;
    let x = left;
    return [
      words.map((word) => {
        const placed = { text: word, x, y };
        x += this.widthOf(word, font, area) + space;
        return placed;
      }),
    ];
  }

  private write(area: Area, text: string): void {
    const { pdfium } = this;
    const { page, from, to, fontSize, matrix } = area;
    const font = this.fontFor(text, area);
    const isThickened = font !== area.font;
    const letters = page.letters.slice(from, to + 1);
    const objects = [...new Set(letters.map(({ object }) => object))].filter((it) => it !== 0);
    const [model = 0] = objects.filter(
      (object) => pdfium.FPDFTextObj_GetFont(object) === area.font,
    );
    const place = this.indexOf(page, objects[0] ?? 0);
    const color = this.read('i32', 4, (r = 0, g = 0, b = 0, a = 0) =>
      pdfium.FPDFPageObj_GetFillColor(model, r, g, b, a),
    );
    const rest = this.restOf(page, from, to, area);
    const pieces = [
      ...rest.filter(({ y, x }) => y > (area.rows[0]?.y ?? 0) + 1 || x < (area.rows[0]?.x ?? 0)),
      ...(this.wrap(text, area) ?? []).flat().map((word) => ({ ...word, font })),
      ...rest.filter(({ y, x }) => !(y > (area.rows[0]?.y ?? 0) + 1 || x < (area.rows[0]?.x ?? 0))),
    ];
    // Réemployer les objets en place garde l'ordre de lecture que suivent les logiciels de tri.
    const reusable = objects.filter((object) => {
      const [size] = this.read('float', 1, (pointer = 0) =>
        pdfium.FPDFTextObj_GetFontSize(object, pointer),
      );
      return pdfium.FPDFTextObj_GetFont(object) === font && size === fontSize;
    });
    const kept = new Set<number>();
    for (const [rank, piece] of pieces.entries()) {
      let object = piece.font === font ? reusable.shift() : undefined;
      if (object === undefined) {
        object = pdfium.FPDFPageObj_CreateTextObj(this.document, piece.font, fontSize);
        pdfium.FPDFPage_InsertObjectAtIndex(page.handle, object, place + rank);
      }
      kept.add(object);
      const [r = 0, g = 0, b = 0, a = 255] = color;
      const bytes = (piece.text.length + 1) * 2;
      const pointer = this.allocate(Math.max(bytes, 24));
      pdfium.pdfium.stringToUTF16(piece.text, pointer, bytes);
      pdfium.FPDFText_SetText(object, pointer);
      [...matrix.slice(0, 4), piece.x, piece.y].forEach((value, index) => {
        pdfium.pdfium.setValue(pointer + index * 4, value, 'float');
      });
      pdfium.FPDFPageObj_SetMatrix(object, pointer);
      pdfium.FPDFPageObj_SetFillColor(object, r, g, b, a);
      if (isThickened && piece.font === font) {
        pdfium.FPDFPageObj_SetStrokeColor(object, r, g, b, a);
        pdfium.FPDFPageObj_SetStrokeWidth(object, 0.03 * fontSize);
        pdfium.FPDFTextObj_SetTextRenderMode(object, FILL_AND_STROKE);
      }
    }
    for (const object of objects) {
      if (kept.has(object)) continue;
      pdfium.FPDFPage_RemoveObject(page.handle, object);
      pdfium.FPDFPageObj_Destroy(object);
    }
  }

  /** Un objet peut contenir plus que la zone, comme une puce ou un libellé : ce reste est réécrit. */
  private restOf(page: Page, from: number, to: number, scale: Pick<Area, 'fontSize' | 'matrix'>) {
    const objects = new Set(page.letters.slice(from, to + 1).map(({ object }) => object));
    let end = 0;
    return page.letters.flatMap(({ char, object, x, y, isJoined }, index) => {
      if ((index >= from && index <= to) || object === 0 || !objects.has(object)) return [];
      const font = this.pdfium.FPDFTextObj_GetFont(object);
      const piece = { text: char, x: isJoined ? end : x, y, font };
      end = piece.x + this.widthOf(char, font, scale);
      return char.trim() === '' ? [] : [piece];
    });
  }

  private indexOf({ handle }: Page, object: number): number {
    const count = this.pdfium.FPDFPage_CountObjects(handle);
    for (let index = 0; index < count; index++) {
      if (this.pdfium.FPDFPage_GetObject(handle, index) === object) return index;
    }
    return count;
  }

  private save(): Uint8Array {
    const { pdfium } = this;
    const writer = pdfium.PDFiumExt_OpenFileWriter();
    pdfium.PDFiumExt_SaveAsCopy(this.document, writer);
    const size = pdfium.PDFiumExt_GetFileWriterSize(writer);
    const pointer = this.allocate(size);
    pdfium.PDFiumExt_GetFileWriterData(writer, pointer, size);
    pdfium.PDFiumExt_CloseFileWriter(writer);
    return pdfium.pdfium.HEAPU8.slice(pointer, pointer + size);
  }
}
