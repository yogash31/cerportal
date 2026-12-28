import { useEffect, useRef, useState } from 'react';
import { Routes, Route, Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import QrScanner from 'qr-scanner';
import { api, pdfUrl } from './api';

const BRAND = { name: 'Your Company', logo: 'YC', contact: 'hello@yourcompany.com | +91 00000 00000' };
const day = (d) => (d ? new Date(d).toLocaleDateString('en-GB') : '-');

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/verify/:id" element={<Verify />} />
      <Route path="/login" element={<Login />} />
      <Route path="/admin" element={sessionStorage.getItem('token') ? <Admin /> : <Navigate to="/login" />} />
      <Route path="*" element={<Navigate to="/" />} />
    </Routes>
  );
}

function Header() {
  return (
    <header>
      <Link to="/" className="brand"><b>{BRAND.logo}</b> {BRAND.name}</Link>
      <nav>
        <a href="/">Home</a><a href="/#about">About</a><a href="/#programs">Programs</a>
        <a href="/#verify">Verify</a><a href="/#contact">Contact</a><Link to="/login">Admin Login</Link>
      </nav>
    </header>
  );
}

function Scanner({ onResult }) {
  const video = useRef();
  const [error, setError] = useState('');
  useEffect(() => {
    const scanner = new QrScanner(video.current, (r) => onResult(r.data), { returnDetailedScanResult: true });
    scanner.start().catch(() => setError('Camera unavailable. Allow access and use HTTPS or localhost.'));
    return () => scanner.destroy();
  }, []);
  return <><video ref={video} />{error && <p className="error">{error}</p>}</>;
}

function Home() {
  const [id, setId] = useState('');
  const [scan, setScan] = useState(false);
  const [stats, setStats] = useState({});
  const go = useNavigate();
  useEffect(() => { api('/stats').then(setStats).catch(() => {}); }, []);
  const open = (value) => {
    const code = value.trim().split('/').filter(Boolean).pop();
    if (code) go(`/verify/${encodeURIComponent(code.toUpperCase())}`);
  };
  return (
    <>
      <Header />
      <section className="hero" id="verify">
        <h1>Check that a certificate is genuine</h1>
        <p>Enter the certificate ID or scan its QR code.</p>
        <div className="row">
          <input aria-label="Certificate ID" placeholder="CERT-2026-0001-K7P4" value={id}
            onChange={(e) => setId(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && open(id)} />
          <button onClick={() => open(id)}>Verify</button>
          <button className="alt" onClick={() => setScan(!scan)}>{scan ? 'Stop camera' : 'Scan QR'}</button>
        </div>
        {scan && <Scanner onResult={open} />}
      </section>
      <div className="cards">
        <div><strong>{stats.students ?? '-'}</strong>Students</div>
        <div><strong>{stats.certificates ?? '-'}</strong>Certificates</div>
      </div>
      <section id="about"><h2>About</h2><p>We issue project certificates that students and employers can check online at any time.</p></section>
      <section id="programs"><h2>Programs</h2><p>Internships, industry projects and skill training. Replace this with your program list.</p></section>
      <footer id="contact">{BRAND.name}<br />{BRAND.contact}</footer>
    </>
  );
}

function Verify() {
  const { id } = useParams();
  const [data, setData] = useState();
  const [error, setError] = useState('');
  useEffect(() => { setData(); setError(''); api(`/verify/${id}`).then(setData).catch((e) => setError(e.message)); }, [id]);
  const rows = (items) => <dl>{items.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v || '-'}</dd></div>)}</dl>;
  if (error) return <><Header /><main><p className="error">{error}</p></main></>;
  if (!data) return <><Header /><main>Checking certificate...</main></>;
  if (data.status === 'NOT FOUND') return <><Header /><main><h2>Certificate not found</h2><p>Check the ID: {id}</p></main></>;
  const { student: s, project: p, certificate: c } = data;
  const valid = c.status === 'VALID';
  return (
    <>
      <Header />
      <main>
        <p className={`badge ${c.status}`}>{valid ? '✓ VALID' : `REVOKED on ${day(c.revokedAt)}`}</p>
        <h2>Student</h2>
        {s.photoURL && <img className="photo" src={s.photoURL} alt={s.name} />}
        {rows([['Name', s.name], ['Student ID', s.studentId], ['College', s.college], ['Department', s.department]])}
        <h2>Project</h2>
        {rows([['Project ID', p.projectId], ['Title', p.title], ['Description', p.description], ['Technologies', p.technologies], ['Start', day(p.startDate)], ['End', day(p.endDate)], ['Duration', p.duration], ['Grade', p.grade], ['Mentor', p.mentorName]])}
        <h2>Certificate</h2>
        {rows([['Certificate ID', c.certificateId], ['Title', c.certificateTitle], ['Issue date', day(c.issueDate)], ['Status', c.status]])}
        {valid && <><iframe title="Certificate" src={pdfUrl(id)} /><a className="btn" href={pdfUrl(id, true)}>Download PDF</a></>}
      </main>
    </>
  );
}

