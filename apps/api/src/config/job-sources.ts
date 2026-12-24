import { z } from 'zod';

const path = z.string().min(1);

/** Champ d'une offre → chemin de sa valeur dans un élément du flux (`company.name`). */
const fieldPathsSchema = z.strictObject({
  externalId: path.optional(),
  title: path,
  company: path.optional(),
  location: path.optional(),
  remoteMode: path.optional(),
  contractType: path.optional(),
  applyUrl: path.optional(),
  applyEmail: path.optional(),
  descriptionRaw: path,
  stackTags: path.optional(),
});

export type FieldPaths = z.infer<typeof fieldPathsSchema>;

const common = {
  name: z
    .string()
    .regex(/^[a-z0-9-]{1,80}$/, 'nom attendu : minuscules, chiffres et tirets')
    .refine(
      (name) =>
        !/^(manual-|greenhouse-|lever-|ashby-|(france-travail|adzuna|arbeitnow)$)/.test(name),
      'nom réservé à une source intégrée',
    ),
  url: z.url({ protocol: /^https?$/ }),
};

const rssFieldPathsSchema = fieldPathsSchema.extend({
  externalId: path.default('guid'),
  title: path.default('title'),
  applyUrl: path.default('link'),
  descriptionRaw: path.default('description'),
  stackTags: path.default('category'),
});

const jobSourceSchema = z.discriminatedUnion('format', [
  z.strictObject({
    ...common,
    format: z.literal('xml'),
    itemsPath: path.default('rss.channel.item'),
    fields: rssFieldPathsSchema.prefault({}),
  }),
  z.strictObject({
    ...common,
    format: z.literal('json'),
    /** Absent quand la réponse est directement un tableau. */
    itemsPath: path.optional(),
    fields: fieldPathsSchema,
  }),
]);

export type JobSource = z.infer<typeof jobSourceSchema>;

export const jobSourcesSchema = z
  .array(jobSourceSchema)
  .refine(
    (sources) => new Set(sources.map((source) => source.name)).size === sources.length,
    'deux sources portent le même nom',
  );
