import fs from 'fs';
import { initializeApp } from 'firebase/app';
import { getFirestore, collection, query, orderBy, getDocs } from 'firebase/firestore';

async function run() {
  const config = JSON.parse(fs.readFileSync('firebase-applet-config.json', 'utf8'));
  const app = initializeApp(config);
  const db = getFirestore(app, config.firestoreDatabaseId || '(default)');
  
  try {
    const q = query(collection(db, 'subscribers'), orderBy('subscribedAt', 'desc'));
    const snap = await getDocs(q);
    console.log("Docs count:", snap.size);
  } catch (err) {
    console.error("Error:", err.message);
  }
}

run().catch(console.error);
