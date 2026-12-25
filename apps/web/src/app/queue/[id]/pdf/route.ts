import { pdfResponse } from '../../../../lib/pdf-response';

export async function GET(_: Request, { params }: RouteContext<'/queue/[id]/pdf'>) {
  const { id } = await params;
  return pdfResponse(`/applications/${encodeURIComponent(id)}/pdf`);
}
