// The app's themes, used by the Dashboard (index.html) and the client page (proof.html).
//
// To add a palette, add one line to THEMES. Only these are needed:
//   id     short name without spaces (it's what gets saved, so don't change it later)
//   name   what Settings shows
//   style  'ink'  square corners and heavy black lines
//          'soft' rounded cards
//          'band' rounded cards, wide headings
//   page, card, text, main (buttons), top (the bar at the top): colors like #00aeef
//   box    optional: a color of its own for the number boxes, and for the client page's boxes and estimate
//   ontop  optional: the logo and text on the bar. Left out, it's black or white, whichever reads, and cream on a black bar
// The rest (lines, grey text, links, what reads on a button, job status colors) is worked out
// from those, so that text stays readable on any palette.
(function(root){
  const THEMES = [
    {id:'bw',    name:'Black & White', style:'band', page:'#ffffff', card:'#ffffff', text:'#101010', main:'#00aeef', top:'#0a0a0a', ontop:'#ffffff', box:'#fff1da'},
    {id:'night', name:'Night',         style:'soft', page:'#0b0b0c', card:'#19191b', text:'#f5f5f5', main:'#00aeef', top:'#0b0b0c'},
    {id:'blue',  name:'Shop Blue',     style:'band', page:'#ffffff', card:'#ffffff', text:'#101010', main:'#00aeef', top:'#00aeef', box:'#fff1da'},
  ];

  const rgb = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
  const mix = (a, b, part) => { const x = rgb(a), y = rgb(b); return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * part).toString(16).padStart(2, '0')).join(''); };
  const light = c => { const [r, g, b] = rgb(c).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const contrast = (a, b) => { const x = light(a), y = light(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const inkOn = c => contrast('#101010', c) >= contrast('#ffffff', c) ? '#101010' : '#ffffff';
  // The color itself, moved toward `to` only as far as it takes to read on every one of `grounds`.
  const readable = (c, to, grounds, need = 4.5) => { for(let p = 0; p <= 1; p += 0.05){ const x = mix(c, to, p); if(grounds.every(g => contrast(x, g) >= need)) return x; } return to; };

  const CREAM = '#fff1da'; // the shop's own cream, used on black (like the cream logo)
  const STATUS = {send:'#3b82f6', art:'#f59e0b', prep:'#8b5cf6', proof:'#06b6d4', approved:'#10b981', prod:'#f97316', done:'#6b7280', revision:'#ec4899', awaiting:'#eab308', cancelled:'#ef4444'};

  // Every color the pages use, from a theme's few.
  function themeVars(t){
    const dark = light(t.page) < 0.2, end = dark ? '#ffffff' : '#000000';
    const field = dark ? mix(t.page, t.card, 0.5) : t.page, raise = mix(t.card, t.text, dark ? 0.06 : 0.02);
    const grounds = [t.page, t.card, t.box || t.card, field, raise, mix(t.card, t.main, 0.14)];
    // also on a light wash of itself, like the status tags
    const fit = c => { for(let x = c, p = 0; ; p += 0.05){ if([...grounds, mix(t.card, x, 0.14), mix(t.box || t.card, x, 0.14), mix(t.page, x, 0.14)].every(g => contrast(x, g) >= 4.5) || p > 1) return x; x = mix(c, end, p); } };
    const onTop = t.ontop || (light(t.top) < 0.02 ? CREAM : inkOn(t.top)), v = {
      '--black':t.page, '--dark':field, '--panel':t.card, '--box':t.box || t.card, '--panel2':mix(t.card, t.text, dark ? 0.06 : 0.03), '--raise':raise,
      '--border':mix(t.page, t.text, dark ? 0.16 : 0.17), '--line2':mix(t.page, t.text, dark ? 0.35 : 0.27), '--strong':t.text,
      '--text':t.text, '--muted':readable(mix(t.text, t.page, 0.36), t.text, grounds), '--muted2':readable(mix(t.text, t.page, 0.42), t.text, grounds),
      '--btn':t.main, '--on-btn':inkOn(t.main), '--btn-dark':mix(t.main, inkOn(t.main), 0.14),
      '--blue':fit(t.main), '--ok':t.ok || (t.style === 'soft' ? '#35c46a' : t.main), '--hover':mix(t.card, t.text, 0.05), '--tint':mix(t.card, t.main, 0.1),
      '--green':fit('#22c55e'), '--amber':fit('#f59e0b'), '--red':fit('#ef4444'), '--purple':fit('#a855f7'),
      '--top':t.top, '--on-top':onTop, '--on-top-soft':readable(mix(onTop, t.top, 0.25), onTop, [t.top]), '--top-line':mix(t.top, onTop, 0.35),
      '--top-good':readable('#22c55e', onTop, [t.top]), '--top-bad':readable('#ef4444', onTop, [t.top]), '--top-warn':readable('#f59e0b', onTop, [t.top]),
    };
    v['--on-ok'] = inkOn(v['--ok']);
    for(const s in STATUS) v['--status-' + s] = fit(STATUS[s]);
    return v;
  }
  const byId = (id, fallback) => THEMES.find(t => t.id === id) || THEMES.find(t => t.id === fallback);
  // Puts a theme on the page. `accent`: the owner's own button color, if set.
  function applyTheme(id, fallback, accent){
    const t = {...byId(id, fallback)};
    if(/^#[0-9a-f]{6}$/i.test(accent || '')){ if(t.top === t.main) t.top = accent; t.main = accent; }
    const el = document.documentElement, v = themeVars(t);
    for(const k in v) el.style.setProperty(k, v[k]);
    el.style.colorScheme = light(t.page) < 0.2 ? 'dark' : 'light';
    el.dataset.style = t.style;
    el.dataset.band = contrast(t.top, t.page) > 1.15 ? '1' : '0'; // the top bar has a color of its own
    el.dataset.ontop = {'#101010':'black', [CREAM]:'cream'}[v['--on-top']] || 'white';   // which logo the top bar takes
    el.dataset.onpage = light(t.page) < 0.2 ? 'white' : 'black'; // and the rest of the page
    // Ask for the theme's letters right away, so the text doesn't jump when they arrive.
    const font = '/fonts/' + {ink:'hanken-grotesk', soft:'dm-sans', band:'archivo'}[t.style] + '.woff2';
    if(!document.querySelector(`link[href="${font}"]`)) document.head.append(Object.assign(document.createElement('link'), {rel:'preload', as:'font', type:'font/woff2', crossOrigin:'anonymous', href:font}));
    return t.id;
  }
  root.InkableThemes = {THEMES, themeVars, applyTheme, contrast, inkOn};
})(typeof window !== 'undefined' ? window : globalThis);
