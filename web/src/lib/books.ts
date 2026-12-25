import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { cache } from "react";
import { z } from "zod";

const blockSchema = z.discriminatedUnion("t", [
  z.object({ t: z.literal("h2"), c: z.string(), tag: z.string().optional() }),
  z.object({ t: z.literal("h3"), c: z.string(), tag: z.string().optional() }),
  z.object({ t: z.literal("p"), c: z.string() }),
  z.object({ t: z.literal("lead"), c: z.string() }),
  z.object({ t: z.literal("pq"), c: z.string() }),
  z.object({ t: z.literal("scripture"), ref: z.string(), c: z.string() }),
  z.object({ t: z.literal("list"), items: z.array(z.string()) }),
]);

const articleSchema = z.object({
  id: z.string(),
  title: z.string(),
  date: z.string(),
  url: z.url(),
  blocks: z.array(blockSchema),
});

const bookSchema = z.object({
  slug: z.string(),
  chapters: z.array(
    z.object({ number: z.string(), title: z.string(), articles: z.array(articleSchema) }),
  ),
});

const catalogSchema = z.array(
  z.object({
    slug: z.string(),
    series: z.string(),
    title: z.string(),
    subtitle: z.string(),
    count: z.number(),
  }),
);

export type Block = z.infer<typeof blockSchema>;
export type BookMeta = z.infer<typeof catalogSchema>[number];

export async function readContent(file: string): Promise<unknown> {
  return JSON.parse(await readFile(path.join(process.cwd(), "content", file), "utf8"));
}

export const getCatalog = cache(async () => catalogSchema.parse(await readContent("catalog.json")));

export const getBook = cache(async (slug: string) => {
  const meta = (await getCatalog()).find((book) => book.slug === slug);
  if (!meta) return null;
  const { chapters } = bookSchema.parse(await readContent(`books/${slug}.json`));
  return { ...meta, chapters };
});

export const getBooks = cache(async () => {
  const books = await Promise.all((await getCatalog()).map(({ slug }) => getBook(slug)));
  return books.filter((book) => book !== null);
});
