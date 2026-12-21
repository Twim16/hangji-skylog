/* Preview helper: open the 打赏作者 dialog. The QR panel shows the real
 * WeChat reward code when assets/wechat-reward.png is present, otherwise the
 * designed fallback state. */
(async () => {
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  await sleep(320);
  document.getElementById('rewardOpen').click();
  await sleep(480);
  const qr = document.getElementById('rewardQr');
  return JSON.stringify({
    open: document.getElementById('rewardDialog').open,
    amount: document.querySelector('#rewardAmounts .is-active').textContent.trim(),
    qrReady: Boolean(qr && qr.complete && qr.naturalWidth > 0),
    note: document.getElementById('rewardPayNote').textContent
  });
})()
