import { Inject, Injectable, Logger } from '@nestjs/common';
import OpenAI, { APIError } from 'openai';
import { zodTextFormat } from 'openai/helpers/zod';
import { ENV } from '../config/config.module.js';
import type { Env } from '../config/env.js';
import { RunError } from '../queues/run-error.js';
import { type GenerationRequest, LlmProvider } from './llm.provider.js';

/** En changer impose de vider les colonnes `embedding` : deux modèles ne sont pas comparables. */
const EMBEDDING_MODEL = 'text-embedding-3-small';
const EMBEDDING_DIMENSIONS = 1536;

const logger = new Logger('OpenAiProvider');

/** Le motif technique va au journal, sans extrait de la réponse, qui peut citer le CV. */
function unusable(detail: string): RunError {
  logger.warn(`Réponse du modèle inutilisable : ${detail}`);
  return new RunError('L’IA a rendu une réponse inutilisable. Réessayez.');
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    throw unusable('JSON invalide');
  }
}

function describeFailure(status: number | undefined): string {
  if (status === 401) return 'Le service d’IA refuse la clé OPENAI_API_KEY. Vérifiez-la.';
  if (status === 429) {
    return 'Le service d’IA a atteint sa limite. Vérifiez votre crédit ou réessayez plus tard.';
  }
  if (status === 400) return 'Le service d’IA a refusé la demande. Réessayez.';
  return 'Le service d’IA est indisponible. Réessayez dans quelques minutes.';
}

@Injectable()
export class OpenAiProvider extends LlmProvider {
  readonly model: string;
  private readonly apiKey: string;

  constructor(@Inject(ENV) env: Env) {
    super();
    this.model = env.LLM_MODEL;
    this.apiKey = env.OPENAI_API_KEY;
  }

  async embed(texts: string[]): Promise<number[][]> {
    const { data } = await this.call((client) =>
      client.embeddings.create({
        model: EMBEDDING_MODEL,
        dimensions: EMBEDDING_DIMENSIONS,
        input: texts,
      }),
    );
    if (data.length !== texts.length) {
      throw new RunError('Le fournisseur d’IA a rendu un résultat incomplet.', { retryable: true });
    }
    return data.map(({ embedding }) => embedding);
  }

  async generate<T>({ name, schema, instructions, input }: GenerationRequest<T>): Promise<T> {
    const response = await this.call((client) =>
      client.responses.create({
        model: this.model,
        instructions,
        input,
        text: { format: zodTextFormat(schema, name) },
        max_output_tokens: 16_000,
        // Le CV ne doit pas être conservé pour être relu par l'API.
        store: false,
      }),
    );
    // Un refus du modèle ne produit pas de texte : il est donc traité ici aussi.
    if (response.status !== 'completed' || response.output_text === '') {
      throw unusable(`réponse vide ou incomplète (${String(response.status)})`);
    }
    const result = schema.safeParse(parseJson(response.output_text));
    if (!result.success) throw unusable(`format « ${name} » non respecté`);
    return result.data;
  }

  private async call<R>(request: (client: OpenAI) => Promise<R>): Promise<R> {
    // Réessayable : la panne vient de l'installation, pas de l'offre ou du CV en cours.
    if (this.apiKey === '') {
      throw new RunError('L’IA n’est pas configurée : renseignez OPENAI_API_KEY.', {
        retryable: true,
      });
    }
    try {
      return await request(new OpenAI({ apiKey: this.apiKey, timeout: 120_000, maxRetries: 1 }));
    } catch (error) {
      if (!(error instanceof APIError)) throw error;
      const status = error.status as number | undefined;
      // Sans `cause` : le message du fournisseur peut citer le contenu envoyé.
      logger.warn(`Échec du fournisseur d’IA (${String(status ?? 'réseau')})`);
      throw new RunError(describeFailure(status), { retryable: status !== 400 });
    }
  }
}
