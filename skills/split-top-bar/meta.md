# Split top bar: brand, links and actions as three floating glass pills
A modern fixed navigation bar made of three separate frosted-glass pills, with a menu button on phones, a shadow when you scroll and the current section highlighted.

## When to use
Any website that needs a top bar or navigation, especially when the user asks for a "split top bar", "pill nav", "glass navbar" or a modern header.

## How to use it
1. Put this HTML right after `<body>`. Change the brand name, and make every link point at the `id` of a section that exists on the page:

{{html}}

2. Add this CSS to styles.css (it uses the site-starter colour variables, with fallbacks):

{{css}}

3. Add this JavaScript to script.js:

{{js}}

## Customize
- More or fewer links: add or remove `<a>` tags in `.topbar-links`. Each `href="#name"` needs a section with `id="name"`.
- The page content needs space at the top so the bar doesn't cover it: the first section should have `padding-top` of at least 100px (site-starter's `.hero` already does).
- To change when it switches to the phone menu, change `820px` in the CSS.
