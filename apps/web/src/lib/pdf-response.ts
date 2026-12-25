import { ApiError, apiFetch } from './api';

/** Relaie un PDF de l'API au navigateur, sous le nom qu'elle lui donne. */
export async function pdfResponse(path: string): Promise<Response> {
  try {
    const pdf = await apiFetch(path);
    return new Response(pdf.body, {
      headers: {
        'content-type': 'application/pdf',
        'content-disposition': pdf.headers.get('content-disposition') ?? 'attachment',
      },
    });
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    return new Response(`PDF indisponible. ${error.message}`, {
      status: error.status,
      headers: { 'content-type': 'text/plain; charset=utf-8' },
    });
  }
}
