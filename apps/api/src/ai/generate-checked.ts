import type { ContentIssue } from '@shift/shared';
import type { GenerationRequest, LlmProvider } from './llm.provider.js';

/** Une génération et deux relances (ADR-003). */
const MAX_GENERATIONS = 3;

/** Relance le modèle avec la liste des erreurs ; rend la dernière réponse et ce qui y reste faux. */
export async function generateChecked<T>(
  llm: Pick<LlmProvider, 'generate'>,
  request: GenerationRequest<T>,
  check: (output: T) => ContentIssue[],
): Promise<{ output: T; issues: ContentIssue[] }> {
  let input = request.input;
  for (let generation = 1; ; generation++) {
    const output = await llm.generate({ ...request, input });
    const issues = check(output);
    if (issues.length === 0 || generation === MAX_GENERATIONS) return { output, issues };
    input = `${request.input}\n\nTa réponse précédente a été refusée. Corrige ces erreurs :\n${JSON.stringify(issues)}`;
  }
}
