import { processDroppedFiles } from '../../../../script.js';

(function () {
  'use strict';
  var BASE = 'https://botbooru.com';
  var KEY = 'botbooru-library-v1';
  var state = { token: '', user: null, posts: [], query: '', sort: 'latest', timeWindow: 'all', dateFrom: '', dateTo: '', nsfw: false, nsfl: false, nameMode: 'listing', gridSize: 'normal', showTags: true, confirmImport: false, hideImported: false, searchMode: 'normal', uploader: '', uploaderName: '', blacklist: [], savedBots: [], collections: [{ id: 'saved', name: 'Saved' }], activeCollection: 'saved', searchHistory: [], offset: 0, loading: false, hasMore: true };
  var importingIds = new Set();
  var importedNamesCache = null;
  var uploaderCache = new Map();
  var uploaderLookupBusy = false;
  try { var saved = JSON.parse(localStorage.getItem(KEY) || '{}'); state.token = saved.token || ''; state.nsfw = saved.nsfw === true; state.nsfl = saved.nsfl === true; state.nameMode = saved.nameMode === 'card' ? 'card' : 'listing'; state.gridSize = saved.gridSize === 'compact' || saved.gridSize === 'large' ? saved.gridSize : 'normal'; state.showTags = saved.showTags !== false; state.confirmImport = saved.confirmImport === true; state.hideImported = saved.hideImported === true; state.sort = ['latest','favorites','views','downloads','curated','random'].includes(saved.sort) ? saved.sort : 'latest'; state.timeWindow = ['day','week','month','all','specific'].includes(saved.timeWindow) ? saved.timeWindow : 'all'; state.dateFrom = /^\d{2}\/\d{2}\/\d{4}$/.test(saved.dateFrom || '') ? saved.dateFrom : (/^\d{4}-\d{2}$/.test(saved.dateFrom || '') ? '01/' + saved.dateFrom.slice(5,7) + '/' + saved.dateFrom.slice(0,4) : ''); state.dateTo = /^\d{2}\/\d{2}\/\d{4}$/.test(saved.dateTo || '') ? saved.dateTo : (/^\d{4}-\d{2}$/.test(saved.dateTo || '') ? String(new Date(Date.UTC(Number(saved.dateTo.slice(0,4)), Number(saved.dateTo.slice(5,7)), 0)).getUTCDate()).padStart(2,'0') + '/' + saved.dateTo.slice(5,7) + '/' + saved.dateTo.slice(0,4) : ''); state.searchMode = ['normal','uploader','tags','lorebooks'].includes(saved.searchMode) ? saved.searchMode : 'normal'; state.uploader = saved.uploader || ''; state.blacklist = Array.isArray(saved.blacklist) ? saved.blacklist.filter(function(x){return typeof x === 'string';}) : []; state.collections = Array.isArray(saved.collections) ? saved.collections.filter(function(c){return c && typeof c.id === 'string' && typeof c.name === 'string' && c.name.trim();}).slice(0,50) : [{id:'saved',name:'Saved'}]; if (!state.collections.some(function(c){return c.id==='saved';})) state.collections.unshift({id:'saved',name:'Saved'}); state.savedBots = Array.isArray(saved.savedBots) ? saved.savedBots.filter(function(x){return x && x.post && x.post.id != null;}).slice(0,500).map(function(x){return {id:String(x.id || x.post.id),post:x.post,collections:Array.isArray(x.collections)?x.collections.filter(function(id){return state.collections.some(function(c){return c.id===id;});}):['saved']};}) : []; state.activeCollection = state.collections.some(function(c){return c.id===saved.activeCollection;}) ? saved.activeCollection : 'saved'; state.searchHistory = Array.isArray(saved.searchHistory) ? saved.searchHistory.filter(function(x){return x && typeof x.query === 'string' && ['normal','tags','uploader','lorebooks'].includes(x.mode);}).slice(0,20) : []; } catch (_) {}
  function persist() { try { localStorage.setItem(KEY, JSON.stringify({ token: state.token, nsfw: state.nsfw, nsfl: state.nsfl, nameMode: state.nameMode, gridSize: state.gridSize, showTags: state.showTags, confirmImport: state.confirmImport, hideImported: state.hideImported, sort: state.sort, timeWindow: state.timeWindow, dateFrom: state.dateFrom, dateTo: state.dateTo, searchMode: state.searchMode, uploader: state.uploader, blacklist: state.blacklist, savedBots: state.savedBots, collections: state.collections, activeCollection: state.activeCollection, searchHistory: state.searchHistory })); } catch (_) {} }

  function historyLabel(item) {
    var modeName = item.mode === 'tags' ? 'Tags' : item.mode === 'uploader' ? 'Uploader' : item.mode === 'lorebooks' ? 'Lorebooks' : 'Name';
    return modeName + ': ' + item.query;
  }
  function recordSearchHistory() {
    var query = String(state.query || '').trim();
    if (!query) return;
    var item = { mode: state.searchMode, query: query, sort: state.sort, timeWindow: state.timeWindow, dateFrom: state.dateFrom, dateTo: state.dateTo, uploader: state.searchMode === 'uploader' ? (state.uploader || query) : '' };
    var key = JSON.stringify(item);
    state.searchHistory = [item].concat((state.searchHistory || []).filter(function(old) {
      return JSON.stringify({mode:old.mode,query:old.query,sort:old.sort,timeWindow:old.timeWindow,dateFrom:old.dateFrom,dateTo:old.dateTo,uploader:old.uploader||''}) !== key;
    })).slice(0,20);
    persist();
  }
  function renderSearchHistory() {
    var list = document.getElementById('bbl-history-list'), empty = document.getElementById('bbl-history-empty');
    if (!list) return;
    list.innerHTML = (state.searchHistory || []).map(function(item, index) {
      var details = (item.sort || 'latest') + ' · ' + (item.timeWindow === 'all' ? 'All time' : item.timeWindow === 'specific' ? ((item.dateFrom || '?') + ' – ' + (item.dateTo || '?')) : (item.timeWindow || 'All time'));
      return '<button type="button" class="bb-history-item" data-history-index="' + index + '"><strong>' + esc(historyLabel(item)) + '</strong><span>' + esc(details) + '</span></button>';
    }).join('');
    if (empty) empty.classList.toggle('bb-hidden', !!(state.searchHistory || []).length);
  }
  function restoreSearchHistory(index) {
    var item = state.searchHistory[index];
    if (!item) return;
    state.searchMode = item.mode; state.query = item.query;
    state.uploader = item.uploader || (item.mode === 'uploader' ? item.query : '');
    state.sort = item.sort || 'latest'; state.timeWindow = item.timeWindow || 'all';
    state.dateFrom = item.dateFrom || ''; state.dateTo = item.dateTo || '';
    var query = document.getElementById('bbl-query');
    query.value = state.query;
    document.getElementById('bbl-search-mode').value = state.searchMode;
    query.placeholder = state.searchMode === 'uploader' ? 'Username, profile URL or uploader ID' : state.searchMode === 'tags' ? 'e.g. writer:name scenarios:... settings:... activities:... meta:... nsfl:... languages:...' : 'Search characters and text';
    document.getElementById('bbl-sort').value = state.sort;
    document.getElementById('bbl-time-window').value = state.timeWindow;
    document.getElementById('bbl-date-from').value = state.dateFrom;
    document.getElementById('bbl-date-to').value = state.dateTo;
    document.querySelectorAll('#bbl-seg [data-mode]').forEach(function(b){ b.setAttribute('aria-pressed', String(b.getAttribute('data-mode') === state.searchMode)); });
    var uploaderMode = state.searchMode === 'uploader', sortEl = document.getElementById('bbl-sort'), timeEl = document.getElementById('bbl-time-window');
    Array.from(sortEl.options).forEach(function(opt){ opt.disabled = uploaderMode && !['latest','favorites','views','downloads'].includes(opt.value); });
    timeEl.disabled = uploaderMode;
    Array.from(timeEl.options).forEach(function(opt){ opt.disabled = uploaderMode || (['day','week','month'].includes(opt.value) && !['favorites','views','downloads'].includes(state.sort)); });
    document.getElementById('bbl-date-range').classList.toggle('bb-hidden', state.timeWindow !== 'specific');
    persist();
    document.getElementById('bbl-history').classList.add('bb-hidden');
    renderUploaderSuggestions();
    search(true);
  }
  function activeCollection() { return state.collections.find(function(c){return c.id===state.activeCollection;}) || state.collections[0]; }
  function savedEntry(id) { return state.savedBots.find(function(x){return String(x.id)===String(id);}) || null; }
  function isSaved(id, collectionId) { var entry=savedEntry(id); return !!(entry && entry.collections.indexOf(collectionId || state.activeCollection)>=0); }
  function snapshotPost(p) {
    return { id:String(p.id), title:p.title || '', name:p.name || '', listing_name:p.listing_name || '', character_name:p.character_name || '', card_name:p.card_name || '', filename:p.filename || '', tags:Array.isArray(p.tags)?p.tags.slice(0,100):[], uploader_id:p.uploader_id || p.uploaderId || null, created_at:p.created_at || p.createdAt || p.uploaded_at || null };
  }
  function toggleSaved(p) {
    if (!p || p.id == null) return;
    var id=String(p.id), entry=savedEntry(id), collectionId=state.activeCollection;
    if (entry && entry.collections.indexOf(collectionId)>=0) {
      entry.collections=entry.collections.filter(function(x){return x!==collectionId;});
      if (!entry.collections.length) state.savedBots=state.savedBots.filter(function(x){return x!==entry;});
      status('Removed from ' + (activeCollection().name || 'collection') + '.');
    } else {
      if (!entry) { entry={id:id,post:snapshotPost(p),collections:[]}; state.savedBots.push(entry); }
      else entry.post=snapshotPost(p);
      if (!entry.collections.includes(collectionId)) entry.collections.push(collectionId);
      status('Saved to ' + (activeCollection().name || 'collection') + '.');
    }
    persist(); render(); renderSaved();
    var previewSave=document.querySelector('#bbl-preview [data-preview-save]');
    if (previewSave && previewSave.getAttribute('data-preview-save')===id) previewSave.textContent=isSaved(id)?'Remove from collection':'Save to collection';
  }
  function cardMarkup(p) {
    var id=esc(p.id), name=esc(displayName(p) || ('Character ' + id)), img=preview(p);
    var isNsfl=hasTag(p,'nsfl'), isNsfw=!isNsfl && hasTag(p,'nsfw');
    var ratingBadge=isNsfl?'<span class="bb-rating-badge bb-nsfl-badge">NSFL</span>':isNsfw?'<span class="bb-rating-badge">NSFW</span>':'';
    var cardTags=sortedTags(normalizedTags(p).filter(function(t){return t!=='nsfw' && t!=='nsfl';}));
    return '<article class="bb-card"><button type="button" class="bb-card-open" data-preview="' + id + '"><span class="bb-card-image">' + ratingBadge + '<img loading="lazy" src="' + esc(img) + '" alt=""></span><strong>' + name + '</strong>' + (state.showTags?'<span class="bb-card-tags">' + cardTags.map(tagMarkup).join('') + '</span>':'') + '</button><div class="bb-card-actions"><button type="button" class="bb-btn bb-save-btn" data-save="' + id + '">' + (isSaved(id)?'Saved':'Save') + '</button><button type="button" class="bb-btn bb-primary" data-import="' + id + '">Import</button></div></article>';
  }
  function renderSaved() {
    var grid=document.getElementById('bbl-saved-grid'), select=document.getElementById('bbl-collection-select'), summary=document.getElementById('bbl-saved-summary');
    if (!grid || !select) return;
    select.innerHTML=state.collections.map(function(c){return '<option value="' + esc(c.id) + '">' + esc(c.name) + '</option>';}).join('');
    select.value=state.activeCollection;
    var entries=state.savedBots.filter(function(x){return x.collections.indexOf(state.activeCollection)>=0;});
    if (summary) summary.textContent=entries.length + (entries.length===1?' saved character':' saved characters') + ' in ' + (activeCollection().name || 'this collection') + '.';
    grid.innerHTML=entries.map(function(x){return cardMarkup(x.post);}).join('') || '<p class="bb-empty">This collection is empty. Save characters from the gallery to add them here.</p>';
    var remove=document.getElementById('bbl-collection-delete');
    if(remove) remove.disabled=state.activeCollection==='saved';
  }
  function openSaved() {
    var modal=document.getElementById('bbl-saved');
    if(modal){modal.classList.remove('bb-hidden');renderSaved();}
  }
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>\"']/g, function (c) { return ({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;',"'":'&#39;'}[c]); }); }
  async function api(path, options) {
    options = options || {}; var headers = new Headers(options.headers || {}); headers.set('Accept', 'application/json');
    if (state.token) headers.set('Authorization', 'Bearer ' + state.token);
    var response = await fetch('/proxy/' + encodeURIComponent(BASE + path), { method: options.method || 'GET', headers: headers, body: options.body, signal: options.signal });
    var raw = await response.text(), data = {};
    // A protection / rate-limit page comes back as HTML, not JSON. Never show it as an error text.
    var isHtml = /^\s*<(!doctype|html|head|body)/i.test(raw);
    if (!isHtml) { try { data = raw ? JSON.parse(raw) : {}; } catch (_) { data = { detail: raw }; } }
    if (isHtml || !response.ok) {
      var status = response.status, detail = data.detail || data.message;
      var blocked = isHtml || status === 429 || status === 503 || (status >= 520 && status <= 524);
      var err = new Error(blocked
        ? 'Botbooru is limiting or blocking requests right now (HTTP ' + status + '). Wait a minute, then try again.'
        : (typeof detail === 'string' && detail ? detail.slice(0, 200) : ('HTTP ' + status)));
      err.status = status; err.html = isHtml; err.rateLimited = blocked;
      var retry = response.headers && response.headers.get ? Number(response.headers.get('Retry-After')) : 0;
      if (retry > 0) err.retryAfter = retry;
      throw err;
    }
    return data;
  }
  async function getUploader(id) {
    id = String(id || '').trim();
    if (!/^\d+$/.test(id)) return null;
    if (uploaderCache.has(id)) return uploaderCache.get(id);
    var promise = api('/api/users/' + encodeURIComponent(id)).then(function(user) {
      var result = user && user.id != null ? { id: String(user.id), username: user.username || user.name || ('#' + id) } : null;
      uploaderCache.set(id, result);
      return result;
    }).catch(function(){ uploaderCache.set(id, null); return null; });
    uploaderCache.set(id, promise);
    return promise;
  }
  function renderUploaderSuggestions() {
    var box = document.getElementById('bbl-uploader-suggestions');
    if (!box) return;
    if (state.searchMode !== 'uploader') {
      box.classList.add('bb-hidden');
      box.innerHTML = '';
      return;
    }
    var query = String((document.getElementById('bbl-query') || {}).value || '').trim().toLowerCase();
    if (query.length < 2) {
      box.classList.add('bb-hidden');
      box.innerHTML = '';
      return;
    }
    var users = Array.from(uploaderCache.values()).filter(function(u) {
      return u && typeof u.then !== 'function' && u.username && (u.username.toLowerCase().indexOf(query) === 0 || u.username.toLowerCase().indexOf(query) !== -1 || u.id === query);
    });
    users.sort(function(a, b) {
      var aStarts = a.username.toLowerCase().indexOf(query) === 0 ? 0 : 1;
      var bStarts = b.username.toLowerCase().indexOf(query) === 0 ? 0 : 1;
      return aStarts - bStarts || a.username.localeCompare(b.username);
    });
    users = users.slice(0, 3);
    box.innerHTML = users.map(function(u) {
      return '<button type="button" class="bb-uploader-chip" data-uploader-choice="' + esc(u.id) + '">Use ' + esc(u.username) + '</button>';
    }).join('');
    box.classList.toggle('bb-hidden', users.length === 0);
  }
  async function discoverUploaderNames() {
    if (uploaderLookupBusy) { renderUploaderSuggestions(); return; }
    uploaderLookupBusy = true;
    try {
      var ids = Array.from(new Set(state.posts.map(function(p){ return p.uploader_id || p.uploaderId || ''; }).filter(Boolean).map(String))).slice(0, 30);
      await Promise.all(ids.map(getUploader));
    } finally {
      uploaderLookupBusy = false;
      renderUploaderSuggestions();
    }
  }
  function syncSeg() { document.querySelectorAll('#bbl-seg [data-mode]').forEach(function(b){ b.setAttribute('aria-pressed', String(b.getAttribute('data-mode') === state.searchMode)); }); }
  function status(s, bad) { var el = document.getElementById('bbl-status'); if (el) { el.textContent = s; el.style.color = bad ? '#ff9999' : ''; } }
  function preview(p) { return p.filename ? BASE + '/images/preview/480/' + encodeURIComponent(p.filename) : ''; }
  function hasTag(post, tagName) {
    return (post.tags || []).some(function (tag) {
      if (typeof tag === 'string') return tag.toLowerCase() === tagName;
      if (!tag) return false;
      var name = String(tag.name || '').toLowerCase();
      var category = String(tag.category || tag.category_name || tag.type || '').toLowerCase();
      return name === tagName || category === tagName || (category === 'nsfl' && tagName === 'nsfl');
    });
  }
  function displayName(p) {
    // Botbooru listing title and embedded character-card name may be separate fields.
    var listing = p.listing_name || p.title || p.name || p.character_name;
    var card = p.card_name || p.character_name || p.name || p.title;
    return state.nameMode === 'card' ? (card || listing) : (listing || card);
  }
  function normalizedTags(post) {
    return (post.tags || []).map(function(t){
      if (typeof t === 'string') return t.toLowerCase();
      if (!t) return '';
      var name = String(t.name || '').toLowerCase();
      var category = String(t.category || t.category_name || t.type || '').toLowerCase();
      if (!name) return category === 'nsfl' ? 'nsfl' : '';
      if (!category || name.indexOf(category + ':') === 0) return name;
      return category + ':' + name;
    }).filter(Boolean);
  }
  var TAG_CATEGORY_ORDER = {
    writer: 1, artist: 2, characters: 3, character: 3, copyright: 4,
    scenario: 5, scenarios: 5, general: 6, settings: 6, activities: 6,
    meta: 7, nsfl: 8, language: 9, languages: 9
  };
  function tagCategory(tag) {
    var value = String(tag || '').toLowerCase();
    var split = value.indexOf(':');
    var category = split < 0 ? 'general' : value.slice(0, split);
    if (category === 'character' || category === 'char') category = 'characters';
    if (category === 'scenario') category = 'scenarios';
    if (category === 'language') category = 'language';
    if (category === 'copy') category = 'copyright';
    if (category === 'art') category = 'artist';
    return category;
  }
  function sortedTags(tags) {
    return (tags || []).slice().sort(function(a, b) {
      var ca = tagCategory(a), cb = tagCategory(b);
      var ra = TAG_CATEGORY_ORDER[ca] || 99, rb = TAG_CATEGORY_ORDER[cb] || 99;
      return ra - rb || String(a).localeCompare(String(b));
    });
  }
  function tagLabel(tag) {
    var value = String(tag || '');
    var split = value.indexOf(':');
    if (split >= 0) value = value.slice(split + 1);
    return value.replace(/_/g, ' ');
  }
  function tagMarkup(tag) {
    var category = tagCategory(tag);
    var known = ['writer','artist','characters','copyright','scenario','scenarios','general','meta','nsfl','language','_fallback'];
    var cssCategory = known.indexOf(category) >= 0 ? category : 'general';
    return '<span class="bb-tag bb-tag-' + esc(cssCategory) + '" title="' + esc(category) + '">' + esc(tagLabel(tag)) + '</span>';
  }
  var TAG_CATEGORY_ALIASES = {
    scenario: 'scenarios', scenarios: 'scenarios',
    language: 'languages', languages: 'languages'
  };
  function normalizeTagQuery(tag) {
    var value = String(tag || '').toLowerCase();
    var splitAt = value.indexOf(':');
    if (splitAt < 0) return value;
    var category = value.slice(0, splitAt);
    var normalizedCategory = TAG_CATEGORY_ALIASES[category] || category;
    return normalizedCategory + value.slice(splitAt);
  }
  var TAG_INDEX_CATEGORIES = [
    { key: 'writer', label: 'Writer' },
    { key: 'artist', label: 'Artist' },
    { key: 'characters', label: 'Characters' },
    { key: 'copyright', label: 'Copyright' },
    { key: 'scenarios', label: 'Scenarios' },
    { key: 'general', label: 'General' },
    { key: 'meta', label: 'Meta' },
    { key: 'nsfl', label: 'NSFL' },
    { key: 'languages', label: 'Languages' }
  ];
  // ---------------------------------------------------------------------------
  // Tag index
  //
  // Rule: a number is only shown once it was produced the same way the grid
  // produces its results when you tap that tag: same search request, same
  // paging rule, same exact-tag filter. Until then the chip shows "…".
  // Nothing is ever estimated from a sample of cards. The sample (the most
  // favorited cards) is only used to decide WHICH tags to list as popular.
  // ---------------------------------------------------------------------------
  var TAG_PAGE_SIZE = 30;
  var TAG_CORPUS_MAX_PAGES = 20;      // ~600 most favorited cards scanned to pick popular candidates
  var TAG_COUNT_MAX_PAGES = 40;       // ~1200 cards; beyond that a count is shown as "N+"
  var TAG_COUNT_TTL = 10 * 60 * 1000; // verified counts are reused for 10 minutes
  var TAG_POPULAR_PER_CATEGORY = 10;
  var TAG_NET_MAX = 3;                // tag-index requests in flight at once
  var TAG_NET_GAP = 180;              // ms between two request starts (about 5 per second at most)
  var TAG_BACKOFF_DEFAULT = 30;       // seconds to stay quiet after Botbooru says "slow down"
  var TAG_SEARCH_MAX_ROWS = 12;
  var tagIndexRun = 0;
  var tagIndexCorpus = null;          // { sig, counts: Map(tag -> {tag, category, sample, fav}), total, ready }
  var tagCountJobs = new Map();       // key -> Promise<{count, capped}>  (in flight)
  var tagCountDone = new Map();       // key -> {count, capped, at}       (verified)
  var knownTags = new Map();          // every tag seen in any response: feeds the search box
  var popularToken = 0;
  var tagSearchRun = 0;
  var tagSearchTimer = null;
  var listMode = '';                  // what #bbl-tag-index-list shows now: 'popular' | 'search' | ''
  var listSig = '';

  function tagSig() { return (state.nsfw ? 1 : 0) + '|' + (state.nsfl ? 1 : 0) + '|' + state.blacklist.join(','); }
  function categoryOf(tag) { var c = tagCategory(tag); return c === 'language' ? 'languages' : c; }
  function categoryLabel(key) {
    var found = TAG_INDEX_CATEGORIES.filter(function(c) { return c.key === key; })[0];
    return found ? found.label : key.charAt(0).toUpperCase() + key.slice(1);
  }
  function blacklistTerms() { return state.blacklist.map(function(tag) { return '-' + tag; }); }
  function matchesTag(post, tag) {
    var wanted = normalizeTagQuery(tag);
    return normalizedTags(post).some(function(t) { return normalizeTagQuery(t) === wanted; });
  }
  function isTagIndexOpen() { var m = document.getElementById('bbl-tag-index'); return !!m && !m.classList.contains('bb-hidden'); }
  function tagQueryValue() { var i = document.getElementById('bbl-tag-index-query'); return i ? i.value.trim() : ''; }
  function sleep(ms) { return new Promise(function(resolve) { setTimeout(resolve, ms); }); }
  function rememberTags(posts) {
    (posts || []).forEach(function(p) { normalizedTags(p).forEach(function(t) { knownTags.set(t, true); }); });
  }
  function tagVisible(tag) {
    return !(categoryOf(tag) === 'nsfl' && !state.nsfl) && state.blacklist.indexOf(tag) < 0;
  }

  // ---- request scheduler ----------------------------------------------------
  // The index needs many small requests. They go through one queue that keeps a
  // few in flight at a time, spaces them out, and goes completely quiet as soon as
  // Botbooru answers "slow down". Leaving the index drops everything still queued,
  // so a tapped tag's search is never stuck behind counting.
  var tagNet = { active: 0, queue: [], lastStart: 0, pausedUntil: 0, timer: null, lastError: null };
  function tagNetPaused() { return Date.now() < tagNet.pausedUntil; }
  function tagNetPump() {
    while (tagNet.active < TAG_NET_MAX && tagNet.queue.length) {
      var wait = tagNet.lastStart + TAG_NET_GAP - Date.now();
      if (wait > 0) { if (!tagNet.timer) tagNet.timer = setTimeout(function() { tagNet.timer = null; tagNetPump(); }, wait); return; }
      var job = tagNet.queue.shift();
      tagNet.active++; tagNet.lastStart = Date.now();
      job.fn().then(job.resolve, function(e) {
        if (e && e.rateLimited) tagNetBackoff(e);
        job.reject(e);
      }).then(function() { tagNet.active--; tagNetPump(); });
    }
  }
  function tagNetBackoff(e) {
    tagNet.pausedUntil = Date.now() + (e.retryAfter || TAG_BACKOFF_DEFAULT) * 1000;
    tagNet.lastError = e;
    tagNetCancel(e);   // nothing queued may hit the server during the pause
  }
  function tagNetCancel(reason) {
    var pending = tagNet.queue.splice(0, tagNet.queue.length);
    pending.forEach(function(job) { job.reject(reason || { cancelled: true }); });
  }
  function tagNetRun(fn) {
    if (tagNetPaused()) return Promise.reject(tagNet.lastError || { rateLimited: true });
    return new Promise(function(resolve, reject) { tagNet.queue.push({ fn: fn, resolve: resolve, reject: reject }); tagNetPump(); });
  }

  // ---- fetching -------------------------------------------------------------
  // Same endpoint and filters as the grid. One retry for a dropped request, but
  // never when Botbooru is rate-limiting or the index was closed.
  async function fetchTagPage(q, offset, sort) {
    var params = new URLSearchParams({ q: q, sort: sort, limit: String(TAG_PAGE_SIZE), offset: String(offset) });
    if (!state.nsfw) params.set('sfw_only', 'true');
    for (var attempt = 0; ; attempt++) {
      try {
        var data = await tagNetRun(function() { return api('/posts/?' + params.toString()); });
        return Array.isArray(data) ? data : (data.posts || data.items || []);
      } catch (e) {
        if (attempt >= 1 || (e && (e.rateLimited || e.cancelled))) throw e;
        await sleep(600);
      }
    }
  }

  // Pages through /posts/. `complete` is true only when the end of the results was
  // really reached, using the same rule as the grid (a page with fewer than 30 rows
  // is the last one). A page cap or a failed request gives complete = false, so the
  // caller can show "N+" instead of pretending the number is final.
  //   opts: maxPages, batch (parallel pages), probe (fetch page 1 alone first, so a
  //   tag with a handful of cards costs one request), shouldStop, onProgress
  async function crawlPosts(q, sort, opts) {
    var byId = new Map(), page = 0, complete = false, failed = false, stopped = false;
    var probe = !!opts.probe;
    while (page < opts.maxPages && !complete && !failed) {
      var n = Math.min(probe ? 1 : (opts.batch || 1), opts.maxPages - page), jobs = [];
      probe = false;
      for (var i = 0; i < n; i++) {
        jobs.push(fetchTagPage(q, (page + i) * TAG_PAGE_SIZE, sort).then(
          function(rows) { return { rows: rows }; },
          function(err) { return { err: err }; }));
      }
      var results = await Promise.all(jobs);
      var before = byId.size;
      for (var r = 0; r < results.length; r++) {
        if (results[r].err) { if (page + r === 0) throw results[r].err; failed = true; break; }
        var rows = results[r].rows;
        rows.forEach(function(p) {
          var id = p && p.id != null ? String(p.id) : 'row' + byId.size;
          if (!byId.has(id)) byId.set(id, p);
        });
        if (rows.length < TAG_PAGE_SIZE) { complete = true; break; }
      }
      page += n;
      // The API stopped handing out new cards (e.g. it ignores a huge offset).
      if (!complete && !failed && byId.size === before) complete = true;
      if (opts.onProgress) opts.onProgress(byId.size);
      if (opts.shouldStop && opts.shouldStop()) { stopped = true; break; }
    }
    return { posts: Array.from(byId.values()), complete: complete, failed: failed, stopped: stopped };
  }

  async function runLimited(items, limit, worker) {
    var index = 0;
    var lanes = [];
    for (var l = 0; l < Math.min(limit, items.length); l++) {
      lanes.push((async function() {
        while (index < items.length) { var item = items[index++]; await worker(item); }
      })());
    }
    await Promise.all(lanes);
  }

  // ---- exact counts ---------------------------------------------------------
  function countKey(tag) { return tagSig() + '|' + tag; }
  function cachedCount(tag) {
    var key = countKey(tag), hit = tagCountDone.get(key);
    if (hit && Date.now() - hit.at > TAG_COUNT_TTL) { tagCountDone.delete(key); return null; }
    return hit || null;
  }
  function countText(info, long) {
    if (!info) return '…';
    if (info.failed) return '?';
    var n = info.count + (info.capped ? '+' : '');
    return long ? n + ((info.count === 1 && !info.capped) ? ' bot' : ' bots') : n;
  }

  // Number of cards carrying one tag: what the grid will show after you tap it.
  function countTag(tag) {
    var hit = cachedCount(tag);
    if (hit) return Promise.resolve(hit);
    var key = countKey(tag);
    if (!tagCountJobs.has(key)) {
      var job = (async function() {
        var q = [tag].concat(blacklistTerms()).join(' ');
        var res = await crawlPosts(q, 'latest', { maxPages: TAG_COUNT_MAX_PAGES, batch: 3, probe: true });
        rememberTags(res.posts);
        var n = res.posts.filter(function(p) { return passesBlacklist(p) && matchesTag(p, tag); }).length;
        var info = { count: n, capped: !res.complete, at: Date.now() };
        // A crawl cut short by an error is only a lower bound: show it, never keep it.
        if (!res.failed) tagCountDone.set(key, info);
        return info;
      })();
      var clear = function() { tagCountJobs.delete(key); };
      job.then(clear, clear);
      tagCountJobs.set(key, job);
    }
    return tagCountJobs.get(key);
  }

  function setCountEl(tag, info) {
    document.querySelectorAll('#bbl-tag-index-list [data-count-for]').forEach(function(el) {
      if (el.getAttribute('data-count-for') !== tag) return;
      el.textContent = countText(info, el.hasAttribute('data-count-long'));
    });
  }

  // Shows every number that is already verified at once, then verifies the rest
  // (3 tags at a time). Resolves when all of them are settled.
  function fillCounts(tags, isCurrent, onEach) {
    var todo = [];
    tags.forEach(function(tag) {
      var hit = cachedCount(tag);
      if (hit) setCountEl(tag, hit); else todo.push(tag);
    });
    var done = 0;
    return runLimited(todo, 3, async function(tag) {
      if (!isCurrent()) return;
      try { var info = await countTag(tag); if (isCurrent()) setCountEl(tag, info); }
      catch (_) { if (isCurrent()) setCountEl(tag, { failed: true }); }
      done++;
      if (onEach && isCurrent()) onEach(done, todo.length);
    });
  }

  // ---- popular tags ---------------------------------------------------------
  function tallyTags(posts) {
    var counts = new Map();
    posts.forEach(function(post) {
      if (!passesBlacklist(post)) return;
      var fav = metricValue(post, ['favorites', 'favorite_count', 'favorites_count', 'favoriteCount']);
      new Set(normalizedTags(post)).forEach(function(tag) {
        var category = categoryOf(tag);
        if (category === 'nsfl' && !state.nsfl) return;
        var item = counts.get(tag) || { tag: tag, category: category, sample: 0, fav: 0 };
        item.sample++;
        item.fav += fav;
        counts.set(tag, item);
      });
    });
    return counts;
  }

  // Candidates per category come from the sample. Once their real counts are
  // known the group is ordered by them, so the list reads top to bottom.
  function popularGroups(corpus) {
    var groups = new Map();
    corpus.counts.forEach(function(item) {
      if (!groups.has(item.category)) groups.set(item.category, []);
      groups.get(item.category).push(item);
    });
    var known = TAG_INDEX_CATEGORIES.map(function(c) { return c.key; });
    var order = known.concat(Array.from(groups.keys()).filter(function(k) { return known.indexOf(k) < 0; }).sort());
    var out = [];
    order.forEach(function(key) {
      var items = groups.get(key);
      if (!items || !items.length) return;
      items = items.slice().sort(function(a, b) { return b.sample - a.sample || b.fav - a.fav || a.tag.localeCompare(b.tag); }).slice(0, TAG_POPULAR_PER_CATEGORY);
      var allKnown = items.every(function(item) { var c = cachedCount(item.tag); return c && !c.failed; });
      if (allKnown) items = items.slice().sort(function(a, b) { return cachedCount(b.tag).count - cachedCount(a.tag).count || b.sample - a.sample || a.tag.localeCompare(b.tag); });
      out.push({ key: key, tags: items.map(function(item) { return item.tag; }) });
    });
    return out;
  }

  function setPopularSummary(done, total, failed) {
    var summary = document.getElementById('bbl-tag-index-summary');
    if (!summary) return;
    var text = 'Popular tags · based on the most favorited cards · ~ indicates frequency in the scanned sample.';
    if (tagNetPaused()) text = 'Botbooru is limiting requests, so counting is paused. Close and reopen the index in a minute to continue.';
    else if (done < total) text += ' Counting ' + done + '/' + total + '…';
    else if (failed) text += ' ' + failed + ' count' + (failed === 1 ? '' : 's') + ' could not load: close and reopen to retry.';
    summary.textContent = text;
  }

  function renderPopularTags() {
    var list = document.getElementById('bbl-tag-index-list');
    var corpus = tagIndexCorpus;
    if (!list || !corpus || !corpus.ready) return;
    var token = ++popularToken;
    var groups = popularGroups(corpus);
    var sig = groups.map(function(g) { return g.key + ':' + g.tags.join(','); }).join('|');
    if (!(listMode === 'popular' && listSig === sig)) {
      var top = listMode === 'popular' ? list.scrollTop : 0;
      list.innerHTML = groups.map(function(g) {
        return '<section class="bb-tag-index-group"><h4>' + esc(categoryLabel(g.key)) + '</h4><div class="bb-tag-index-category">' +
          g.tags.map(function(tag) {
            return '<button type="button" class="bb-tag-index-tag" data-index-tag="' + esc(tag) + '">' + tagMarkup(tag) +
              '<small data-count-for="' + esc(tag) + '">' + (cachedCount(tag) ? countText(cachedCount(tag), false) : '~' + ((corpus.counts.get(tag) || {}).sample || 0)) + '</small></button>';
          }).join('') + '</div></section>';
      }).join('') || '<p class="bb-empty">No tags were found.</p>';
      list.scrollTop = top;
      listMode = 'popular';
      listSig = sig;
    }
    // Popular tags are derived from the cached corpus. Do not launch a count
    // request for every visible tag: that background fan-out made the index
    // compete with the main gallery and caused avoidable mobile lag.
    setPopularSummary(0, 0, 0);
  }

  // ---- tag search -----------------------------------------------------------
  function tagMatches(tag, q1, q2) {
    var t = String(tag).toLowerCase();
    return t.indexOf(q2) !== -1 || t.replace(/_/g, ' ').indexOf(q1) !== -1;
  }

  function tagWeight(tag) {
    var hit = cachedCount(tag);
    if (hit) return hit.count;
    var item = tagIndexCorpus && tagIndexCorpus.counts.get(tag);
    return item ? item.sample : 0;
  }

  function renderTagResults(q1, found, run) {
    var list = document.getElementById('bbl-tag-index-list');
    if (!list) return;
    function rank(tag) { var label = tagLabel(tag).toLowerCase(); return label === q1 ? 0 : label.indexOf(q1) === 0 ? 1 : 2; }
    var rows = Array.from(found.keys()).sort(function(a, b) {
      return rank(a) - rank(b) || tagWeight(b) - tagWeight(a) || a.localeCompare(b);
    }).slice(0, TAG_SEARCH_MAX_ROWS);
    var sig = rows.join('|');
    if (!(listMode === 'search' && listSig === sig)) {
      list.innerHTML = '<div class="bb-tag-index-results">' + rows.map(function(tag) {
        return '<button type="button" class="bb-tag-index-result" data-index-tag="' + esc(tag) + '">' +
          tagMarkup(tag) +
          '<span class="bb-tag-index-result-cat">' + esc(categoryLabel(categoryOf(tag))) + '</span>' +
          '<span class="bb-tag-index-result-count" data-count-for="' + esc(tag) + '" data-count-long="1">' + countText(cachedCount(tag), true) + '</span></button>';
      }).join('') + '</div>';
      list.scrollTop = 0;
      listMode = 'search';
      listSig = sig;
    }
    fillCounts(rows, function() { return run === tagSearchRun && isTagIndexOpen(); });
  }

  async function runTagSearch(raw) {
    var list = document.getElementById('bbl-tag-index-list');
    var summary = document.getElementById('bbl-tag-index-summary');
    if (!list || !summary) return;
    var run = ++tagSearchRun;
    popularToken++;   // stops any popular-tags counting that is still running
    var q1 = String(raw || '').trim().toLowerCase();
    if (!q1) {
      if (tagIndexCorpus && tagIndexCorpus.ready) renderPopularTags();
      else { listMode = ''; summary.textContent = 'Scanning cards…'; list.innerHTML = '<p class="bb-empty">Loading popular tags…</p>'; }
      return;
    }
    var q2 = q1.replace(/\s+/g, '_');
    var found = new Map();
    function collect() {
      knownTags.forEach(function(_, tag) {
        if (!found.has(tag) && tagVisible(tag) && tagMatches(tag, q1, q2)) found.set(tag, 1);
      });
    }
    collect();
    summary.textContent = 'Tags matching “' + String(raw).trim() + '” · category and number of bots';
    if (found.size) renderTagResults(q1, found, run);
    else { listMode = ''; list.innerHTML = '<p class="bb-empty">Searching…</p>'; }
    if (q1.length >= 2) {
      try {
        var res = await crawlPosts([q2].concat(blacklistTerms()).join(' '), 'favorites', { maxPages: 3, batch: 2 });
        if (run !== tagSearchRun) return;
        rememberTags(res.posts);
        collect();
      } catch (_) {}
    }
    if (run !== tagSearchRun) return;
    if (!found.size) {
      listMode = '';
      list.innerHTML = tagNetPaused()
        ? '<p class="bb-empty">Botbooru is limiting requests right now, so this search could not run. Try again in a minute.</p>'
        : '<p class="bb-empty">No tag matches “' + esc(String(raw).trim()) + '”. Check the spelling or try a shorter word.</p>';
      return;
    }
    renderTagResults(q1, found, run);
  }

  async function renderTagIndex() {
    var list = document.getElementById('bbl-tag-index-list');
    var summary = document.getElementById('bbl-tag-index-summary');
    var input = document.getElementById('bbl-tag-index-query');
    if (!list || !summary) return;
    var sig = tagSig();
    function showCurrentView() {
      if (input && input.value.trim()) runTagSearch(input.value); else renderPopularTags();
    }
    if (tagIndexCorpus && tagIndexCorpus.sig === sig) {
      if (tagIndexCorpus.ready) showCurrentView();
      return; // still scanning: the running scan will render when done
    }
    var run = ++tagIndexRun;
    var corpus = { sig: sig, counts: new Map(), total: 0, ready: false };
    tagIndexCorpus = corpus;
    listMode = '';
    summary.textContent = 'Scanning cards…';
    if (!(input && input.value.trim())) list.innerHTML = '<p class="bb-empty">Loading popular tags…</p>';
    try {
      var res = await crawlPosts(blacklistTerms().join(' '), 'favorites', {
        maxPages: TAG_CORPUS_MAX_PAGES, batch: 2,
        shouldStop: function() { return run !== tagIndexRun; },
        onProgress: function(n) { if (run === tagIndexRun && !(input && input.value.trim())) summary.textContent = 'Scanning cards… ' + n; }
      });
      if (run !== tagIndexRun) return;
      rememberTags(res.posts);
      corpus.counts = tallyTags(res.posts);
      corpus.total = res.posts.length;
      corpus.ready = true;
      showCurrentView();
    } catch (error) {
      if (run !== tagIndexRun) return;
      tagIndexCorpus = null;
      summary.textContent = 'Could not load tags.';
      list.innerHTML = '<p class="bb-empty">' + esc(error.message || 'Please try again.') + '</p>';
    }
  }
  function metricValue(post, keys) {
    var sources = [post, post && post.stats, post && post.statistics, post && post.metrics];
    for (var i = 0; i < sources.length; i++) {
      var source = sources[i];
      if (!source) continue;
      for (var j = 0; j < keys.length; j++) {
        var value = Number(source[keys[j]]);
        if (Number.isFinite(value)) return value;
      }
    }
    return 0;
  }
  function sortUploaderRows(rows) {
    var keys = state.sort === 'views' ? ['views','view_count','views_count','viewCount'] :
      state.sort === 'favorites' ? ['favorites','favorite_count','favorites_count','favoriteCount'] :
      state.sort === 'downloads' ? ['downloads','download_count','downloads_count','downloadCount'] : [];
    if (!keys.length) return rows;
    return rows.slice().sort(function(a,b){ return metricValue(b, keys) - metricValue(a, keys); });
  }
  function parseItalianDate(value) {
    var match = String(value || '').trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    if (!match) return null;
    var day = Number(match[1]), month = Number(match[2]), year = Number(match[3]);
    var date = new Date(Date.UTC(year, month - 1, day));
    if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
    return date.getTime();
  }
  function passesDateRange(post) {
    if (state.timeWindow !== 'specific') return true;
    var created = post && (post.created_at || post.createdAt || post.uploaded_at);
    if (!created) return false;
    var timestamp = new Date(created).getTime();
    if (!Number.isFinite(timestamp)) return false;
    var from = parseItalianDate(state.dateFrom);
    var to = parseItalianDate(state.dateTo);
    return from !== null && to !== null && timestamp >= from && timestamp <= to + 86400000 - 1;
  }
  function validSpecificDateRange() {
    if (state.timeWindow !== 'specific') return true;
    if (!state.dateFrom || !state.dateTo) return false;
    var from = parseItalianDate(state.dateFrom), to = parseItalianDate(state.dateTo);
    return from !== null && to !== null && from <= to;
  }
  function passesBlacklist(post) { var tags = normalizedTags(post); return !state.blacklist.some(function(blocked){ return tags.indexOf(String(blocked).toLowerCase()) !== -1; }); }
  function importedCharacterNames() {
    if (importedNamesCache) return importedNamesCache;
    try {
      var context = window.SillyTavern && typeof window.SillyTavern.getContext === 'function' ? window.SillyTavern.getContext() : null;
      var characters = context && Array.isArray(context.characters) ? context.characters : [];
      importedNamesCache = new Set(characters.map(function(character){
        var name = character && (character.name || (character.data && character.data.name));
        return String(name || '').trim().toLocaleLowerCase();
      }).filter(Boolean));
      return importedNamesCache;
    } catch (_) { importedNamesCache = new Set(); return importedNamesCache; }
  }
  function passesImportedFilter(post) {
    if (!state.hideImported) return true;
    var names = importedCharacterNames();
    var name = String(post && (post.character_name || post.card_name || post.name) || '').trim().toLocaleLowerCase();
    return !name || !names.has(name);
  }
  function passesTagQuery(post) { if (state.searchMode !== 'tags') return true; var wanted = String(state.query || '').trim().toLowerCase().split(/\s+/).filter(Boolean).map(normalizeTagQuery); if (!wanted.length) return true; var tags = normalizedTags(post).map(normalizeTagQuery); return wanted.every(function(tag){ return tags.indexOf(tag) !== -1; }); }
  function render() {
    importedNamesCache = null;
    var grid=document.getElementById('bbl-grid'); if(!grid)return;
    grid.className='bb-grid bb-grid-'+state.gridSize;
    if (state.searchMode === 'lorebooks') { renderLorebooks(); return; }
    var visiblePosts=state.posts.filter(function(p){return passesBlacklist(p)&&passesTagQuery(p)&&passesDateRange(p)&&passesImportedFilter(p);});
    grid.innerHTML=visiblePosts.map(cardMarkup).join('') || '<p class="bb-empty">No characters to show. Try another search or check your filters.</p>';
  }
  function lorebookId(book) { return String(book && (book.id || book.lorebook_id || book.post_id) || ''); }
  function lorebookTitle(book) { return book && (book.title || book.name || book.display_name) || ('Lorebook ' + lorebookId(book)); }
  function lorebookCover(book) { return book && (book.cover_url || book.cover_image_url || book.image_url || book.thumbnail_url || book.cover || '') || ''; }
  function lorebookMarkup(book) {
    var id=esc(lorebookId(book)), title=esc(lorebookTitle(book));
    var cover=lorebookCover(book), tagline=book.tagline || book.description || book.summary || '';
    var entries=Number(book.entry_count || book.entries_count || book.entriesCount || 0);
    var art=cover ? '<img loading="lazy" src="' + esc(cover) + '" alt="">' : '<span class="bb-lorebook-placeholder" aria-hidden="true">📖</span>';
    return '<article class="bb-card bb-lorebook-card"><button type="button" class="bb-card-open" data-lorebook-preview="' + id + '"><span class="bb-card-image bb-lorebook-image">' + art + '</span><strong>' + title + '</strong>' + (tagline?'<span class="bb-lorebook-tagline">' + esc(tagline) + '</span>':'') + (entries?'<span class="bb-lorebook-meta">' + entries + ' entries</span>':'') + '</button><div class="bb-card-actions"><a class="bb-btn bb-primary bb-lorebook-download" href="' + BASE + '/api/lorebooks/' + id + '/download.json" target="_blank" rel="noopener">Download JSON</a><a class="bb-btn" href="' + BASE + '/lorebook/' + id + '" target="_blank" rel="noopener">Botbooru page</a></div></article>';
  }
  function renderLorebooks() {
    var grid=document.getElementById('bbl-grid'); if(!grid)return;
    grid.className='bb-grid bb-grid-'+state.gridSize+' bb-lorebook-grid';
    grid.innerHTML=state.posts.map(lorebookMarkup).join('') || '<p class="bb-empty">No lorebooks found. Try another search.</p>';
  }
  function openLorebookPreview(book) {
    var id=lorebookId(book); if(!id)return;
    var modal=document.getElementById('bbl-lorebook-preview');
    if(!modal) {
      modal=document.createElement('div'); modal.id='bbl-lorebook-preview'; modal.className='bb-modal bb-hidden';
      modal.innerHTML='<div class="bb-dialog bb-lorebook-dialog"><header class="bb-sheet-head"><h3 id="bbl-lorebook-title"></h3><button type="button" class="bb-icon" id="bbl-lorebook-close" aria-label="Close">×</button></header><p class="bb-preview-muted" id="bbl-lorebook-summary"></p><div id="bbl-lorebook-entries" class="bb-lorebook-entries"></div><a id="bbl-lorebook-json" class="bb-btn bb-primary" target="_blank" rel="noopener">Download JSON</a><a id="bbl-lorebook-page" class="bb-btn" target="_blank" rel="noopener">Open Botbooru page</a></div>';
      document.getElementById('bbl-overlay').appendChild(modal);
      document.getElementById('bbl-lorebook-close').onclick=function(){modal.classList.add('bb-hidden');};
      modal.onclick=function(e){if(e.target===modal)modal.classList.add('bb-hidden');};
    }
    modal.classList.remove('bb-hidden');
    document.getElementById('bbl-lorebook-title').textContent=lorebookTitle(book);
    document.getElementById('bbl-lorebook-summary').textContent='Loading lorebook entries…';
    document.getElementById('bbl-lorebook-entries').innerHTML='';
    document.getElementById('bbl-lorebook-json').href=BASE+'/api/lorebooks/'+encodeURIComponent(id)+'/download.json';
    document.getElementById('bbl-lorebook-page').href=BASE+'/lorebook/'+encodeURIComponent(id);
    api('/api/lorebooks/'+encodeURIComponent(id)+'/download.json').then(function(data){
      if(modal.classList.contains('bb-hidden'))return;
      var entries=data && data.entries, list=Array.isArray(entries)?entries:(entries && typeof entries==='object'?Object.keys(entries).map(function(k){return entries[k];}):[]);
      document.getElementById('bbl-lorebook-summary').textContent=(list.length||0)+' entries · '+(data.description||book.tagline||'Lorebook preview');
      document.getElementById('bbl-lorebook-entries').innerHTML=list.slice(0,40).map(function(entry,i){
        var name=entry && (entry.comment||entry.name||entry.key||entry.title) || ('Entry '+(i+1));
        var keys=entry && (Array.isArray(entry.key)?entry.key.join(', '):entry.key) || '';
        var content=String(entry && (entry.content||entry.text) || '');
        return '<details class="bb-lorebook-entry"><summary>'+esc(name)+'</summary>'+(keys?'<p class="bb-preview-muted">Keys: '+esc(keys)+'</p>':'')+'<div>'+esc(content.slice(0,1800))+(content.length>1800?'…':'')+'</div></details>';
      }).join('') || '<p class="bb-preview-muted">No entries available in this preview.</p>';
    }).catch(function(err){
      document.getElementById('bbl-lorebook-summary').textContent='Preview unavailable: '+(err.message||'request failed')+'. You can still download the JSON.';
    });
  }
  var scrollObserver = null;
  var lastAutoLoadScrollTop = -1;
  var dateScanPages = 0;
  var searchRun = 0;
  var searchController = null;
  function cancelSearch() {
    searchRun++;
    if (searchController) { searchController.abort(); searchController = null; }
    state.loading = false;
  }
  async function search(reset) {
    if (reset) cancelSearch();
    if (state.loading || (!reset && !state.hasMore)) return;
    var run = ++searchRun;
    var controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    searchController = controller;
    // An empty tag query must never reach the API: an empty search can return
    // an endless stream of generic results while the scroll sentinel stays visible.
    if (state.timeWindow === 'specific' && !validSpecificDateRange()) { status(state.dateFrom && state.dateTo ? 'Enter valid dates (GG/MM/AAAA), with From on or before To.' : 'Enter both dates as GG/MM/AAAA for Specific date.', true); return; }
    if (state.searchMode === 'tags' && !String(state.query || '').trim()) {
      // Keep pagination disabled until the user supplies a real tag query.
      state.hasMore = false;
      if (reset) {
        state.offset = 0;
        state.posts = [];
        state.total = 0;
        render();
      }
      status('Enter at least one tag to search.', true);
      return;
    }
    if (reset) recordSearchHistory();
    if (reset) { state.offset = 0; state.posts = []; state.hasMore = true; state.total = 0; lastAutoLoadScrollTop = -1; dateScanPages = 0; render(); }
    state.loading = true; var requestFailed = false; status('Loading Botbooru…');
    try {
      var rows = [];
      if (state.searchMode === 'lorebooks') {
        var loreParams = new URLSearchParams({ search: String(state.query || '').trim(), sort: state.sort || 'latest', limit: '30', offset: String(state.offset) });
        var loreData = await api('/api/lorebooks?' + loreParams.toString(), { signal: controller ? controller.signal : undefined });
        if (run !== searchRun) return;
        rows = Array.isArray(loreData) ? loreData : (Array.isArray(loreData.lorebooks) ? loreData.lorebooks : Array.isArray(loreData.results) ? loreData.results : Array.isArray(loreData.items) ? loreData.items : []);
        state.posts = state.posts.concat(rows);
        state.offset += rows.length;
        state.hasMore = rows.length === 30;
      } else if (state.searchMode === 'uploader') {
        var rawUploader = String(state.uploader || state.query || '').trim();
        var match = rawUploader.match(/(?:profile\/)?(\d+)\/?$/);
        if (!match) {
          var candidates = Array.from(uploaderCache.values()).filter(function(u){return u && typeof u.then !== 'function' && String(u.username || '').toLowerCase() === rawUploader.toLowerCase();});
          if (candidates.length === 1) match = [rawUploader, candidates[0].id];
          else if (candidates.length > 1) throw new Error('Several users share that name. Search by profile ID instead.');
        }
        if (!match) throw new Error('Uploader not found yet. Browse some cards in Name mode first, then pick the suggested name.');
        var userQuery = new URLSearchParams({ upload_limit: '30', upload_offset: String(state.offset), upload_sort: 'latest' });
        var userData = await api('/api/users/' + encodeURIComponent(match[1]) + '?' + userQuery.toString(), { signal: controller ? controller.signal : undefined });
        if (run !== searchRun) return;
        rows = Array.isArray(userData.uploads) ? sortUploaderRows(userData.uploads) : [];
        if (state.sort === 'random') rows = rows.slice().sort(function(){ return Math.random() - 0.5; });
        state.uploaderName = userData.username || ('#' + match[1]);
        state.total = Number(userData.uploads_list_total || 0);
        state.posts = state.posts.concat(rows);
        state.offset += rows.length;
        state.hasMore = rows.length > 0 && state.posts.length < state.total;
      } else {
        var terms = state.searchMode === 'tags' ? state.query.trim().split(/\s+/).filter(Boolean) : [state.query.trim()].filter(Boolean);
        terms = terms.concat(state.blacklist.map(function(tag){return '-' + tag;}));
        var apiSort = state.sort === 'favorites' ? 'favorites' : state.sort === 'views' ? 'views' : state.sort === 'downloads' ? 'downloads' : state.sort === 'curated' ? 'curated' : state.sort === 'random' ? 'random' : 'latest';
        var q = new URLSearchParams({ q: terms.join(' '), sort: apiSort, limit: '30', offset: String(state.offset) });
        if (['favorites','views','downloads'].includes(state.sort) && ['day','week','month'].includes(state.timeWindow)) q.set('time_window', state.timeWindow);
        if (state.sort === 'curated') q.set('curated_sort', 'recent');
        if (!state.nsfw) q.set('sfw_only','true');
        q.set('include_lorebook_tokens', 'true');
        var d = await api('/posts/?' + q.toString(), { signal: controller ? controller.signal : undefined });
        if (run !== searchRun) return;
        rows = Array.isArray(d) ? d : (d.posts || d.items || []);
        state.posts = state.posts.concat(rows);
        state.offset += rows.length;
        state.hasMore = rows.length === 30;
      }
      rememberTags(rows);
      render();
      discoverUploaderNames();
      var visibleCount = state.searchMode === 'lorebooks' ? state.posts.length : state.posts.filter(function(p){return passesBlacklist(p) && passesTagQuery(p) && passesDateRange(p) && passesImportedFilter(p);}).length;
      status(visibleCount + (state.searchMode === 'lorebooks' ? ' lorebooks' : ' characters') + (state.searchMode === 'uploader' ? ' · Uploaded by ' + state.uploaderName : '') + (state.hasMore ? (state.timeWindow === 'specific' && visibleCount === 0 ? ' · searching older uploads…' : ' · scroll for more') : ' · end of results'));
      var resultSentinel = document.getElementById('bbl-sentinel');
      if (resultSentinel) resultSentinel.textContent = state.hasMore ? (state.timeWindow === 'specific' && visibleCount === 0 ? 'Searching older uploads…' : 'Scroll to load more…') : 'End of results';
    } catch (e) {
      if (run !== searchRun || (e && e.name === 'AbortError')) return;
      requestFailed = true; if (e && e.rateLimited) tagNetBackoff(e); status('Botbooru: ' + e.message, true);
    }
    finally {
      if (run !== searchRun) return;
      state.loading = false;
      if (searchController === controller) searchController = null;
      var sentinel = document.getElementById('bbl-sentinel');
      if (scrollObserver && sentinel && state.hasMore && !requestFailed) {
        var dateMode = state.timeWindow === 'specific';
        var hasDateMatches = dateMode && state.posts.some(function(p){return passesBlacklist(p) && passesTagQuery(p) && passesDateRange(p) && passesImportedFilter(p);});
        if (dateMode && !hasDateMatches) {
          dateScanPages++;
          status('No matching cards in the loaded pages. Tap below to search older uploads.', true);
          sentinel.textContent = 'Tap to search older uploads…';
          scrollObserver.unobserve(sentinel);
        } else {
          if (hasDateMatches) dateScanPages = 0;
          scrollObserver.unobserve(sentinel);
          requestAnimationFrame(function(){ if (sentinel.isConnected) scrollObserver.observe(sentinel); });
        }
      }
    }
  }
  function estimateTokens(value) {
    var text = String(value || '').trim();
    // Same estimate as Botbooru: about 4 characters per token.
    return Math.ceil(text.length / 4);
  }
  function findOfficialTokenCount(objects) {
    // Botbooru's documented post metadata field is token_count.
    // Avoid generic/nested "tokens" keys: they can refer to unrelated values.
    for (var i = 0; i < (objects || []).length; i++) {
      var obj = objects[i];
      if (!obj || typeof obj !== 'object') continue;
      var count = obj.token_count;
      if (typeof count === 'number' && Number.isFinite(count) && count >= 0) return count;
      if (typeof count === 'string' && /^\d+$/.test(count.trim())) return Number(count);
    }
    return null;
  }
  function renderDetailText(value) {
    var source = String(value || '');
    // Decode entities once so encoded image markup and URLs can be recognized.
    var decoder = document.createElement('textarea');
    decoder.innerHTML = source;
    source = decoder.value;
    source = source.replace(/[ \t]+([.,!?;:])/g, '$1').replace(/\n[ \t]*([.,!?;:])/g, '$1');

    var images = [];
    function imagePlaceholder(url, alt) {
      url = String(url || '').trim().replace(/^['"]|['"]$/g, '');
      if (!url) return null;
      // Botbooru cards may store absolute, protocol-relative, or site-relative image URLs.
      try {
        if (url.indexOf('//') === 0) url = 'https:' + url;
        else if (!/^https?:\/\//i.test(url)) url = new URL(url, BASE + '/').href;
        var parsed = new URL(url);
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
        url = parsed.href;
      } catch (_) { return null; }
      var index = images.length;
      images.push('<img class="bb-detail-image" src="' + esc(url) + '" alt="' + esc(alt || 'Embedded image') + '" loading="lazy">');
      return '__BB_EMBEDDED_IMAGE_' + index + '__';
    }

    // HTML <img> tags occur in some first-message fields; extract only safe image URLs.
    source = source.replace(/<img\b([^>]*)>/gi, function(match, attrs) {
      var srcMatch = attrs.match(/\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>]+))/i);
      if (!srcMatch) return '';
      var altMatch = attrs.match(/\balt\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>]+))/i);
      return imagePlaceholder(srcMatch[1] || srcMatch[2] || srcMatch[3], altMatch ? (altMatch[1] || altMatch[2] || altMatch[3]) : 'img') || '';
    });

    // Markdown image syntax, including Botbooru's legacy optional '?' form.
    source = source.replace(/!\[([^\]]*)\]\s*\??\(\s*<?([^)>\s]+)>?(?:\s+["'][^"']*["'])?\s*\)/gi, function(match, alt, url) {
      return imagePlaceholder(url.replace(/[.,;]+$/, ''), alt) || match;
    });

    // BBCode-style image tags used by some imported character cards.
    source = source.replace(/\[img\]\s*([\s\S]*?)\s*\[\/img\]/gi, function(match, url) {
      return imagePlaceholder(url, 'img') || match;
    });
    source = source.replace(/\[img\s*=\s*([^\]]+)\]/gi, function(match, url) {
      return imagePlaceholder(url, 'img') || match;
    });

    var safe = esc(source);
    images.forEach(function(html, index) {
      safe = safe.replace('__BB_EMBEDDED_IMAGE_' + index + '__', html);
    });
    return safe;
  }
  function detailValue(data, keys) {
    for (var i = 0; i < keys.length; i++) {
      var value = data && data[keys[i]];
      if (typeof value === 'string' && value.trim()) return value;
    }
    return '';
  }
  async function showPreview(p) {
    var root = document.getElementById('bbl-overlay');
    if (!root || !p) return;
    var modal = document.getElementById('bbl-preview');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'bbl-preview';
      modal.className = 'bb-preview-modal';
      root.appendChild(modal);
    }
    modal.classList.add('bb-open');
    modal.innerHTML = '<section class="bb-preview-dialog" role="dialog" aria-modal="true" aria-label="Character details"><header class="bb-preview-head"><h2>' + esc(p.character_name || p.name || ('Character ' + p.id)) + '</h2><button class="bb-btn" data-preview-close>Close</button></header><p class="bb-preview-muted">Loading complete character details…</p></section>';
    modal.querySelector('[data-preview-close]').onclick = function(){ modal.classList.remove('bb-open'); };
    modal.onclick = function(e){ if (e.target === modal) modal.classList.remove('bb-open'); };

    var full = p;
    try {
      var response = await api('/post/' + encodeURIComponent(p.id));
      if (response && typeof response === 'object') full = response.post || response.data || response.character || response;
    } catch (_) {
      // Keep gallery metadata if the full detail endpoint is unavailable.
    }
    if (!modal.classList.contains('bb-open')) return;
    var card = full.data || full.character || full.card || full;
    var name = full.character_name || full.name || p.character_name || p.name || ('Character ' + p.id);
    // Prefer the card uploader; creator metadata is often missing on Botbooru.
    var uploaderData = full.uploader || card.uploader || p.uploader || full.uploaded_by || card.uploaded_by || p.uploaded_by || full.user || card.user || p.user || null;
    var uploaderId = full.uploader_id || card.uploader_id || p.uploader_id || (uploaderData && typeof uploaderData === 'object' ? uploaderData.id : null);
    var uploader = '';
    if (typeof uploaderData === 'string') uploader = uploaderData;
    else if (uploaderData && typeof uploaderData === 'object') uploader = uploaderData.username || uploaderData.name || uploaderData.display_name || uploaderData.handle || '';
    uploader = uploader || detailValue(full, ['uploader_name', 'uploader_username', 'uploaded_by_name', 'uploaded_by_username', 'username']) || detailValue(card, ['uploader_name', 'uploader_username', 'uploaded_by_name', 'uploaded_by_username']) || detailValue(p, ['uploader_name', 'uploader_username', 'uploaded_by_name', 'uploaded_by_username']);
    if (!uploader && uploaderId) { var uploaderProfile = await getUploader(uploaderId); uploader = uploaderProfile && uploaderProfile.username || ('User #' + uploaderId); }
    var fields = [
      { label: 'Creator’s notes', value: detailValue(card, ['creator_notes', 'creatorNotes', 'creator_note', 'creator_comment']) || detailValue(full, ['creator_notes', 'creatorNotes', 'creator_note', 'creator_comment']) || detailValue(p, ['creator_notes', 'creatorNotes', 'creator_note', 'creator_comment']) },
      { label: 'Description', value: detailValue(card, ['description', 'description_text']) || detailValue(p, ['description', 'description_excerpt', 'tagline']) },
      { label: 'Scenario', value: detailValue(card, ['scenario']) || detailValue(p, ['scenario', 'scenario_excerpt']) },
      { label: 'Personality', value: detailValue(card, ['personality']) || detailValue(p, ['personality', 'personality_excerpt']) },
      { label: 'First message', value: detailValue(card, ['first_mes', 'first_message', 'firstMessage']) || detailValue(p, ['first_mes', 'first_message']) }
    ];
    var tags = sortedTags(normalizedTags({ tags: full.tags || p.tags || [] }));
    var isNsfl = hasTag({tags:tags}, 'nsfl');
    var isNsfw = !isNsfl && hasTag({tags:tags}, 'nsfw');
    var rating = isNsfl ? '<span class="bb-rating-badge bb-nsfl-badge">NSFL</span>' : isNsfw ? '<span class="bb-rating-badge">NSFW</span>' : '';
    // Prefer the search result: it was requested with lorebook tokens included.
    // Botbooru's post-level token_count is an aggregate, not a per-field count.
    // Do not display it as if it were the Description or field token count.
    var fieldsHtml = fields.map(function(field) {
      var count = estimateTokens(field.value);
      return '<details class="bb-detail-field"' + (field.label === 'Description' || field.label === 'Creator’s notes' ? ' open' : '') + '><summary><strong>' + esc(field.label) + '</strong><span class="bb-token-count">' + count.toLocaleString() + ' tokens</span></summary>' +
        (field.value ? '<div class="bb-detail-text">' + renderDetailText(field.value) + '</div>' : '<p class="bb-preview-muted">Not provided in the available card data.</p>') + '</details>';
    }).join('');
    modal.innerHTML = '<section class="bb-preview-dialog" role="dialog" aria-modal="true" aria-label="Character details">' +
      '<header class="bb-preview-head"><div class="bb-preview-title"><h2>' + esc(name) + '</h2>' + (uploader ? '<div class="bb-creator-byline">Uploaded by ' + (uploaderId ? '<button type="button" class="bb-uploader-link" data-uploader-id="' + esc(uploaderId) + '">' + esc(uploader) + '</button>' : '<strong>' + esc(uploader) + '</strong>') + '</div>' : '<div class="bb-creator-byline bb-preview-muted">Uploader not listed</div>') + '</div><button class="bb-btn" data-preview-close>Close</button></header>' +
      '<div class="bb-preview-body"><div class="bb-preview-content"><div class="bb-preview-art">' + rating + '<img src="' + esc(preview(p)) + '" alt="' + esc(name) + '"></div>' +
      '<div class="bb-preview-info"><div class="bb-preview-tags">' + (tags.filter(function(t){ return t !== 'nsfw' && t !== 'nsfl'; }).length ? tags.filter(function(t){ return t !== 'nsfw' && t !== 'nsfl'; }).map(tagMarkup).join('') : '<span>No tags</span>') + '</div>' +
      '<p class="bb-preview-muted">Botbooru ID: ' + esc(p.id) + '</p></div></div>' +
      '<div class="bb-detail-fields">' + fieldsHtml + '</div></div>' +
      '<footer class="bb-preview-foot"><div class="bb-preview-actions"><button class="bb-btn bb-save-btn" data-preview-save="' + esc(p.id) + '">Save to collection</button><button class="bb-btn bb-primary" data-preview-import="' + esc(p.id) + '">Import character</button></div></footer></section>';
    modal.querySelector('[data-preview-close]').onclick = function(){ modal.classList.remove('bb-open'); };
    modal.onclick = function(e){ if (e.target === modal) modal.classList.remove('bb-open'); };
    modal.querySelector('[data-preview-import]').onclick = function(e){ importPost(p, e.currentTarget); };
    modal.querySelector('[data-preview-save]').textContent=isSaved(p.id)?'Remove from collection':'Save to collection';
    modal.querySelector('[data-preview-save]').onclick=function(){toggleSaved(p);};
    // Tap the profile artwork to open a full-screen image preview.
    var profileArt = modal.querySelector('.bb-preview-art img');
    if (profileArt) {
      profileArt.setAttribute('role', 'button');
      profileArt.setAttribute('tabindex', '0');
      profileArt.setAttribute('aria-label', 'Open image preview');
      profileArt.style.cursor = 'zoom-in';
      var openImageZoom = function(image) {
        var zoom = root.querySelector('.bb-image-zoom');
        if (!zoom) {
          zoom = document.createElement('div');
          zoom.className = 'bb-image-zoom';
          zoom.innerHTML = '<button type="button" class="bb-image-zoom-close" aria-label="Close image preview">×</button><img alt="">';
          root.appendChild(zoom);
          zoom.addEventListener('click', function(ev) {
            if (ev.target === zoom || ev.target.classList.contains('bb-image-zoom-close')) zoom.classList.remove('bb-image-zoom-open');
          });
          // Native touch gestures: pinch to zoom, drag to pan, double-tap to toggle zoom.
          var zoomImg = zoom.querySelector('img');
          var pointers = {};
          var scale = 1, panX = 0, panY = 0, startDistance = 0, startScale = 1;
          var startPanX = 0, startPanY = 0, startMidX = 0, startMidY = 0;
          var lastTap = 0;
          function distance(a, b) { var x=a.x-b.x, y=a.y-b.y; return Math.sqrt(x*x+y*y); }
          function midpoint(a, b) { return {x:(a.x+b.x)/2,y:(a.y+b.y)/2}; }
          function paintZoom() { zoomImg.style.transform = 'translate(' + panX + 'px,' + panY + 'px) scale(' + scale + ')'; }
          function resetZoom() { scale=1; panX=0; panY=0; paintZoom(); }
          zoom._resetZoom = resetZoom;
          zoom.addEventListener('pointerdown', function(ev) {
            if (ev.target.classList.contains('bb-image-zoom-close')) return;
            zoom.setPointerCapture(ev.pointerId);
            pointers[ev.pointerId] = {x:ev.clientX,y:ev.clientY};
            var pts=Object.keys(pointers).map(function(k){return pointers[k];});
            if (pts.length===2) {
              startDistance=distance(pts[0],pts[1]); startScale=scale;
              var mid=midpoint(pts[0],pts[1]); startMidX=mid.x; startMidY=mid.y;
              startPanX=panX; startPanY=panY;
            } else if (pts.length===1) { startPanX=panX; startPanY=panY; startMidX=ev.clientX; startMidY=ev.clientY; }
          });
          zoom.addEventListener('pointermove', function(ev) {
            if (!pointers[ev.pointerId]) return;
            pointers[ev.pointerId]={x:ev.clientX,y:ev.clientY};
            var pts=Object.keys(pointers).map(function(k){return pointers[k];});
            if (pts.length===2 && startDistance>0) {
              var mid=midpoint(pts[0],pts[1]);
              scale=Math.max(1,Math.min(5,startScale*distance(pts[0],pts[1])/startDistance));
              panX=startPanX+(mid.x-startMidX); panY=startPanY+(mid.y-startMidY);
              paintZoom();
            } else if (pts.length===1 && scale>1) {
              panX=startPanX+(ev.clientX-startMidX); panY=startPanY+(ev.clientY-startMidY); paintZoom();
            }
          });
          function releasePointer(ev) {
            delete pointers[ev.pointerId];
            if (Object.keys(pointers).length<2) startDistance=0;
            if (scale<=1.01) resetZoom();
          }
          zoom.addEventListener('pointerup', releasePointer);
          zoom.addEventListener('pointercancel', releasePointer);
          zoom.addEventListener('wheel', function(ev) {
            ev.preventDefault(); scale=Math.max(1,Math.min(5,scale*(ev.deltaY<0?1.15:0.87)));
            if (scale===1) {panX=0;panY=0;} paintZoom();
          }, {passive:false});
          zoomImg.addEventListener('click', function(ev) {
            var now=Date.now();
            if (now-lastTap<320) { scale=scale>1?1:2.5; if(scale===1){panX=0;panY=0;} paintZoom(); }
            lastTap=now;
          });
          zoom.addEventListener('pointerdown', function(ev) {
            if (ev.target===zoomImg && ev.pointerType==='touch') ev.preventDefault();
          });
        }
        var activeZoomImg = zoom.querySelector('img');
        activeZoomImg.src = image.currentSrc || image.src;
        activeZoomImg.alt = image.alt || 'Character image';
        if (zoom._resetZoom) zoom._resetZoom();
        activeZoomImg.style.transform = 'translate(0px,0px) scale(1)';
        zoom.classList.add('bb-image-zoom-open');
      };
      profileArt.addEventListener('click', function(){ openImageZoom(profileArt); });
      profileArt.addEventListener('keydown', function(ev) {
        if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); openImageZoom(profileArt); }
      });
      // Embedded images in Creator's Notes, Description, Scenario, etc. use the same lightbox.
      modal.querySelectorAll('.bb-detail-image').forEach(function(image) {
        image.style.cursor = 'zoom-in';
        image.setAttribute('role', 'button');
        image.setAttribute('tabindex', '0');
        image.setAttribute('aria-label', 'Open image preview');
        image.addEventListener('click', function(){ openImageZoom(image); });
        image.addEventListener('keydown', function(ev) {
          if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); openImageZoom(image); }
        });
      });
    }
    var uploaderLink = modal.querySelector('[data-uploader-id]');
    if (uploaderLink) uploaderLink.onclick = function(){ state.searchMode='uploader'; syncSeg(); document.getElementById('bbl-time-window').disabled=true; state.uploader=uploaderLink.getAttribute('data-uploader-id'); state.query=state.uploader; state.posts=[]; state.offset=0; state.hasMore=true; document.getElementById('bbl-search-mode').value='uploader'; document.getElementById('bbl-query').value=state.query; document.getElementById('bbl-query').placeholder='Username, profile URL or uploader ID'; modal.classList.remove('bb-open'); persist(); search(true); };
  }
  function open() { document.getElementById('bbl-overlay').classList.remove('bb-hidden'); if (!state.posts.length) search(true); }
  function loginDialog() { document.getElementById('bbl-login').classList.remove('bb-hidden'); }
  async function login() {
    var u = document.getElementById('bbl-user').value.trim(), p = document.getElementById('bbl-pass').value, s = document.getElementById('bbl-login-status');
    if (!u || !p) { s.textContent = 'Enter username and password.'; return; } s.textContent = 'Signing in…';
    try { var d = await api('/auth/token', { method:'POST', headers:{'Content-Type':'application/x-www-form-urlencoded'}, body:new URLSearchParams({username:u,password:p}).toString() }); state.token = d.access_token || d.token || ''; if (!state.token) throw new Error('No access token returned'); state.user = await api('/auth/me'); state.nsfl = state.user.show_nsfl === true; persist(); var nsflToggle = document.getElementById('bbl-nsfl'); if (nsflToggle) nsflToggle.checked = state.nsfl; s.textContent = 'Signed in as ' + (state.user.username || u); document.getElementById('bbl-pass').value = ''; search(true); }
    catch(e) { state.token = ''; persist(); s.textContent = 'Login failed: ' + e.message; }
  }
  async function setNsfl(enabled) {
    var toggle = document.getElementById('bbl-nsfl');
    if (!state.token) {
      state.nsfl = false;
      if (toggle) toggle.checked = false;
      status('Login to Botbooru to change the NSFL account setting.', true);
      return;
    }
    if (toggle) toggle.disabled = true;
    status('Updating Botbooru NSFL setting…');
    try {
      var me = await api('/auth/me', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ show_nsfl: !!enabled })
      });
      if (me.show_nsfl !== !!enabled) throw new Error('Botbooru did not confirm the NSFL setting');
      state.nsfl = !!enabled;
      state.user = me;
      persist();
      status('NSFL ' + (enabled ? 'enabled' : 'disabled') + ' on your Botbooru account.');
      search(true);
    } catch (e) {
      state.nsfl = !enabled;
      if (toggle) toggle.checked = state.nsfl;
      status('Could not update NSFL: ' + e.message, true);
    } finally {
      if (toggle) toggle.disabled = false;
    }
  }
  async function importPost(p, button) {
    var id = String(p.id);
    if (state.confirmImport && !window.confirm('Import "' + (displayName(p) || id) + '" into TauriTavern?')) return;
    if (importingIds.has(id)) return;
    importingIds.add(id);
    if (button) { button.disabled = true; button.textContent = 'Importing…'; }
    try {
      var host = window.__TAURITAVERN__;
      if (!host || !host.api || !host.api.characterCards || !host.api.characterCards.stageFromUrl) throw new Error('TauriTavern import API unavailable');
      var staged = await host.api.characterCards.stageFromUrl(BASE + '/download/png/' + encodeURIComponent(p.id));
      await processDroppedFiles([staged]);
      importedNamesCache = null;
      render();
      status('Imported ' + (p.character_name || p.id));
    } catch(e) {
      status('Import failed: ' + e.message, true);
    } finally {
      importingIds.delete(id);
      if (button) { button.disabled = false; button.textContent = button.hasAttribute('data-preview-import') ? 'Import character' : 'Import'; }
    }
  }
  var batchImporting = false;
  function showBatchConfirmation() {
    var entries=state.savedBots.filter(function(x){return x.collections.indexOf(state.activeCollection)>=0;});
    var panel=document.getElementById('bbl-batch-confirm'), label=document.getElementById('bbl-batch-confirm-text'), start=document.getElementById('bbl-import-all');
    if(!panel || !label || !start || batchImporting) return;
    if(!entries.length){status('This collection is empty.',true);return;}
    label.textContent='Import all '+entries.length+' saved character'+(entries.length===1?'':'s')+' from "'+(activeCollection().name||'this collection')+'" into TauriTavern?';
    panel.classList.remove('bb-hidden');start.classList.add('bb-hidden');
  }
  function cancelBatchConfirmation() {
    var panel=document.getElementById('bbl-batch-confirm'), start=document.getElementById('bbl-import-all');
    if(panel) panel.classList.add('bb-hidden');
    if(start) start.classList.remove('bb-hidden');
  }
  async function importSavedCollection() {
    if(batchImporting) return;
    var entries=state.savedBots.filter(function(x){return x.collections.indexOf(state.activeCollection)>=0;}).slice();
    var pending=entries.filter(function(x){return !importingIds.has(String(x.id));});
    if(!pending.length){status('No characters available to import.',true);cancelBatchConfirmation();return;}
    var host=window.__TAURITAVERN__;
    if(!host || !host.api || !host.api.characterCards || !host.api.characterCards.stageFromUrl){
      status('TauriTavern import API unavailable.',true);return;
    }
    batchImporting=true;
    var start=document.getElementById('bbl-import-all'), yes=document.getElementById('bbl-batch-confirm-yes'), no=document.getElementById('bbl-batch-confirm-no');
    if(start) start.disabled=true;
    if(yes) yes.disabled=true;
    if(no) no.disabled=true;
    var completed=0, failed=[];
    try {
      for(var i=0;i<pending.length;i++){
        var entry=pending[i], id=String(entry.id), p=entry.post;
        if(importingIds.has(id)) continue;
        importingIds.add(id);
        status('Importing '+(i+1)+'/'+pending.length+': '+(displayName(p)||id));
        try {
          var staged=await host.api.characterCards.stageFromUrl(BASE+'/download/png/'+encodeURIComponent(id));
          await processDroppedFiles([staged]);
          importedNamesCache = null;
          completed++;
        } catch(e) {
          failed.push((displayName(p)||id)+': '+(e&&e.message?e.message:'Unknown error'));
        } finally { importingIds.delete(id); }
      }
      status('Batch import finished: '+completed+' imported'+(failed.length?', '+failed.length+' failed.':'.'),failed.length>0);
      if(failed.length) console.warn('[Botbooru Library] Batch import errors:',failed);
    } finally {
      batchImporting=false;
      if(start) start.disabled=false;
      if(yes) yes.disabled=false;
      if(no) no.disabled=false;
      cancelBatchConfirmation();
    }
  }
  function boot() {
    if (document.getElementById('bbl-launch')) return;
    var previousLauncher = document.getElementById('bbl-launch'); if (previousLauncher) previousLauncher.remove();
    var b = document.createElement('button'); b.id = 'bbl-launch'; b.type = 'button'; b.className = 'menu_button menu_button_icon inline-flex bb-top-launch';
    var charDrawer = document.getElementById('rightNavHolder');
    var charToggle = charDrawer && (charDrawer.matches('.drawer-toggle') ? charDrawer : charDrawer.querySelector('.drawer-toggle'));
    if (!charToggle && charDrawer) charToggle = charDrawer;
    if (charToggle) {
      b.className = Array.from(charToggle.classList).filter(function(x){ return x !== 'drawer-toggle' && x !== 'drawer-opener'; }).join(' ') + ' bb-top-launch';
      b.classList.add('menu_button', 'menu_button_icon', 'inline-flex');
      charToggle.insertAdjacentElement('afterend', b);
    } else {
      var topBar = document.getElementById('top-bar') || document.querySelector('.top-bar');
      (topBar || document.body).appendChild(b);
    }
    b.title = 'Botbooru Library'; b.setAttribute('aria-label', 'Botbooru Library');
    var launchLogo = document.createElement('img'); launchLogo.src = BASE + '/favicon.ico'; launchLogo.alt = 'Botbooru'; launchLogo.draggable = false; b.appendChild(launchLogo);
    b.addEventListener('click', open);
    var root = document.createElement('div'); root.id = 'bbl-overlay'; root.className = 'bb-overlay bb-hidden';
    root.innerHTML = '<section class="bb-panel"><div class="bb-top"><header class="bb-head"><h2>Botbooru</h2><div class="bb-head-actions"><button type="button" class="bb-icon" id="bbl-history-open" aria-label="Search history" title="Search history"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg></button><button type="button" class="bb-icon" id="bbl-saved-open" aria-label="Saved collections" title="Saved collections"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4h12v17l-6-4-6 4z"/></svg></button><button type="button" class="bb-icon" id="bbl-tag-index-open" aria-label="Tag index" title="Tag index"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 13 13 20 3 10V3h7z"/><circle cx="7.5" cy="7.5" r="1"/></svg></button><button type="button" class="bb-icon" id="bbl-settings-open" aria-label="Settings" title="Settings"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/></svg></button><button type="button" class="bb-icon" id="bbl-account" aria-label="Account" title="Account"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c1-5 15-5 16 0"/></svg></button><button type="button" class="bb-icon" id="bbl-close" aria-label="Close" title="Close"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div></header><div class="bb-tools"><div class="bb-searchbar"><input id="bbl-query" type="search" enterkeyhint="search" placeholder="Search characters and tags"><button type="button" class="bb-icon bb-primary" id="bbl-search" aria-label="Search" title="Search"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6"/><path d="M16 16l4 4"/></svg></button></div><div class="bb-seg" id="bbl-seg" role="group" aria-label="Search by"><button type="button" data-mode="normal">Name</button><button type="button" data-mode="tags">Tags</button><button type="button" data-mode="uploader">Uploader</button><button type="button" data-mode="lorebooks">Lorebooks</button></div><select id="bbl-search-mode" class="bb-hidden"><option value="normal">Name / text</option><option value="uploader">Uploader</option><option value="tags">Tags</option><option value="lorebooks">Lorebooks</option></select><div class="bb-filters"><select id="bbl-sort"><option value="latest">Latest</option><option value="favorites">Most favorited</option><option value="views">Most viewed</option><option value="downloads">Most downloaded</option><option value="curated">Curated</option><option value="random">Randomized</option></select><select id="bbl-time-window" aria-label="Popularity time range"><option value="day">Last 24 hours</option><option value="week">Last week</option><option value="month">Last month</option><option value="all">All time</option><option value="specific">Specific date</option></select></div><div class="bb-date-range bb-hidden" id="bbl-date-range"><label>From<input type="text" id="bbl-date-from" aria-label="From date, DD/MM/YYYY" placeholder="GG/MM/AAAA" inputmode="numeric" maxlength="10" autocomplete="off"></label><span>to</span><label>To<input type="text" id="bbl-date-to" aria-label="To date, DD/MM/YYYY" placeholder="GG/MM/AAAA" inputmode="numeric" maxlength="10" autocomplete="off"></label></div></div></div><div id="bbl-uploader-suggestions" class="bb-uploader-suggestions bb-hidden"></div><div class="bb-status" id="bbl-status"></div><div class="bb-grid" id="bbl-grid"></div><div class="bb-scroll-sentinel" id="bbl-sentinel">Scroll to load more…</div></section><div class="bb-modal bb-hidden" id="bbl-settings"><div class="bb-dialog bb-settings-dialog"><header class="bb-sheet-head"><h3>Settings</h3><button type="button" class="bb-icon" id="bbl-settings-close" aria-label="Close" title="Close"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></header><h4>Content filters</h4><label><input type="checkbox" id="bbl-nsfw"> Show NSFW cards</label><label><input type="checkbox" id="bbl-nsfl"> Show NSFL cards (Botbooru account setting)</label><h4>Cards</h4><label>Displayed name<select id="bbl-name-mode"><option value="listing">Listing name (Botbooru)</option><option value="card">Character card name</option></select></label><label>Grid size<select id="bbl-grid-size"><option value="compact">Compact</option><option value="normal">Normal</option><option value="large">Large</option></select></label><label><input type="checkbox" id="bbl-show-tags"> Show tags under cards</label><h4>Search and import</h4><label><input type="checkbox" id="bbl-hide-imported"> Hide characters already imported into TauriTavern</label><p class="bb-preview-muted">Matches exact character names against your current TauriTavern character list. No background scan.</p><label>Default sorting<select id="bbl-default-sort"><option value="latest">Latest</option><option value="favorites">Most favorited</option><option value="views">Most viewed</option><option value="downloads">Most downloaded</option><option value="curated">Curated</option><option value="random">Randomized</option></select></label><label><input type="checkbox" id="bbl-confirm-import"> Ask before importing a card</label><h4>Blacklist</h4><p class="bb-preview-muted">One tag per line. Cards containing any listed tag are hidden.</p><textarea id="bbl-blacklist" rows="5" placeholder="tag_one&#10;tag_two"></textarea><p class="bb-preview-muted">Blacklist saved automatically on this device.</p><p class="bb-preview-muted">Settings are saved automatically on this device.</p></div></div><div class="bb-modal bb-hidden" id="bbl-saved"><div class="bb-dialog bb-saved-dialog"><header class="bb-sheet-head"><h3>My collections</h3><button type="button" class="bb-icon" id="bbl-saved-close" aria-label="Close" title="Close"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></header><div class="bb-collection-tools"><select id="bbl-collection-select" aria-label="Choose collection"></select><button type="button" class="bb-btn" id="bbl-collection-delete" title="Delete collection">Delete</button></div><div class="bb-collection-create"><input id="bbl-collection-name" type="text" maxlength="32" placeholder="New collection name"><button type="button" class="bb-btn bb-primary" id="bbl-collection-create">Create</button></div><p class="bb-preview-muted" id="bbl-saved-summary"></p><div class="bb-batch-tools"><button type="button" class="bb-btn bb-primary" id="bbl-import-all">Import all</button><div id="bbl-batch-confirm" class="bb-batch-confirm bb-hidden"><span id="bbl-batch-confirm-text"></span><div><button type="button" class="bb-btn bb-primary" id="bbl-batch-confirm-yes">Confirm import</button><button type="button" class="bb-btn" id="bbl-batch-confirm-no">Cancel</button></div></div></div><div class="bb-grid" id="bbl-saved-grid"></div></div></div><div class="bb-modal bb-hidden" id="bbl-tag-index"><div class="bb-dialog bb-tag-index-dialog"><header class="bb-sheet-head"><h3>Tag Index</h3><button type="button" class="bb-icon" id="bbl-tag-index-close" aria-label="Close" title="Close"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></header><input id="bbl-tag-index-query" class="bb-tag-index-search" type="search" enterkeyhint="search" autocomplete="off" placeholder="Search a tag: see its category and how many bots use it"><p class="bb-preview-muted" id="bbl-tag-index-summary"></p><div id="bbl-tag-index-list" class="bb-tag-index-list"></div></div></div><div class="bb-modal bb-hidden" id="bbl-history"><div class="bb-dialog bb-history-dialog"><header class="bb-sheet-head"><h3>Search history</h3><button type="button" class="bb-icon" id="bbl-history-close" aria-label="Close" title="Close"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></header><p class="bb-preview-muted">Your 20 most recent searches are saved on this device. Tap one to run it again.</p><button type="button" class="bb-btn" id="bbl-history-clear">Clear history</button><p class="bb-empty bb-hidden" id="bbl-history-empty">No searches yet.</p><div id="bbl-history-list" class="bb-history-list"></div></div></div><div class="bb-modal bb-hidden" id="bbl-login"><div class="bb-dialog"><header class="bb-sheet-head"><h3>Botbooru account</h3><button type="button" class="bb-icon" id="bbl-login-close" aria-label="Close" title="Close"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></header><label>Username<input id="bbl-user" autocomplete="username"></label><label>Password<input id="bbl-pass" type="password" autocomplete="current-password"></label><button class="bb-btn bb-primary" id="bbl-signin">Sign in</button><button class="bb-btn" id="bbl-logout">Log out</button><p id="bbl-login-status"></p></div></div>';
    document.body.appendChild(root);
    document.getElementById('bbl-close').onclick = function(){root.classList.add('bb-hidden');};
    var historyModal = document.getElementById('bbl-history');
    document.getElementById('bbl-history-open').onclick = function(){ historyModal.classList.remove('bb-hidden'); renderSearchHistory(); };
    document.getElementById('bbl-history-close').onclick = function(){ historyModal.classList.add('bb-hidden'); };
    historyModal.onclick = function(e){ if(e.target === historyModal) historyModal.classList.add('bb-hidden'); };
    document.getElementById('bbl-history-list').onclick = function(e){ var item=e.target.closest('[data-history-index]'); if(item) restoreSearchHistory(Number(item.getAttribute('data-history-index'))); };
    document.getElementById('bbl-history-clear').onclick = function(){ state.searchHistory=[]; persist(); renderSearchHistory(); status('Search history cleared.'); };
    var tagIndex = document.getElementById('bbl-tag-index');
    document.getElementById('bbl-tag-index-open').onclick = function(){ tagIndex.classList.remove('bb-hidden'); renderTagIndex(); };
    document.getElementById('bbl-tag-index-close').onclick = function(){ tagIndex.classList.add('bb-hidden'); tagNetCancel(); };
    tagIndex.onclick = function(e){ if(e.target === tagIndex) { tagIndex.classList.add('bb-hidden'); tagNetCancel(); } };
    var tagQueryInput = document.getElementById('bbl-tag-index-query');
    tagQueryInput.addEventListener('input', function(){ clearTimeout(tagSearchTimer); tagSearchTimer = setTimeout(function(){ runTagSearch(tagQueryInput.value); }, 300); });
    tagQueryInput.addEventListener('keydown', function(e){ if (e.key === 'Enter') { e.preventDefault(); clearTimeout(tagSearchTimer); runTagSearch(tagQueryInput.value); } });
    document.getElementById('bbl-tag-index-list').addEventListener('click', function(e){
      var choice = e.target.closest('[data-index-tag]');
      if (!choice) return;
      state.searchMode = 'tags';
      state.query = choice.getAttribute('data-index-tag') || '';
      state.uploader = '';
      // The number in the index counts every bot with the tag. A leftover "last
      // day / week / month / specific date" filter would silently shrink the grid.
      if (state.timeWindow !== 'all') { state.timeWindow = 'all'; document.getElementById('bbl-time-window').value = 'all'; }
      syncSortControls();
      document.getElementById('bbl-search-mode').value = 'tags';
      document.getElementById('bbl-query').value = state.query;
      syncSeg();
      tagIndex.classList.add('bb-hidden');
      tagNetCancel();
      persist();
      search(true);
    });
    var savedModal=document.getElementById('bbl-saved');
    document.getElementById('bbl-saved-open').onclick=openSaved;
    document.getElementById('bbl-saved-close').onclick=function(){savedModal.classList.add('bb-hidden');};
    savedModal.onclick=function(e){if(e.target===savedModal)savedModal.classList.add('bb-hidden');};
    document.getElementById('bbl-collection-select').onchange=function(){state.activeCollection=this.value;persist();renderSaved();render();cancelBatchConfirmation();};
    document.getElementById('bbl-import-all').onclick=showBatchConfirmation;
    document.getElementById('bbl-batch-confirm-yes').onclick=importSavedCollection;
    document.getElementById('bbl-batch-confirm-no').onclick=cancelBatchConfirmation;
    document.getElementById('bbl-collection-create').onclick=function(){
      var input=document.getElementById('bbl-collection-name'), name=String(input.value||'').trim();
      if(!name){status('Enter a name for the collection.',true);return;}
      if(state.collections.some(function(c){return c.name.toLowerCase()===name.toLowerCase();})){status('A collection with that name already exists.',true);return;}
      if(state.collections.length>=50){status('You can create up to 50 collections.',true);return;}
      var id='c'+Date.now().toString(36)+Math.random().toString(36).slice(2,7);
      state.collections.push({id:id,name:name});state.activeCollection=id;input.value='';persist();renderSaved();render();
    };
    document.getElementById('bbl-collection-delete').onclick=function(){
      if(state.activeCollection==='saved')return;
      var current=activeCollection();if(!current || !window.confirm('Delete collection "'+current.name+'" and remove its saved characters from it?'))return;
      var removedId=state.activeCollection;
      state.savedBots.forEach(function(entry){entry.collections=entry.collections.filter(function(id){return id!==removedId;});});
      state.savedBots=state.savedBots.filter(function(entry){return entry.collections.length>0;});
      state.collections=state.collections.filter(function(c){return c.id!==removedId;});state.activeCollection='saved';persist();renderSaved();render();
    };
    var settings = document.getElementById('bbl-settings');
    document.getElementById('bbl-settings-open').onclick = function(){ settings.classList.remove('bb-hidden'); };
    document.getElementById('bbl-settings-close').onclick = function(){ settings.classList.add('bb-hidden'); };
    settings.onclick = function(e){ if(e.target === settings) settings.classList.add('bb-hidden'); };
    document.getElementById('bbl-account').onclick = loginDialog; document.getElementById('bbl-login-close').onclick = function(){document.getElementById('bbl-login').classList.add('bb-hidden');};
    document.getElementById('bbl-signin').onclick = login; document.getElementById('bbl-logout').onclick = function(){state.token='';state.user=null;persist();document.getElementById('bbl-login-status').textContent='Logged out';};
    document.getElementById('bbl-sort').value = state.sort;
    document.getElementById('bbl-time-window').value = state.timeWindow;
    document.getElementById('bbl-date-from').value = state.dateFrom;
    document.getElementById('bbl-date-to').value = state.dateTo;
    function syncSortControls(){
      var uploaderMode = state.searchMode === 'uploader' || state.searchMode === 'lorebooks';
      var sortEl = document.getElementById('bbl-sort');
      Array.from(sortEl.options).forEach(function(opt){ opt.disabled = uploaderMode && !['latest','favorites','views','downloads'].includes(opt.value); });
      if (uploaderMode && !['latest','favorites','views','downloads'].includes(state.sort)) { state.sort='latest'; sortEl.value='latest'; }
      var timeEl = document.getElementById('bbl-time-window');
      Array.from(timeEl.options).forEach(function(opt){ opt.disabled = uploaderMode || (['day','week','month'].includes(opt.value) && !['favorites','views','downloads'].includes(state.sort)); });
      timeEl.disabled = uploaderMode;
      document.getElementById('bbl-date-range').classList.toggle('bb-hidden', state.timeWindow !== 'specific');
    }
    if (state.searchMode === 'lorebooks') { state.timeWindow='all'; state.dateFrom=''; state.dateTo=''; document.getElementById('bbl-time-window').value='all'; }
    syncSortControls();
    document.getElementById('bbl-search-mode').value = state.searchMode;
    document.getElementById('bbl-query').placeholder = state.searchMode === 'uploader' ? 'Username, profile URL or uploader ID' : state.searchMode === 'tags' ? 'Enter tags separated by spaces' : state.searchMode === 'lorebooks' ? 'Search name, entries, writer:name, -exclude...' : 'Search characters and text';
    document.getElementById('bbl-search-mode').onchange = function(){
      // A mode switch invalidates the previous request even when the new mode
      // has no query yet and therefore cannot start a replacement search.
      cancelSearch();
      var queryInput = document.getElementById('bbl-query');
      var currentQuery = queryInput.value.trim();
      state.searchMode=this.value;
      if (state.searchMode === 'lorebooks') { state.timeWindow='all'; document.getElementById('bbl-time-window').value='all'; state.dateFrom=''; state.dateTo=''; }
      state.query=currentQuery;
      state.uploader=state.searchMode==='uploader'?currentQuery:'';
      state.uploaderName='';
      syncSeg();
      syncSortControls();
      persist();
      queryInput.placeholder=state.searchMode==='uploader'?'Username, profile URL or uploader ID':state.searchMode==='tags'?'e.g. writer:name scenarios:... settings:... activities:... meta:... nsfl:... languages:...':state.searchMode==='lorebooks'?'Search name, entries, writer:name, -exclude...':'Search characters and text';
      renderUploaderSuggestions();
      // Search immediately when the new mode has enough information.
      // Keep the current gallery visible when Tags or Uploader is still empty.
      if (state.searchMode==='tags' && !currentQuery) {
        status('Enter at least one tag to search.');
        render();
        return;
      }
      if (state.searchMode==='uploader' && !currentQuery) {
        status('Enter an uploader username or profile ID.');
        render();
        return;
      }
      search(true);
    };
    syncSeg();
    document.getElementById('bbl-seg').onclick = function(e){ var b = e.target.closest('[data-mode]'); var sel = document.getElementById('bbl-search-mode'); if (!b || b.getAttribute('data-mode') === state.searchMode) return; sel.value = b.getAttribute('data-mode'); sel.onchange(); };
    document.getElementById('bbl-query').onkeydown = function(e){ if (e.key === 'Enter') { this.blur(); document.getElementById('bbl-search').click(); } };
    document.getElementById('bbl-blacklist').value = state.blacklist.join('\n');
    document.getElementById('bbl-blacklist').onchange = function(){state.blacklist=this.value.split(/[\n,]+/).map(function(x){return x.trim().toLowerCase().replace(/^#/, '');}).filter(Boolean).filter(function(x,i,a){return a.indexOf(x)===i;});this.value=state.blacklist.join('\n');persist();render();};
    document.getElementById('bbl-query').addEventListener('input', function(){ if(state.searchMode==='uploader') renderUploaderSuggestions(); });
    document.getElementById('bbl-uploader-suggestions').addEventListener('click', function(e) {
      var choice = e.target.closest('[data-uploader-choice]');
      if (!choice) return;
      var user = uploaderCache.get(choice.getAttribute('data-uploader-choice'));
      if (!user || typeof user.then === 'function') return;
      document.getElementById('bbl-query').value = user.username;
      state.query = user.username;
      state.uploader = user.username;
      persist();
      search(true);
    });
    document.getElementById('bbl-search').onclick = function(){state.query=document.getElementById('bbl-query').value.trim();state.uploader=state.searchMode==='uploader'?state.query:'';state.sort=document.getElementById('bbl-sort').value;persist();search(true);};
    document.getElementById('bbl-sort').onchange = function(){state.query=document.getElementById('bbl-query').value.trim();state.uploader=state.searchMode==='uploader'?state.query:'';state.sort=this.value;syncSortControls();persist();search(true);};
    document.getElementById('bbl-time-window').onchange = function(){
      state.query=document.getElementById('bbl-query').value.trim();
      state.uploader=state.searchMode==='uploader'?state.query:'';
      state.timeWindow=this.value;
      syncSortControls();
      persist();
      if (state.timeWindow === 'specific' && !validSpecificDateRange()) {
        status(state.dateFrom && state.dateTo ? 'The start month must be before or equal to the end month.' : 'Choose both a start and end month for Specific date.');
        render();
        return;
      }
      search(true);
    };
    function updateSpecificDate(which, value) {
      state[which] = value || '';
      persist();
      if (state.timeWindow !== 'specific') return;
      if (!validSpecificDateRange()) {
        status(state.dateFrom && state.dateTo ? 'The start month must be before or equal to the end month.' : 'Choose both a start and end month for Specific date.');
        render();
        return;
      }
      state.query=document.getElementById('bbl-query').value.trim();
      state.uploader=state.searchMode==='uploader'?state.query:'';
      search(true);
    }
    document.getElementById('bbl-date-from').onchange = function(){ updateSpecificDate('dateFrom', this.value); };
    document.getElementById('bbl-date-to').onchange = function(){ updateSpecificDate('dateTo', this.value); };
    document.getElementById('bbl-nsfw').checked = state.nsfw;
    document.getElementById('bbl-nsfw').onchange = function(){state.nsfw=this.checked;persist();search(true);};
    document.getElementById('bbl-nsfl').checked = state.nsfl;
    document.getElementById('bbl-nsfl').onchange = function(){setNsfl(this.checked);};
    document.getElementById('bbl-name-mode').value = state.nameMode;
    document.getElementById('bbl-name-mode').onchange = function(){state.nameMode=this.value;persist();render();};
    document.getElementById('bbl-grid-size').value = state.gridSize;
    document.getElementById('bbl-grid-size').onchange = function(){state.gridSize=this.value;persist();render();};
    document.getElementById('bbl-show-tags').checked = state.showTags;
    document.getElementById('bbl-show-tags').onchange = function(){state.showTags=this.checked;persist();render();};
    document.getElementById('bbl-default-sort').value = state.sort;
    document.getElementById('bbl-default-sort').onchange = function(){state.sort=this.value;document.getElementById('bbl-sort').value=state.sort;syncSortControls();persist();state.query=document.getElementById('bbl-query').value.trim();state.uploader=state.searchMode==='uploader'?state.query:'';search(true);};
    document.getElementById('bbl-hide-imported').checked = state.hideImported;
    document.getElementById('bbl-hide-imported').onchange = function(){state.hideImported=this.checked;persist();render();var count=state.posts.filter(function(p){return passesBlacklist(p)&&passesTagQuery(p)&&passesDateRange(p)&&passesImportedFilter(p);}).length;status(count+' characters shown'+(state.hideImported?' · already imported characters hidden':''));};
    document.getElementById('bbl-confirm-import').checked = state.confirmImport;
    document.getElementById('bbl-confirm-import').onchange = function(){state.confirmImport=this.checked;persist();};
    var panel = document.querySelector('#bbl-overlay .bb-panel'); var sentinel = document.getElementById('bbl-sentinel');
    if (panel && sentinel && 'IntersectionObserver' in window) {
      scrollObserver = new IntersectionObserver(function(entries){
        if (!entries.some(function(entry){return entry.isIntersecting;})) return;
        if (state.searchMode === 'lorebooks') { search(false); return; }
        if (state.timeWindow === 'specific') {
          // If the loaded pages contain no matching dates, the grid may stay
          // shorter than the scroll viewport and the sentinel remains visible.
          // Never auto-fetch in that state: require an explicit tap to scan older
          // pages. Once matching cards exist, normal scroll pagination resumes.
          var hasVisibleDateMatches = state.posts.some(function(p){return passesBlacklist(p) && passesTagQuery(p) && passesDateRange(p) && passesImportedFilter(p);});
          if (!hasVisibleDateMatches) return;
          var currentScrollTop = panel.scrollTop;
          if (lastAutoLoadScrollTop >= 0 && currentScrollTop <= lastAutoLoadScrollTop) return;
          lastAutoLoadScrollTop = currentScrollTop;
        }
        search(false);
      }, { root: panel, rootMargin: '500px 0px' });
      scrollObserver.observe(sentinel);
    }
    sentinel.setAttribute('role','button');
    sentinel.setAttribute('tabindex','0');
    function loadNextFromSentinel(){ if (!state.hasMore || state.loading) return; if (state.timeWindow === 'specific') { dateScanPages = 0; lastAutoLoadScrollTop = -1; } search(false); }
    sentinel.addEventListener('click', loadNextFromSentinel);
    sentinel.addEventListener('keydown', function(e){ if ((e.key === 'Enter' || e.key === ' ') && state.hasMore) { e.preventDefault(); loadNextFromSentinel(); } });
    function handleCardAction(e, sourcePosts) {
      var saveButton=e.target.closest('[data-save]'), importButton=e.target.closest('[data-import]'), previewButton=e.target.closest('[data-preview]');
      var id=saveButton?saveButton.getAttribute('data-save'):importButton?importButton.getAttribute('data-import'):previewButton?previewButton.getAttribute('data-preview'):null;
      if(!id)return;
      var p=(sourcePosts||[]).find(function(x){return String(x.id)===id;}) || state.posts.find(function(x){return String(x.id)===id;});
      if(!p){var entry=savedEntry(id);p=entry&&entry.post;}
      if(!p)return;
      if(saveButton)toggleSaved(p);else if(importButton)importPost(p,importButton);else showPreview(p);
    }
    document.getElementById('bbl-grid').addEventListener('click',function(e){var lb=e.target.closest('[data-lorebook-preview]');if(lb){var item=state.posts.find(function(x){return lorebookId(x)===lb.getAttribute('data-lorebook-preview');});if(item)openLorebookPreview(item);return;}handleCardAction(e,state.posts);});
    document.getElementById('bbl-saved-grid').addEventListener('click',function(e){handleCardAction(e,state.savedBots.map(function(x){return x.post;}));});


    if (state.token) api('/auth/me').then(function(me){state.user=me;state.nsfl=me.show_nsfl===true;var t=document.getElementById('bbl-nsfl');if(t)t.checked=state.nsfl;persist();}).catch(function(e){if(!e||!(e.status===401||(e.status===403&&!e.html)))return;state.token='';state.user=null;state.nsfl=false;persist();var t=document.getElementById('bbl-nsfl');if(t)t.checked=false;});
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
