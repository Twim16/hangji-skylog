/* Preview helper: fill the feedback form, submit it and show the prepared
 * mail handoff + local backup state. Headless Chrome cannot launch a mail
 * client, so the fallback panel is what the screenshot demonstrates. */
(async () => {
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const text = document.getElementById('feedbackText');
  text.value = '希望增加数据导出，换设备时方便迁移；另外想确认跨午夜航班怎么记录比较顺手。';
  text.dispatchEvent(new Event('input', { bubbles: true }));
  document.getElementById('feedbackContact').value = 'pilot@example.com';
  document.getElementById('feedback').scrollIntoView({ block: 'start' });
  await sleep(240);
  document.getElementById('feedbackSubmit').click();
  await sleep(380);
  document.getElementById('feedback').scrollIntoView({ block: 'start' });
  await sleep(220);
  return JSON.stringify({
    status: document.getElementById('feedbackStatus').textContent,
    prepared: !document.getElementById('feedbackPrepared').hidden,
    buttons: Array.from(document.querySelectorAll('#feedbackPrepared .feedback-prepared-btn')).map(function (btn) {
      return btn.textContent;
    })
  });
})()
