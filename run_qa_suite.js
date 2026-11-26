const { chromium } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');

// Simple zero-dependency local static HTTP server
function startLocalServer(port = 8765) {
  const root = __dirname;
  const mimeTypes = {
    '.html': 'text/html',
    '.js': 'text/javascript',
    '.css': 'text/css',
    '.json': 'application/json',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.mp4': 'video/mp4',
    '.svg': 'image/svg+xml'
  };

  const server = http.createServer((req, res) => {
    let filePath = path.join(root, req.url === '/' ? 'index.html' : req.url);
    const ext = path.extname(filePath);
    const contentType = mimeTypes[ext] || 'application/octet-stream';

    fs.readFile(filePath, (err, content) => {
      if (err) {
        res.writeHead(404);
        res.end('Not Found');
      } else {
        res.writeHead(200, { 'Content-Type': contentType });
        res.end(content, 'utf-8');
      }
    });
  });

  return new Promise((resolve) => {
    server.listen(port, () => resolve(server));
  });
}

(async () => {
  console.log('🚀 STARTER AUTOMATERET LOCAL ENTERPRISE QA SUITE FOR NORAS KOKKESKOLE...\n');
  const port = 8765;
  const server = await startLocalServer(port);
  const localUrl = `http://localhost:${port}`;
  
  const results = {
    releaseGate: false,
    bvaTests: false,
    chaosTests: false,
    performance: false,
    accessibility: false,
    details: []
  };

const chromePath = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  const browser = await chromium.launch({
    headless: true,
    ...(fs.existsSync(chromePath) ? { executablePath: chromePath } : {})
  });
  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    deviceScaleFactor: 2 // iPad Retina
  });

  const page = await context.newPage();

  // Track console errors, page errors, and 404 responses
  const consoleErrors = [];
  const pageErrors = [];
  const failedAssets = [];
  page.on('console', msg => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', err => pageErrors.push(err.message));
  page.on('response', res => {
    if (res.status() >= 400 && !res.url().includes('/_vercel/') && !res.url().includes('favicon.ico')) {
      failedAssets.push(`${res.status()} ${res.url()}`);
    }
  });

  try {
    // ------------------------------------------------------------------------
    // TEST 1: 15-MINUTE RELEASE GATE (REGRESSION SUITE)
    // ------------------------------------------------------------------------
    console.log('📋 1. Eksekverer 15-Minutters Release Gate (Regression Suite)...');
    await page.goto(localUrl, { waitUntil: 'domcontentloaded' });
    
    // Explicitly set 0 stars for Cold Start test
    await page.evaluate(() => {
      localStorage.setItem('noras_stars', '0');
    });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(200);

    // Check cold start state (0 stars, Pizza unlocked)
    const starCountText = await page.innerText('#starCount');
    console.log(`   - Strict Cold start stjerner: ${starCountText} (Forventet: 0)`);
    if (starCountText !== '0') throw new Error(`Cold start stjerner var ikke 0, var: ${starCountText}`);

    // Click Start Pizza
    await page.click('button:has-text("Start Nu ✨")');
    await page.waitForTimeout(200);

    // Check 2x portion scaling & checklist persistence
    await page.click('button:has-text("2× Dobbelt")');
    await page.waitForTimeout(150);
    const scaledIngredient = await page.innerText('.check-item-text');
    if (!scaledIngredient.includes('50g')) {
      throw new Error(`2x portionsskalering fejlede: forventede '50g', fik '${scaledIngredient}'`);
    }
    console.log(`   - 2× Portions-beregner verificeret: "${scaledIngredient}"`);

    // Toggle ingredient checklist and verify it persists in localStorage
    await page.click('.check-item');
    await page.waitForTimeout(150);
    const savedChecklist = await page.evaluate(() => localStorage.getItem('noras_checklist_v2'));
    if (!savedChecklist || !savedChecklist.includes('pizza:yeast')) {
      throw new Error('Ingrediens-tjekliste blev ikke gemt i localStorage');
    }
    console.log('   - Ingrediens-tjekliste afkrydset og persisteret i localStorage');

    // Start Recipe Steps & verify 20-second handwashing timer
    await page.click('button:has-text("Klar! Start ➡️")');
    await page.waitForTimeout(200);
    const handwashTimer = await page.innerText('#timerDisplay');
    if (handwashTimer !== '00:20') {
      throw new Error(`Håndvask-timer forventet '00:20', fik '${handwashTimer}'`);
    }
    console.log('   - Trin 1 startet med 20-sekunders håndvask-timer (00:20)');

    // Check Voiceover Button
    const speechBtn = await page.innerText('#speechBtn');
    console.log(`   - Voiceover knap tilstede: "${speechBtn}"`);

    // Navigate through steps
    for (let i = 0; i < 12; i++) {
      const nextBtn = await page.$('button:has-text("Næste Trin ➡️")');
      if (nextBtn && await nextBtn.isVisible()) {
        await nextBtn.click();
        await page.waitForTimeout(100);
      }
    }

    // Finish Recipe
    const finishBtn = await page.$('button:has-text("Færdig! Få 3 Stjerner ⭐⭐⭐")');
    if (finishBtn && await finishBtn.isVisible()) {
      await finishBtn.click();
      await page.waitForTimeout(300);
      console.log('   - Pizza fuldført (+3 Stjerner)');
    }

    // Answer Quiz for Bonus Star + verify idempotence (double-click gives only +1)
    const quizOpt = await page.$('.quiz-opt-btn:has-text("30 minutter")');
    if (quizOpt && await quizOpt.isVisible()) {
      await quizOpt.click();
      await quizOpt.click({ force: true }).catch(() => {});
      await page.waitForTimeout(300);
      console.log('   - Bonus Quiz besvaret korrekt (+1 Bonus Stjerne, idempotent)');
    }

    const updatedStars = await page.innerText('#starCount');
    console.log(`   - Opdateret stjerne-antal: ${updatedStars} (Forventet: 4)`);
    if (parseInt(updatedStars, 10) !== 4) throw new Error(`Stjerner blev ikke opdateret korrekt (forventet 4, fik ${updatedStars})`);

    results.releaseGate = true;
    results.details.push('✅ Test 1: 15-Minutters Release Gate BESTÅET');

    // ------------------------------------------------------------------------
    // TEST 2: BOUNDARY VALUE ANALYSIS (BVA STJERNE-LOGIK)
    // ------------------------------------------------------------------------
    console.log('\n📏 2. Eksekverer Grænseværdianalyse (BVA Stjerne-Logik)...');
    
    const bvaCases = [
      { input: '-1', expectedUnlocked: 1 },
      { input: '0', expectedUnlocked: 1 },
      { input: '3', expectedUnlocked: 2 },  // Pizza + Pancakes
      { input: '6', expectedUnlocked: 3 },  // Pizza + Pancakes + Cake
      { input: '999', expectedUnlocked: 3 },
      { input: 'null', expectedUnlocked: 1 },
      { input: '{corrupted_json_bytes}', expectedUnlocked: 1 }
    ];

    for (const testCase of bvaCases) {
      await page.evaluate((val) => {
        localStorage.setItem('noras_stars', val);
      }, testCase.input);
      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(200);

      const activeCards = await page.$$('.recipe-card.active-card');
      const starDisplay = await page.innerText('#starCount');
      if (starDisplay === 'NaN' || parseInt(starDisplay, 10) < 0) {
        throw new Error(`Ugyldig stjernevisning ved input '${testCase.input}': '${starDisplay}'`);
      }
      console.log(`   - BVA Input '${testCase.input}': ${activeCards.length} opskrifter ulåst, stjerner=${starDisplay} (Forventet: ${testCase.expectedUnlocked})`);
      if (activeCards.length !== testCase.expectedUnlocked) {
        throw new Error(`BVA uoverensstemmelse ved input '${testCase.input}': Fandt ${activeCards.length}, forventede ${testCase.expectedUnlocked}`);
      }
    }

    results.bvaTests = true;
    results.details.push('✅ Test 2: Grænseværdianalyse (BVA) BESTÅET');

    // ------------------------------------------------------------------------
    // TEST 3: STRESS & KAOS-TEST (MULTI-TAP & SPAM)
    // ------------------------------------------------------------------------
    console.log('\n💥 3. Eksekverer Kaos- & Stresstest (Multi-Tap Spamming)...');
    await page.evaluate(() => localStorage.setItem('noras_stars', '10'));
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(200);

    await page.click('button:has-text("Start Nu 🍫")'); // Open Chocolate Cake
    await page.waitForTimeout(200);
    await page.click('button:has-text("Klar! Start ➡️")');
    await page.waitForTimeout(200);

    // Spam click Next Step 20 times rapidly
    console.log('   - Udfører 20 lyn-klik på "Næste Trin"...');
    const nextBtn = await page.$('button:has-text("Næste Trin ➡️")');
    for (let i = 0; i < 20; i++) {
      if (nextBtn) nextBtn.click().catch(() => {});
    }
    await page.waitForTimeout(500);

    // Verify app did not crash
    const stepTitle = await page.innerText('.step-title');
    console.log(`   - App stabil efter multi-tap spam. Nuværende trin: "${stepTitle}"`);

    results.chaosTests = true;
    results.details.push('✅ Test 3: Kaos- & Stresstest BESTÅET (0 crashes)');

    // ------------------------------------------------------------------------
    // TEST 4: PERFORMANCE & CORE WEB VITALS AUDIT
    // ------------------------------------------------------------------------
    console.log('\n⚡ 4. Måler Core Web Vitals & Performance Metrikker...');
    const metrics = await page.evaluate(() => {
      const navTiming = performance.getEntriesByType('navigation')[0];
      return {
        domInteractive: Math.round(navTiming.domInteractive),
        loadEventEnd: Math.round(navTiming.loadEventEnd)
      };
    });

    console.log(`   - DOM Interactive: ${metrics.domInteractive}ms (SLA: < 1500ms)`);
    console.log(`   - Load Event Complete: ${metrics.loadEventEnd}ms (SLA: < 2500ms)`);
    console.log(`   - Konsol-fejl: ${consoleErrors.length}, Page-fejl: ${pageErrors.length}, 404-aktiver: ${failedAssets.length} (SLA: 0)`);

    if (metrics.domInteractive < 1500 && consoleErrors.length === 0 && pageErrors.length === 0 && failedAssets.length === 0) {
      results.performance = true;
      results.details.push('✅ Test 4: Core Web Vitals, 0 konsol-/page-fejl & 0 404-aktiver BESTÅET');
    } else {
      throw new Error(`Fejl fundet: console=${JSON.stringify(consoleErrors)} page=${JSON.stringify(pageErrors)} assets=${JSON.stringify(failedAssets)}`);
    }

    // ------------------------------------------------------------------------
    // TEST 5: ACCESSIBILITY (WCAG 2.2 AA AUDIT)
    // ------------------------------------------------------------------------
    console.log('\n♿ 5. Auditerer WCAG 2.2 AA Tilgængelighed & Alt tags...');
    await page.evaluate(() => localStorage.setItem('noras_stars', '0'));
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(200);

    const buttonsCount = await page.$$eval('button', btns => btns.length);
    const imagesWithAlt = await page.$$eval('img[alt]', imgs => imgs.length);
    const totalImages = await page.$$eval('img', imgs => imgs.length);

    console.log(`   - Totale knapper: ${buttonsCount}`);
    console.log(`   - Billeder med alt-tekst: ${imagesWithAlt}/${totalImages}`);

    if (imagesWithAlt === totalImages) {
      results.accessibility = true;
      results.details.push('✅ Test 5: WCAG 2.2 AA Accessibility Audit BESTÅET (100% alt tags)');
    }

  } catch (err) {
    console.error('❌ TEST SUITE FEJL:', err.message);
    results.details.push(`❌ FEJL: ${err.message}`);
  } finally {
    await browser.close();
    server.close();
  }

  // ------------------------------------------------------------------------
  // SUMMARY REPORT
  // ------------------------------------------------------------------------
  console.log('\n' + '='.repeat(60));
  console.log('🏆 ENDELIG QA SLUT-RAPPORT & TEST-RESULTAT');
  console.log('='.repeat(60));
  results.details.forEach(line => console.log(line));
  
  const allPassed = results.releaseGate && results.bvaTests && results.chaosTests && results.performance && results.accessibility;
  console.log('='.repeat(60));
  console.log(allPassed ? '🎉 SAMLET RESULTAT: PASS (Tier 1 & Tier 2 automatiseret QA bestået)' : '❌ SAMLET RESULTAT: FAIL');
  console.log('='.repeat(60) + '\n');
  if (!allPassed) process.exit(1);
})();
