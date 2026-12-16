import React, { useState as state, useEffect as effect, useRef as ref } from 'react';
import { createRoot } from 'react-dom/client';
import {
  LayoutDashboard,
  Files,
  FileText,
  FileBadge,
  ClipboardList,
  Mail,
  BookOpen,
  FilePenLine,
  TextSearch,
  BadgeCheck,
  ScanLine,
  ChartNoAxesCombined,
  Users,
  Search,
  CloudUpload,
  FileCheck2,
  Clock3,
  Upload,
  FileDown,
  Plus,
  LogOut,
  X,
  ChevronRight,
  ChevronLeft,
  Menu,
  LockKeyhole,
  Check,
  ShieldCheck,
  HardDrive,
  CircleHelp,
  CheckCircle2,
  ScanText,
  LoaderCircle,
  Trash2,
  ZoomIn,
  ZoomOut,
  RefreshCw,
  TriangleAlert,
  GraduationCap,
  ScrollText,
  Download,
  PanelLeft,
  FileSearch,
  SlidersHorizontal,
  FileStack,
  Info,
  Eye,
  EyeOff,
} from 'lucide-react';
import { rank, kinds, labels, extract, classify } from './engine.mjs';
import { scan, download, pdfExport, csv } from './files.mjs';
import './style.css';

const byKind = {
  Notice: FileText,
  Application: FilePenLine,
  Certificate: FileBadge,
  Form: ClipboardList,
  Letter: Mail,
  Other: Files,
};
const colors = {
  Notice: '#247666',
  Certificate: '#c58c33',
  Application: '#6d72b9',
  Form: '#558aba',
  Letter: '#ae6577',
  Other: '#71857e',
};
const date = (v) =>
  new Date(v).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const avg = (ds) =>
  ds.length ? Math.round(ds.reduce((s, d) => s + d.confidence, 0) / ds.length) + '%' : '—';
