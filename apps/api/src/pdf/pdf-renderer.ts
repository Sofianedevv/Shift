import { Injectable, type OnModuleDestroy } from '@nestjs/common';
import { type Browser, chromium } from 'playwright';

@Injectable()
export class PdfRenderer implements OnModuleDestroy {
  private browser: Browser | undefined;

  /** Le HTML porte du texte externe : ni JavaScript, ni réseau (ADR-004). */
  async print(html: string): Promise<{ pdf: Buffer; pageCount: number }> {
    if (!this.browser?.isConnected()) this.browser = await chromium.launch();
    const context = await this.browser.newContext({ javaScriptEnabled: false, offline: true });
    try {
      await context.route('**/*', (route) => route.abort());
      const page = await context.newPage();
      await page.setContent(html);
      // Évalué par Playwright, donc possible même si la page ne peut pas exécuter de script.
      await page.evaluate('document.fonts.ready.then(() => null)');
      const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true, tagged: true });
      const pageCount = pdf.toString('latin1').match(/\/Type\s*\/Page\b/g)?.length ?? 0;
      return { pdf, pageCount };
    } finally {
      await context.close();
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.browser?.close();
  }
}
