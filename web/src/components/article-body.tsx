import type { Block } from "@/lib/books";

function BlockView({ block }: { block: Block }) {
  switch (block.t) {
    case "h2":
    case "h3": {
      const Heading = block.t;
      return (
        <Heading>
          {block.tag && <span className="mr-2 text-primary">{block.tag}</span>}
          {block.c}
        </Heading>
      );
    }
    case "p":
      return <p>{block.c}</p>;
    case "lead":
      return <p className="font-semibold">{block.c}</p>;
    case "pq":
      return <p className="pull-quote">{block.c}</p>;
    case "scripture":
      return (
        <blockquote className="scripture">
          <cite className="mb-1 block font-semibold text-primary not-italic">{block.ref}</cite>
          {block.c}
        </blockquote>
      );
    case "list":
      return (
        <ul>
          {block.items.map((item, index) => (
            <li key={index}>{item}</li>
          ))}
        </ul>
      );
  }
}

export function ArticleBody({ blocks }: { blocks: Block[] }) {
  return blocks.map((block, index) => <BlockView key={index} block={block} />);
}