function Login() {
  const go = useNavigate();
  const [error, setError] = useState('');
  async function submit(e) {
    e.preventDefault();
    try {
      const { token } = await api('/admin/login', { method: 'POST', body: Object.fromEntries(new FormData(e.target)) });
      sessionStorage.setItem('token', token);
      go('/admin');
    } catch (err) { setError(err.message); }
  }
  return (
    <>
      <Header />
      <form className="panel narrow" onSubmit={submit}>
        <h2>Admin login</h2>
        <label>Email<input name="email" type="email" required /></label>
        <label>Password<input name="password" type="password" required /></label>
        {error && <p className="error">{error}</p>}
        <button>Log in</button>
      </form>
    </>
  );
}

// [name, label, type, required]
const STUDENT = [['name', 'Student name', 'text', 1], ['email', 'Email', 'email', 1], ['college', 'College / Institution'], ['department', 'Course / Department']];
const PROJECT = [['title', 'Project title', 'text', 1], ['description', 'Description', 'area', 1], ['technologies', 'Technologies used'], ['startDate', 'Start date', 'date', 1], ['endDate', 'End date', 'date', 1], ['grade', 'Grade / Performance'], ['mentorName', 'Mentor name']];
const CERT = [['certificateTitle', 'Certificate title', 'text', 1], ['issueDate', 'Issue date', 'date', 1]];

function StudentForm({ mode, student, project, onClose, onSaved }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [dates, setDates] = useState({ startDate: project?.startDate, endDate: project?.endDate });
  const days = Math.round((new Date(dates.endDate) - new Date(dates.startDate)) / 864e5) + 1;
  const values = { ...student, ...project };
  const fields = (list) => list.map(([name, label, type = 'text', req]) => (
    <label key={name}>{label}{req ? ' *' : ''}
      {type === 'area'
        ? <textarea name={name} required defaultValue={values[name]} maxLength="1000" />
        : <input name={name} type={type} required={!!req} defaultValue={values[name]} maxLength="120"
            onChange={type === 'date' ? (e) => setDates((d) => ({ ...d, [name]: e.target.value })) : undefined} />}
    </label>
  ));
  async function submit(e) {
    e.preventDefault();
    setBusy(true); setError('');
    const body = new FormData(e.target);
    if (mode === 'edit') body.set('projectId', project?.projectId || '');
    if (mode === 'project') body.set('studentId', student.studentId);
    try {
      const result = await api(mode === 'edit' ? `/students/${student.studentId}` : '/students', { method: mode === 'edit' ? 'PUT' : 'POST', body });
      onSaved(result);
    } catch (err) { setError(err.message); setBusy(false); }
  }
  return (
    <div className="overlay">
      <form className="panel" onSubmit={submit}>
        <h2>{mode === 'edit' ? 'Edit record' : mode === 'project' ? `New project for ${student.name}` : 'Add student'}</h2>
        {mode !== 'project' && <fieldset><legend>Student</legend>{fields(STUDENT)}
          <label>Photo (JPG or PNG, under 2 MB){mode === 'add' ? ' *' : ''}<input name="photo" type="file" accept="image/png,image/jpeg" required={mode === 'add'} /></label>
        </fieldset>}
        <fieldset><legend>Project</legend>{fields(PROJECT)}<p>Duration: {days > 0 ? `${days} days` : '-'}</p></fieldset>
        {mode !== 'edit' && <fieldset><legend>Certificate</legend>{fields(CERT)}
          <label>Template<select name="templateId"><option value="classic">Classic navy</option><option value="modern">Modern ivory</option></select></label>
          <p>Signature and seal come from backend settings.</p>
        </fieldset>}
        {error && <p className="error">{error}</p>}
        <div className="row">
          <button disabled={busy}>{busy ? 'Working...' : mode === 'edit' ? 'Save changes' : 'Generate'}</button>
          <button type="button" className="alt" onClick={onClose} disabled={busy}>Cancel</button>
        </div>
      </form>
    </div>
  );
}

