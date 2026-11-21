import React, { useEffect, useState } from 'react';
import { fetchSiteSettings, fetchHtmlSnippets, subscribeToHtmlSnippets } from '../lib/db';
import { CustomHtmlSnippet } from '../types';
import { SafeHtmlEmbedRenderer } from './common/SafeHtmlEmbedRenderer';

/**
 * React Hook that manages background injection of custom header, 
 * footer and script insertions (Google AdSense, Meta tags, style injection).
 */
export function useCustomHtmlInjections() {
  const [snippets, setSnippets] = useState<CustomHtmlSnippet[]>([]);

  useEffect(() => {
    let active = true;
    let injectedElements: HTMLElement[] = [];

    const loadAllSnippets = async () => {
      if (!active) return;
      const snippetsList = await fetchHtmlSnippets();
      const activeSnippets = snippetsList.filter(s => Boolean(s.isActive ?? s.enabled ?? false));
      setSnippets(activeSnippets);
    };
    loadAllSnippets();

    // Setup real-time listener for snippets
    const unsubSnippets = subscribeToHtmlSnippets(async (snippetsList) => {
      if (!active) return;

      // Clean up previous injected elements first to avoid duplication on live changes
      injectedElements.forEach(el => {
        el.parentNode?.removeChild(el);
      });
      injectedElements = [];

      const activeSnippets = (snippetsList || []).filter(s => Boolean(s.isActive ?? s.enabled ?? false));
      setSnippets(activeSnippets);

      // Google Analytics & Global SEO Target Meta Tag Injection Setup
      try {
        const siteSet = await fetchSiteSettings();
        if (active && siteSet) {
          // Dynamic SEO meta tags (Targeting USA, UK, Ghana, Nigeria, and more)
          const metaTitle = siteSet.heroTitle || "TonyGists Media & Tech Hub";
          const metaDesc = siteSet.heroSubtitle || "Connecting Premium Media Stories with Modern Software Infrastructure & Engineering Solutions.";
          
          const metaTagsToInject = [
            { name: 'description', content: metaDesc },
            { name: 'keywords', content: 'USA, UK, Ghana, Nigeria, global visitors, organic traffic, TonyGists portal, educational, media, advertising hub, CBT practice, tech solutions, international columns, global educational database' },
            { name: 'robots', content: 'index, follow, max-image-preview:large, max-snippet:-1' },
            { name: 'coverage', content: 'Worldwide' },
            { name: 'distribution', content: 'Global' },
            { property: 'og:title', content: metaTitle },
            { property: 'og:description', content: metaDesc },
            { property: 'og:type', content: 'website' },
            { property: 'og:locale', content: 'en_US' },
            { name: 'twitter:card', content: 'summary_large_image' },
            { name: 'twitter:title', content: metaTitle },
            { name: 'twitter:description', content: metaDesc }
          ];

          metaTagsToInject.forEach(tagInfo => {
            const el = document.createElement('meta');
            Object.entries(tagInfo).forEach(([k, v]) => el.setAttribute(k, v));
            el.setAttribute('data-injected-seo', 'true');
            document.head.appendChild(el);
            injectedElements.push(el);
          });

          if (siteSet.googleAnalyticsActive && siteSet.googleAnalyticsId) {
            const gaId = siteSet.googleAnalyticsId;
            
            // 1. Script tag loading Google Analytics (gtag.js)
            const scriptSrc = document.createElement('script');
            scriptSrc.async = true;
            scriptSrc.src = `https://www.googletagmanager.com/gtag/js?id=${gaId}`;
            scriptSrc.setAttribute('data-injected-ga', 'true');
            document.head.appendChild(scriptSrc);
            injectedElements.push(scriptSrc);

            // 2. Script config tag initializing Google Analytics
            const scriptConf = document.createElement('script');
            scriptConf.textContent = `
              window.dataLayer = window.dataLayer || [];
              function gtag(){dataLayer.push(arguments);}
              gtag('js', new Date());
              gtag('config', '${gaId}');
            `;
            scriptConf.setAttribute('data-injected-ga', 'true');
            document.head.appendChild(scriptConf);
            injectedElements.push(scriptConf);
          }
        }
      } catch (gaError) {
        console.warn("Google Analytics & SEO meta tags injection bypassed:", gaError);
      }

      // Filter and inject custom background script blocks
      // For head placement, we inject scripts, links, styles, and metas
      const headSnippets = activeSnippets.filter(s => s.placement === 'head');

      headSnippets.forEach(snippet => {
        const parser = new DOMParser();
        const parsedDoc = parser.parseFromString(snippet.code, 'text/html');

        // 1. Process custom stylesheets/styles
        const styles = parsedDoc.getElementsByTagName('style');
        Array.from(styles).forEach(style => {
          const newStyle = document.createElement('style');
          newStyle.textContent = style.textContent;
          newStyle.setAttribute('data-injected-snippet', snippet.id);
          document.head.appendChild(newStyle);
          injectedElements.push(newStyle);
        });

        // 2. Process stylesheet links
        const links = parsedDoc.getElementsByTagName('link');
        Array.from(links).forEach(link => {
          const newLink = document.createElement('link');
          Array.from(link.attributes).forEach(attr => {
            newLink.setAttribute(attr.name, attr.value);
          });
          newLink.setAttribute('data-injected-snippet', snippet.id);
          document.head.appendChild(newLink);
          injectedElements.push(newLink);
        });

        // 3. Process script triggers
        const scripts = parsedDoc.getElementsByTagName('script');
        Array.from(scripts).forEach(script => {
          const newScript = document.createElement('script');
          Array.from(script.attributes).forEach(attr => {
            let value = attr.value;
            if (attr.name === 'src') {
              if (!value || value.trim() === '') return;
              if (value.startsWith('//')) {
                value = window.location.protocol + value;
              }
            }
            newScript.setAttribute(attr.name, value);
          });
          if (script.textContent) {
            newScript.textContent = script.textContent;
          }
          newScript.setAttribute('data-injected-snippet', snippet.id);
          document.head.appendChild(newScript);
          injectedElements.push(newScript);
        });

        // 4. Process custom meta tags
        const metas = parsedDoc.getElementsByTagName('meta');
        Array.from(metas).forEach(meta => {
          const newMeta = document.createElement('meta');
          Array.from(meta.attributes).forEach(attr => {
            newMeta.setAttribute(attr.name, attr.value);
          });
          newMeta.setAttribute('data-injected-snippet', snippet.id);
          document.head.appendChild(newMeta);
          injectedElements.push(newMeta);
        });

        // 5. Process any container elements (div, ins, iframe, a) inside the snippet into document.body
        Array.from(parsedDoc.body.children).forEach(child => {
          const tag = child.tagName.toLowerCase();
          if (tag !== 'script' && tag !== 'style' && tag !== 'link' && tag !== 'meta') {
            const clone = child.cloneNode(true) as HTMLElement;
            clone.setAttribute('data-injected-snippet', snippet.id);
            document.body.appendChild(clone);
            injectedElements.push(clone);
          }
        });
      });
    });

    return () => {
      active = false;
      unsubSnippets();
      // Cleanup all background injections on unmount or updates
      injectedElements.forEach(el => {
        el.parentNode?.removeChild(el);
      });
      injectedElements = [];
    };
  }, []);

  return snippets;
}

