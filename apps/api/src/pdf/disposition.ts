/** En-tête d'un PDF nommé ; l'apostrophe, séparateur de ce format (RFC 8187), est encodée aussi. */
export function pdfDisposition(type: 'inline' | 'attachment', fileName: string): string {
  return `${type}; filename*=UTF-8''${encodeURIComponent(fileName).replaceAll("'", '%27')}`;
}