function Admin() {
  const [tab, setTab] = useState('dashboard');
  const [stats, setStats] = useState();
  const [list, setList] = useState([]);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState();
  const [form, setForm] = useState();
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const go = useNavigate();

  const load = async () => {
    const [d, s] = await Promise.all([api('/dashboard'), api('/students')]);
    setStats(d); setList(s);
  };
  const run = async (fn, message) => {
    setBusy(true); setNote('');
    try { await fn(); setNote(message || ''); } catch (e) { setNote(e.message); }
    setBusy(false);
  };
  const view = async (id) => setSelected(await api(`/students/${id}`));
  useEffect(() => { run(load); }, []);

  const act = (cert, action) => {
    if (action === 'revoke' && !confirm(`Revoke ${cert.certificateId}? This cannot be undone.`)) return;
    run(async () => {
      try { await api(`/certificates/${cert.certificateId}/${action}`, { method: 'POST' }); }
      finally { await view(cert.studentId); await load(); }
    }, action === 'send' ? 'Email sent' : 'Certificate revoked');
  };
  const remove = (s) => {
    if (!confirm(`Delete ${s.name}? Their certificates will be revoked.`)) return;
    run(async () => { await api(`/students/${s.studentId}`, { method: 'DELETE' }); setSelected(); await load(); }, 'Student deleted');
  };
  const matches = list.filter((s) => [s.name, s.studentId, ...s.projectIds].join(' ').toLowerCase().includes(query.toLowerCase()));

  return (
    <div className="admin">
      <aside>
        <b>{BRAND.name}</b>
        <button onClick={() => setTab('dashboard')}>Dashboard</button>
        <button onClick={() => setTab('students')}>Students</button>
        <button onClick={() => { sessionStorage.clear(); go('/'); }}>Log out</button>
      </aside>
      <main>
        <div className="row"><h1>{tab === 'dashboard' ? 'Dashboard' : 'Students'}</h1><button onClick={() => setForm({ mode: 'add' })}>Add student</button></div>
        {(busy || note) && <p className="note" role="status">{busy ? 'Loading...' : note}</p>}
        {tab === 'dashboard' && stats && <>
          <div className="cards">
            {['students', 'projects', 'certificates', 'valid', 'revoked'].map((k) => <div key={k}><strong>{stats[k]}</strong>{k}</div>)}
          </div>
          <h2>Recent registrations</h2>
          {stats.recent.map((s) => <p key={s.studentId}>{s.name}, {s.studentId}, {day(s.createdAt)}</p>)}
        </>}
        {tab === 'students' && <>
          <input placeholder="Search name, student ID or project ID" value={query} onChange={(e) => setQuery(e.target.value)} />
          <div className="scroll"><table>
            <thead><tr><th>ID</th><th>Name</th><th>Email</th><th></th></tr></thead>
            <tbody>{matches.map((s) => <tr key={s.studentId}><td>{s.studentId}</td><td>{s.name}</td><td>{s.email}</td>
              <td><button onClick={() => run(() => view(s.studentId))}>View</button> <button className="danger" onClick={() => remove(s)}>Delete</button></td></tr>)}</tbody>
          </table></div>
          {!matches.length && !busy && <p>No students found.</p>}
        </>}
        {selected && <section className="panel">
          <div className="row">
            <h2>{selected.student.name} ({selected.student.studentId})</h2>
            <button onClick={() => setForm({ mode: 'project', student: selected.student })}>Add project</button>
            <button className="alt" onClick={() => setSelected()}>Close</button>
          </div>
          <p>{selected.student.email}, {selected.student.college || 'No college'}, {selected.student.department || 'No department'}</p>
          {selected.certificates.map((c) => {
            const p = selected.projects.find((x) => x.projectId === c.projectId);
            return <article key={c.certificateId}>
              <h3>{p?.title} ({c.projectId})</h3>
              <p>{c.certificateId} <span className={`badge ${c.status}`}>{c.status}</span></p>
              <p>Email: {c.emailStatus}</p>
              {c.status === 'VALID' && <iframe title={c.certificateId} src={`${pdfUrl(c.certificateId)}?v=${c.version}`} />}
              <div className="row">
                {c.status === 'VALID' && <>
                  <a className="btn" href={pdfUrl(c.certificateId, true)}>Download</a>
                  <a className="btn" href={pdfUrl(c.certificateId)} target="_blank" rel="noreferrer">Open to print</a>
                  <button disabled={busy} onClick={() => act(c, 'send')}>Send certificate</button>
                  <button className="danger" disabled={busy} onClick={() => act(c, 'revoke')}>Revoke</button>
                </>}
                <button className="alt" onClick={() => setForm({ mode: 'edit', student: selected.student, project: p })}>Edit</button>
              </div>
            </article>;
          })}
        </section>}
      </main>
      {form && <StudentForm {...form} onClose={() => setForm()} onSaved={(r) => {
        setForm(); setTab('students');
        run(async () => { await view(r.studentId); await load(); }, 'Saved');
      }} />}
    </div>
  );
}
