/**
 * /admin 编辑器：GitHub contents API
 * 支持三套内容：blog / projects / moments。
 * 令牌只存在 localStorage，不写日志、不进 URL。
 */
const OWNER = 'X-Z-Way';
const REPO = 'caelus-site';
const BRANCH = 'main';
const TOKEN_KEY = 'caelus.gh.token';
const API = 'https://api.github.com';

const BASE = (import.meta.env.BASE_URL || '/').replace(/\/+$/, '');

type Kind = 'blog' | 'projects' | 'moments';

const KINDS: Record<Kind, { dir: string; img: string; label: string; one: string }> = {
  blog: { dir: 'src/content/blog', img: 'public/img/blog', label: '文章', one: '文章' },
  projects: { dir: 'src/content/projects', img: 'public/img/projects', label: '项目', one: '项目' },
  moments: { dir: 'src/content/moments', img: 'public/img/moments', label: '动态', one: '动态' },
};

let kind: Kind = 'blog';
let current: { name: string; sha: string } | null = null;

const $ = <T extends Element = HTMLElement>(sel: string) => document.querySelector(sel) as T | null;
const $$ = <T extends Element = HTMLElement>(sel: string) => Array.from(document.querySelectorAll<T>(sel));

const el = {
  tokenInput: $<HTMLInputElement>('[data-token-input]'),
  tokenSave: $('[data-token-save]'),
  tokenClear: $('[data-token-clear]'),
  authStatus: $('[data-auth-status]'),
  list: $('[data-post-list]'),
  listPanel: $('[data-list-panel]'),
  listTitle: $('[data-list-title]'),
  editorPanel: $('[data-editor-panel]'),
  editorTitle: $('[data-editor-title]'),
  editorStatus: $('[data-editor-status]'),
  form: $<HTMLFormElement>('[data-form]'),
  fTitle: $<HTMLInputElement>('[data-f-title]'),
  fDate: $<HTMLInputElement>('[data-f-date]'),
  fCategory: $<HTMLInputElement>('[data-f-category]'),
  fTags: $<HTMLInputElement>('[data-f-tags]'),
  fSummary: $<HTMLInputElement>('[data-f-summary]'),
  fDraft: $<HTMLInputElement>('[data-f-draft]'),
  fStatus: $<HTMLSelectElement>('[data-f-status]'),
  fArchived: $<HTMLInputElement>('[data-f-archived]'),
  fLink: $<HTMLInputElement>('[data-f-link]'),
  fRepo: $<HTMLInputElement>('[data-f-repo]'),
  fText: $<HTMLTextAreaElement>('[data-f-text]'),
  fImage: $<HTMLInputElement>('[data-f-image]'),
  fBody: $<HTMLTextAreaElement>('[data-f-body]'),
  refresh: $('[data-refresh]'),
  newBtn: $('[data-new]'),
  cancel: $('[data-cancel]'),
  del: $('[data-delete]'),
  insertImage: $('[data-insert-image]'),
  insertMomentImage: $('[data-insert-image-moment]'),
  imageInput: $<HTMLInputElement>('[data-image-input]'),
  imageStatus: $('[data-image-status]'),
};

let imageTarget: 'body' | 'image' = 'body';

/** 当前可见的图片状态节点（三套内容各有一块） */
const imageStatusNode = (): HTMLElement | null =>
  Array.from(document.querySelectorAll<HTMLElement>('[data-image-status]')).find(
    (n) => n.offsetParent !== null
  ) ?? el.imageStatus;

/* ---------- 提示 ---------- */
function say(node: HTMLElement | null, text: string, kindOf: 'ok' | 'err' | 'busy' = 'ok') {
  if (!node) return;
  node.textContent = text;
  node.dataset.kind = kindOf;
}

/* ---------- 令牌 ---------- */
const getToken = (): string => {
  try {
    return localStorage.getItem(TOKEN_KEY) ?? '';
  } catch {
    return '';
  }
};

function setToken(v: string) {
  try {
    if (v) localStorage.setItem(TOKEN_KEY, v);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* 隐私模式 */
  }
  syncAuth();
}

function syncAuth() {
  const has = !!getToken();
  if (el.tokenClear) el.tokenClear.hidden = !has;
  if (el.tokenInput) el.tokenInput.value = '';
  if (el.authStatus) {
    el.authStatus.textContent = has ? '已登录（令牌已保存）' : '';
    el.authStatus.dataset.kind = has ? 'ok' : '';
  }
}

