/* Preview helper: scroll to the feedback section and fill in a sample message
 * so the direct-send form can be reviewed without sending a real email. */
(async () => {
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const text = document.getElementById('feedbackText');
  if (text) {
    text.value = '希望增加数据导出，换设备时方便迁移；另外想确认跨午夜航班怎么记录比较顺手。';
    text.dispatchEvent(new Event('input', { bubbles: true }));
  }
  const contact = document.getElementById('feedbackContact');
  if (contact) contact.value = 'pilot@example.com';
  const section = document.getElementById('feedback');
  if (section) section.scrollIntoView({ block: 'start' });
  await sleep(360);
  return JSON.stringify({
    sectionTop: section ? Math.round(section.getBoundingClientRect().top) : null,
    chars: document.getElementById('feedbackChars').textContent,
    button: document.getElementById('feedbackSubmit').textContent,
    hasMailControls: Boolean(document.getElementById('feedbackMailBtn')),
    hasPreparedPanel: Boolean(document.getElementById('feedbackPrepared'))
  });
})()
