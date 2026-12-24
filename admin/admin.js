(function () {
  'use strict';

  var photoGrid = document.getElementById('photo-grid');
  var photosEmpty = document.getElementById('photos-empty');
  var uploadForm = document.getElementById('upload-form');
  var fileInput = document.getElementById('files');
  var uploadStatus = document.getElementById('upload-status');
  var replyList = document.getElementById('replies');
  var repliesEmpty = document.getElementById('replies-empty');
  var repliesStatus = document.getElementById('replies-status');
  var replyCount = document.getElementById('reply-count');
  var refreshReplies = document.getElementById('refresh-replies');

  function setStatus(el, text, kind) {
    el.textContent = text || '';
    el.className = kind ? 'status ' + kind : 'status';
  }

  function formatBytes(n) {
    if (!Number.isFinite(n)) return '';
    if (n < 1024) return n + ' B';
    if (n < 1024 * 1024) return (n / 1024).toFixed(0) + ' KB';
    return (n / (1024 * 1024)).toFixed(1) + ' MB';
  }

  function formatDate(value) {
    var d = new Date(value);
    if (isNaN(d.getTime())) return '';
    return d.toLocaleString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  // -------------------------------------------------------------------
  // Photos
  // -------------------------------------------------------------------
  function renderPhotos(photos) {
    photoGrid.textContent = '';
    photosEmpty.hidden = photos.length > 0;

    photos.forEach(function (p) {
      var fig = document.createElement('figure');
      fig.className = 'photo';

      var img = document.createElement('img');
      img.src = '/uploads/' + p.id;
      img.alt = p.filename || 'Photo ' + p.id;
      img.loading = 'lazy';
      img.decoding = 'async';

      var cap = document.createElement('figcaption');
      cap.textContent = (p.filename || 'Photo ' + p.id) + ' · ' + formatBytes(Number(p.size));
      cap.title = cap.textContent;

      var del = document.createElement('button');
      del.type = 'button';
      del.className = 'delete';
      del.textContent = 'Delete';
      del.setAttribute('aria-label', 'Delete ' + (p.filename || 'photo ' + p.id));
      del.addEventListener('click', function () {
        if (!window.confirm('Delete this photo from the card?')) return;
        del.disabled = true;
        del.textContent = '…';
        fetch('/api/admin/photos/' + p.id, { method: 'DELETE' })
          .then(function (res) {
            return res
              .json()
              .catch(function () { return {}; })
              .then(function (data) {
                if (!res.ok) throw new Error(data.error || 'Could not delete the photo.');
                return data;
              });
          })
          .then(function () {
            setStatus(uploadStatus, 'Photo deleted.', 'ok');
            return loadPhotos();
          })
          .catch(function (err) {
            del.disabled = false;
            del.textContent = 'Delete';
            setStatus(uploadStatus, err.message || 'Could not delete the photo.', 'error');
          });
      });

      fig.appendChild(img);
      fig.appendChild(cap);
      fig.appendChild(del);
      photoGrid.appendChild(fig);
    });
  }

  function loadPhotos() {
    return fetch('/api/admin/photos')
      .then(function (res) {
        return res
          .json()
          .catch(function () { return {}; })
          .then(function (data) {
            if (!res.ok) throw new Error(data.error || 'Could not load photos.');
            return data;
          });
      })
      .then(function (data) {
        renderPhotos(data.photos || []);
      })
      .catch(function (err) {
        setStatus(uploadStatus, err.message || 'Could not load photos.', 'error');
      });
  }

  uploadForm.addEventListener('submit', function (event) {
    event.preventDefault();
    var files = fileInput.files;
    if (!files || !files.length) {
      setStatus(uploadStatus, 'Choose at least one image.', 'error');
      return;
    }

    var data = new FormData();
    for (var i = 0; i < files.length; i++) data.append('photos', files[i]);

    var btn = uploadForm.querySelector('button[type="submit"]');
    btn.disabled = true;
    btn.textContent = 'Uploading…';
    setStatus(uploadStatus, '', '');
    setStatus(uploadStatus, 'Uploading ' + files.length + (files.length === 1 ? ' image…' : ' images…'), '');

    fetch('/api/admin/photos', { method: 'POST', body: data })
      .then(function (res) {
        return res
          .json()
          .catch(function () { return {}; })
          .then(function (data) {
            if (!res.ok) throw new Error(data.error || 'Upload failed. Please try again.');
            return data;
          });
      })
      .then(function (data) {
        uploadForm.reset();
        setStatus(uploadStatus, 'Uploaded ' + data.uploaded + (data.uploaded === 1 ? ' photo.' : ' photos.'), 'ok');
        return loadPhotos();
      })
      .catch(function (err) {
        setStatus(uploadStatus, err.message || 'Upload failed. Please try again.', 'error');
      })
      .finally(function () {
        btn.disabled = false;
        btn.textContent = 'Upload';
      });
  });

  // -------------------------------------------------------------------
  // Replies
  // -------------------------------------------------------------------
  function renderReplies(data) {
    var replies = data.replies || [];
    replyList.textContent = '';
    repliesEmpty.hidden = replies.length > 0;
    replyCount.textContent = data.total != null ? String(data.total) : String(replies.length);

    replies.forEach(function (r) {
      var li = document.createElement('li');
      li.className = 'reply-item';

      var head = document.createElement('div');
      head.className = 'reply-head';

      var name = document.createElement('span');
      name.className = 'reply-name';
      name.textContent = r.name;
      head.appendChild(name);

      if (r.emoji) {
        var emoji = document.createElement('span');
        emoji.className = 'reply-emoji';
        emoji.textContent = r.emoji;
        head.appendChild(emoji);
      }

      var time = document.createElement('span');
      time.className = 'reply-time';
      time.textContent = formatDate(r.created_at);
      head.appendChild(time);

      var text = document.createElement('p');
      text.className = 'reply-text';
      text.textContent = r.message;

      li.appendChild(head);
      li.appendChild(text);
      replyList.appendChild(li);
    });

    if (data.total > replies.length) {
      var note = document.createElement('li');
      note.className = 'empty';
      note.textContent = 'Showing the newest ' + replies.length + ' of ' + data.total + ' replies.';
      replyList.appendChild(note);
    }
  }

  function loadReplies() {
    setStatus(repliesStatus, 'Loading…', '');
    return fetch('/api/admin/replies')
      .then(function (res) {
        return res
          .json()
          .catch(function () { return {}; })
          .then(function (data) {
            if (!res.ok) throw new Error(data.error || 'Could not load replies.');
            return data;
          });
      })
      .then(function (data) {
        setStatus(repliesStatus, '', '');
        renderReplies(data);
      })
      .catch(function (err) {
        setStatus(repliesStatus, err.message || 'Could not load replies.', 'error');
      });
  }

  refreshReplies.addEventListener('click', function () {
    loadReplies();
  });

  loadPhotos();
  loadReplies();
})();
