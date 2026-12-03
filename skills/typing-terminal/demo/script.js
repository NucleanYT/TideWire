// typing terminal: types the lines out when the terminal scrolls into view
(() => {
  const TYPE_MS = 28;
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  document.querySelectorAll('.term').forEach((term) => {
    const lines = [...term.querySelectorAll('.term-lines li')];
    const texts = lines.map((li) => li.textContent);
    let run = 0;

    async function play() {
      const me = ++run;
      lines.forEach((li, i) => { li.textContent = texts[i]; li.classList.add('term-hidden'); });
      for (const [i, li] of lines.entries()) {
        if (me !== run) return;
        li.classList.remove('term-hidden');
        if (reduceMotion || li.dataset.type !== 'cmd') {
          li.textContent = texts[i];
          await wait(reduceMotion ? 0 : 350);
          continue;
        }
        const cursor = document.createElement('span');
        cursor.className = 'term-cursor';
        for (let k = 1; k <= texts[i].length; k++) {
          if (me !== run) return;
          li.textContent = texts[i].slice(0, k);
          li.append(cursor);
          await wait(TYPE_MS);
        }
        await wait(250);
        cursor.remove();
      }
    }

    term.querySelector('.term-replay')?.addEventListener('click', play);
    const io = new IntersectionObserver((entries) => {
      if (entries[0].isIntersecting) { play(); io.disconnect(); }
    }, { threshold: 0.4 });
    io.observe(term);
  });
})();
