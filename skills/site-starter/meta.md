# Site starter: a clean, modern base for any website
Colour variables, fonts, layout, buttons, sections, cards and a footer. Start every new website from this so it looks good and the other skills fit in.

## When to use
At the start of any new website or landing page, before adding anything else. All the other skills (split-top-bar, ascii-3d, voxel-wave, tilt-cards…) use the same colour variables, so they match automatically.

## How to use it
1. Put this in the `<head>` of index.html (fonts + your stylesheet):

```html
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600;700&family=Geist+Mono:wght@400;500&display=swap" rel="stylesheet">
<link rel="stylesheet" href="styles.css">
```

2. Start styles.css with ALL of this CSS:

{{css}}

3. Build the page with these classes. Example body:

{{html}}

## Customize
- Colours: change only the variables at the top of :root (`--bg`, `--surface`, `--text`, `--mute`, `--accent`). For a light site use `--bg: #fafaf9; --surface: #ffffff; --text: #111113; --mute: #5b5b62; --line: rgba(0,0,0,.1);`.
- Use `.section` for every section and give it an `id` so the top bar can link to it.
- Use `.card-grid` + `.card` for any list of features, plans or projects.
- Replace every example text ("Build something people remember", "Say what…", "© Your name") with real content about the site.
- Only if the user wants a 3D effect: put that skill's HTML in a second `<div>` inside `.hero`, after the text `<div>`. Without one, the hero is a single column.
