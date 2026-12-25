/** Une `API_URL` invalide est signalée dès le démarrage ; le serveur ne rend alors que des 500. */
export async function register(): Promise<void> {
  await import('./lib/api');
}
