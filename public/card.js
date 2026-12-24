(function () {
  'use strict';

  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------------------------------------------------------------------
  // Stars
  // ---------------------------------------------------------------------
  (function buildStars() {
    var wrap = document.getElementById('stars');
    if (!wrap) return;
    var frag = document.createDocumentFragment();
    for (var i = 0; i < 80; i++) {
      var s = document.createElement('span');
      s.className = 'star';
      s.style.left = (Math.random() * 100).toFixed(2) + '%';
      s.style.top = (Math.random() * 72).toFixed(2) + '%';
      s.style.setProperty('--size', (1 + Math.random() * 2.2).toFixed(2) + 'px');
      s.style.setProperty('--delay', (Math.random() * 5).toFixed(2) + 's');
      s.style.setProperty('--dur', (2.5 + Math.random() * 4).toFixed(2) + 's');
      frag.appendChild(s);
    }
    wrap.appendChild(frag);
  })();

  // ---------------------------------------------------------------------
  // Snow
  // ---------------------------------------------------------------------
  (function snow() {
    var canvas = document.getElementById('snow');
    if (!canvas) return;
    var ctx = canvas.getContext('2d');
    var w = 0, h = 0, dpr = 1, flakes = [];

    function makeFlake(initial) {
      var depth = Math.random();
      return {
        x: Math.random() * w,
        y: initial ? Math.random() * h : -12,
        r: 0.8 + depth * 2.6,
        vy: 0.35 + depth * 1.15,
        sway: 0.4 + Math.random() * 1.2,
        phase: Math.random() * Math.PI * 2,
        spin: 0.006 + Math.random() * 0.014,
        alpha: 0.35 + depth * 0.55
      };
    }

    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.max(1, Math.floor(w * dpr));
      canvas.height = Math.max(1, Math.floor(h * dpr));
      canvas.style.width = w + 'px';
      canvas.style.height = h + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      var count = Math.round(Math.min(160, Math.max(50, (w * h) / 14000)));
      flakes = [];
      for (var i = 0; i < count; i++) flakes.push(makeFlake(true));
    }

    function draw() {
      ctx.clearRect(0, 0, w, h);
      for (var i = 0; i < flakes.length; i++) {
        var f = flakes[i];
        ctx.beginPath();
        ctx.fillStyle = 'rgba(255,255,255,' + f.alpha.toFixed(3) + ')';
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    function step(dt) {
      for (var i = 0; i < flakes.length; i++) {
        var f = flakes[i];
        f.y += f.vy * dt;
        f.phase += f.spin * dt;
        f.x += (Math.sin(f.phase) * f.sway * 0.6 + 0.15) * dt;
        if (f.y - f.r > h) {
          var next = makeFlake(false);
          next.x = Math.random() * w;
          flakes[i] = next;
        } else if (f.x < -12) {
          f.x = w + 12;
        } else if (f.x > w + 12) {
          f.x = -12;
        }
      }
    }

    var last = 0;
    function frame(now) {
      var elapsed = last ? Math.min(now - last, 100) : 16;
      last = now;
      step(elapsed / 16.67);
      draw();
      requestAnimationFrame(frame);
    }

    resize();
    window.addEventListener('resize', function () {
      resize();
      if (reduceMotion) draw();
    });

    if (reduceMotion) {
      draw();
    } else {
      requestAnimationFrame(frame);
    }
  })();

  // ---------------------------------------------------------------------
  // Photo gallery
  // ---------------------------------------------------------------------
  (function gallery() {
    var section = document.getElementById('gallery');
    var slidesEl = document.getElementById('slides');
    var dotsEl = document.getElementById('dots');
    if (!section || !slidesEl || !dotsEl) return;

    var photos = [];
    var index = 0;
    var timer = null;
    var INTERVAL = 5000;

    function show(i) {
      index = ((i % photos.length) + photos.length) % photos.length;
      var slides = slidesEl.children;
      for (var n = 0; n < slides.length; n++) {
        slides[n].classList.toggle('active', n === index);
      }
      var dots = dotsEl.children;
      for (var d = 0; d < dots.length; d++) {
        dots[d].classList.toggle('active', d === index);
        dots[d].setAttribute('aria-current', d === index ? 'true' : 'false');
      }
    }

    function stop() {
      if (timer) clearInterval(timer);
      timer = null;
    }

    function start() {
      stop();
      if (photos.length > 1 && !reduceMotion) {
        timer = setInterval(function () { show(index + 1); }, INTERVAL);
      }
    }

    function restart() {
      show(index);
      start();
    }

    photos = [];
    slidesEl.textContent = '';
    dotsEl.textContent = '';

    fetch('/api/photos')
      .then(function (res) {
        if (!res.ok) throw new Error('bad status');
        return res.json();
      })
      .then(function (data) {
        photos = (data && data.photos) || [];
        if (!photos.length) return;

        photos.forEach(function (p, i) {
          var img = document.createElement('img');
          img.src = p.url || '/uploads/' + p.id;
          img.alt = p.filename ? 'Photo: ' + p.filename : 'Photo ' + (i + 1);
          img.decoding = 'async';
          img.loading = i === 0 ? 'eager' : 'lazy';
          slidesEl.appendChild(img);
        });

        if (photos.length > 1) {
          photos.forEach(function (_, i) {
            var dot = document.createElement('button');
            dot.type = 'button';
            dot.className = 'dot';
            dot.setAttribute('aria-label', 'Photo ' + (i + 1));
            dot.addEventListener('click', function () {
              index = i;
              restart();
            });
            dotsEl.appendChild(dot);
          });

          var prev = section.querySelector('.prev');
          var next = section.querySelector('.next');
          if (prev) prev.addEventListener('click', function () { show(index - 1); start(); });
          if (next) next.addEventListener('click', function () { show(index + 1); start(); });
        } else {
          section.classList.add('single');
        }

        show(0);
        section.hidden = false;
        start();
      })
      .catch(function () {
        // No photos or API unavailable: keep the gallery hidden.
      });
  })();

  // ---------------------------------------------------------------------
  // Reply form
  // ---------------------------------------------------------------------
  (function replyForm() {
    var form = document.getElementById('reply-form');
    if (!form) return;

    var statusEl = document.getElementById('reply-status');
    var thanksEl = document.getElementById('thanks');
    var nameInput = form.elements.namedItem('name');
    var messageInput = form.elements.namedItem('message');
    var counter = document.getElementById('msg-count');
    var sendBtn = form.querySelector('button[type="submit"]');
    var emojiButtons = Array.prototype.slice.call(form.querySelectorAll('.emoji'));
    var selectedEmoji = '';

    emojiButtons.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var wasOn = btn.getAttribute('aria-pressed') === 'true';
        emojiButtons.forEach(function (b) {
          b.setAttribute('aria-pressed', 'false');
        });
        if (wasOn) {
          selectedEmoji = '';
        } else {
          btn.setAttribute('aria-pressed', 'true');
          selectedEmoji = btn.getAttribute('data-emoji') || '';
        }
      });
    });

    function updateCounter() {
      if (counter) counter.textContent = String(messageInput.value.length);
    }
    messageInput.addEventListener('input', updateCounter);
    updateCounter();

    function setStatus(text, isError) {
      statusEl.textContent = text || '';
      statusEl.className = isError ? 'status error' : 'status';
    }

    form.addEventListener('submit', function (event) {
      event.preventDefault();
      setStatus('', false);

      var name = nameInput.value.trim();
      var message = messageInput.value.trim();

      if (!name) {
        setStatus('Please add your name.', true);
        nameInput.focus();
        return;
      }
      if (!message) {
        setStatus('Please write a short message.', true);
        messageInput.focus();
        return;
      }

      sendBtn.disabled = true;
      sendBtn.textContent = 'Sending…';

      fetch('/api/replies', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name, message: message, emoji: selectedEmoji })
      })
        .then(function (res) {
          return res
            .json()
            .catch(function () { return {}; })
            .then(function (data) {
              if (!res.ok) {
                throw new Error((data && data.error) || 'Something went wrong. Please try again.');
              }
              return data;
            });
        })
        .then(function () {
          form.hidden = true;
          var nameOut = thanksEl.querySelector('.thanks-name');
          if (nameOut) nameOut.textContent = name;
          thanksEl.hidden = false;
          thanksEl.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'nearest' });
        })
        .catch(function (err) {
          setStatus(err.message || 'Something went wrong. Please try again.', true);
          sendBtn.disabled = false;
          sendBtn.textContent = 'Send reply';
        });
    });
  })();
})();
