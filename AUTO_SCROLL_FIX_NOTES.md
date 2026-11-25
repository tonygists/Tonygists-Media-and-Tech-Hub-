# Automatic scrolling prevention patch

Changes in this patch:
1. Main page and standalone Forms app mount `AutoScrollProtection`, which blocks scripted `window.scrollTo`, `window.scrollBy`, and element `scrollIntoView`/`scrollTo`/`scrollBy` calls unless the browser reports active user interaction.
2. Global CSS forces `scroll-behavior: auto` to disable smooth/animated scrolling behavior.
3. HTML/JS embeds run inside sandboxed iframes with an embed-local scroll guard. The iframe sandbox no longer grants `allow-same-origin`, reducing the ability of gadget code to reach the parent website.

User-driven wheel, touch, and scrollbar scrolling remains available. These changes are intended to stop automatic page, sidebar, and gadget scrolling without redesigning the site.

Build verification was not run because dependencies (`node_modules`) are not included in the supplied project ZIP.
