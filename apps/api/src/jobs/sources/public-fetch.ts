import { lookup } from 'node:dns';
import { type IncomingMessage, request as httpRequest } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { BlockList, isIP, type LookupFunction } from 'node:net';
import { IngestionError } from './ingestion-error.js';

const TIMEOUT_MS = 10_000;
const MAX_BYTES = 10 * 1024 * 1024;
const MAX_REDIRECTS = 4;

const privateIpv4 = new BlockList();
for (const [network, prefix] of [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['224.0.0.0', 3],
] as const) {
  privateIpv4.addSubnet(network, prefix);
}

// Seul l'espace global est admis, sans les préfixes qui encapsulent une adresse IPv4.
const globalIpv6 = new BlockList();
globalIpv6.addSubnet('2000::', 3, 'ipv6');
const tunnelIpv6 = new BlockList();
tunnelIpv6.addSubnet('2001::', 32, 'ipv6');
tunnelIpv6.addSubnet('2002::', 16, 'ipv6');

export function isPublicAddress(address: string): boolean {
  if (isIP(address) === 4) return !privateIpv4.check(address);
  return globalIpv6.check(address, 'ipv6') && !tunnelIpv6.check(address, 'ipv6');
}

// Contrôle fait à la connexion : une réponse DNS qui change entre-temps ne le contourne pas.
const publicLookup: LookupFunction = (hostname, options, callback) => {
  lookup(hostname, { ...options, all: true }, (error, addresses) => {
    // En cas d'erreur, Node n'envoie pas de liste, malgré le type déclaré.
    if (error) {
      callback(error, []);
      return;
    }
    const [first] = addresses;
    if (!first || !addresses.every(({ address }) => isPublicAddress(address))) {
      callback(new IngestionError('Adresse refusée : elle ne mène pas à un site public.'), []);
    } else if (options.all) callback(null, addresses);
    else callback(null, first.address, first.family);
  });
};

export type FetchInit = {
  method?: 'GET' | 'POST';
  headers?: Record<string, string>;
  body?: string;
};

/** Lit une URL fournie par un tiers sans donner accès au réseau interne. */
export async function fetchPublicText(url: string, init: FetchInit = {}): Promise<string> {
  let target = new URL(url);
  for (let redirects = 0; redirects <= MAX_REDIRECTS; redirects++) {
    const response = await request(target, redirects === 0 ? init : {});
    const status = response.statusCode ?? 0;
    if (status >= 300 && status < 400 && response.headers.location) {
      response.destroy();
      // La requête suivante part sans `init` : un jeton ne doit pas suivre une redirection.
      target = new URL(response.headers.location, target);
      continue;
    }
    if (status < 200 || status > 299) {
      response.destroy();
      throw new IngestionError(`${target.hostname} a répondu ${String(status)}.`, {
        retryable: status >= 500 || status === 429,
      });
    }
    return decode(await readBody(response, target), response.headers['content-type'] ?? '');
  }
  throw new IngestionError('Trop de redirections.');
}

function request(
  target: URL,
  { method = 'GET', headers, body }: FetchInit,
): Promise<IncomingMessage> {
  if (target.protocol !== 'http:' && target.protocol !== 'https:') {
    throw new IngestionError('Seules les adresses http et https sont acceptées.');
  }
  // Une adresse IP écrite dans l'URL ne passe pas par `lookup`.
  const host = target.hostname.replace(/^\[|\]$/g, '');
  if (isIP(host) && !isPublicAddress(host)) {
    throw new IngestionError('Adresse refusée : elle ne mène pas à un site public.');
  }
  const send = target.protocol === 'https:' ? httpsRequest : httpRequest;
  return new Promise((resolve, reject) => {
    send(
      target,
      {
        method,
        lookup: publicLookup,
        signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: {
          'user-agent': 'Mozilla/5.0 (compatible; job-aggregator)',
          accept: '*/*',
          ...headers,
        },
      },
      resolve,
    )
      .on('error', (error) => {
        reject(toIngestionError(error, target));
      })
      .end(body);
  });
}

async function readBody(response: IncomingMessage, target: URL): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let size = 0;
  try {
    for await (const chunk of response as AsyncIterable<Buffer>) {
      size += chunk.length;
      if (size > MAX_BYTES) throw new IngestionError('Réponse trop volumineuse.');
      chunks.push(chunk);
    }
  } catch (error) {
    throw toIngestionError(error, target);
  }
  return Buffer.concat(chunks);
}

function decode(body: Buffer, contentType: string): string {
  const declared =
    /charset=["']?([\w-]+)/i.exec(contentType) ??
    /(?:encoding|charset)=["']?([\w-]+)/i.exec(body.toString('latin1', 0, 1_024));
  const charset = declared?.[1] ?? 'utf-8';
  try {
    return new TextDecoder(charset).decode(body);
  } catch (cause) {
    throw new IngestionError(`Encodage non pris en charge : ${charset}.`, { cause });
  }
}

function toIngestionError(cause: unknown, target: URL): IngestionError {
  if (cause instanceof IngestionError) return cause;
  return new IngestionError(`${target.hostname} est injoignable.`, { retryable: true, cause });
}
