/* Simulated TTD booking pages for automated tests (fictional data only).
 * Configuration comes from window.__CFG (injected by the test server).
 * The app records its React state in window.__store so tests can assert what
 * the site itself would submit.
 */
import React, { useState, useEffect, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { createPortal } from 'react-dom';

const cfg = Object.assign({
  tickets: 3, showCount: true, variant: 'custom', floatingName: true, idGate: 'disabled',
  delayRowsMs: 0, spaStep: false, prefill: {}, rerenderAfterFirstRow: false, captcha: false, declaration: false,
  idOptions: ['Passport', 'Aadhaar'], genderOptions: ['Male', 'Female', 'Transgender'], service: 'Special Entry Darshan',
  heading: 'Pilgrim Details', page: 'pilgrims', rerenderClearsLater: false,
}, window.__CFG || {});

const emptyRow = () => ({ name: '', age: '', gender: '', idType: '', idNumber: '' });
window.__store = { rows: [], continued: false, renders: 0 };

/* --- Custom dropdown (MUI-like: opens on mousedown, options in a portal) --- */
function CustomSelect({ id, label, value, options, onChange, openOn }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const [pos, setPos] = useState({ top: 0, left: 0, width: 160 });
  const toggle = () => {
    const r = ref.current.getBoundingClientRect();
    setPos({ top: r.bottom + 2, left: r.left, width: r.width });
    setOpen((o) => !o);
  };
  const handlers = openOn === 'click' ? { onClick: toggle } : { onMouseDown: (e) => { e.preventDefault(); toggle(); } };
  return (
    <div className="cs-root">
      <label id={id + '-label'} className={'float' + (value ? ' up' : '')}>{label}</label>
      <div ref={ref} role="combobox" tabIndex={0} aria-labelledby={id + '-label'} aria-expanded={open} aria-controls={open ? id + '-lb' : undefined}
        className="cs-trigger" {...handlers}
        onKeyDown={(e) => { if (e.key === 'ArrowDown' || e.key === 'Enter') { e.preventDefault(); if (!open) toggle(); } if (e.key === 'Escape') setOpen(false); }}>
        {value ? <span>{value}</span> : <span className="cs-placeholder">&#8203;</span>}
      </div>
      {open && createPortal(
        <ul role="listbox" id={id + '-lb'} className="cs-menu" style={{ position: 'fixed', top: pos.top, left: pos.left, minWidth: pos.width }}>
          {options.map((o) => <li role="option" key={o} aria-selected={o === value} onClick={() => { onChange(o); setOpen(false); }}>{o}</li>)}
        </ul>, document.body)}
    </div>
  );
}

/* --- react-select-like combo input (options have no ARIA role) --- */
function ComboSelect({ label, value, options, onChange, placeholder }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="field">
      <div className="caption">{label}</div>
      <div className="rs__container">
        <div className="rs__control" onMouseDown={(e) => { if (e.target.tagName !== 'INPUT') e.preventDefault(); setOpen((o) => !o); }}>
          <div className="rs__value-container">
            {value ? <div className="rs__single-value">{value}</div> : <div className="rs__placeholder">{placeholder || 'Select...'}</div>}
            <input role="combobox" aria-autocomplete="list" aria-expanded={open} readOnly value="" className="rs__input"
              onKeyDown={(e) => { if (e.key === 'ArrowDown') setOpen(true); }} />
          </div>
        </div>
        {open && <div className="rs__menu">{options.map((o) => <div key={o} className="rs__option" onClick={() => { onChange(o); setOpen(false); }}>{o}</div>)}</div>}
      </div>
    </div>
  );
}

function NativeSelect({ id, label, value, options, onChange }) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">Select</option>
        {options.map((o) => <option key={o} value={o}>{o}</option>)}
      </select>
    </div>
  );
}

