/* Replica of the live "Seva Electronic DIP" form (inspected 19 Dec 2026): read-only text inputs
 * that open <li class="_36WbrG_listItem"> lists, list items that accept only real (trusted)
 * clicks, Photo ID Proof disabled until Age is entered, Photo ID Number disabled until a proof
 * is chosen, General Details above Pilgrim Details, "This field is required" on blur, and
 * optional "Auto" badges like the other autofill extension the user has installed. */
import React, { useState, useEffect, useRef } from 'react';
import { createRoot } from 'react-dom/client';

const cfg = Object.assign({ persons: 1, badges: true, countryPrefill: 'India', listAlways: false }, window.__CFG || {});
const STATES = ['Andaman & Nicobar', 'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Karnataka', 'Tamil Nadu', 'Telangana'];
window.__store = { general: {}, rows: [], continued: false };

const css = `
body{margin:0;font-family:"Open Sans",Arial,sans-serif;background:#fdf0f2;color:#222}
.page{max-width:1500px;margin:0 auto;padding:20px 60px}
h1{font-size:28px;margin:10px 0 20px}
.card{background:#fff;border-radius:24px;padding:30px 40px;margin-bottom:28px}
.card h3{margin:0 0 20px;font-size:19px}
.Eqn0Va_container{display:flex;flex-wrap:wrap;gap:20px}
.Eqn0Va_flex-container{width:31%;position:relative}
.Eqn0Va_inner-div{position:relative;padding-top:14px}
.floating-input{width:100%;box-sizing:border-box;border:0;border-bottom:1.5px solid #888;font-size:19px;padding:10px 26px 6px 2px;background:transparent;outline:none}
.floating-input:disabled{border-bottom-color:#ccc;background:transparent}
.flabel{position:absolute;left:2px;top:28px;color:#777;font-size:16px;pointer-events:none;transition:.15s}
.flabel.up{top:0;font-size:14px}
.flabel sup{color:#e33}
.ddicon{position:absolute;right:4px;top:30px;width:16px;height:16px;pointer-events:none}
._36WbrG_list{position:absolute;left:0;right:0;top:100%;background:#fff;border-radius:14px;box-shadow:0 4px 18px rgba(0,0,0,.15);list-style:none;margin:4px 0 0;padding:6px 0;z-index:30;max-height:240px;overflow:auto}
._36WbrG_listItem{padding:12px 20px;font-size:19px;color:#555;cursor:pointer}
.err{color:#c00;font-size:16px;margin-top:4px}
.row{border:0;padding:6px 0;margin-bottom:18px}
.grid{display:flex;flex-wrap:wrap;gap:20px}
.grid .Eqn0Va_flex-container{width:22%}
.persons{display:flex;align-items:center;gap:30px;margin-bottom:20px}
.persons .Eqn0Va_flex-container{width:90px}
.va-fill-badge{position:absolute;right:-48px;top:0;background:#1a9a4a;color:#fff;font-size:12px;font-weight:700;padding:2px 6px;border-radius:4px}
.nav{display:flex;justify-content:flex-end;gap:16px}
.nav button{padding:14px 34px;border-radius:30px;font-weight:700;font-size:16px}
`;

function Badge() { return cfg.badges ? <div className="va-fill-badge va-fill-direct-badge">Auto</div> : null; }

function TextBox({ name, label, type, value, onChange, disabled, maxLength, required }) {
  const [touched, setTouched] = useState(false);
  const [focus, setFocus] = useState(false);
  const [badge, setBadge] = useState(false);
  return (
    <div className="Eqn0Va_flex-container">
      <div className="Eqn0Va_inner-div">
        <div>
          <input className="floating-input" name={name} type={type || 'text'} value={value} disabled={disabled} maxLength={maxLength}
            onFocus={() => { setFocus(true); setBadge(true); }} onBlur={() => { setFocus(false); setTouched(true); }}
            onChange={(e) => onChange(e.target.value)} />
          <label className={'flabel' + (value || focus ? ' up' : '')}>{label}<sup>*</sup></label>
        </div>
        {badge && <Badge />}
      </div>
      {required !== false && touched && !value && !disabled && <div className="err">ⓧ This field is required</div>}
    </div>
  );
}

