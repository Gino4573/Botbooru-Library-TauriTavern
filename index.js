import { processDroppedFiles } from '../../../../script.js';

(function () {
  'use strict';
  var BASE = 'https://botbooru.com';
  var KEY = 'botbooru-library-v1';
  var state = { token: '', user: null, posts: [], query: '', sort: 'latest', nsfw: false, nsfl: false, offset: 0, loading: false };
  var importingIds = new Set();
  try { var saved = JSON.parse(localStorage.getItem(KEY) || '{}'); state.token = saved.token || ''; state.nsfw = saved.nsfw === true; } catch (_) {}
  function persist() { try { localStorage.setItem(KEY, JSON.stringify({ token: state.token, nsfw: state.nsfw })); } catch (_) {} }
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>\"']/g, function (c) { return ({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;',"'":'&#39;'}[c]); }); }
  async function api(path, options) {
    options = options || {}; var headers = new Headers(options.headers || {}); headers.set('Accept', 'application/json');
    if (state.token) headers.set('Authorization', 'Bearer ' + state.token);
    var response = await fetch('/proxy/' + encodeURIComponent(BASE + path), { method: options.method || 'GET', headers: headers, body: options.body });
    var raw = await response.text(), data = {}; try { data = raw ? JSON.parse(raw) : {}; } catch (_) { data = { detail: raw }; }
    if (!response.ok) throw new Error(data.detail || data.message || ('HTTP ' + response.status)); return data;
  }
  function status(s, bad) { var el = document.getElementById('bbl-status'); if (el) { el.textContent = s; el.style.color = bad ? '#ff9999' : ''; } }
  function preview(p) { return p.filename ? BASE + '/images/preview/480/' + encodeURIComponent(p.filename) : ''; }
  function render() {
    var grid = document.getElementById('bbl-grid'); if (!grid) return;
    grid.innerHTML = state.posts.map(function (p) { var id = esc(p.id), name = esc(p.character_name || p.name || ('Character ' + id)), img = preview(p); return '<article class="bb-card"><img loading="lazy" src="' + esc(img) + '" alt=""><strong>' + name + '</strong><small>' + esc((p.tags || []).map(function(t){return typeof t === 'string' ? t : t.name;}).slice(0,4).join(' · ')) + '</small><button class="bb-btn" data-preview="' + id + '">Preview</button><button class="bb-btn bb-primary" data-import="' + id + '">Import</button></article>'; }).join('') || '<p>No characters found.</p>';
  }
  async function search(reset) {
    if (state.loading) return; if (reset) { state.offset = 0; state.posts = []; } state.loading = true; status('Loading Botbooru…');
    try { var q = new URLSearchParams({ q: state.query, sort: state.sort, limit: '30', offset: String(state.offset) }); if (!state.nsfw) q.set('sfw_only','true'); var d = await api('/posts/?' + q.toString()); var rows = Array.isArray(d) ? d : (d.posts || d.items || []); state.posts = state.posts.concat(rows); state.offset += rows.length; render(); status(state.posts.length + ' characters'); }
    catch (e) { status('Botbooru: ' + e.message, true); } finally { state.loading = false; }
  }
  function open() { document.getElementById('bbl-overlay').classList.remove('bb-hidden'); if (!state.posts.length) search(true); }
  function loginDialog() { document.getElementById('bbl-login').classList.remove('bb-hidden'); }
  async function login() {
    var u = document.getElementById('bbl-user').value.trim(), p = document.getElementById('bbl-pass').value, s = document.getElementById('bbl-login-status');
    if (!u || !p) { s.textContent = 'Enter username and password.'; return; } s.textContent = 'Signing in…';
    try { var d = await api('/auth/token', { method:'POST', headers:{'Content-Type':'application/x-www-form-urlencoded'}, body:new URLSearchParams({username:u,password:p}).toString() }); state.token = d.access_token || d.token || ''; if (!state.token) throw new Error('No access token returned'); state.user = await api('/auth/me'); persist(); s.textContent = 'Signed in as ' + (state.user.username || u); document.getElementById('bbl-pass').value = ''; search(true); }
    catch(e) { state.token = ''; persist(); s.textContent = 'Login failed: ' + e.message; }
  }
  async function importPost(p, button) {
    var id = String(p.id);
    if (importingIds.has(id)) return;
    importingIds.add(id);
    if (button) { button.disabled = true; button.textContent = 'Importing…'; }
    try {
      var host = window.__TAURITAVERN__;
      if (!host || !host.api || !host.api.characterCards || !host.api.characterCards.stageFromUrl) throw new Error('TauriTavern import API unavailable');
      var staged = await host.api.characterCards.stageFromUrl(BASE + '/download/png/' + encodeURIComponent(p.id));
      await processDroppedFiles([staged]);
      status('Imported ' + (p.character_name || p.id));
    } catch(e) {
      status('Import failed: ' + e.message, true);
    } finally {
      importingIds.delete(id);
      if (button) { button.disabled = false; button.textContent = 'Import'; }
    }
  }
  function boot() {
    if (document.getElementById('bbl-launch')) return;
    var b = document.createElement('div'); b.id = 'bbl-launch'; b.className = 'list-group-item flex-container flexGap5 bb-launch';
    var launchIcon = document.createElement('div'); launchIcon.className = 'fa-solid fa-book-open extensionsMenuExtensionButton';
    var launchText = document.createElement('span'); launchText.textContent = 'Botbooru Library';
    b.appendChild(launchIcon); b.appendChild(launchText); b.setAttribute('role', 'button'); b.tabIndex = 0;
    b.addEventListener('click', open); b.addEventListener('keydown', function(e){ if(e.key === 'Enter' || e.key === ' '){ e.preventDefault(); open(); } });
    var menu = document.getElementById('extensionsMenu'); (menu || document.body).appendChild(b);
    var root = document.createElement('div'); root.id = 'bbl-overlay'; root.className = 'bb-overlay bb-hidden';
    root.innerHTML = '<section class="bb-panel"><header class="bb-head"><h2>Botbooru Library</h2><button class="bb-btn" id="bbl-account">Account / Login</button><button class="bb-btn" id="bbl-close">Close</button></header><div class="bb-tools"><input id="bbl-query" placeholder="Search characters and tags"><select id="bbl-sort"><option value="latest">Latest</option><option value="hot_day">Hot today</option><option value="hot_week">Hot this week</option><option value="hot_month">Hot this month</option><option value="random">Random</option><option value="views">Most viewed</option><option value="downloads">Most downloaded</option></select><button class="bb-btn bb-primary" id="bbl-search">Search</button></div><div class="bb-filters"><label><input type="checkbox" id="bbl-nsfw"> NSFW</label><label><input type="checkbox" id="bbl-nsfl"> NSFL</label><button class="bb-btn" id="bbl-more">Load more</button></div><div class="bb-status" id="bbl-status"></div><div class="bb-grid" id="bbl-grid"></div></section><div class="bb-modal bb-hidden" id="bbl-login"><div class="bb-dialog"><button class="bb-btn bb-x" id="bbl-login-close">×</button><h3>Botbooru account</h3><label>Username<input id="bbl-user" autocomplete="username"></label><label>Password<input id="bbl-pass" type="password" autocomplete="current-password"></label><button class="bb-btn bb-primary" id="bbl-signin">Sign in</button><button class="bb-btn" id="bbl-logout">Log out</button><p id="bbl-login-status"></p></div></div>';
    document.body.appendChild(root);
    document.getElementById('bbl-close').onclick = function(){root.classList.add('bb-hidden');};
    document.getElementById('bbl-account').onclick = loginDialog; document.getElementById('bbl-login-close').onclick = function(){document.getElementById('bbl-login').classList.add('bb-hidden');};
    document.getElementById('bbl-signin').onclick = login; document.getElementById('bbl-logout').onclick = function(){state.token='';state.user=null;persist();document.getElementById('bbl-login-status').textContent='Logged out';};
    document.getElementById('bbl-search').onclick = function(){state.query=document.getElementById('bbl-query').value;state.sort=document.getElementById('bbl-sort').value;search(true);};
    document.getElementById('bbl-more').onclick = function(){search(false);};
    document.getElementById('bbl-grid').addEventListener('click', function(e){var id=e.target.getAttribute('data-import') || e.target.getAttribute('data-preview'); if(!id)return; var p=state.posts.find(function(x){return String(x.id)===id;}); if(p && e.target.hasAttribute('data-import')) importPost(p, e.target); else if(p) { var w=window.open(BASE+'/character/'+encodeURIComponent(id),'_blank','noopener'); }});
    document.getElementById('bbl-nsfw').checked = state.nsfw; document.getElementById('bbl-nsfw').onchange = function(){state.nsfw=this.checked;persist();search(true);}; document.getElementById('bbl-nsfl').onchange = function(){state.nsfl=this.checked;status('NSFL filter is not connected yet.');};
    if (state.token) api('/auth/me').then(function(me){state.user=me;}).catch(function(){state.token='';persist();});
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
