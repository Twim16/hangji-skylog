/* Preview helper: scroll to the bottom feedback section. */
(async () => {
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const section = document.getElementById('feedback');
  if (section) window.scrollTo(0, section.offsetTop - 120);
  await sleep(400);
  return JSON.stringify({
    sectionTop: section ? Math.round(section.getBoundingClientRect().top) : null,
    pageHeight: document.documentElement.scrollHeight
  });
})()
