import { ApiError, apiFetch } from '../../../../lib/api';

export async function GET(_: Request, { params }: RouteContext<'/queue/[id]/pdf'>) {
  const { id } = await params;
  try {
    const pdf = await apiFetch(`/applications/${encodeURIComponent(id)}/pdf`);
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