/* ---------- API ---------- */
/** 读请求 15 秒没有响应就报错；带请求体的（保存 / 传图）放宽到 60 秒，避免慢网络被误掐断 */
const READ_TIMEOUT_MS = 15000;
const WRITE_TIMEOUT_MS = 60000;

async function gh(path: string, init: RequestInit = {}): Promise<Response> {
  const limit = init.body ? WRITE_TIMEOUT_MS : READ_TIMEOUT_MS;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), limit);
  let res: Response;
  try {
    res = await fetch(`${API}${path}`, {
      ...init,
      signal: ctrl.signal,
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${getToken()}`,
        'X-GitHub-Api-Version': '2022-11-28',
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
        ...(init.headers as Record<string, string> | undefined),
      },
    });
  } catch (err) {
    if ((err as Error)?.name === 'AbortError') {
      throw new Error(`GitHub API ${Math.round(limit / 1000)} 秒没有响应，请检查网络或代理后重试。`);
    }
    throw new Error('连不上 GitHub API，请检查网络或代理后重试。');
  } finally {
    clearTimeout(timer);
  }
  if (res.status === 401) {
    setToken('');
    say(el.authStatus, '令牌无效或已过期，已清除。', 'err');
    throw new Error('令牌无效或已过期，已清除，请重新填写。');
  }
  return res;
}

/**
 * 预热连接：页面一打开就把 GitHub API 的连接与 TLS 握手做完，
 * 等点「刷新」时不用再等那 2 秒多的建连时间。不带令牌，失败也不影响任何功能。
 */
function warmApi() {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), READ_TIMEOUT_MS);
  fetch(`${API}/rate_limit`, {
    signal: ctrl.signal,
    headers: { Accept: 'application/vnd.github+json' },
  })
    .then((r) => r.text())
    .catch(() => undefined)
    .finally(() => clearTimeout(timer));
}

const b64encodeBytes = (bytes: Uint8Array): string => {
  let bin = '';
  bytes.forEach((b) => {
    bin += String.fromCharCode(b);
  });
  return btoa(bin);
};
const b64encode = (s: string): string => b64encodeBytes(new TextEncoder().encode(s));
const b64decode = (s: string): string => {
  const bin = atob(s.replace(/\s/g, ''));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
};

const slugify = (title: string): string => {
  const ascii = title
    .toLowerCase()
    .replace(/[^\w\u4e00-\u9fa5]+/g, '-')
    .replace(/^-+|-+$/g, '');
  // 带日期后缀（沿用 T20 的规则）：同名的文章 / 项目不会互相覆盖
  return (ascii || 'post') + '-' + today();
};

const today = () => new Date().toISOString().slice(0, 10);
const apiPath = (file: string) => `/repos/${OWNER}/${REPO}/contents/${file}?ref=${BRANCH}`;

/* ---------- frontmatter ---------- */
type Fm = Record<string, string | string[]>;

function parseFrontmatter(raw: string): { data: Fm; body: string } {
  const m = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!m) return { data: {}, body: raw };
  const data: Fm = {};
  let blockKey: string | null = null;
  let blockLines: string[] = [];

  for (const line of m[1].split(/\r?\n/)) {
    if (blockKey) {
      if (/^\s+/.test(line) || line.trim() === '') {
        blockLines.push(line.replace(/^\s{2}/, ''));
        continue;
      }
      data[blockKey] = blockLines.join('\n').trim();
      blockKey = null;
      blockLines = [];
    }
    const kv = line.match(/^([A-Za-z_]+):\s*(.*)$/);
    if (!kv) continue;
    const key = kv[1];
    const val = kv[2].trim();
    if (val === '|' || val === '|-' || val === '>' || val === '>-') {
      blockKey = key;
      blockLines = [];
      continue;
    }
    if (val.startsWith('[') && val.endsWith(']')) {
      data[key] = val
        .slice(1, -1)
        .split(',')
        .map((t) => t.trim().replace(/^["']|["']$/g, ''))
        .filter(Boolean);
    } else {
      data[key] = val.replace(/^["']|["']$/g, '');
    }
  }
  if (blockKey) data[blockKey] = blockLines.join('\n').trim();
  return { data, body: m[2] ?? '' };
}

const q = (s: string) => `"${s.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
const asText = (v: string | string[] | undefined): string => (Array.isArray(v) ? v.join(', ') : v ?? '');

function tagsValue(): string[] {
  return (el.fTags?.value ?? '')
    .split(/[,，]/)
    .map((t) => t.trim())
    .filter(Boolean);
}

function buildFile(): string {
  const date = el.fDate?.value || today();
  const lines: string[] = ['---'];

  if (kind === 'blog') {
    lines.push(`title: ${q(el.fTitle?.value.trim() ?? '')}`);
    lines.push(`date: ${date}`);
    lines.push(`category: ${q(el.fCategory?.value.trim() || '随笔')}`);
    lines.push(`tags: [${tagsValue().map(q).join(', ')}]`);
    lines.push(`summary: ${q(el.fSummary?.value.trim() ?? '')}`);
    lines.push(`draft: ${el.fDraft?.checked ? 'true' : 'false'}`);
    lines.push('---', '', el.fBody?.value ?? '', '');
  } else if (kind === 'projects') {
    lines.push(`title: ${q(el.fTitle?.value.trim() ?? '')}`);
    lines.push(`summary: ${q(el.fSummary?.value.trim() ?? '')}`);
    lines.push(`tags: [${tagsValue().map(q).join(', ')}]`);
    lines.push(`status: ${el.fStatus?.value === 'done' ? 'done' : 'ongoing'}`);
    lines.push(`archived: ${el.fArchived?.checked ? 'true' : 'false'}`);
    const link = el.fLink?.value.trim();
    const repo = el.fRepo?.value.trim();
    if (link) lines.push(`link: ${q(link)}`);
    if (repo) lines.push(`repo: ${q(repo)}`);
    lines.push(`date: ${date}`);
    lines.push('---', '', el.fBody?.value ?? '', '');
  } else {
    lines.push(`date: ${date}`);
    const text = (el.fText?.value ?? '').replace(/\s+$/, '');
    if (text.includes('\n')) {
      lines.push('text: |-');
      for (const l of text.split('\n')) lines.push(`  ${l}`);
    } else {
      lines.push(`text: ${q(text)}`);
    }
    const image = el.fImage?.value.trim();
    if (image) lines.push(`image: ${q(image)}`);
    lines.push('---', '');
  }

  return lines.join('\n');
}

const fileName = (): string => {
  if (kind === 'moments') return `${el.fDate?.value || today()}.md`;
  const title = el.fTitle?.value.trim() ?? '';
  return `${slugify(title)}.md`;
};

const commitLabel = (): string => {
  if (kind === 'moments') return (el.fText?.value ?? '').trim().slice(0, 20) || '动态';
  return el.fTitle?.value.trim() || '无标题';
};

/* ---------- 类型切换 ---------- */
function applyKind(next: Kind | 'copy') {
  if (next === 'copy') {
    showCopyView();
    return;
  }
  hideCopyView();
  kind = next;
  $$('[data-type-btn]').forEach((b) => {
    const on = (b as HTMLElement).dataset.typeBtn === next;
    b.classList.toggle('is-active', on);
    b.setAttribute('aria-selected', on ? 'true' : 'false');
  });
  $$('[data-for]').forEach((node) => {
    const list = (node as HTMLElement).dataset.for?.split(/\s+/) ?? [];
    (node as HTMLElement).hidden = !list.includes(next);
  });
  if (el.listTitle) el.listTitle.textContent = KINDS[next].label;
  if (el.fTitle) (el.fTitle as HTMLInputElement).required = next !== 'moments';
  if (el.fText) el.fText.required = next === 'moments';
  loadList();
}

/* ---------- 列表 ---------- */
async function loadList() {
  if (!el.list) return;
  if (!getToken()) {
    el.list.innerHTML = '<li class="adm-empty">先在上方保存 GitHub 令牌。</li>';
    return;
  }
  el.list.innerHTML = '<li class="adm-empty">加载中…</li>';
  try {
    const res = await gh(apiPath(KINDS[kind].dir));
    if (!res.ok) throw new Error(`列表读取失败（HTTP ${res.status}）`);
    const items = (await res.json()) as Array<{ name: string; sha: string; type: string }>;
    const md = items.filter((i) => i.type === 'file' && i.name.endsWith('.md'));

    const metas = await Promise.all(
      md.map(async (f) => {
        try {
          const r = await gh(apiPath(`${KINDS[kind].dir}/${f.name}`));
          if (!r.ok) return { name: f.name, title: f.name, date: '', draft: false };
          const j = (await r.json()) as { content: string };
          const { data } = parseFrontmatter(b64decode(j.content));
          const title =
            kind === 'moments' ? asText(data.text).slice(0, 30) || f.name : asText(data.title) || f.name;
          return {
            name: f.name,
            title,
            date: asText(data.date),
            draft: asText(data.draft) === 'true',
          };
        } catch {
          return { name: f.name, title: f.name, date: '', draft: false };
        }
      })
    );

    metas.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    el.list.innerHTML = '';
    for (const m of metas) {
      const li = document.createElement('li');
      li.className = 'adm-item';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'adm-item__btn';
      btn.innerHTML = '<span class="adm-item__title"></span><span class="adm-item__meta"></span>';
      (btn.querySelector('.adm-item__title') as HTMLElement).textContent = m.title;
      (btn.querySelector('.adm-item__meta') as HTMLElement).textContent =
        `${m.date || '无日期'}${m.draft ? ' · 草稿' : ''} · ${m.name}`;
      btn.addEventListener('click', () => openPost(m.name));
      li.appendChild(btn);
      el.list.appendChild(li);
    }
    if (!metas.length) el.list.innerHTML = `<li class="adm-empty">还没有${KINDS[kind].label}，点「新建」。</li>`;
  } catch (err) {
    el.list.innerHTML = `<li class="adm-empty adm-empty--err">${(err as Error).message}</li>`;
  }
}

/* ---------- 打开 / 新建 ---------- */
function resetForm() {
  if (el.fTitle) el.fTitle.value = '';
  if (el.fDate) el.fDate.value = today();
  if (el.fCategory) el.fCategory.value = '随笔';
  if (el.fTags) el.fTags.value = '';
  if (el.fSummary) el.fSummary.value = '';
  if (el.fDraft) el.fDraft.checked = false;
  if (el.fStatus) el.fStatus.value = 'ongoing';
  if (el.fArchived) el.fArchived.checked = false;
  if (el.fLink) el.fLink.value = '';
  if (el.fRepo) el.fRepo.value = '';
  if (el.fText) el.fText.value = '';
  if (el.fImage) el.fImage.value = '';
  if (el.fBody) el.fBody.value = '';
  if (el.del) el.del.hidden = true;
}

async function openPost(name: string) {
  if (!el.editorPanel) return;
  el.editorPanel.hidden = false;
  el.listPanel?.classList.add('is-dim');
  say(el.editorStatus, '加载中…', 'busy');
  try {
    const res = await gh(apiPath(`${KINDS[kind].dir}/${name}`));
    if (!res.ok) throw new Error(`读取失败（HTTP ${res.status}）`);
    const j = (await res.json()) as { content: string; sha: string };
    const { data, body } = parseFrontmatter(b64decode(j.content));
    current = { name, sha: j.sha };
    resetForm();
    if (el.editorTitle) el.editorTitle.textContent = `编辑${KINDS[kind].one}`;
    if (el.fTitle) el.fTitle.value = asText(data.title);
    if (el.fDate) el.fDate.value = asText(data.date).slice(0, 10) || today();
    if (el.fCategory) el.fCategory.value = asText(data.category) || '随笔';
    if (el.fTags) el.fTags.value = Array.isArray(data.tags) ? data.tags.join(', ') : asText(data.tags);
    if (el.fSummary) el.fSummary.value = asText(data.summary);
    if (el.fDraft) el.fDraft.checked = asText(data.draft) === 'true';
    if (el.fStatus) el.fStatus.value = asText(data.status) === 'done' ? 'done' : 'ongoing';
    if (el.fArchived) el.fArchived.checked = asText(data.archived) === 'true';
    if (el.fLink) el.fLink.value = asText(data.link);
    if (el.fRepo) el.fRepo.value = asText(data.repo);
    if (el.fText) el.fText.value = asText(data.text);
    if (el.fImage) el.fImage.value = asText(data.image);
    if (el.fBody) el.fBody.value = body.trim();
    if (el.del) el.del.hidden = false;
    say(el.editorStatus, '', 'ok');
  } catch (err) {
    say(el.editorStatus, (err as Error).message, 'err');
  }
}

function openNew() {
  if (!el.editorPanel) return;
  current = null;
  resetForm();
  el.editorPanel.hidden = false;
  el.listPanel?.classList.add('is-dim');
  if (el.editorTitle) el.editorTitle.textContent = `新建${KINDS[kind].one}`;
  say(el.editorStatus, '', 'ok');
  el.fTitle?.focus();
}

function closeEditor() {
  el.editorPanel?.setAttribute('hidden', '');
  el.listPanel?.classList.remove('is-dim');
  current = null;
}

/* ---------- 保存 / 删除 ---------- */
async function savePost(e: Event) {
  e.preventDefault();
  if (!getToken()) {
    say(el.editorStatus, '先保存令牌。', 'err');
    return;
  }
  if (kind === 'moments') {
    if (!(el.fText?.value ?? '').trim()) {
      say(el.editorStatus, '动态内容不能为空。', 'err');
      return;
    }
  } else if (!(el.fTitle?.value ?? '').trim()) {
    say(el.editorStatus, '标题不能为空。', 'err');
    return;
  }

  const name = current?.name ?? fileName();
  say(el.editorStatus, '提交中…', 'busy');
  try {
    const body: Record<string, unknown> = {
      message: `${current ? 'edit' : 'new'}: ${commitLabel()}`,
      content: b64encode(buildFile()),
      branch: BRANCH,
    };
    if (current?.sha) body.sha = current.sha;
    const res = await gh(`/repos/${OWNER}/${REPO}/contents/${KINDS[kind].dir}/${name}`, {
      method: 'PUT',
      body: JSON.stringify(body),
    });
    if (res.status === 409) throw new Error('文件已被改过，刷新后重试。');
    if (res.status === 422)
      throw new Error(
        kind === 'moments' ? '这一天已经有动态了，换个日期吧。' : '文件已存在或字段不合法（HTTP 422）。'
      );
    if (!res.ok) throw new Error(`提交失败（HTTP ${res.status}）`);
    const j = (await res.json()) as { content?: { sha?: string } };
    current = { name, sha: j.content?.sha ?? current?.sha ?? '' };
    if (el.del) el.del.hidden = false;
    say(el.editorStatus, '已提交，约 1 分钟后上线。', 'ok');
    loadList();
  } catch (err) {
    say(el.editorStatus, (err as Error).message, 'err');
  }
}

async function deletePost() {
  if (!current?.sha) return;
  if (!confirm(`确定删除 ${current.name}？`)) return;
  say(el.editorStatus, '删除中…', 'busy');
  try {
    const res = await gh(`/repos/${OWNER}/${REPO}/contents/${KINDS[kind].dir}/${current.name}`, {
      method: 'DELETE',
      body: JSON.stringify({ message: `delete: ${current.name}`, sha: current.sha, branch: BRANCH }),
    });
    if (!res.ok) throw new Error(`删除失败（HTTP ${res.status}）`);
    closeEditor();
    loadList();
  } catch (err) {
    say(el.editorStatus, (err as Error).message, 'err');
  }
}

/* ---------- 图片 ---------- */
async function compress(file: File): Promise<Blob> {
  if (file.size <= 1_200_000) return file;
  const bitmap = await createImageBitmap(file);
  const max = 1600;
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/jpeg', 0.86));
  return blob ?? file;
}

async function uploadImage(file: File) {
  if (!getToken()) {
    say(imageStatusNode(), '先保存令牌。', 'err');
    return;
  }
  const folder =
    kind === 'moments'
      ? el.fDate?.value || today()
      : slugify(el.fTitle?.value.trim() || 'untitled').replace(/-\d{4}-\d{2}-\d{2}$/, '');
  const safeName = file.name.replace(/[^\w.-]+/g, '-').toLowerCase();
  say(imageStatusNode(), '压缩并上传中…', 'busy');
  try {
    const blob = await compress(file);
    if (blob.size > 1_500_000) throw new Error('压缩后仍超过 1.5MB，请换一张小一点的图。');
    const res = await gh(`/repos/${OWNER}/${REPO}/contents/${KINDS[kind].img}/${folder}/${safeName}`, {
      method: 'PUT',
      body: JSON.stringify({
        message: `img: ${folder}/${safeName}`,
        content: b64encodeBytes(new Uint8Array(await blob.arrayBuffer())),
        branch: BRANCH,
      }),
    });
    if (!res.ok) throw new Error(`上传失败（HTTP ${res.status}）`);
    const url = `${BASE}/img/${kind}/${folder}/${safeName}`;
    if (imageTarget === 'image') {
      if (el.fImage) el.fImage.value = url;
    } else {
      insertAtCursor(`![${safeName.replace(/\.[^.]+$/, '')}](${url})`);
    }
    say(imageStatusNode(), imageTarget === 'image' ? '已填入图片地址。' : '已插入图片。', 'ok');
  } catch (err) {
    say(imageStatusNode(), (err as Error).message, 'err');
  }
}

function insertAtCursor(text: string) {
  const ta = el.fBody;
  if (!ta) return;
  const start = ta.selectionStart ?? ta.value.length;
  const end = ta.selectionEnd ?? start;
  ta.value = ta.value.slice(0, start) + text + ta.value.slice(end);
  ta.setSelectionRange(start + text.length, start + text.length);
  ta.focus();
}

/* ---------- 绑定 ---------- */
el.tokenSave?.addEventListener('click', () => {
  const v = el.tokenInput?.value.trim() ?? '';
  if (!v) {
    say(el.authStatus, '请先粘贴令牌。', 'err');
    return;
  }
  setToken(v);
  say(el.authStatus, '已登录（令牌已保存）', 'ok');
  loadList();
});

el.tokenClear?.addEventListener('click', () => {
  setToken('');
  say(el.authStatus, '令牌已清除。', 'ok');
  if (el.list) el.list.innerHTML = '<li class="adm-empty">已清除令牌。</li>';
});

$$('[data-type-btn]').forEach((btn) =>
  btn.addEventListener('click', () => {
    closeEditor();
    applyKind((btn as HTMLElement).dataset.typeBtn as Kind | 'copy');
  })
);

el.refresh?.addEventListener('click', loadList);
el.newBtn?.addEventListener('click', openNew);
el.cancel?.addEventListener('click', closeEditor);
el.form?.addEventListener('submit', savePost);
el.del?.addEventListener('click', deletePost);

el.insertImage?.addEventListener('click', () => {
  imageTarget = 'body';
  el.imageInput?.click();
});
el.insertMomentImage?.addEventListener('click', () => {
  imageTarget = 'image';
  el.imageInput?.click();
});
el.imageInput?.addEventListener('change', () => {
  const f = el.imageInput?.files?.[0];
  if (f) uploadImage(f);
  if (el.imageInput) el.imageInput.value = '';
});

applyKind('blog');
syncAuth();
warmApi();

/* ================= 页面文案（src/data/copy/*.json） ================= */
const COPY_DIR = 'src/data/copy';
const COPY_PAGES = ['site', 'home', 'blog', 'moments', 'about'] as const;
type CopyPage = (typeof COPY_PAGES)[number];
const COPY_TITLES: Record<CopyPage, string> = {
  site: '站点信息',
  home: '首页',
  blog: '博客',
  moments: '兴趣',
  about: '关于',
};

const cp = {
  panel: $('[data-copy-panel]'),
  fields: $('[data-copy-fields]'),
  title: $('[data-copy-title]'),
  status: $('[data-copy-status]'),
  save: $('[data-copy-save]'),
  reload: $('[data-copy-reload]'),
};

let copyPage: CopyPage = 'site';
let copyData: Record<string, unknown> | null = null;
let copySha = '';
let copyDirty = false;

function markDirty() {
  copyDirty = true;
}

function fieldWrap(label: string, control: HTMLElement): HTMLElement {
  const wrap = document.createElement('label');
  wrap.className = 'adm-field adm-field--wide';
  const span = document.createElement('span');
  span.textContent = label;
  wrap.append(span, control);
  return wrap;
}

function inputFor(value: string, onChange: (v: string) => void): HTMLInputElement {
  const inp = document.createElement('input');
  inp.type = 'text';
  inp.value = value ?? '';
  inp.addEventListener('input', () => {
    onChange(inp.value);
    markDirty();
  });
  return inp;
}

function smallBtn(text: string, fn: () => void): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'adm-btn adm-btn--ghost adm-btn--sm';
  b.textContent = text;
  b.addEventListener('click', fn);
  return b;
}

function emptyLike(sample: unknown): unknown {
  if (Array.isArray(sample)) return [];
  if (typeof sample === 'string') return '';
  if (sample && typeof sample === 'object') {
    const o: Record<string, unknown> = {};
    for (const k of Object.keys(sample as Record<string, unknown>)) o[k] = emptyLike((sample as Record<string, unknown>)[k]);
    return o;
  }
  return '';
}

/** 一个值 → 一个控件（数组/对象递归，标量给输入框） */
function renderValue(key: string, value: unknown, parent: Record<string, unknown>): HTMLElement {
  if (Array.isArray(value)) return renderArray(key, value);
  if (value && typeof value === 'object') return renderGroup(key, value as Record<string, unknown>);
  return fieldWrap(
    key,
    inputFor(String(value ?? ''), (val) => {
      parent[key] = val;
    })
  );
}

function renderGroup(key: string, obj: Record<string, unknown>): HTMLElement {
  const box = document.createElement('fieldset');
  box.className = 'adm-copy-group';
  const legend = document.createElement('legend');
  legend.textContent = COPY_TITLES[key as CopyPage] ?? key;
  box.appendChild(legend);

  for (const [k, v] of Object.entries(obj)) {
    box.appendChild(renderValue(k, v, obj));
  }
  return box;
}

/** 把一张图压到 1.5MB 内再上传（沿用内容编辑那套逻辑） */
async function uploadTo(pathInRepo: string, file: File): Promise<string> {
  const blob = await compress(file);
  if (blob.size > 1_500_000) throw new Error('压缩后仍超过 1.5MB，请换一张小一点的图。');
  const res = await gh(`/repos/${OWNER}/${REPO}/contents/${pathInRepo}`, {
    method: 'PUT',
    body: JSON.stringify({
      message: `img: ${pathInRepo.replace(/^public\//, '')}`,
      content: b64encodeBytes(new Uint8Array(await blob.arrayBuffer())),
      branch: BRANCH,
    }),
  });
  if (!res.ok) throw new Error(`上传失败（HTTP ${res.status}）`);
  return pathInRepo;
}

function renderArray(key: string, arr: unknown[]): HTMLElement {
  const box = document.createElement('div');
  box.className = 'adm-copy-array';
  const head = document.createElement('div');
  head.className = 'adm-copy-array__head';
  const t = document.createElement('span');
  t.textContent = key;
  head.appendChild(t);

  const actions = document.createElement('div');
  actions.className = 'adm-copy-array__actions';

  actions.appendChild(
    smallBtn('添加一行', () => {
      arr.push(emptyLike(arr[0]));
      markDirty();
      renderCopyForm();
    })
  );

  // 图集：多一个「上传图片」，传完自动往数组里加一条
  if (key === 'gallery' && copyPage === 'moments') {
    actions.appendChild(
      smallBtn('上传图片', () => {
        const picker = document.createElement('input');
        picker.type = 'file';
        picker.accept = 'image/*';
        picker.addEventListener('change', async () => {
          const file = picker.files?.[0];
          if (!file) return;
          say(cp.status, '上传图片中…', 'busy');
          try {
            const safe = file.name.replace(/[^\w.-]+/g, '-').toLowerCase();
            const repoPath = `public/img/gallery/${safe}`;
            await uploadTo(repoPath, file);
            arr.push({ src: `${BASE}/img/gallery/${safe}`, alt: '' });
            markDirty();
            renderCopyForm();
            say(cp.status, '图片已上传，记得点「保存文案」。', 'ok');
          } catch (err) {
            say(cp.status, (err as Error).message, 'err');
          }
        });
        picker.click();
      })
    );
  }

  head.appendChild(actions);
  box.appendChild(head);

  arr.forEach((item, i) => {
    const row = document.createElement('div');
    row.className = 'adm-copy-row';

    if (typeof item === 'string') {
      const ta = document.createElement('textarea');
      ta.rows = 3;
      ta.value = item;
      ta.addEventListener('input', () => {
        arr[i] = ta.value;
        markDirty();
      });
      row.appendChild(ta);
    } else if (item && typeof item === 'object') {
      const grid = document.createElement('div');
      grid.className = 'adm-copy-row__grid';
      const obj = item as Record<string, unknown>;
      for (const [k, v] of Object.entries(obj)) {
        grid.appendChild(renderValue(k, v, obj));
      }
      row.appendChild(grid);
    }

    const tools = document.createElement('div');
    tools.className = 'adm-copy-row__tools';
    tools.append(
      smallBtn('↑', () => {
        if (i > 0) {
          [arr[i - 1], arr[i]] = [arr[i], arr[i - 1]];
          markDirty();
          renderCopyForm();
        }
      }),
      smallBtn('↓', () => {
        if (i < arr.length - 1) {
          [arr[i + 1], arr[i]] = [arr[i], arr[i + 1]];
          markDirty();
          renderCopyForm();
        }
      }),
      smallBtn('✕', () => {
        arr.splice(i, 1);
        markDirty();
        renderCopyForm();
      })
    );
    row.appendChild(tools);
    box.appendChild(row);
  });

  return box;
}

function renderCopyForm() {
  if (!cp.fields) return;
  cp.fields.innerHTML = '';
  if (!copyData) return;
  cp.fields.appendChild(renderGroup(copyPage, copyData));
}

async function loadCopy(page: CopyPage) {
  if (!cp.status || !cp.fields) return;
  say(cp.status, '加载中…', 'busy');
  cp.fields.innerHTML = '';
  copyData = null;
  try {
    const res = await gh(apiPath(`${COPY_DIR}/${page}.json`));
    if (!res.ok) throw new Error(`读取失败（HTTP ${res.status}）`);
    const j = (await res.json()) as { content: string; sha: string };
    let parsed: unknown;
    try {
      parsed = JSON.parse(b64decode(j.content));
    } catch {
      throw new Error('JSON 解析失败，表单未渲染（避免把坏文件写回去）。');
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('JSON 结构不是对象，表单未渲染。');
    }
    copyData = parsed as Record<string, unknown>;
    copySha = j.sha;
    copyDirty = false;
    if (cp.title) cp.title.textContent = COPY_TITLES[page] ?? page;
    renderCopyForm();
    say(cp.status, '', 'ok');
  } catch (err) {
    say(cp.status, (err as Error).message, 'err');
  }
}

function showCopyView() {
  closeEditor();
  cp.panel?.removeAttribute('hidden');
  el.listPanel?.classList.add('is-copy');
  el.editorPanel?.setAttribute('hidden', '');
  $$('[data-type-btn]').forEach((b) => {
    const on = (b as HTMLElement).dataset.typeBtn === 'copy';
    b.classList.toggle('is-active', on);
    b.setAttribute('aria-selected', on ? 'true' : 'false');
  });
  $$('[data-copy-btn]').forEach((b) => {
    b.classList.toggle('is-active', (b as HTMLElement).dataset.copyBtn === copyPage);
  });
  loadCopy(copyPage);
}

function hideCopyView() {
  // 初始化阶段（applyKind('blog')）就会调用，此时 cp 还没初始化，直接查 DOM
  document.querySelector('[data-copy-panel]')?.setAttribute('hidden', '');
  document.querySelector('[data-list-panel]')?.classList.remove('is-copy');
}

async function saveCopy() {
  if (!copyData) {
    say(cp.status, '没有可保存的内容。', 'err');
    return;
  }
  const text = JSON.stringify(copyData, null, 2) + '\n';
  say(cp.status, '提交中…', 'busy');
  try {
    const res = await gh(`/repos/${OWNER}/${REPO}/contents/${COPY_DIR}/${copyPage}.json`, {
      method: 'PUT',
      body: JSON.stringify({
        message: `copy: ${copyPage}`,
        content: b64encode(text),
        branch: BRANCH,
        sha: copySha,
      }),
    });
    if (res.status === 409) throw new Error('文件已被改过，刷新后重试。');
    if (!res.ok) throw new Error(`提交失败（HTTP ${res.status}）`);
    const j = (await res.json()) as { content?: { sha?: string } };
    copySha = j.content?.sha ?? copySha;
    copyDirty = false;
    say(cp.status, '已提交，约 1 分钟后上线。', 'ok');
  } catch (err) {
    say(cp.status, (err as Error).message, 'err');
  }
}

$$('[data-copy-btn]').forEach((b) =>
  b.addEventListener('click', () => {
    const page = (b as HTMLElement).dataset.copyBtn as CopyPage;
    if (page === copyPage) return;
    if (copyDirty && !confirm('有未保存的修改，确定切换？')) return;
    copyPage = page;
    $$('[data-copy-btn]').forEach((x) => x.classList.toggle('is-active', x === b));
    loadCopy(page);
  })
);

cp.save?.addEventListener('click', saveCopy);
cp.reload?.addEventListener('click', () => {
  if (copyDirty && !confirm('有未保存的修改，确定重新加载？')) return;
  loadCopy(copyPage);
});
