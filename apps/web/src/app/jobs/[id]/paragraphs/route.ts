import { jobDetailSchema } from '@shift/shared';
import { api, ApiError } from '../../../../lib/api';
import { requireUserId } from '../../../../lib/session';

/** Texte annoté d'une offre, lu à la demande : il pèse trop pour accompagner chaque ligne du feed. */
export async function GET(_: Request, { params }: RouteContext<'/jobs/[id]/paragraphs'>) {
  const userId = await requireUserId();
  const { id } = await params;
  try {
    const { paragraphs } = await api(
      `/jobs/${encodeURIComponent(id)}?userId=${userId}`,
      jobDetailSchema,
    );
    return Response.json(paragraphs);
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    return Response.json({ message: error.message }, { status: error.status });
  }
}