const errorText = (e) => e.message || 'Something went wrong. Try again.';
async function api(route, data, method = data ? 'POST' : 'GET', headers = {}) {
  const r = await fetch('/api/' + route, {
    method,
    headers: { 'Content-Type': 'application/json', 'X-DocuMind': '1', ...headers },
    body: data ? JSON.stringify(data) : undefined,
  });
  let obj = await r.json().catch(() => ({}));
  if (!r.ok)
    throw Error(
      typeof obj.detail === 'string'
        ? obj.detail
        : 'Request failed (' + r.status + '). Check your entries and connection.',
    );
  return obj;
}
function Logo() {
  return (
    <div className="brand">
      <img src="/mark.svg" alt="" />
      DocuMind <span>AI</span>
    </div>
  );
}
function Gate({ setup, refresh }) {
  const [error, setError] = state(''),
    [busy, set] = state(false);
  async function submit(e) {
    e.preventDefault();
    set(true);
    const a = Object.fromEntries(new FormData(e.target));
    try {
      await api(
        setup ? 'setup' : 'login',
        { name: a.name, password: a.password },
        'POST',
        a.key ? { 'X-Setup': a.key } : {},
      );
      await refresh();
    } catch (e) {
      setError(errorText(e));
    } finally {
      set(false);
    }
  }
  return (
    <main className="gate">
      <section className="login">
        <Logo />
        <h1>{setup ? 'Create your archive' : 'Welcome back'}</h1>
        <p>
          {setup
            ? 'Set up the first administrator on this computer.'
            : 'Sign in to your records workspace.'}
        </p>
        <form onSubmit={submit}>
          <Credentials setup={setup} />
          {setup && (
            <details>
              <summary>Server setup key (optional)</summary>
              <input type="password" name="key" placeholder="Only for a configured server" />
            </details>
          )}
          {error && <div className="error">{error}</div>}
          <button className="primary" disabled={busy}>
            {setup ? 'Create administrator' : 'Sign in'}
          </button>
        </form>
        <small>
          <LockKeyhole size={15} /> Local archive · SQLite
        </small>
      </section>
    </main>
  );
}
function Credentials({ setup }) {
  return (
    <>
      <label>
        Username
        <input
          name="name"
          defaultValue={setup ? 'admin' : ''}
          placeholder="Username"
          required
          autoComplete="username"
          minLength="3"
          maxLength="32"
          pattern="[A-Za-z0-9_.\-]{3,32}"
          title="3–32 letters, numbers, dots, dashes or underscores"
        />
      </label>
      <label>
        Password
        <input
          type="password"
          required
          name="password"
          autoComplete={setup ? 'new-password' : 'current-password'}
          minLength="10"
          maxLength="160"
          placeholder="At least 10 characters"
        />
      </label>
    </>
  );
}
function Chip({ d }) {
  return (
    <span className={'chip ' + d.state}>
      {d.state === 'verified' ? (
        <>
          <CheckCircle2 />
          Verified
        </>
      ) : (
        <>
          <Clock3 />
          Needs review
        </>
      )}
    </span>
  );
}
function Modal({ title, quit, children }) {
  const dialog = ref();
  effect(() => {
    dialog.current.showModal();
    return () => dialog.current?.close();
  }, []);
  return (
    <dialog
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault();
        quit?.();
      }}
    >
      <header>
        <h2>{title}</h2>
        {quit && (
          <button className="icon" onClick={quit} aria-label="Close">
            <X />
          </button>
        )}
      </header>
      {children}
    </dialog>
  );
}
function Uploader({ quit, ready, cloud }) {
  const [busy, set] = state(null),
    [error, fail] = state(''),
    [enhance, toggle] = state(true),
    [hover, over] = state(false);
  const input = ref();
  async function example(pdf) {
    try {
      const res = await fetch(pdf ? '/samples/two-page-scan.pdf' : '/samples/scan-09.jpg');
      if (!res.ok) throw Error('Sample unavailable. Upload a scan instead.');
      await load(
        new File([await res.blob()], pdf ? 'Campus records.pdf' : 'Laboratory access form.jpg', {
          type: pdf ? 'application/pdf' : 'image/jpeg',
        }),
      );
    } catch (e) {
      fail(errorText(e));
    }
  }
  async function load(f) {
    if (!f || busy) return;
    fail('');
    try {
      ready(await scan(f, (step, p) => set({ step, p }), enhance));
    } catch (e) {
      fail(errorText(e));
      set(null);
    }
  }
  return (
    <Modal title={busy ? 'Reading document' : 'Upload document'} quit={busy ? null : quit}>
      {busy ? (
        <div className="processing">
          <LoaderCircle className="spin" />
          <h3>{busy.step}</h3>
          <progress max="100" value={busy.p} />
          <p>{busy.p}% complete</p>
        </div>
      ) : (
        <>
          <input
            type="file"
            hidden
            ref={input}
            accept=".jpg,.jpeg,.png,.webp,.pdf"
            onChange={(e) => load(e.target.files[0])}
          />
          <button
            className={'drop ' + (hover ? 'over' : '')}
            onClick={() => input.current.click()}
            onDragOver={(e) => {
              e.preventDefault();
              over(true);
            }}
            onDragLeave={() => over(false)}
            onDrop={(e) => {
              e.preventDefault();
              over(false);
              load(e.dataTransfer.files[0]);
            }}
          >
            <CloudUpload size={36} />
            <b>Drop a scan here or browse files</b>
            <span>PDF, JPG, PNG or WebP · Up to 16 MB, 8 pages</span>
          </button>
          <div className="examples">
            <button className="link" onClick={() => example(false)}>
              Try sample image
            </button>
            <button className="link" onClick={() => example(true)}>
              Try 2-page PDF
            </button>
          </div>
          <label className="check">
            <input type="checkbox" checked={enhance} onChange={() => toggle(!enhance)} /> Straighten pages
            and correct shadows
          </label>
          <p>
            Use upright, printed English documents. OCR runs in this browser. Reviewed scans are saved{' '}
            {cloud ? 'to your private workspace' : 'on this computer'} when you choose Save or Verify.
          </p>
          {error && <div className="error">{error}</div>}
        </>
      )}
    </Modal>
  );
}
function Table({ docs, open, compact }) {
  return (
    <div className="tablewrap">
      {!docs.length ? (
        <div className="empty">
          <FileSearch size={32} />
          <h3>No documents found</h3>
          <p>Try a different search or filter.</p>
        </div>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Document</th>
              {!compact && <th>Department</th>}
              <th className="optional">OCR</th>
              <th>Status</th>
              {!compact && <th className="optional">Updated</th>}
              <th aria-label="Open" />
            </tr>
          </thead>
          <tbody>
            {docs.map((d) => {
              let Icon = byKind[d.kind] || FileText;
              return (
                <tr key={d.id} onClick={() => open(d)}>
                  <td>
                    <button className="docLink">
                      <span className="fileIcon" style={{ '--ink': colors[d.kind] }}>
                        <Icon />
                      </span>
                      <span>
                        <b>{d.title}</b>
                        <small>
                          {d.kind} <i /> {compact ? date(d.updated) : d.fields.reference || d.filename}
                        </small>
                      </span>
                    </button>
                  </td>
                  {!compact && <td>{d.fields.department || '—'}</td>}
                  <td className="optional">{d.confidence}%</td>
                  <td>
                    <Chip d={d} />
                  </td>
                  {!compact && <td className="optional">{date(d.updated)}</td>}
                  <td>
                    <ChevronRight size={16} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </div>
  );
}
function Mix({ docs, go }) {
  const rows = kinds
    .map((k) => [k, docs.filter((d) => d.kind === k).length])
    .filter((a) => a[1])
    .sort((a, b) => b[1] - a[1]);
  let a = 0;
  const stops = rows
    .map(([k, n]) => {
      let start = a;
      a += (360 * n) / docs.length;
      return colors[k] + ' ' + start + 'deg ' + a + 'deg';
    })
    .join(',');
  return (
    <section className="card mix">
      <header>
        <h2>Document types</h2>
      </header>
      <div className="mixbody">
        <div
          className="donut"
          style={{ background: stops ? 'conic-gradient(' + stops + ')' : '#e7ede9' }}
        >
          <div>
            <strong>{docs.length}</strong>
            <span>Documents</span>
          </div>
        </div>
        <div className="legend">
          {rows.map(([k, n]) => (
            <button key={k} onClick={() => go('Archive', k)}>
              <em style={{ background: colors[k] }} />
              {k}
              <b>{n}</b>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
function Stats({ docs, go }) {
  const pending = docs.filter((d) => d.state === 'review').length;
  return (
    <section className="stats card">
      {[
        [Files, 'Documents', docs.length, 'Archive', 'green'],
        [Clock3, 'Needs review', pending, 'Needs review', 'gold'],
        [BadgeCheck, 'Verified', docs.length - pending, 'Verified', 'blue'],
        [ScanLine, 'Avg. OCR confidence', avg(docs), 'Analytics', 'purple'],
      ].map(([Icon, t, n, to, col]) => (
        <button onClick={() => go(to)} key={t}>
          <span className={'tile ' + col}>
            <Icon />
          </span>
          <div>
            <span>{t}</span>
            <strong>{n}</strong>
          </div>
        </button>
      ))}
    </section>
  );
}
function Analytics({ docs, go }) {
  const [m, set] = state(null);
  effect(() => {
    fetch('/results.json')
      .then((r) => r.json())
      .then(set);
  }, []);
  return (
    <>
      <Stats docs={docs} go={go} />
      <div className="split">
        <section className="card report">
          <h2>Model evaluation</h2>
          <p>
            Controlled benchmark on 30 synthetic university scans. These results describe the included
            test set, not your archive.
          </p>
          {m && (
            <>
              {[
                ['Raw character error', m.rawCER],
                ['Cleaned character error', m.cer],
                ['Word error', m.wer],
                ['Field precision', m.fieldPrecision],
                ['Field recall', m.fieldRecall],
                ['Document classification', m.accuracy],
              ].map(([title, val]) => (
                <div key={title} className="bar">
                  <span>{title}</span>
                  <meter min="0" max="100" value={val} />
                  <b>{val}%</b>
                </div>
              ))}
              <p>
                Mean processing time was {m.meanMs} ms per page with a warm OCR worker. Search ranked the
                expected document first in {m.search} of {m.queries} sample queries, compared with{' '}
                {m.plain} without synonym expansion.
              </p>
            </>
          )}
          <h3>How to interpret the numbers</h3>
          <p>
            OCR confidence is an estimate from the recognizer. Character error uses edit distance against
            a known transcript. A high score can still hide a wrong digit or email address.
          </p>
        </section>
        <Mix docs={docs} go={go} />
      </div>
    </>
  );
}
function Review({ initial, exit, commit, remove, reader, admin, notify }) {
  const [d, set] = state(initial),
    [i, index] = state(0),
    [tab, choose] = state('Fields'),
    [zoom, scale] = state(1),
    [busy, lock] = state(false),
    [dirty, mark] = state(!initial.version && !initial.sample),
    [warn, ask] = state('');
  const area = ref(),
    p = d.pages[i],
    change = (patch) => {
      set({ ...d, ...patch });
      mark(true);
    };
  const joined = d.pages.map((x) => x.text).join('\n');
  const fill = () => {
    const prediction = classify(joined);
    change({ prediction, kind: prediction.kind, fields: extract(joined) });
    choose('Fields');
  };
  const update = (text) =>
    change({ pages: d.pages.map((item, j) => (i === j ? { ...item, text } : item)) });
  effect(() => {
    const fn = (e) => {
      if (dirty) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    addEventListener('beforeunload', fn);
    return () => removeEventListener('beforeunload', fn);
  }, [dirty]);
  async function save(state) {
    if (!d.title.trim()) return notify('Give the record a title first.');
    if (state === 'verified' && d.pages.some((p) => !p.text.trim()))
      return notify('Each page needs a transcript before verification.');
    lock(true);
    try {
      await commit({ ...d, state });
    } catch (e) {
      notify(errorText(e));
      lock(false);
    }
  }
  function locate(b) {
    choose('Text');
    setTimeout(() => {
      const a = area.current;
      if (!a) return;
      const j = a.value.indexOf(b.word);
      a.focus();
      if (j >= 0) {
        a.setSelectionRange(j, j + b.word.length);
        a.scrollTop = Math.max(0, a.value.slice(0, j).split('\n').length * 24 - 140);
      }
    }, 50);
  }
  return (
    <div className="reviewPage">
      <div className="reviewTop">
        <button
          className="link"
          disabled={busy}
          onClick={() => (dirty ? ask('Discard unsaved changes?') : exit())}
        >
          <ChevronLeft /> Back to archive
        </button>
        <div className="actions">
          {admin && d.version > 0 && (
            <button
              className="icon danger"
              aria-label="Remove record"
              disabled={busy}
              onClick={() =>
                ask(
                  d.sample
                    ? 'Reset sample to its original version?'
                    : 'Delete this record and its scans?',
                )
              }
            >
              <Trash2 />
            </button>
          )}
          <button className="soft" onClick={() => download(joined, d.title + '.txt', 'text/plain')}>
            <FileText />
            TXT
          </button>
          <button className="soft" onClick={() => pdfExport(d).catch((e) => notify(errorText(e)))}>
            <FileDown />
            Searchable PDF
          </button>
        </div>
      </div>
      <header className="heading">
        <div>
          <h1>{d.title || 'Untitled record'}</h1>
          <p>
            {d.sample ? 'Fictional sample' : d.filename} · {d.pages.length} page
            {d.pages.length === 1 ? '' : 's'} · {d.version ? 'Revision ' + d.version : 'Ready to review'}
          </p>
        </div>
        {!reader && (
          <div className="actions">
            <button className="soft" disabled={busy} onClick={() => save('review')}>
              Save for review
            </button>
            <button className="primary" disabled={busy} onClick={() => save('verified')}>
              <Check />
              Verify & save
            </button>
          </div>
        )}
      </header>
      <div className="reviewGrid">
        <section className="card viewer">
          <header>
            <div className="actions">
              <button
                className="icon"
                aria-label="Previous page"
                disabled={!i}
                onClick={() => index(i - 1)}
              >
                <ChevronLeft />
              </button>{' '}
              Page {i + 1} of {d.pages.length}
              <button
                className="icon"
                aria-label="Next page"
                disabled={i === d.pages.length - 1}
                onClick={() => index(i + 1)}
              >
                <ChevronRight />
              </button>
            </div>
            <div className="actions">
              <button
                className="icon"
                aria-label="Zoom out"
                disabled={zoom <= 1}
                onClick={() => scale(zoom - 0.25)}
              >
                <ZoomOut />
              </button>
              {zoom * 100}%
              <button
                className="icon"
                aria-label="Zoom in"
                disabled={zoom >= 2.5}
                onClick={() => scale(zoom + 0.25)}
              >
                <ZoomIn />
              </button>
            </div>
          </header>
          <div className="paper">
            <div style={{ width: zoom * 100 + '%' }}>
              <img src={p.image} alt={'Scan of page ' + (i + 1)} />
              {p.boxes.map((b, j) => (
                <button
                  key={j}
                  className="box"
                  onClick={() => locate(b)}
                  title={b.word + ' · ' + b.confidence + '%'}
                  style={{
                    left: b.x * 100 + '%',
                    top: b.y * 100 + '%',
                    height: b.h * 100 + '%',
                    width: b.w * 100 + '%',
                  }}
                />
              ))}
            </div>
          </div>
          <footer>
            <span>
              OCR confidence <b>{p.confidence}%</b>
            </span>
            <span>
              Skew detected <b>{p.angle}°</b>
            </span>
          </footer>
        </section>
        <section className="card inspector">
          <header className="tabs">
            {['Fields', 'Text', 'Model'].map((t) => (
              <button key={t} className={t === tab ? 'chosen' : ''} onClick={() => choose(t)}>
                {t === 'Text' ? 'Extracted text' : t}
              </button>
            ))}
          </header>
          <div className="formbody">
            {!!p.boxes.length && (
              <div className="alert">
                <TriangleAlert size={18} />
                <div>
                  <b>
                    {p.boxes.length} low-confidence {p.boxes.length === 1 ? 'word' : 'words'} on this page
                  </b>
                  <br />
                  Select an amber highlight to check the text.
                </div>
              </div>
            )}
            {tab === 'Fields' ? (
              <>
                <label>
                  Document title
                  <input
                    value={d.title}
                    maxLength={180}
                    readOnly={reader}
                    onChange={(e) => change({ title: e.target.value })}
                  />
                </label>
                <div className="two">
                  <label>
                    Document type
                    <select
                      value={d.kind}
                      disabled={reader}
                      onChange={(e) => change({ kind: e.target.value })}
                    >
                      {kinds.map((k) => (
                        <option key={k}>{k}</option>
                      ))}
                    </select>
                  </label>
                  {Object.entries(labels).map(([k, t]) => (
                    <label key={k} className={k === 'email' ? 'wide' : ''}>
                      {t}
                      <input
                        readOnly={reader}
                        value={d.fields[k] || ''}
                        maxLength="160"
                        placeholder="Not detected"
                        onChange={(e) => change({ fields: { ...d.fields, [k]: e.target.value } })}
                      />
                    </label>
                  ))}
                </div>
                <small>
                  Metadata changes do not overwrite the transcript. Check both tabs before verifying.
                </small>
              </>
            ) : tab === 'Text' ? (
              <>
                <label>
                  Page {i + 1} transcript
                  <textarea
                    value={p.text}
                    ref={area}
                    maxLength="50000"
                    readOnly={reader}
                    onChange={(e) => update(e.target.value)}
                  />
                </label>
                {!reader && (
                  <button
                    className="soft"
                    onClick={() => ask('Replace fields and type using the edited text?')}
                  >
                    <RefreshCw />
                    Re-extract fields
                  </button>
                )}
              </>
            ) : (
              <>
                <h2>{d.prediction.kind}</h2>
                <p>
                  Classifier score of {d.prediction.score}%. A TF-IDF model trained on 720 synthetic
                  phrases assigns a type from the complete transcript.
                </p>
                <h3>Words influencing this prediction</h3>
                <p>{d.prediction.keywords.join(', ') || 'No strong matches'}</p>
                <h3>Recognition pipeline</h3>
                <p>
                  The scanner estimates page tilt, normalizes uneven lighting and uses an English
                  Tesseract model. Words below 80% OCR confidence are marked in amber. The original
                  confidence stays visible after corrections.
                </p>
              </>
            )}
          </div>
        </section>
      </div>
      {warn && (
        <Modal title={warn} quit={() => ask('')}>
          <div className="actions">
            <button className="soft" onClick={() => ask('')}>
              Cancel
            </button>
            <button
              className="primary"
              onClick={() => {
                ask('');
                if (warn.startsWith('Discard')) exit();
                else if (warn.startsWith('Replace')) fill();
                else remove(d).catch((e) => notify(errorText(e)));
              }}
            >
              Confirm
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
function UsersView({ notify }) {
  const [people, set] = state([]),
    [log, events] = state([]);
  async function refresh() {
    set(await api('users'));
    events(await api('audit'));
  }
  effect(() => {
    refresh().catch((e) => notify(errorText(e)));
  }, []);
  async function add(e) {
    e.preventDefault();
    const form = e.currentTarget;
    try {
      await api('users', Object.fromEntries(new FormData(form)));
      form.reset();
      await refresh();
      notify('Account created');
    } catch (e) {
      notify(errorText(e));
    }
  }
  return (
    <div className="split">
      <section className="card report">
        <h2>Accounts</h2>
        {people.map((p) => (
          <div className="person" key={p.name}>
            <b>{p.name}</b>
            <span>{p.role}</span>
            <button
              className="soft"
              onClick={() =>
                api('users/' + p.name + '/toggle', {})
                  .then(refresh)
                  .catch((e) => notify(errorText(e)))
              }
            >
              {p.enabled ? 'Disable' : 'Enable'}
            </button>
          </div>
        ))}
        <h2>Recent activity</h2>
        {log.map((a) => (
          <p className="activity" key={a.id}>
            {date(a.at)} · {a.actor} · {a.action} · {a.doc.slice(0, 10)}
          </p>
        ))}
        {!log.length && <p>Saved changes will appear here.</p>}
      </section>
      <section className="card report">
        <h2>New account</h2>
        <form onSubmit={add}>
          <Credentials />
          <label>
            Role
            <select name="role">
              <option>Reader</option>
              <option>Editor</option>
              <option>Admin</option>
            </select>
          </label>
          <button className="primary">
            <Plus />
            Create account
          </button>
        </form>
        <p>
          Readers see verified records. Editors can upload and verify. Administrators can also delete
          records and manage access.
        </p>
      </section>
    </div>
  );
}
function App() {
  const [session, changeSession] = state(null),
    [all, setDocs] = state([]),
    [view, setView] = state('Overview'),
    [query, setQ] = state(''),
    [type, setType] = state(''),
    [sort, order] = state('Recent');
  const [record, setRecord] = state(null),
    [modal, show] = state(''),
    [notice, tell] = state(''),
    [menu, expand] = state(false),
    [samples, include] = state(localStorage.getItem('dmHideSamples') !== 'yes');
  const [fatal, block] = state(''),
    [loading, wait] = state(false),
    timer = ref(),
    search = ref();
  const user = session?.user,
    reader = user?.role === 'Reader',
    admin = user?.role === 'Admin';
  function notify(s) {
    tell(s);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => tell(''), 5400);
  }
  async function load(s) {
    const [docs, seed] = await Promise.all([
      api('docs'),
      fetch('/samples/index.json').then((r) => r.json()),
    ]);
    const ids = new Set(docs.map((d) => d.id));
    setDocs(
      [
        ...docs,
        ...seed.filter((d) => !ids.has(d.id) && (s.user.role !== 'Reader' || d.state === 'verified')),
      ].sort((a, b) => b.updated.localeCompare(a.updated)),
    );
  }
  async function init() {
    try {
      const s = await api('session');
      if (s.user) await load(s);
      changeSession(s);
      block('');
    } catch (e) {
      block(errorText(e));
    }
  }
  effect(() => {
    init();
  }, []);
  effect(() => {
    const f = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k' && search.current) {
        e.preventDefault();
        search.current.focus();
      }
    };
    addEventListener('keydown', f);
    return () => removeEventListener('keydown', f);
  }, []);
  function go(name, k = '') {
    setRecord(null);
    setQ('');
    setType(k);
    order('Recent');
    setView(name);
    expand(false);
    window.scrollTo(0, 0);
  }
  async function open(d) {
    wait(true);
    try {
      setRecord(
        d.version ? await api('docs/' + d.id) : await (await fetch('/samples/' + d.id + '.json')).json(),
      );
      window.scrollTo(0, 0);
    } catch (e) {
      notify(errorText(e));
    } finally {
      wait(false);
    }
  }
  async function commit(d) {
    const summary = await api('docs/' + d.id, d, 'PUT');
    setDocs([summary, ...all.filter((x) => x.id !== summary.id)]);
    go('Archive');
    notify(d.state === 'verified' ? 'Record verified and saved' : 'Saved for review');
  }
  async function remove(d) {
    await api('docs/' + d.id + '?version=' + d.version, null, 'DELETE');
    await load(session);
    go('Archive');
    notify(d.sample ? 'Sample reset' : 'Record removed');
  }
  if (fatal)
    return (
      <div className="gate">
        <section className="login">
          <Logo />
          <h2>Could not open the workspace</h2>
          <p>{fatal}</p>
          <button className="primary" onClick={init}>
            Try again
          </button>
        </section>
      </div>
    );
  if (!session)
    return (
      <div className="gate">
        <LoaderCircle className="spin" />
      </div>
    );
  if (!user) return <Gate setup={session.setup} refresh={init} />;
  const docs = all.filter((d) => samples || !d.sample),
    pending = docs.filter((d) => d.state === 'review').length;
  const nav = [
    ['Overview', LayoutDashboard],
    ['Archive', Files],
    ...(!reader ? [['Needs review', Clock3]] : []),
    ['Verified', BadgeCheck],
  ];
  const tools = [
    ['Analytics', ChartNoAxesCombined],
    ...(admin && !session.cloud ? [['Manage access', Users]] : []),
  ];
  const list = rank(
    docs.filter(
      (d) =>
        (!type || d.kind === type) &&
        (view !== 'Needs review' || d.state === 'review') &&
        (view !== 'Verified' || d.state === 'verified'),
    ),
    query,
  );
  if (sort === 'Title') list.sort((a, b) => a.title.localeCompare(b.title));
  if (sort === 'Confidence') list.sort((a, b) => a.confidence - b.confidence);
  const overview = view === 'Overview',
    results = ['Archive', 'Needs review', 'Verified'].includes(view);
  const navButtons = (rows) =>
    rows.map(([name, Icon]) => (
      <button key={name} className={view === name ? 'active' : ''} onClick={() => go(name)}>
        <Icon />
        {name}
        {name === 'Needs review' && pending > 0 && <b>{pending}</b>}
      </button>
    ));
  const changeSamples = () => {
    include(!samples);
    localStorage.setItem('dmHideSamples', samples ? 'yes' : 'no');
  };
  return (
    <>
      {!record && (
        <>
          <aside className={menu ? 'open' : ''}>
            <Logo />
            <div className="navTitle">Workspace</div>
            {navButtons(nav)}
            <div className="navTitle">Tools</div>
            {navButtons(tools)}
            <div className="spacer" />
            <button onClick={() => show('help')}>
              <CircleHelp />
              User guide
            </button>
            <div className="account">
              <span>{user.name[0].toUpperCase()}</span>
              <div>
                <b>{user.name}</b>
                <small>{session.cloud ? 'Private workspace' : user.role}</small>
              </div>
              {!session.cloud && (
                <button
                  className="icon"
                  aria-label="Sign out"
                  onClick={async () => {
                    await api('logout', {});
                    setDocs([]);
                    go('Overview');
                    await init();
                  }}
                >
                  <LogOut />
                </button>
              )}
            </div>
          </aside>
          {menu && <button className="backdrop" onClick={() => expand(false)} aria-label="Close menu" />}
        </>
      )}
      <main className={record ? 'full' : 'app'}>
        {record ? (
          <Review
            initial={record}
            exit={() => setRecord(null)}
            commit={commit}
            remove={remove}
            reader={reader}
            admin={admin}
            notify={notify}
          />
        ) : (
          <>
            <div className="top">
              <button className="icon hamburger" aria-label="Menu" onClick={() => expand(true)}>
                <Menu />
              </button>
              <div className="search">
                <Search />
                <input
                  aria-label="Search records"
                  placeholder="Search by keyword, name or registration number"
                  ref={search}
                  value={query}
                  onChange={(e) => {
                    setQ(e.target.value);
                    if (!results) setView('Archive');
                  }}
                />
                {query ? (
                  <button className="icon" aria-label="Clear search" onClick={() => setQ('')}>
                    <X />
                  </button>
                ) : (
                  <kbd>Ctrl K</kbd>
                )}
              </div>
              <span className="private">
                <LockKeyhole />
                {session.cloud ? 'Private workspace' : 'Local workspace'}
              </span>
              <button className="icon help" aria-label="User guide" onClick={() => show('help')}>
                <CircleHelp />
              </button>
            </div>
            <div className="content">
              <header className="heading">
                <div>
                  <h1>
                    {overview ? 'Archive overview' : view === 'Archive' ? 'Document archive' : view}
                  </h1>
                  <p>
                    {overview
                      ? 'Your university records at a glance.'
                      : results
                        ? list.length + ' matching document' + (list.length === 1 ? '' : 's')
                        : view === 'Analytics'
                          ? 'Archive statistics and benchmark results.'
                          : 'Local accounts and recent changes.'}
                  </p>
                </div>
                {view !== 'Manage access' && (
                  <div className="actions">
                    {results && (
                      <button className="soft" onClick={() => csv(list)} disabled={!list.length}>
                        <Download />
                        CSV
                      </button>
                    )}
                    {!reader && (
                      <button className="primary" onClick={() => show('upload')}>
                        <Upload />
                        Upload document
                      </button>
                    )}
                  </div>
                )}
              </header>
              {overview && (
                <>
                  <Stats docs={docs} go={go} />
                  <div className="split">
                    <section className="card recent">
                      <header>
                        <h2>Recent documents</h2>
                        <button className="link" onClick={() => go('Archive')}>
                          View all
                        </button>
                      </header>
                      <Table docs={docs.slice(0, 6)} open={open} compact />
                    </section>
                    <div className="rail">
                      <Mix docs={docs} go={go} />
                      {!reader && (
                        <section className="queue">
                          <div>
                            <h2>Review queue</h2>
                            <p>
                              {pending
                                ? pending +
                                  ' document' +
                                  (pending > 1 ? 's' : '') +
                                  ' awaiting verification.'
                                : 'All caught up.'}
                            </p>
                            <button onClick={() => go('Needs review')}>Open queue</button>
                          </div>
                          <div className="stamp">
                            <ScanText strokeWidth={1.1} />
                          </div>
                        </section>
                      )}
                    </div>
                  </div>
                </>
              )}
              {results && (
                <section className="card">
                  <header className="filters">
                    <div className="actions">
                      <SlidersHorizontal size={17} />
                      <select
                        aria-label="Document type"
                        value={type}
                        onChange={(e) => setType(e.target.value)}
                      >
                        <option value="">All types</option>
                        {kinds.map((k) => (
                          <option key={k}>{k}</option>
                        ))}
                      </select>
                    </div>
                    <select
                      value={sort}
                      aria-label="Sort results"
                      onChange={(e) => order(e.target.value)}
                    >
                      <option value="Recent">{query ? 'Best match' : 'Recently updated'}</option>
                      <option value="Title">Title A–Z</option>
                      <option value="Confidence">Lowest confidence</option>
                    </select>
                  </header>
                  <Table docs={list} open={open} />
                </section>
              )}
              {view === 'Analytics' && <Analytics docs={docs} go={go} />}
              {view === 'Manage access' && <UsersView notify={notify} />}
              {view !== 'Manage access' && (
                <div className="foot">
                  <span>
                    <GraduationCap />
                    {samples ? 'Includes fictional university samples' : 'Showing your own documents'}
                  </span>
                  <button className="link" onClick={changeSamples}>
                    {samples ? 'Hide samples' : 'Show samples'}
                  </button>
                </div>
              )}
            </div>
          </>
        )}
      </main>
      {loading && (
        <div className="toast">
          <LoaderCircle className="spin" />
          Opening document
        </div>
      )}
      {notice && (
        <div className="toast" role="status">
          {notice}
          <button className="icon" aria-label="Dismiss" onClick={() => tell('')}>
            <X />
          </button>
        </div>
      )}
      {modal === 'upload' && (
        <Uploader
          cloud={session.cloud}
          quit={() => show('')}
          ready={(d) => {
            show('');
            setRecord(d);
            window.scrollTo(0, 0);
          }}
        />
      )}
      {modal === 'help' && (
        <Modal title="Using DocuMind" quit={() => show('')}>
          <div className="guide">
            <h3>Import a record</h3>
            <p>
              Use a clear English scan with a single text column. A multi-page PDF becomes one record.
              Save separate forms individually for separate metadata.
            </p>
            <h3>Review the transcription</h3>
            <p>
              Open the scholarship sample and select the highlighted email. Compare the scan with the
              text, correct errors and re-extract fields. Verify each page before saving.
            </p>
            <h3>Find a document</h3>
            <p>
              Try “show me the exam timetable”, a student ID or an exact reference. BM25 ranking uses
              keywords, prefixes and a small university synonym list.
            </p>
            <h3>Privacy and export</h3>
            <p>
              {session.cloud
                ? 'Saved scans and metadata go to this private account.'
                : 'Local readers see verified records. Editors can also access the review queue.'}{' '}
              Only use documents you have permission to process. A searchable PDF pairs each scan with its
              edited transcript.
            </p>
            <a href="/licenses.txt" target="_blank" rel="noreferrer">
              Software licences
            </a>
          </div>
        </Modal>
      )}
    </>
  );
}
createRoot(document.getElementById('root')).render(<App />);
