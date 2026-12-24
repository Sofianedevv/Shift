import { Module } from '@nestjs/common';
import { LlmProvider } from './llm.provider.js';
import { OpenAiProvider } from './openai.provider.js';

/** Réservé au worker : l'API n'appelle jamais de LLM (ADR-002). */
@Module({
  providers: [{ provide: LlmProvider, useClass: OpenAiProvider }],
  exports: [LlmProvider],
})
export class AiModule {}
