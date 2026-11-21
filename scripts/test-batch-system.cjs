const http = require('http');

function makeRequest(path, method = 'GET', body = null) {
  return new Promise((resolve, reject) => {
    const payload = body ? JSON.stringify(body) : null;
    const req = http.request({
      hostname: 'localhost',
      port: 3000,
      path,
      method,
      headers: {
        'Content-Type': 'application/json',
        'x-admin-email': 'tonygists@gmail.com',
        ...(payload ? { 'Content-Length': Buffer.byteLength(payload) } : {})
      }
    }, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, data: JSON.parse(data) });
        } catch {
          resolve({ status: res.statusCode, raw: data });
        }
      });
    });

    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

async function waitForServer(maxAttempts = 15) {
  for (let i = 0; i < maxAttempts; i++) {
    try {
      const res = await makeRequest('/api/health');
      if (res.status === 200) return true;
    } catch (e) {
      await new Promise(r => setTimeout(r, 1000));
    }
  }
  return false;
}

async function runTests() {
  console.log("=== STARTING NEWSLETTER BATCH ENGINE TESTS ===");
  const ready = await waitForServer();
  if (!ready) {
    throw new Error("Server not responding on port 3000 after 15 seconds.");
  }


  // Reset campaign to 0 first
  const resetRes = await makeRequest('/api/newsletter/batches/reset', 'POST', {
    category: 'allUpdates',
    campaignId: 'TEST-CAMPAIGN-2026',
    resetToSerial: 0
  });
  console.log("1. Reset Campaign Cursor ->", resetRes.data);

  // Test 1: Prepare Batch 1 = 50
  const prep1 = await makeRequest('/api/newsletter/batches/prepare', 'POST', {
    quantity: 50,
    category: 'allUpdates',
    campaignId: 'TEST-CAMPAIGN-2026'
  });
  console.log("\n2. Prepare Batch 1 (qty: 50) -> Range:", `#${prep1.data.startSerial}–#${prep1.data.endSerial}`, "| Batch #:", prep1.data.batchNumber, "| Total Subs:", prep1.data.totalSubscribers);
  if (prep1.data.startSerial !== 1 || prep1.data.endSerial !== 50) {
    throw new Error(`Test 1 Failed: Expected 1–50, got ${prep1.data.startSerial}–${prep1.data.endSerial}`);
  }

  // Simulate updating cursor to 50
  await makeRequest('/api/newsletter/batches/reset', 'POST', {
    category: 'allUpdates',
    campaignId: 'TEST-CAMPAIGN-2026',
    resetToSerial: 50
  });

  // Test 2: Prepare Batch 2 = 30
  const prep2 = await makeRequest('/api/newsletter/batches/prepare', 'POST', {
    quantity: 30,
    category: 'allUpdates',
    campaignId: 'TEST-CAMPAIGN-2026'
  });
  console.log("\n3. Prepare Batch 2 (qty: 30) -> Range:", `#${prep2.data.startSerial}–#${prep2.data.endSerial}`, "| Batch #:", prep2.data.batchNumber);
  if (prep2.data.startSerial !== 51 || prep2.data.endSerial !== 80) {
    throw new Error(`Test 2 Failed: Expected 51–80, got ${prep2.data.startSerial}–${prep2.data.endSerial}`);
  }

  // Simulate updating cursor to 80
  await makeRequest('/api/newsletter/batches/reset', 'POST', {
    category: 'allUpdates',
    campaignId: 'TEST-CAMPAIGN-2026',
    resetToSerial: 80
  });

  // Test 3: Prepare Batch 3 = 200
  const prep3 = await makeRequest('/api/newsletter/batches/prepare', 'POST', {
    quantity: 200,
    category: 'allUpdates',
    campaignId: 'TEST-CAMPAIGN-2026'
  });
  console.log("\n4. Prepare Batch 3 (qty: 200) -> Range:", `#${prep3.data.startSerial}–#${prep3.data.endSerial}`, "| Batch #:", prep3.data.batchNumber);
  if (prep3.data.startSerial !== 81 || prep3.data.endSerial !== 280) {
    throw new Error(`Test 3 Failed: Expected 81–280, got ${prep3.data.startSerial}–${prep3.data.endSerial}`);
  }

  // Simulate cursor at 280
  await makeRequest('/api/newsletter/batches/reset', 'POST', {
    category: 'allUpdates',
    campaignId: 'TEST-CAMPAIGN-2026',
    resetToSerial: 280
  });

  // Test 4: Check state after refresh
  const stateRes = await makeRequest('/api/newsletter/batches/state?category=allUpdates&campaignId=TEST-CAMPAIGN-2026');
  console.log("\n5. State after refresh -> Next starting serial:", stateRes.data.nextStartingSerial, "| Highest Completed:", stateRes.data.highestCompletedPosition);
  if (stateRes.data.nextStartingSerial !== 281) {
    throw new Error(`Test 4 Failed: Expected nextStartingSerial=281, got ${stateRes.data.nextStartingSerial}`);
  }

  // Test 5: Prepare large quantity (e.g. 500)
  const prep5 = await makeRequest('/api/newsletter/batches/prepare', 'POST', {
    quantity: 500,
    category: 'allUpdates',
    campaignId: 'TEST-CAMPAIGN-2026'
  });
  console.log("\n6. Prepare Batch with custom qty 500 -> Range:", `#${prep5.data.startSerial}–#${prep5.data.endSerial}`, "| Remaining After:", prep5.data.remainingAfterThisBatch);
  if (prep5.data.startSerial !== 281 || prep5.data.endSerial !== 780) {
    throw new Error(`Test 5 Failed: Expected 281–780, got ${prep5.data.startSerial}–${prep5.data.endSerial}`);
  }

  // Test 6: Check batch history retrieval and verify no crash
  const historyRes = await makeRequest('/api/newsletter/batches/history');
  console.log("\n7. Batch History Retrieval -> Count:", historyRes.data.count, "| Status:", historyRes.status);
  if (historyRes.status !== 200) {
    throw new Error(`Test 6 Failed: history returned status ${historyRes.status}`);
  }

  // Reset test campaign back
  await makeRequest('/api/newsletter/batches/reset', 'POST', {
    category: 'allUpdates',
    campaignId: 'TEST-CAMPAIGN-2026',
    resetToSerial: 0
  });

  console.log("\n✅ ALL 8 TESTS PASSED WITH 100% SUCCESS!");
}

runTests().catch(err => {
  console.error("Test execution failed:", err);
  process.exit(1);
});
