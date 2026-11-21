const fs = require('fs');
const path = require('path');

const configPath = path.join(__dirname, 'firebase-applet-config.json');
const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
const projectId = config.projectId;
const dbId = config.firestoreDatabaseId || '(default)';
const apiKey = config.apiKey || '';

async function syncToDisk() {
  console.log("Fetching all Firestore posts to sync to server disk cache...");
  const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/${dbId}/documents:runQuery${apiKey ? '?key=' + apiKey : ''}`;
  
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ structuredQuery: { from: [{ collectionId: 'posts' }] } })
  });

  if (!res.ok) {
    console.error("Failed to query Firestore:", res.status);
    return;
  }

  const data = await res.json();
  const docs = (Array.isArray(data) ? data : []).map(d => d.document).filter(Boolean);
  console.log(`Fetched ${docs.length} documents from Firestore.`);

  const parseVal = (field) => {
    if (!field) return '';
    if ('stringValue' in field) return field.stringValue;
    if ('integerValue' in field) return parseInt(field.integerValue, 10);
    if ('booleanValue' in field) return field.booleanValue;
    if ('timestampValue' in field) return field.timestampValue;
    if ('arrayValue' in field) return (field.arrayValue.values || []).map(parseVal);
    if ('mapValue' in field) {
      const obj = {};
      for (const k of Object.keys(field.mapValue.fields || {})) {
        obj[k] = parseVal(field.mapValue.fields[k]);
      }
      return obj;
    }
    return '';
  };

  const allPosts = docs.map(doc => {
    const fields = doc.fields || {};
    const parts = doc.name.split('/');
    const dId = parts[parts.length - 1];

    const pubAt = fields.publishedAt ? parseVal(fields.publishedAt) : doc.createTime;
    const createdAt = fields.createdAt ? parseVal(fields.createdAt) : pubAt;
    const updatedAt = fields.updatedAt ? parseVal(fields.updatedAt) : doc.updateTime;

    return {
      id: dId,
      title: parseVal(fields.title) || 'Untitled Post',
      content: parseVal(fields.content) || '',
      summary: parseVal(fields.summary) || parseVal(fields.excerpt) || '',
      category: parseVal(fields.category) || 'General',
      tags: Array.isArray(parseVal(fields.tags)) ? parseVal(fields.tags) : [],
      authorName: parseVal(fields.authorName) || 'Tony Odijie',
      authorEmail: parseVal(fields.authorEmail) || 'tonygists@gmail.com',
      imageUrl: parseVal(fields.imageUrl) || '',
      publishedAt: pubAt,
      createdAt: createdAt,
      updatedAt: updatedAt,
      status: parseVal(fields.status) || 'published',
      views: fields.views ? parseInt(parseVal(fields.views), 10) : 0,
      slug: parseVal(fields.slug) || dId
    };
  });

  // Sort descending by publishedAt
  allPosts.sort((a, b) => {
    const getMs = (d) => {
      if (!d) return 0;
      const ms = typeof d === 'number' ? d : Date.parse(d);
      return isNaN(ms) ? 0 : ms;
    };
    return getMs(b.publishedAt) - getMs(a.publishedAt);
  });

  // Save to public/blogger_cache.json
  const publicCacheFile = path.join(__dirname, 'public', 'blogger_cache.json');
  fs.writeFileSync(publicCacheFile, JSON.stringify(allPosts, null, 2), 'utf-8');
  console.log(`Saved ${allPosts.length} posts to ${publicCacheFile}`);

  // Save to src/data/importedPosts.json
  const importedFile = path.join(__dirname, 'src', 'data', 'importedPosts.json');
  fs.writeFileSync(importedFile, JSON.stringify(allPosts, null, 2), 'utf-8');
  console.log(`Saved ${allPosts.length} posts to ${importedFile}`);
}

syncToDisk();
