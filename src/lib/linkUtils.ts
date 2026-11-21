/**
 * Utility functions for processing and fixing links within HTML content,
 * specifically targeting Blogger post templates and imported posts.
 */

export const fixBloggerTemplateLinks = (html: string): string => {
  if (!html) return '';
  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, 'text/html');
    const anchors = doc.querySelectorAll('a');
    
    anchors.forEach((a) => {
      let trueUrl: string | null = null;
      
      // 1. Try to extract from data-original-attrs attribute (contains JSON)
      const originalAttrsStr = a.getAttribute('data-original-attrs');
      if (originalAttrsStr) {
        try {
          const attrs = JSON.parse(originalAttrsStr);
          if (attrs && attrs['data-original-href']) {
            trueUrl = attrs['data-original-href'];
          } else if (attrs && attrs.href) {
            trueUrl = attrs.href;
          }
        } catch (e) {
          // Fallback if JSON parsing fails directly (e.g. malformed JSON strings)
          const match = originalAttrsStr.match(/data-original-href\\?['\"]:([^,}\s]+)/);
          if (match) {
            trueUrl = match[1].replace(/\\?['\"]/g, '').trim();
          }
        }
      }
      
      // 2. Try to extract from data-original-href attribute directly
      if (!trueUrl) {
        const origHref = a.getAttribute('data-original-href');
        if (origHref) {
          trueUrl = origHref;
        }
      }
      
      // 3. Fallback: If the text content itself starts with http or contains a URL
      const text = a.textContent?.trim() || '';
      if (!trueUrl && (text.startsWith('http://') || text.startsWith('https://'))) {
        trueUrl = text;
      }

      // If we found a valid trueUrl, rewrite the href attribute
      if (trueUrl) {
        // Ensure mailto format if it is an email link
        if (trueUrl.includes('@') && !trueUrl.includes('/') && !trueUrl.startsWith('mailto:')) {
          trueUrl = `mailto:${trueUrl}`;
        }
        a.setAttribute('href', trueUrl);
      } else {
        // Fallback for current blogger.com/# hrefs whose text contains an email
        const currentHref = a.getAttribute('href') || '';
        if (currentHref.includes('blogger.com')) {
          if (text.includes('@') && !text.includes('/') && !text.includes(' ')) {
            a.setAttribute('href', text.startsWith('mailto:') ? text : `mailto:${text}`);
          }
        }
      }

      // If the final href still points to blogger.com but there is a valid URL in the text content, replace it
      const finalHref = a.getAttribute('href') || '';
      if (finalHref.includes('blogger.com')) {
        if (text.startsWith('http://') || text.startsWith('https://')) {
          a.setAttribute('href', text);
        }
      }

      // Ensure proper target and security relationships for external links
      const href = a.getAttribute('href') || '';
      if (href && (href.startsWith('http://') || href.startsWith('https://'))) {
        a.setAttribute('target', '_blank');
        a.setAttribute('rel', 'noopener noreferrer');
      }
    });

    // Remove empty src attributes on images, iframes, audio, video, script
    const mediaEls = doc.querySelectorAll('img, iframe, audio, video, script, source');
    mediaEls.forEach((el) => {
      const src = el.getAttribute('src');
      if (src === '' || src === null) {
        el.removeAttribute('src');
      }
    });

    return doc.body.innerHTML;
  } catch (err) {
    console.error('[LinkFix] Error processing HTML links:', err);
    return html;
  }
};