interface CustomHtmlRendererProps {
  placement: 'sidebar' | 'footer' | 'head' | 'body_start' | 'body_end';
  className?: string;
}

/**
 * Component that renders visible HTML embeds like AdSense banner placeholders, footer links or widgets
 * and guarantees that inner script triggers execute safely.
 */
export const CustomHtmlRenderer: React.FC<CustomHtmlRendererProps> = ({ placement, className }) => {
  const [snippets, setSnippets] = useState<CustomHtmlSnippet[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    const filterAndSet = (allSnippets: CustomHtmlSnippet[]) => {
      if (!active) return;
      const matched = allSnippets.filter(s => Boolean(s.isActive ?? s.enabled ?? false) && s.placement === placement);
      setSnippets(matched);
      setLoading(false);
    };

    fetchHtmlSnippets().then(filterAndSet);
    const unsub = subscribeToHtmlSnippets(filterAndSet);

    return () => {
      active = false;
      unsub();
    };
  }, [placement]);

  if (loading || snippets.length === 0) return null;

  return (
    <div className={`space-y-4 ${className || ''}`} id={`placement-group-${placement}`}>
      {snippets.map(snippet => (
        <SafeHtmlEmbedRenderer
          key={snippet.id}
          id={`snippet-render-${snippet.id}`}
          html={snippet.code}
          className="custom-html-embedded-block text-center mx-auto"
        />
      ))}
    </div>
  );
};
