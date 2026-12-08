const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1000, height: 1150 } });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  const url = 'file://' + process.cwd() + '/../index.html';
  await p.goto(url); await p.waitForTimeout(300);
  console.log('first visit continue hidden:', await p.locator('#crawlCont').isHidden());
  await p.fill('#crawlName', 'Megan'); await p.click('#crawlGo'); await p.waitForTimeout(3000);
  await p.screenshot({ path: 'prologue.png' });
  await p.click('#crawlSkip'); await p.waitForTimeout(3500);
  // talk to Urien
  await p.evaluate(() => { document.querySelector('#stage').click(); });
  const sv = await p.evaluate(() => localStorage.getItem('dolwyddelanSave1'));
  console.log('saved:', !!sv, sv && JSON.parse(sv).name, sv && JSON.parse(sv).state.scene);
  // move to pub via state then reload
  await p.evaluate(() => { const v = JSON.parse(localStorage.getItem('dolwyddelanSave1')); v.state.scene = 'pub'; v.state.inv = ['pint']; localStorage.setItem('dolwyddelanSave1', JSON.stringify(v)); });
  await p.reload(); await p.waitForTimeout(300);
  console.log('continue button:', await p.locator('#crawlCont').textContent(), '| go:', await p.locator('#crawlGo').textContent(), '| name prefilled:', await p.inputValue('#crawlName'));
  await p.click('#crawlCont'); await p.waitForTimeout(500);
  console.log('scene:', await p.locator('#sceneName').textContent(), '| line:', await p.locator('#line').textContent(), '| inv:', await p.locator('#inv').textContent().catch(()=>'?'));
  await p.screenshot({ path: 'resume.png' });
  console.log('errors:', errs);
  await b.close();
})();
