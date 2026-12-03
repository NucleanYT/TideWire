# Tilt cards: cards that tilt in 3D under the mouse, and fade in on scroll
Cards lean toward the mouse in 3D with a soft light reflection, and anything with the class `reveal` slides in when it scrolls into view. Makes any feature grid, pricing table or project list feel alive.

## When to use
For feature cards, pricing plans, project galleries or team cards, whenever the user wants the page to feel "3D", "interactive" or "premium".

## How to use it
1. Use this HTML for the cards (add as many as you like). Add the class `reveal` to anything that should fade in on scroll:

{{html}}

2. Add this CSS to styles.css:

{{css}}

3. Add this JavaScript to script.js:

{{js}}

## Customize
- Tilt strength: change `MAX_TILT` (degrees) in the JavaScript.
- Turn off the reflection: delete the `.tilt-card::after` rule.
- Delay a reveal: add `style="--delay: 150ms"` to an element with `reveal`.
