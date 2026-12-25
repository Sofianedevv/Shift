import { pdfResponse } from '../../../lib/pdf-response';

export function GET() {
  return pdfResponse('/profile/resume');
}
