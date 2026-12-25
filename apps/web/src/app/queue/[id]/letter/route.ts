import { pdfResponse } from '../../../../lib/pdf-response';

export async function GET(_: Request, { params }: RouteContext<'/queue/[id]/letter'>) {
  const { id } = await params;
  return pdfResponse(`/applications/${encodeURIComponent(id)}/letter`);
}
