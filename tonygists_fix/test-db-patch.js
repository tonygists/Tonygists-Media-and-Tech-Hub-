import fs from 'fs';

async function run() {
  const config = JSON.parse(fs.readFileSync('firebase-applet-config.json', 'utf8'));
  const projectId = config.projectId;
  const dbId = config.firestoreDatabaseId || '(default)';
  const apiKey = config.apiKey || '';
  
  const baseUrl = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/${dbId}/documents`;
  
  const docId = 'test_write_' + Date.now();
  const collectionId = 'newsletterLogs';
  const docName = `projects/${projectId}/databases/${dbId}/documents/${collectionId}/${docId}`;
  
  const payload = {
    name: docName,
    fields: {
      status: { stringValue: 'sent' },
      recipientEmail: { stringValue: 'test@example.com' }
    }
  };

  const url = `${baseUrl}/${collectionId}/${docId}?updateMask.fieldPaths=status&updateMask.fieldPaths=recipientEmail${apiKey ? '&key='+apiKey : ''}`;

  const res = await fetch(url, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  
  const data = await res.json();
  console.log(JSON.stringify(data, null, 2));
}

run().catch(console.error);
