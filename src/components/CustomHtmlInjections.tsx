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

    const clearInjected = () => {
      injectedElements.forEach(el => {
        try {
          el.parentNode?.removeChild(el);
        } catch {}
      });
      injectedElements = [];
    };

    const applySnippetsToDom = async (snippetsList: CustomHtmlSnippet[]) => {
      if (!active) return;

      clearInjected();

      const activeSnippets = (snippetsList || []).filter(s => Boolean(s.isActive ?? s.enabled ?? false));
      setSnippets(activeSnippets);

      // Google Analytics & Global Clean SEO Meta Tag Injection Setup
      try {
        const siteSet = await fetchSiteSettings();
        if (active && siteSet) {
          const metaTitle = siteSet.globalSeoTitle || siteSet.heroTitle || siteSet.siteTitle || "TonyGists Media & Tech Hub";
          const metaDesc = siteSet.globalSeoDescription || siteSet.heroSubtitle || siteSet.siteDescription || "Independent Nigerian technology journalism, software engineering guides, cybersecurity briefings, and educational CBT tools.";

          const metaTagsToInject = [
            { name: 'description', content: metaDesc },
            { name: 'robots', content: 'index, follow, max-image-preview:large, max-snippet:-1' },
            { property: 'og:title', content: metaTitle },
            { property: 'og:description', content: metaDesc },
            { property: 'og:type', content: 'website' },
            { property: 'og:site_name', content: siteSet.siteTitle || 'TonyGists Media & Tech Hub' },
            { name: 'twitter:card', content: 'summary_large_image' },
            { name: 'twitter:title', content: metaTitle },
            { name: 'twitter:description', content: metaDesc }
          ];

          metaTagsToInject.forEach(tagInfo => {
            const selector = 'name' in tagInfo && tagInfo.name
              ? `meta[name="${tagInfo.name}"]`
              : `meta[property="${(tagInfo as any).property}"]`;
            if (document.head.querySelector(selector)) return;
            const el = document.createElement('meta');
            Object.entries(tagInfo).forEach(([k, v]) => el.setAttribute(k, v));
            el.setAttribute('data-injected-seo', 'true');
            document.head.appendChild(el);
            injectedElements.push(el);
          });

          const rawGaId = String(siteSet.googleAnalyticsId || '').trim();
          const safeGaId = /^(G|UA|GT|AW)-[A-Z0-9-]+$/i.test(rawGaId) ? rawGaId : '';
          if (siteSet.googleAnalyticsActive && safeGaId) {
            const scriptSrc = document.createElement('script');
            scriptSrc.async = true;
            scriptSrc.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(safeGaId)}`;
            scriptSrc.setAttribute('data-injected-ga', 'true');
            document.head.appendChild(scriptSrc);
            injectedElements.push(scriptSrc);

            const scriptConf = document.createElement('script');
            scriptConf.textContent = `
              window.dataLayer = window.dataLayer || [];
              function gtag(){dataLayer.push(arguments);}
              gtag('js', new Date());
              gtag('config', ${JSON.stringify(safeGaId)});
            `;
            scriptConf.setAttribute('data-injected-ga', 'true');
            document.head.appendChild(scriptConf);
            injectedElements.push(scriptConf);
          }
        }
      } catch (gaError) {
        console.warn("Google Analytics & SEO meta tags injection bypassed:", gaError);
      }

      if (!active) return;

      // Inject all explicitly activated head snippets (verification metas, styles, links, scripts, custom HTML)
      const headSnippets = activeSnippets.filter(s => s.placement === 'head');
      headSnippets.forEach(snippet => {
        if (!snippet.code) return;
        const parser = new DOMParser();
        const parsedDoc = parser.parseFromString(snippet.code, 'text/html');

        // 1. Custom styles
        Array.from(parsedDoc.getElementsByTagName('style')).forEach(style => {
          const newStyle = document.createElement('style');
          newStyle.textContent = style.textContent;
          Array.from(style.attributes).forEach(attr => newStyle.setAttribute(attr.name, attr.value));
          newStyle.setAttribute('data-injected-snippet', snippet.id);
          document.head.appendChild(newStyle);
          injectedElements.push(newStyle);
        });

        // 2. Stylesheet & resource links
        Array.from(parsedDoc.getElementsByTagName('link')).forEach(link => {
          const newLink = document.createElement('link');
          Array.from(link.attributes).forEach(attr => newLink.setAttribute(attr.name, attr.value));
          newLink.setAttribute('data-injected-snippet', snippet.id);
          document.head.appendChild(newLink);
          injectedElements.push(newLink);
        });

        // 3. Scripts
        Array.from(parsedDoc.getElementsByTagName('script')).forEach(script => {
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

        // 4. Custom meta tags
        Array.from(parsedDoc.getElementsByTagName('meta')).forEach(meta => {
          const newMeta = document.createElement('meta');
          Array.from(meta.attributes).forEach(attr => newMeta.setAttribute(attr.name, attr.value));
          newMeta.setAttribute('data-injected-snippet', snippet.id);
          document.head.appendChild(newMeta);
          injectedElements.push(newMeta);
        });

        // 5. Any non-metadata body elements pasted in a head gadget
        Array.from(parsedDoc.body.children).forEach(child => {
          const tag = child.tagName.toLowerCase();
          if (tag !== 'script' && tag !== 'style' && tag !== 'link' && tag !== 'meta') {
            const clone = child.cloneNode(true) as HTMLElement;
            clone.setAttribute('data-injected-snippet', snippet.id);
            clone.style.overflowAnchor = 'none';
            clone.style.contain = 'layout style';
            document.body.appendChild(clone);
            injectedElements.push(clone);
          }
        });
      });
    };

    let latestSnippets: CustomHtmlSnippet[] = [];
    const applyAll = (list: CustomHtmlSnippet[]) => {
      latestSnippets = list;
      return applySnippetsToDom(list);
    };

    fetchHtmlSnippets().then(applyAll).catch(() => {});
    const unsubSnippets = subscribeToHtmlSnippets(applyAll);
    const onSettingsUpdated = () => {
      applySnippetsToDom(latestSnippets).catch(() => {});
    };
    window.addEventListener('tonygists:site-settings-updated', onSettingsUpdated);

    return () => {
      active = false;
      unsubSnippets();
      window.removeEventListener('tonygists:site-settings-updated', onSettingsUpdated);
      clearInjected();
    };
  }, []);

  return snippets;
}

interface CustomHtmlRendererProps {
  placement: 'sidebar' | 'footer' | 'head' | 'body_start' | 'body_end';
  className?: string;
}

/**
 * Component that renders approved admin HTML/CSS/JS embeds live on website placements.
 */
export const CustomHtmlRenderer: React.FC<CustomHtmlRendererProps> = ({ placement, className }) => {
  const [snippets, setSnippets] = useState<CustomHtmlSnippet[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    const filterAndSet = (allSnippets: CustomHtmlSnippet[]) => {
      if (!active) return;
      const matched = (allSnippets || []).filter(
        s => Boolean(s.isActive ?? s.enabled ?? false) && s.placement === placement && Boolean(s.code?.trim())
      );
      setSnippets(matched);
      setLoading(false);
    };

    fetchHtmlSnippets().then(filterAndSet).catch(() => setLoading(false));
    const unsub = subscribeToHtmlSnippets(filterAndSet);

    return () => {
      active = false;
      unsub();
    };
  }, [placement]);

  if (loading || snippets.length === 0) return null;

  return (
    <div
      className={`space-y-4 ${className || ''}`}
      id={`placement-group-${placement}`}
      style={{ overflowAnchor: 'none' }}
    >
      {snippets.map(snippet => (
        <SafeHtmlEmbedRenderer
          key={`${snippet.id}-v${snippet.version || 1}-${snippet.updatedAt || ''}`}
          id={`snippet-render-${snippet.id}`}
          html={snippet.code}
          trustedAdminHtml={true}
          className="custom-html-embedded-block text-center mx-auto"
        />
      ))}
    </div>
  );
};
