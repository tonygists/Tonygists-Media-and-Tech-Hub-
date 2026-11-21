const fs = require('fs');
let code = fs.readFileSync('server.ts', 'utf8');

const insertPos = code.indexOf('// =====================================');
if (insertPos === -1) {
    console.error("Could not find insertion point.");
    process.exit(1);
}

const newApis = `
const { GoogleGenAI } = require('@google/genai');
let aiClient;
try {
  if (process.env.GEMINI_API_KEY) {
    aiClient = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  }
} catch (e) {
  console.warn("Could not initialize Gemini API:", e);
}

app.post('/api/admin/blog/generate-single', async (req, res) => {
  try {
    if (!aiClient) {
      return res.status(500).json({ success: false, error: 'Gemini API is not configured on the server.' });
    }

    const { topic } = req.body || {};

    const prompt = \`
You are an expert tech and business blogger for TonyGists Media & Tech Hub.
Write a highly engaging, original, and useful blog post about the following topic:
"\${topic || 'Technology trends and TonyGists apps'}"

The post must be tailored to the TonyGists brand, focusing on our technology solutions, educational products, apps (like TonyGists App Store, Smart Test Hub, etc.), or business digital transformation in Nigeria.
Do not use generic AI slop phrases. Keep paragraphs short and use proper markdown formatting (H2, H3, bullet points). Length: 600-1200 words.

Return ONLY a valid JSON object with the following structure (no markdown code blocks, just raw JSON):
{
  "title": "A catchy, SEO-friendly title",
  "slug": "a-url-friendly-slug-for-the-post",
  "excerpt": "A short, engaging 1-2 sentence excerpt.",
  "content": "The full article body in HTML format (using <h2>, <p>, <ul>, etc. NO markdown, just HTML).",
  "category": "Technology" (or Education, Apps, Business, etc.),
  "tags": ["Tech", "Business", "Nigeria"],
  "metaTitle": "SEO meta title",
  "metaDescription": "SEO meta description",
  "seoKeywords": "keyword1, keyword2, keyword3",
  "imagePrompt": "A detailed DALL-E/Midjourney style prompt for a featured image matching this article."
}
\`;

    const response = await aiClient.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
      config: {
        responseMimeType: 'application/json'
      }
    });

    const text = response.text || '';
    const generated = JSON.parse(text);

    // Provide a placeholder image if generation doesn't supply one, or map from prompt
    // In a real app we'd call an image gen API here. For now we use high-quality Unsplash fallbacks based on category.
    let img = 'https://images.unsplash.com/photo-1518770660439-4636190af475?w=800';
    if (generated.category?.toLowerCase().includes('education')) img = 'https://images.unsplash.com/photo-1503676260728-1c00da094a0b?w=800';
    else if (generated.category?.toLowerCase().includes('business')) img = 'https://images.unsplash.com/photo-1460925895917-afdab827c52f?w=800';
    else if (generated.category?.toLowerCase().includes('app')) img = 'https://images.unsplash.com/photo-1512941937669-90a1b58e7e9c?w=800';
    
    generated.featuredImage = img;
    
    // We could save it directly here, but we'll return it and let the client save via the SDK or API
    // Wait, the prompt says "Automatically save each post to the backend database... The operation must be performed securely from the backend."
    
    // So let's save it directly via REST to Firestore to avoid client-side SDK permissions issues if any.
    const configPath = require('path').join(process.cwd(), 'firebase-applet-config.json');
    let projectId, dbId, apiKey;
    if (require('fs').existsSync(configPath)) {
      const config = JSON.parse(require('fs').readFileSync(configPath, 'utf8'));
      projectId = config.projectId;
      dbId = config.firestoreDatabaseId || '(default)';
      apiKey = config.apiKey || '';
    }
    
    if (projectId) {
      const targetId = \`ai_gen_\${Date.now()}_\${Math.random().toString(36).substring(2,7)}\`;
      const nowIso = new Date().toISOString();
      const payload = {
        fields: {
          id: { stringValue: targetId },
          title: { stringValue: generated.title || 'Untitled AI Post' },
          slug: { stringValue: generated.slug || targetId },
          excerpt: { stringValue: generated.excerpt || '' },
          content: { stringValue: generated.content || '' },
          imageUrl: { stringValue: generated.featuredImage },
          category: { stringValue: generated.category || 'Technology' },
          tags: { arrayValue: { values: (generated.tags || []).map(t => ({ stringValue: t })) } },
          authorName: { stringValue: 'TonyGists Media and Tech Hub' },
          authorEmail: { stringValue: 'admin@tonygists.com' },
          status: { stringValue: 'published' },
          publishedAt: { timestampValue: nowIso },
          createdAt: { timestampValue: nowIso },
          updatedAt: { timestampValue: nowIso },
          views: { integerValue: '0' },
          metaTitle: { stringValue: generated.metaTitle || '' },
          metaDescription: { stringValue: generated.metaDescription || '' },
          seoKeywords: { stringValue: generated.seoKeywords || '' }
        }
      };
      
      const baseUrl = \`https://firestore.googleapis.com/v1/projects/\${projectId}/databases/\${dbId}/documents/posts/\${targetId}\`;
      const url = apiKey ? \`\${baseUrl}?key=\${apiKey}\` : baseUrl;
      
      const saveRes = await fetch(url, {
        method: 'PATCH', // PATCH creates if not exists
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      
      if (!saveRes.ok) {
        const errText = await saveRes.text();
        console.error("Failed to save AI post to Firestore via REST:", errText);
      }
      
      generated.id = targetId;
      generated.publishedAt = nowIso;
    }

    res.json({ success: true, post: generated });
  } catch (error) {
    console.error("AI Generation Error:", error);
    res.status(500).json({ success: false, error: error.message });
  }
});

`;

code = code.substring(0, insertPos) + newApis + code.substring(insertPos);
fs.writeFileSync('server.ts', code);
console.log("Patched server.ts with generate-single API");