function TextField({ id, label, value, onChange, floating, disabled, maxLength, inputMode }) {
  if (floating) {
    // Floating label: no placeholder, label not linked by "for".
    return (
      <div className={'fl-wrap' + (value ? ' has' : '')}>
        <input value={value} disabled={disabled} maxLength={maxLength} inputMode={inputMode} onChange={(e) => onChange(e.target.value)} />
        <span className="fl-label">{label}</span>
      </div>
    );
  }
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input id={id} value={value} disabled={disabled} maxLength={maxLength} inputMode={inputMode} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

function Row({ i, row, set }) {
  const v = cfg.variant;
  const sel = (key, label, options, extra) => {
    if (v === 'native') return <NativeSelect id={`${key}-${i}`} label={label} value={row[key]} options={options} onChange={(x) => set(key, x)} />;
    if (v === 'combo') return <ComboSelect label={label} value={row[key]} options={options} onChange={(x) => set(key, x)} placeholder={`Select ${label}`} />;
    return <CustomSelect id={`${key}-${i}`} label={label} value={row[key]} options={options} onChange={(x) => set(key, x)} openOn={extra} />;
  };
  const gateOk = row.idType === 'Aadhaar' || row.idType === cfg.idOptions.find((o) => /aadha?ar/i.test(o));
  return (
    <div className="pilgrim-row" data-testid={`row-${i}`}>
      <div className="row-title">Pilgrim {i + 1}</div>
      <div className="grid">
        <TextField id={`name-${i}`} label="Name" value={row.name} floating={cfg.floatingName} onChange={(x) => set('name', x)} />
        <TextField id={`age-${i}`} label="Age" value={row.age} inputMode="numeric" maxLength={3} onChange={(x) => set('age', x.replace(/\D/g, ''))} />
        {sel('gender', 'Gender', cfg.genderOptions, 'click')}
        {sel('idType', 'Photo ID Proof', cfg.idOptions, 'mousedown')}
        {(cfg.idGate !== 'hidden' || row.idType) &&
          <TextField id={`idn-${i}`} label="Photo ID Number" value={row.idNumber} maxLength={12} inputMode="numeric"
            disabled={cfg.idGate === 'disabled' && !row.idType} onChange={(x) => set('idNumber', gateOk ? x.replace(/\D/g, '') : x)} />}
      </div>
    </div>
  );
}

function TableForm({ rows, setField }) {
  return (
    <table className="ptable">
      <thead><tr><th>S.No</th><th>Name</th><th>Age</th><th>Gender</th><th>Photo ID Proof</th><th>Photo ID Number</th></tr></thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={i}>
            <td>{i + 1}</td>
            <td><input value={r.name} onChange={(e) => setField(i, 'name', e.target.value)} /></td>
            <td><input value={r.age} onChange={(e) => setField(i, 'age', e.target.value)} /></td>
            <td><select value={r.gender} onChange={(e) => setField(i, 'gender', e.target.value)}><option value="">--Select--</option>{cfg.genderOptions.map((o) => <option key={o}>{o}</option>)}</select></td>
            <td><select value={r.idType} onChange={(e) => setField(i, 'idType', e.target.value)}><option value="">--Select--</option>{cfg.idOptions.map((o) => <option key={o}>{o}</option>)}</select></td>
            <td><input value={r.idNumber} disabled={!r.idType} onChange={(e) => setField(i, 'idNumber', e.target.value.replace(/\D/g, ''))} /></td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function PilgrimForm() {
  const [rows, setRows] = useState(() => Array.from({ length: cfg.tickets }, (_, i) => Object.assign(emptyRow(), cfg.prefill[i] || {})));
  const [shown, setShown] = useState(cfg.delayRowsMs ? 0 : cfg.tickets);
  const [formKey, setFormKey] = useState(0);
  const [agree, setAgree] = useState(false);
  const remounted = useRef(false);
  window.__store.rows = rows;
  window.__store.formKey = formKey;
  useEffect(() => {
    if (!cfg.delayRowsMs || shown >= cfg.tickets) return;
    const t = setTimeout(() => setShown((s) => s + 1), cfg.delayRowsMs);
    return () => clearTimeout(t);
  }, [shown]);
  const setField = (i, k, v) => setRows((rs) => rs.map((r, j) => (j === i ? Object.assign({}, r, { [k]: v }) : r)));
  useEffect(() => {
    // Re-render (remount every row, new DOM nodes) once the first row is complete.
    const r = rows[0];
    if (cfg.rerenderAfterFirstRow && !remounted.current && r.name && r.age && r.gender && r.idType && r.idNumber.length === 12) {
      remounted.current = true;
      setTimeout(() => setFormKey((k) => k + 1), 50);
    }
  }, [rows]);
  window.__remount = () => setFormKey((k) => k + 1);
  return (
    <div className="page">
      {cfg.service && <h3 className="service-title">{cfg.service}</h3>}
      <h2>{cfg.heading}</h2>
      {cfg.showCount && <div className="summary"><span>No. of Tickets</span> : <b>{cfg.tickets}</b></div>}
      {cfg.variant === 'table'
        ? <TableForm rows={rows.slice(0, shown)} setField={setField} />
        : <div key={formKey} className="rows">{rows.slice(0, shown).map((r, i) => <Row key={i} i={i} row={r} set={(k, v) => setField(i, k, v)} />)}</div>}
      <div className="contact"><h4>Contact details</h4>
        <label htmlFor="email">Email</label><input id="email" defaultValue="" />
      </div>
      {cfg.captcha && <div className="captcha-box"><img alt="captcha" src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" width="120" height="40" /><input name="captchaText" placeholder="Enter captcha" /></div>}
      {cfg.declaration && <label className="decl"><input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} /> I declare that the details given are true</label>}
      <div className="nav">
        <button type="button" onClick={() => history.back()}>Back</button>
        <button type="button" className="cta" onClick={() => { window.__store.continued = true; window.__setStep && window.__setStep('review'); }}>Continue</button>
      </div>
    </div>
  );
}

function SlotStep({ onNext }) {
  return (
    <div className="page">
      <h2>Select Slot</h2>
      <div className="summary"><label htmlFor="cnt">No. of Persons</label>
        <select id="cnt" defaultValue={String(cfg.tickets)}><option>1</option><option>2</option><option>3</option></select></div>
      <button type="button" className="cta" id="slotNext" onClick={onNext}>Next</button>
    </div>
  );
}

function ProfilePage() {
  return (
    <div className="page"><h2>My Profile</h2>
      <div className="field"><label htmlFor="pn">Name</label><input id="pn" /></div>
      <div className="field"><label htmlFor="pa">Age</label><input id="pa" /></div>
      <NativeSelect id="pg" label="Gender" value="" options={['Male', 'Female']} onChange={() => {}} />
      <NativeSelect id="pt" label="Photo ID Proof" value="" options={['Passport', 'Aadhaar']} onChange={() => {}} />
      <div className="field"><label htmlFor="pi">Photo ID Number</label><input id="pi" /></div>
    </div>
  );
}

function LoginPage() {
  return (
    <div className="page"><h2>Login</h2>
      <div className="field"><label htmlFor="mob">Mobile Number</label><input id="mob" /></div>
      <div className="field"><label htmlFor="otp">Enter OTP</label><input id="otp" name="otp" /></div>
      <div className="field"><label htmlFor="pw">Password</label><input id="pw" type="password" /></div>
    </div>
  );
}

function PaymentPage() {
  return (
    <div className="page"><h2>Payment</h2>
      <div className="field"><label htmlFor="nm">Name</label><input id="nm" /></div>
      <div className="field"><label htmlFor="ag">Age</label><input id="ag" /></div>
      <NativeSelect id="gg" label="Gender" value="" options={['Male', 'Female']} onChange={() => {}} />
      <NativeSelect id="tt" label="Photo ID Proof" value="" options={['Passport', 'Aadhaar']} onChange={() => {}} />
      <div className="field"><label htmlFor="cn">Card Number</label><input id="cn" name="cardnumber" autoComplete="cc-number" /></div>
    </div>
  );
}

function App() {
  const [step, setStep] = useState(cfg.spaStep ? 'slot' : 'pilgrims');
  window.__setStep = setStep;
  window.__store.renders++;
  if (cfg.page === 'profile') return <ProfilePage />;
  if (cfg.page === 'login') return <LoginPage />;
  if (cfg.page === 'payment') return <PaymentPage />;
  if (step === 'slot') return <SlotStep onNext={() => setStep('pilgrims')} />;
  if (step === 'review') return <div className="page"><h2>Review booking</h2><p>Review page</p></div>;
  return <PilgrimForm />;
}

createRoot(document.getElementById('root')).render(<App />);
