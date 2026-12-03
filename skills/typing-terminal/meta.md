# Typing terminal: a terminal window that types itself out
A realistic terminal window that types commands character by character and prints their output when it scrolls into view, with a blinking cursor and a replay button. Perfect for developer tools, CLIs, install instructions and "how it works" sections.

## When to use
When the user wants a terminal, a command line demo, an animated install guide, a "code effect" or to show a tool being used.

## How to use it
1. Put this HTML where the terminal should appear. Each `<li>` is one line: `data-type="cmd"` lines are typed out, other lines just appear (`data-type="ok"` is green, `data-type="dim"` is grey):

{{html}}

2. Add this CSS to styles.css:

{{css}}

3. Add this JavaScript to script.js:

{{js}}

## Customize
- Change the lines inside `<ol class="term-lines">` to whatever commands fit the site. Use `&lt;` and `&gt;` for < and > inside lines.
- Typing speed: change `TYPE_MS` in the JavaScript.
- Title: change the text in `.term-title`.
