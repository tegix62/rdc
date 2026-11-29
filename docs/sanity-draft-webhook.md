# Auto-rebuild the preview when you save a draft

**What this does:** while you write an unpublished post, the preview at
`preview.rumeau-design-co.pages.dev` rebuilds by itself about two minutes after
you stop typing. No asking, no "Run workflow".

The repo side is done. The one remaining step is a webhook in Sanity, which only
you can create because it lives in your Sanity project. Five minutes.

Read `docs/sanity-publish-webhook.md` first if you have not. This is the same
mechanism, and its warning about deploy storms applies here too.

---

## Why this one cannot touch the live site

The webhook sends `sanity-draft`. Only the preview workflow
(`deploy-pages.yml`) listens for that name. The production workflow
(`deploy-production.yml`) accepts `sanity-publish` and nothing else, so a draft
save has no path to rumeaudesign.co. Publishing still goes through the existing
publish webhook, exactly as before.

## Why it does not build on every keystroke

Studio saves a draft every second or so while you type, and every save fires the
webhook. The preview workflow waits 90 seconds before doing anything, and a newer
save cancels a waiting run. So a writing session builds once, after you pause.

The cost of that is a column of short **cancelled** runs in GitHub's Actions tab
while you write. They are expected, cost nothing on a public repository, and the
Deploy alarm ignores them. It only opens an issue when a run *fails*.

---

## Set it up

You can reuse the classic token you made for the publish webhook. If you no
longer have it, step 1 of `docs/sanity-publish-webhook.md` makes a new one.

1. [manage.sanity.io](https://manage.sanity.io) → the `8337vjtf` project →
   **API** → **Webhooks** → Create webhook.
2. **Name:** `Preview rebuild on draft save`.
3. **Dataset:** `production`.
4. **URL:** `https://api.github.com/repos/tegix62/rdc/dispatches`
5. **Trigger on:** Create, Update, Delete.
6. **Filter:** set it to exactly
   ```
   _id in path("drafts.**")
   ```
   This makes the webhook fire for drafts only. Published changes already
   trigger the publish webhook, so without this filter every publish would
   trigger both.
7. **Projection** (the "Customize payloads with GROQ projections" field, above
   Advanced settings, not an HTTP header):
   ```
   {"event_type": "sanity-draft"}
   ```
   `sanity-draft`, not `sanity-publish`. This name is what keeps it off the live
   site.
8. **HTTP method:** POST.
9. **HTTP Headers**, add two:
   - `Authorization` → `Bearer <the classic token>`
   - `Accept` → `application/vnd.github+json`
10. **Drafts: CHECK this one.** This is the one difference from the publish
    webhook, where it stays unchecked. Without it Sanity never fires on a draft
    and nothing happens. **Versions:** leave unchecked.
11. **Secret:** leave empty.
12. Save. A `204` from GitHub in the webhook's attempt log means it worked.

## Check it worked

Type a word into any draft, wait about two minutes, then open
https://github.com/tegix62/rdc/actions/workflows/deploy-pages.yml. You should
see a run named `sanity-draft` that went green, possibly with some cancelled
runs before it. Refresh the post on the preview and your word is there.

If no `sanity-draft` run appears at all, look at the webhook's attempt log in
Sanity:

- **401:** the token or the `Authorization` header is wrong.
- **404:** the URL is mistyped.
- **No attempts at all:** the Drafts box is unchecked, or the filter is
  excluding everything. Clear the filter to test; if that fixes it, the filter
  was the problem, and leaving it empty is safe, just noisier on publish.

## How to stop it

Disable or delete the webhook at manage.sanity.io → API → Webhooks. Nothing else
depends on it. The preview goes back to rebuilding on publish and push only, and
no content is affected.
