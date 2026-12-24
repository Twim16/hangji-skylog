/*
 * SkyLog · V1.5 E2E checks: intro disclaimer and the 打赏作者 dialog.
 *
 * Run (live or demo; demo gives a populated background):
 *   scripts/capture.mjs --url "http://127.0.0.1:4173/index.html?demo=1" \
 *     --eval-file tests/e2e-v5.in-page.js --profile <tmp-profile>
 */
(async () => {
  const results = [];
  const check = (name, pass, detail) => {
    results.push({ name, pass: Boolean(pass), detail: detail === undefined ? null : detail });
  };
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const q = (selector) => document.querySelector(selector);
  const qa = (selector) => Array.from(document.querySelectorAll(selector));
  const flat = (value) => String(value || '').replace(/\s+/g, ' ').trim();
  const text = (target) => {
    if (!target) return '';
    if (typeof target === 'string') {
      const el = target.startsWith('#') || target.startsWith('.') ? q(target) : document.getElementById(target);
      return el ? el.textContent : '';
    }
    return target.textContent || '';
  };

  try {
    await sleep(1250);

    // ==================================================================
    // 1. Intro disclaimer
    // ==================================================================
    const disclaimer = q('.intro-disclaimer');
    const introSub = q('.intro-sub');
    check(
      'intro adds the requested regulatory disclaimer as a third line',
      Boolean(disclaimer) &&
        flat(text(disclaimer)) ===
          '帮助您计算飞行时间，具体还能飞多久请根据您自身法规限制计算。',
      disclaimer && flat(text(disclaimer))
    );
    check(
      'disclaimer is one size larger and bold compared with the two-line intro',
      Boolean(disclaimer) &&
        Boolean(introSub) &&
        parseFloat(getComputedStyle(disclaimer).fontSize) > parseFloat(getComputedStyle(introSub).fontSize) &&
        Number(getComputedStyle(disclaimer).fontWeight) >= 600,
      {
        disclaimer: disclaimer && getComputedStyle(disclaimer).fontSize + ' / ' + getComputedStyle(disclaimer).fontWeight,
        introSub: introSub && getComputedStyle(introSub).fontSize + ' / ' + getComputedStyle(introSub).fontWeight
      }
    );

    // ==================================================================
    // 2. Footer entry + bottom visibility
    // ==================================================================
    const rewardOpen = q('#rewardOpen');
    const rewardDialog = q('#rewardDialog');
    check(
      'footer exposes a visible, readable 打赏作者 button',
      Boolean(rewardOpen) &&
        flat(text(rewardOpen)).includes('打赏作者') &&
        rewardOpen.getClientRects().length > 0 &&
        parseFloat(getComputedStyle(rewardOpen).fontSize) >= 12 &&
        rewardOpen.getBoundingClientRect().height >= 34 &&
        rewardOpen.getAttribute('aria-haspopup') === 'dialog' &&
        rewardOpen.getAttribute('aria-controls') === 'rewardDialog',
      rewardOpen && {
        text: flat(text(rewardOpen)),
        fontSize: getComputedStyle(rewardOpen).fontSize,
        height: Math.round(rewardOpen.getBoundingClientRect().height)
      }
    );
    check('reward dialog is present but closed initially', Boolean(rewardDialog) && rewardDialog.open === false);

    document.documentElement.style.scrollBehavior = 'auto';
    window.scrollTo(0, document.documentElement.scrollHeight);
    await sleep(700);
    const rewardRect = rewardOpen.getBoundingClientRect();
    const dock = q('#statsDock');
    const dockVisible = Boolean(dock && dock.classList.contains('is-visible'));
    check(
      'at the very bottom the reward button is visible and not covered by the dock',
      rewardRect.top >= 0 &&
        rewardRect.bottom <= window.innerHeight &&
        (!dockVisible || dock.getBoundingClientRect().bottom <= rewardRect.top),
      {
        reward: { top: Math.round(rewardRect.top), bottom: Math.round(rewardRect.bottom) },
        dockVisible,
        viewport: window.innerHeight
      }
    );

    // ==================================================================
    // 3. Open + copy + amount choices
    // ==================================================================
    rewardOpen.click();
    await sleep(260);
    check(
      'clicking 打赏作者 opens the native reward dialog',
      rewardDialog.open === true && getComputedStyle(rewardDialog).display !== 'none'
    );
    const dialogCopy = flat(text(rewardDialog));
    check(
      'reward dialog contains the requested author note',
      [
        '飞行学员自行制作，感谢您的使用。',
        '其实很久以前我就想做一个可以算时间的小程序',
        '算得焦头烂额',
        '飞出限制',
        '制作不易',
        '给作者一点小小的鼓励',
        '后续有问题我也会及时改进',
        '希望这个程序能帮到大家。'
      ].every((part) => dialogCopy.includes(part)),
      dialogCopy.slice(0, 220)
    );

    const amountButtons = qa('#rewardAmounts [data-amount]');
    check(
      'reward offers 1 / 2 / 5 / 10 yuan choices',
      amountButtons.length === 4 &&
        amountButtons.map((button) => flat(button.textContent)).join('|') === '¥1|¥2|¥5|¥10',
      amountButtons.map((button) => flat(button.textContent))
    );
    check(
      'a default amount is selected and reflected in the payment note',
      q('#rewardAmounts .is-active').getAttribute('data-amount') === '5' &&
        q('#rewardAmounts [data-amount="5"]').getAttribute('aria-pressed') === 'true' &&
        text('rewardPayNote').includes('¥5'),
      { active: q('#rewardAmounts .is-active').getAttribute('data-amount'), note: text('rewardPayNote') }
    );

    q('#rewardAmounts [data-amount="10"]').click();
    await sleep(80);
    check(
      'selecting ¥10 updates the active chip, aria-pressed and note',
      q('#rewardAmounts .is-active').getAttribute('data-amount') === '10' &&
        q('#rewardAmounts [data-amount="10"]').getAttribute('aria-pressed') === 'true' &&
        q('#rewardAmounts [data-amount="5"]').getAttribute('aria-pressed') === 'false' &&
        text('rewardPayNote').includes('¥10'),
      { active: q('#rewardAmounts .is-active').getAttribute('data-amount'), note: text('rewardPayNote') }
    );
    q('#rewardAmounts [data-amount="2"]').click();
    await sleep(80);
    check(
      'selecting ¥2 updates the selection and drops the old ¥10 selection',
      q('#rewardAmounts .is-active').getAttribute('data-amount') === '2' &&
        q('#rewardAmounts [data-amount="2"]').getAttribute('aria-pressed') === 'true' &&
        q('#rewardAmounts [data-amount="10"]').getAttribute('aria-pressed') === 'false' &&
        text('rewardPayNote').includes('¥2'),
      { active: q('#rewardAmounts .is-active').getAttribute('data-amount'), note: text('rewardPayNote') }
    );

    const rewardQr = q('#rewardQr');
    const qrFallback = q('#rewardQrFallback');
    const qrReady = Boolean(rewardQr && rewardQr.complete && rewardQr.naturalWidth > 0);
    check(
      'the real WeChat reward QR loads and is visible in the dialog',
      Boolean(rewardQr) &&
        qrReady &&
        !rewardQr.hidden &&
        qrFallback.hidden &&
        rewardQr.getAttribute('alt') === '作者的微信赞赏码',
      {
        qrReady,
        qrHidden: rewardQr.hidden,
        fallbackHidden: qrFallback.hidden,
        fallbackText: flat(qrFallback.textContent)
      }
    );
    check(
      'reward dialog is clearly labelled for assistive tech',
      rewardDialog.getAttribute('aria-labelledby') === 'rewardTitle' &&
        rewardDialog.getAttribute('aria-describedby') === 'rewardIntro' &&
        q('#rewardClose').getAttribute('aria-label') === '关闭打赏作者窗口' &&
        q('#rewardAmounts').getAttribute('role') === 'group' &&
        Boolean(q('#rewardAmounts').getAttribute('aria-label')),
      {
        labelledby: rewardDialog.getAttribute('aria-labelledby'),
        describedby: rewardDialog.getAttribute('aria-describedby')
      }
    );

    // ==================================================================
    // 4. Closing behaviour
    // ==================================================================
    q('#rewardClose').click();
    await sleep(180);
    check(
      'the X button closes the dialog and returns focus to 打赏作者',
      rewardDialog.open === false && document.activeElement === rewardOpen,
      { open: rewardDialog.open, focus: document.activeElement && document.activeElement.id }
    );

    rewardOpen.click();
    await sleep(180);
    q('#rewardDone').click();
    await sleep(160);
    check('the 继续使用 button closes the dialog', rewardDialog.open === false);

    rewardOpen.click();
    await sleep(180);
    rewardDialog.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await sleep(160);
    check('clicking the backdrop closes the dialog', rewardDialog.open === false);
  } catch (err) {
    results.push({ name: 'unexpected script error', pass: false, detail: String((err && err.stack) || err) });
  }

  return JSON.stringify(results, null, 2);
})()