function ListBox({ name, label, value, options, onChange, disabled }) {
  const [open, setOpen] = useState(false);
  const [badge, setBadge] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    const close = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);
  return (
    <div className="Eqn0Va_flex-container" ref={ref}>
      <div className="Eqn0Va_inner-div">
        <div>
          <input className="floating-input" name={name} type="text" readOnly value={value} disabled={disabled}
            onClick={() => { if (!disabled) { setOpen((o) => !o); setBadge(true); } }} />
          <label className={'flabel' + (value || open ? ' up' : '')}>{label}<sup>*</sup></label>
          <svg className="ddicon" viewBox="0 0 24 24" aria-label="dropdown icon"><path d={open ? 'M6 15l6-6 6 6' : 'M6 9l6 6 6-6'} stroke="#555" strokeWidth="2" fill="none" /></svg>
        </div>
        {badge && <Badge />}
        {(open || cfg.listAlways) && (
          <ul className="_36WbrG_list" style={cfg.listAlways && !open ? { opacity: 0, pointerEvents: 'none' } : undefined}>
            {options.map((o) => (
              <li key={o} className="_36WbrG_listItem"
                onClick={(e) => { if (!e.nativeEvent.isTrusted) return; onChange(o); setOpen(false); }}>{o}</li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function App() {
  const [general, setGeneral] = useState({ email: '', country: cfg.countryPrefill, state: '', city: '', pincode: '' });
  const [persons, setPersons] = useState(cfg.persons);
  const blank = () => ({ name: '', age: '', gender: '', idType: '', idNumber: '' });
  const [rows, setRows] = useState(() => Array.from({ length: cfg.persons }, blank));
  useEffect(() => { setRows((rs) => Array.from({ length: persons }, (_, i) => rs[i] || blank())); }, [persons]);
  window.__store.general = general;
  window.__store.rows = rows;
  const setG = (k, v) => setGeneral((g) => Object.assign({}, g, { [k]: v }));
  const setR = (i, k, v) => setRows((rs) => rs.map((r, j) => {
    if (j !== i) return r;
    const n = Object.assign({}, r, { [k]: v });
    if (k === 'age' && !v) { n.idType = ''; n.idNumber = ''; }
    if (k === 'idType' && v !== r.idType) n.idNumber = '';
    return n;
  }));
  const complete = rows.every((r) => r.name && r.age && r.gender && r.idType && r.idNumber) && Object.values(general).every(Boolean);
  return (
    <div className="page">
      <style>{css}</style>
      <h1>Seva Electronic DIP</h1>
      <div className="card">
        <h3>General Details</h3>
        <div className="Eqn0Va_container">
          <TextBox name="pilgrimEmail" label="Email Address" type="email" value={general.email} onChange={(v) => setG('email', v)} />
          <TextBox name="pilgrimCountry" label="Country" value={general.country} onChange={(v) => setG('country', v)} />
          <ListBox name="pilgrimState" label="State" value={general.state} options={STATES} onChange={(v) => setG('state', v)} />
          <TextBox name="pilgrimCity" label="City" value={general.city} onChange={(v) => setG('city', v)} />
          <TextBox name="pilgrimPincode" label="Pincode" type="tel" value={general.pincode} maxLength={6} onChange={(v) => setG('pincode', v.replace(/\D/g, ''))} />
        </div>
      </div>
      <div className="card">
        <div className="persons">
          <h3 style={{ margin: 0 }}>Pilgrim Details</h3>
          <span>Number of Persons</span>
          <ListBox name="noofperson" label="" value={String(persons).padStart(2, '0')} options={['01', '02', '03', '04', '05', '06']} onChange={(v) => setPersons(parseInt(v, 10))} />
        </div>
        {rows.map((r, i) => (
          <div className="row" key={i}>
            <div className="grid">
              <TextBox name="name" label="Name" value={r.name} onChange={(v) => setR(i, 'name', v)} />
              <TextBox name="age" label="Age" type="tel" value={r.age} maxLength={3} onChange={(v) => setR(i, 'age', v.replace(/\D/g, ''))} />
              <ListBox name="gender" label="Gender" value={r.gender} options={['Male', 'Female', 'Transgender']} onChange={(v) => setR(i, 'gender', v)} />
              <ListBox name="idType" label="Photo ID Proof" value={r.idType} options={['Aadhaar Card', 'Passport']} disabled={!r.age} onChange={(v) => setR(i, 'idType', v)} />
            </div>
            <div className="grid" style={{ marginTop: 10 }}>
              <TextBox name="idNumber" label="Photo ID Number" value={r.idNumber} disabled={!r.idType} maxLength={r.idType === 'Aadhaar Card' ? 12 : 10}
                onChange={(v) => setR(i, 'idNumber', r.idType === 'Aadhaar Card' ? v.replace(/\D/g, '') : v.toUpperCase())} />
            </div>
          </div>
        ))}
        <div className="nav">
          <button type="button">Back</button>
          <button type="button" disabled={!complete} onClick={() => { window.__store.continued = true; }}>Continue</button>
        </div>
      </div>
    </div>
  );
}

createRoot(document.getElementById('root')).render(<App />);
