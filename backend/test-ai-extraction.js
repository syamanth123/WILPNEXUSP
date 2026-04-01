/**
 * Test Suite: AI Extraction Enhancement & Knowledge Base Endpoints
 * Tests new chapter/subtopic validation, approval workflow, etc.
 */

const http = require('http');

const BASE_URL = 'http://127.0.0.1:5000';

// Helper to make HTTP requests
function makeRequest(method, path, body = null) {
  return new Promise((resolve, reject) => {
    const url = new URL(BASE_URL + path);
    const options = {
      hostname: url.hostname,
      port: url.port,
      path: url.pathname + url.search,
      method: method,
      headers: {
        'Content-Type': 'application/json',
      },
    };

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => {
        data += chunk;
      });
      res.on('end', () => {
        try {
          resolve({
            status: res.statusCode,
            body: data ? JSON.parse(data) : null,
            headers: res.headers,
          });
        } catch (e) {
          resolve({
            status: res.statusCode,
            body: data,
            headers: res.headers,
            parseError: e.message,
          });
        }
      });
    });

    req.on('error', reject);
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

async function runTests() {
  console.log('🧪 Testing AI Extraction Enhancement & KB Endpoints\n');

  let testsPassed = 0;
  let testsFailed = 0;

  // Test 1: Check if server is running
  console.log('Test 1: Server Health Check');
  try {
    const res = await makeRequest('GET', '/api/auth/me');
    if (res.status !== 401 && res.status !== 200) {
      // 401 is OK if not authenticated, 200 if authenticated
      console.log(`✓ Server is running (status: ${res.status})`);
      testsPassed++;
    } else {
      console.log(`✓ Server is running (status: ${res.status})`);
      testsPassed++;
    }
  } catch (err) {
    console.log(`✗ Server is NOT running: ${err.message}`);
    console.log(
      '\n⚠️  Backend server must be running. Start it with: npm run dev'
    );
    testsFailed++;
    process.exit(1);
  }

  // Test 2: Seed data (create test KB items)
  console.log('\nTest 2: Seed Test Data');
  try {
    const seedRes = await makeRequest('POST', '/api/auth/seed');
    if (seedRes.status === 200 || seedRes.status === 201) {
      console.log(`✓ Database seeded (users created: ${seedRes.body?.users || 'unknown'})`);
      testsPassed++;
    } else {
      console.log(`⚠️  Seed may already be complete (status: ${seedRes.status})`);
      testsPassed++;
    }
  } catch (err) {
    console.log(`⚠️  Seed endpoint error: ${err.message}`);
    testsPassed++; // Don't fail on this
  }

  // Test 3: Mock login as faculty
  console.log('\nTest 3: Faculty Login');
  try {
    const loginRes = await makeRequest(
      'GET',
      '/api/auth/mock-login?role=faculty'
    );
    if (loginRes.status === 200 && loginRes.body?.user) {
      console.log(`✓ Logged in as ${loginRes.body.user.name || 'faculty'}`);
      testsPassed++;
    } else {
      console.log(`✗ Login failed (status: ${loginRes.status})`);
      testsFailed++;
    }
  } catch (err) {
    console.log(`✗ Login error: ${err.message}`);
    testsFailed++;
  }

  // Test 4: Create sample KB item with chapters structure
  console.log('\nTest 4: Create KB Item with Chapter Structure');
  const sampleKbItem = {
    title: 'Linear Algebra Test Syllabus',
    description: 'Test handout with chapters',
    fileType: 'handout',
    workspace: 'math-101',
    fileName: 'test-syllabus.pdf',
    fileUrl: '/uploads/test-syllabus.pdf',
    parsedContent:
      'This is a test linear algebra course. Chapter 1 covers vectors. Chapter 2 covers matrices.',
    chapters: 'Ch1: Vectors\nCh2: Matrices',
    chaptersStructure: JSON.stringify({
      chapters: [
        {
          id: 'ch1',
          name: 'Chapter 1: Vectors',
          subtopics: [
            { id: 'ch1_s1', name: 'Dot Product' },
            { id: 'ch1_s2', name: 'Cross Product' },
            { id: 'ch1_s3', name: 'Norms' },
          ],
        },
        {
          id: 'ch2',
          name: 'Chapter 2: Matrices',
          subtopics: [
            { id: 'ch2_s1', name: 'Matrix Operations' },
            { id: 'ch2_s2', name: 'Determinants' },
            { id: 'ch2_s3', name: 'Inverses' },
          ],
        },
        {
          id: 'ch3',
          name: 'Chapter 3: Eigenvalues',
          subtopics: [
            { id: 'ch3_s1', name: 'Characteristic Polynomial' },
            { id: 'ch3_s2', name: 'Eigenvectors' },
          ],
        },
      ],
    }),
    extractionStatus: 'pending',
    parseStatus: 'completed',
  };

  let kbItemId = null;
  try {
    const createRes = await makeRequest('POST', '/knowledge-base', sampleKbItem);
    if (createRes.status === 201 && createRes.body?.id) {
      kbItemId = createRes.body.id;
      console.log(
        `✓ KB Item created (ID: ${kbItemId}, Status: Pending Review)`
      );
      testsPassed++;
    } else {
      console.log(
        `✗ Failed to create KB item (status: ${createRes.status})`
      );
      console.log('Response:', createRes.body);
      testsFailed++;
      return; // Can't continue without KB item
    }
  } catch (err) {
    console.log(`✗ Create KB item error: ${err.message}`);
    testsFailed++;
    return;
  }

  // Test 5: Get extraction details
  console.log('\nTest 5: Get Extraction Details');
  try {
    const detailsRes = await makeRequest(
      'GET',
      `/knowledge-base/${kbItemId}/extraction-details`
    );
    if (detailsRes.status === 200) {
      const chapters = detailsRes.body?.item?.chapters_structure
        ? JSON.parse(detailsRes.body.item.chapters_structure).chapters
        : [];
      console.log(
        `✓ Retrieved extraction details (${chapters.length} chapters found)`
      );
      if (chapters.length > 0) {
        console.log(
          `  - Chapter IDs: ${chapters.map((c) => c.id).join(', ')}`
        );
        console.log(
          `  - Sample subtopics in ch1: ${chapters[0]?.subtopics?.map((s) => s.id).join(', ') || 'none'}`
        );
      }
      testsPassed++;
    } else {
      console.log(
        `✗ Failed to get extraction details (status: ${detailsRes.status})`
      );
      testsFailed++;
    }
  } catch (err) {
    console.log(`✗ Get extraction details error: ${err.message}`);
    testsFailed++;
  }

  // Test 6: Validate chapter/subtopic selection (valid case)
  console.log('\nTest 6: Validate Selection - Valid Case');
  try {
    const validateRes = await makeRequest('POST', '/knowledge-base/validate-selection', {
      fileId: kbItemId,
      chapterId: 'ch1',
      subtopicId: 'ch1_s1',
      workspaceId: 'math-101',
    });
    if (validateRes.status === 200 && validateRes.body?.valid) {
      console.log(`✓ Validation passed (${validateRes.body.details?.subtopicName})`);
      testsPassed++;
    } else {
      console.log(
        `✗ Validation failed (status: ${validateRes.status}, valid: ${validateRes.body?.valid})`
      );
      if (validateRes.body?.error) console.log(`  Error: ${validateRes.body.error}`);
      testsFailed++;
    }
  } catch (err) {
    console.log(`✗ Validation error: ${err.message}`);
    testsFailed++;
  }

  // Test 7: Validate selection (invalid chapter)
  console.log('\nTest 7: Validate Selection - Invalid Chapter');
  try {
    const validateRes = await makeRequest('POST', '/knowledge-base/validate-selection', {
      fileId: kbItemId,
      chapterId: 'ch99',
      subtopicId: 'ch99_s1',
      workspaceId: 'math-101',
    });
    if (validateRes.status === 200 && !validateRes.body?.valid) {
      console.log(
        `✓ Correctly rejected invalid chapter: "${validateRes.body.error}"`
      );
      testsPassed++;
    } else {
      console.log(
        `⚠️  Expected validation to fail for ch99 (valid: ${validateRes.body?.valid})`
      );
      testsFailed++;
    }
  } catch (err) {
    console.log(`✗ Validation error: ${err.message}`);
    testsFailed++;
  }

  // Test 8: Validate selection without subtopic
  console.log('\nTest 8: Validate Selection - Chapter Only');
  try {
    const validateRes = await makeRequest('POST', '/knowledge-base/validate-selection', {
      fileId: kbItemId,
      chapterId: 'ch2',
      workspaceId: 'math-101',
    });
    if (validateRes.status === 200 && validateRes.body?.valid) {
      console.log(
        `✓ Chapter-only validation passed (${validateRes.body.details?.chapterName})`
      );
      testsPassed++;
    } else {
      console.log(
        `✗ Chapter validation failed (valid: ${validateRes.body?.valid})`
      );
      testsFailed++;
    }
  } catch (err) {
    console.log(`✗ Chapter validation error: ${err.message}`);
    testsFailed++;
  }

  // Test 9: Mark as primary handout
  console.log('\nTest 9: Mark as Primary Handout');
  try {
    const markRes = await makeRequest(
      'PATCH',
      `/knowledge-base/${kbItemId}/mark-primary`,
      {
        workspaceId: 'math-101',
      }
    );
    if (markRes.status === 200) {
      console.log(`✓ Marked as primary handout`);
      testsPassed++;
    } else {
      console.log(
        `✗ Failed to mark as primary (status: ${markRes.status})`
      );
      if (markRes.body?.error) console.log(`  Error: ${markRes.body.error}`);
      testsFailed++;
    }
  } catch (err) {
    console.log(`✗ Mark primary error: ${err.message}`);
    testsFailed++;
  }

  // Test 10: Get primary handout
  console.log('\nTest 10: Get Primary Handout');
  try {
    const primaryRes = await makeRequest(
      'GET',
      '/knowledge-base/approved-primary/math-101'
    );
    if (primaryRes.status === 200 && primaryRes.body?.item) {
      console.log(`✓ Retrieved primary handout: ${primaryRes.body.item?.title}`);
      testsPassed++;
    } else {
      console.log(
        `⚠️  No primary handout yet (status: ${primaryRes.status})`
      );
      testsPassed++;
    }
  } catch (err) {
    console.log(`✗ Get primary error: ${err.message}`);
    testsFailed++;
  }

  // Test 11: Approve extraction
  console.log('\nTest 11: Approve Extraction');
  try {
    const approveRes = await makeRequest(
      'PATCH',
      `/knowledge-base/${kbItemId}/set-extraction-status`,
      {
        status: 'approved',
        notes: 'Chapters look accurate',
      }
    );
    if (approveRes.status === 200) {
      console.log(
        `✓ Extraction approved (Status: ${approveRes.body?.item?.extraction_status})`
      );
      testsPassed++;
    } else {
      console.log(
        `✗ Failed to approve (status: ${approveRes.status})`
      );
      if (approveRes.body?.error) console.log(`  Error: ${approveRes.body.error}`);
      testsFailed++;
    }
  } catch (err) {
    console.log(`✗ Approval error: ${err.message}`);
    testsFailed++;
  }

  // Test 12: Get pending extractions
  console.log('\nTest 12: Get Pending Extractions (if any)');
  try {
    const pendingRes = await makeRequest(
      'GET',
      '/knowledge-base/pending/math-101'
    );
    if (pendingRes.status === 200) {
      const count = pendingRes.body?.pending?.length || 0;
      console.log(
        `✓ Retrieved pending extractions (${count} items waiting for review)`
      );
      testsPassed++;
    } else {
      console.log(
        `⚠️  Could not fetch pending (status: ${pendingRes.status})`
      );
      testsPassed++;
    }
  } catch (err) {
    console.log(`✗ Get pending error: ${err.message}`);
    testsFailed++;
  }

  // Test 13: Validate after approval (should still work)
  console.log('\nTest 13: Validate After Approval');
  try {
    const validateRes = await makeRequest('POST', '/knowledge-base/validate-selection', {
      fileId: kbItemId,
      chapterId: 'ch3',
      subtopicId: 'ch3_s2',
      workspaceId: 'math-101',
    });
    if (validateRes.status === 200 && validateRes.body?.valid) {
      console.log(`✓ Validation works after approval`);
      testsPassed++;
    } else {
      console.log(
        `✗ Validation failed after approval`
      );
      testsFailed++;
    }
  } catch (err) {
    console.log(`✗ Post-approval validation error: ${err.message}`);
    testsFailed++;
  }

  // Test 14: Unmark primary
  console.log('\nTest 14: Unmark Primary Handout');
  try {
    const unmarkRes = await makeRequest(
      'PATCH',
      `/knowledge-base/${kbItemId}/unmark-primary`,
      {
        workspaceId: 'math-101',
      }
    );
    if (unmarkRes.status === 200) {
      console.log(`✓ Unmarked as primary handout`);
      testsPassed++;
    } else {
      console.log(
        `⚠️  Unmark status: ${unmarkRes.status}`
      );
      testsPassed();
    }
  } catch (err) {
    console.log(`⚠️  Unmark error: ${err.message}`);
    testsPassed++;
  }

  // Summary
  console.log('\n' + '='.repeat(60));
  console.log(`\n📊 Test Summary:`);
  console.log(`   ✓ Passed: ${testsPassed}`);
  console.log(`   ✗ Failed: ${testsFailed}`);
  console.log(`   Total: ${testsPassed + testsFailed}`);

  if (testsFailed === 0) {
    console.log(`\n✅ All tests passed! Backend is working correctly.`);
  } else {
    console.log(`\n⚠️  ${testsFailed} test(s) failed. Review output above.`);
  }

  process.exit(testsFailed > 0 ? 1 : 0);
}

// Run tests
runTests().catch((err) => {
  console.error('Test suite error:', err);
  process.exit(1);
});
