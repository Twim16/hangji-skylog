/* Preview helper: demonstrate the direct-send success state. The relay fetch is
 * stubbed, so generating previews never sends a real feedback email. */
(async () => {
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const text = document.getElementById('feedbackText');
  text.value = '希望增加数据导出，换设备时方便迁移；另外想确认跨午夜航班怎么记录比较顺手。';
  text.dispatchEvent(new Event('input', { bubbles: true }));
  document.getElementById('feedbackContact').value = 'pilot@example.com';
  const endpoint = document.getElementById('feedbackForm').getAttribute('data-feedback-endpoint') || 'https://formspree.io/f/preview-only';
  window.SKYLOG_FEEDBACK_ENDPOINT = endpoint;
  window.fetch = function () {
    return Promise.resolve({
      ok: true,
      status: 200,
      json: function () {
        return Promise.resolve({ ok: true });
      }
    });
  };
  const section = document.getElementById('feedback');
  section.scrollIntoView({ block: 'start' });
  await sleep(240);
  document.getElementById('feedbackSubmit').click();
  await sleep(420);
  section.scrollIntoView({ block: 'start' });
  await sleep(220);
  return JSON.stringify({
    status: document.getElementById('feedbackStatus').textContent,
    textCleared: document.getElementById('feedbackText').value === '',
    button: document.getElementById('feedbackSubmit').textContent,
    disabled: document.getElementById('feedbackSubmit').disabled
  });
})()
