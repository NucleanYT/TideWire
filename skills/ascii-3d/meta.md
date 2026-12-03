# ASCII 3D: a spinning 3D shape drawn with code characters
A knot, donut, sphere or cube rendered in real 3D out of characters like `.:-=+*#%@`, on a canvas. It turns toward the mouse, spins when dragged, and uses the page's colours. Great for hero sections of tech, coding and AI sites.

## When to use
When the user wants a 3D effect, a "code effect", ASCII art, something like donut.c, or a hero visual for a developer/tech/AI site.

## How to use it
1. Put this HTML where the 3D shape should appear (for example the right column of the hero). Set `data-shape` to `knot`, `donut`, `sphere` or `cube`:

{{html}}

2. Add this CSS to styles.css:

{{css}}

3. Add this JavaScript to script.js (it finds every `.ascii3d` on the page by itself):

{{js}}

## Customize
- Shape: `data-shape="knot"`, `"donut"`, `"sphere"` or `"cube"`.
- Size: change the `height` of `.ascii3d` in the CSS. It fills the width of its parent.
- Colours: it uses the CSS variables `--text` (characters) and `--accent` (brightest highlights).
- Characters: change `RAMP` in the JavaScript, from dim to bright, for example `'01'` for binary.
