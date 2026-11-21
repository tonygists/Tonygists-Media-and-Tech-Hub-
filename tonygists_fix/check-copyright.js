import fs from 'fs';
import path from 'path';

async function run() {
  const config = JSON.parse(fs.readFileSync('firebase-applet-config.json', 'utf8'));
  const projectId = config.projectId;
  const dbId = config.firestoreDatabaseId || '(default)';
  const apiKey = config.apiKey || '';
  
  const baseUrl = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/${dbId}/documents:runQuery`;
  const url = apiKey ? `${baseUrl}?key=${apiKey}` : baseUrl;
  
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId: 'copyright_records' }]
      }
    })
  });
  
  const data = await res.json();
  console.log("RECORDS IN FIRESTORE:");
  console.log(JSON.stringify(data, null, 2));
}

run().catch(console.error);
