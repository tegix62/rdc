# Editing the site

All the site's content lives in Sanity, not in the code. You never need to
touch a file to change words or swap an image.

## The plain way: Sanity Studio

**https://rumeau-design-co.sanity.studio**

A form-based editor: pick a document on the left, edit fields on the right,
hit Publish. Everything is here - case studies, blog posts, page copy, and
the homepage text under **Site Settings**.

You need a Sanity account invited to the project (`8337vjtf`). If you can't
get in, sign up at sanity.io/manage with your email and ask to be added.

Publishing does **not** update the live site by itself - see "Seeing changes
live" below.

### Where things are

- **Work:** Projects (drag to set their order on the site). The single works
  and the sketches are in the **Pieces** tool, along the top.
- **Writing:** Pages, Blog.
- **Site settings:** the settings themselves, the Contact form, and Fonts.
- Along the top: **Pages** (Studio opens there), **Pieces**, **Rooms**,
  **Structure** (these forms) and **Click to edit** (the site, clickable).

A project opens on **Page**: a folded Intro, then the Page Builder. Its
title and everything else are under **Tile & details**. A piece opens on its
six fields, with the rest folded under **More**. A blog post opens on
**Write**, straight onto the text: the title and header image are folded at
the top. Pages fold their title and intro the same way. The page builder
shows ten blocks before "Show all".

### Pieces

**Pieces** is one wall of pictures, newest first. Choose **Pieces**,
**Sketches** (kept off the site) or **Needs alt text** (pictures a visitor
can meet with no description, most used first). Narrow it to one project, or search.
It opens on Pieces each time.

To add, press the plus and choose pictures, or drop them onto the wall. Under
Pieces each becomes a draft, with its title and address from the filename, in
the project you have picked. Under Sketches each is saved as a sketch at once.
HEIC files are refused: export them as JPEG.

Press a picture to open it. What you change saves by itself; **Undo** takes it
back. **Publish** puts the open piece on the site, or, with none open, every
unpublished piece showing. **Edit** opens the plain form for anything rare.

Alt text belongs to the picture, so writing it once covers every place the
picture is used.

### Media rows

Most of a project page is media rows. Open one and you see the row drawn as
it will look on the page.

- **Add** with + Image, + Video or + Text. Text has headings, bold, italic,
  lists and links, and can hold up to four small pictures - notes - under the
  words. A picture and a text item side by side is a 50/50 spread.
- **Tap an item** to select it, tap again (or Edit) to open it. **← Back to
  row** at the top of an item takes you back. **Remove** takes the selected
  item out (Sanity's undo brings it back).
- In the page builder's list, each row shows as a small picture of itself.
- **Reorder** by dragging the numbered handle, a long press on a phone, or
  the ← → buttons.
- **Layout, Slot and Panel** are one-tap choices under the row; the drawing
  updates as you choose.
- In a blog post, type `/split` on an empty line for a picture-and-words row,
  `/image` or `/video` for a row of one, `/row` for an empty row.
- **Add a block** from the picture menu; the four specialty blocks are under
  Rarely used.

## The Webflow-ish way: Click to edit

Studio has a **Click to edit** tab that loads the site in a panel next to the
editor. Click any bit of text on the page and it jumps straight to the field
that produced it - no hunting through documents.

There are two ways to run it.

### Locally - the full experience

Changes appear **as you type**, which is the closest thing to Webflow.

In one terminal:

```
npm install
npm run dev
```

In a second terminal:

```
cd studio
npm install
npm run dev
```

Open **http://localhost:3333**, go to the **Click to edit** tab. The site
loads in the panel. Click text to edit it; the page updates instantly.

### From any device - no setup

Open **https://rumeau-design-co.sanity.studio** and use the Click to edit tab.
Click-to-edit works the same, but the page only reflects your changes **after
a rebuild** (a minute or two), not as you type - the deployed site is
pre-built.

This previews **https://preview.rumeau-design-co.pages.dev**, which is the
stable address for the current build. Individual deploys also get their own
throwaway URL with a random prefix; that one changes every push, so bookmark
the `preview.` one.

## Seeing changes live

Publishing in Studio starts a rebuild of the live site automatically. It
takes about 2 minutes. Publish several things in a row and only the last
rebuild runs: each newer publish cancels the one before.

The preview site (`preview.rumeau-design-co.pages.dev`) shows drafts, but
only after it rebuilds, so it lags behind your typing.
