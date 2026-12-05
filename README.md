# Blog

Write Markdown in `content/`. The site (layout, artwork, reading time, index pages, RSS) is generated. No dependencies, only Node 20+.

## Writing a post

```sh
npm run new -- "Post title" --topic ai      # or --topic agriculture
```

This creates `content/post-title.md` as a draft. Write below the `---` block, preview with `npm run dev` (http://localhost:4000, drafts visible, rebuilds on save), then **delete the `draft: true` line** to publish. Commit and push to `main`, and GitHub Actions builds and deploys.

```markdown
---
title: Post title
dek: One-sentence subtitle shown under the title and in lists.
date: 2026-12-05
topic: ai
description: Optional. Used for search/social previews. Defaults to the dek.
draft: true
---

Normal Markdown: ## headings, **bold**, *italic*, [links](https://...), lists, > quotes,
`code`, fenced code blocks, tables, and images: ![alt text](/images/photo.png "Optional caption")
```

Put images in `static/images/` and refer to them as `/images/photo.png`. Links to other posts look like `/posts/other-slug.html`.

### Optional special blocks

```markdown
::: questions
1. A numbered list rendered as large numbered questions.
:::

::: book
## Book title
Author · Year

Your review.
:::

::: references
Small muted note: sources, caveats, editorial notes.
:::

::: callout
A highlighted aside.
:::

::: diagram Optional accessible name
Plain lines are boxes
-> lines starting with -> are arrows between boxes
Another box
---
--- starts a second chain
:::
```

Raw HTML also works in a post if you ever need a one-off.

## Site settings

- `site.json`: title, homepage text, URL, email, and the topics (name + blurb).
- `templates/`: the HTML for each page type. `static/styles.css`: the design.
- Adding a third topic: add it to `site.json`, and add a color line to `static/styles.css` (`[data-topic="x"] { --topic: ...; }`).

## One-time setup

In the GitHub repo: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
