import "server-only";
import { cache } from "react";
import { z } from "zod";
import { readContent } from "@/lib/books";

const whoSchema = z.object({ name: z.string(), lines: z.array(z.string()) });

const aboutSchema = z.object({
  publisher: z.object({
    name: z.string(),
    tagline: z.string(),
    background: z.array(z.string()),
    purpose: z.array(z.string()),
  }),
  author: whoSchema,
  church: whoSchema,
});

/** 소개 화면의 글. 기존 앱에서 가져온 것이라 직접 고치지 않는다(`npm run import-books`). */
export const getAbout = cache(async () => aboutSchema.parse(await readContent("about.json")));
