import { pdfResponse } from '../../../lib/pdf-response';
import { requireUserId } from '../../../lib/session';

export async function GET() {
  return pdfResponse(`/profiles/${await requireUserId()}/resume`);
}
