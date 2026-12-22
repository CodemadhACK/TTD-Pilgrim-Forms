/* High-fidelity simulation of the TTD "Special Entry Darshan (Sri PAT)" page,
 * modelled on the user's screenshot and built with real Material UI (standard
 * variant fields, Select menus in a portal, required asterisks).
 */
import React, { useState, useEffect, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { TextField, MenuItem, Autocomplete, Card, CardContent, Typography, Grid, Box, Button, Skeleton } from '@mui/material';

const cfg = Object.assign({
  tickets: 1, layout: 'perRow', dropdown: 'select', idGate: 'none', idOptions: ['Aadhaar', 'Passport'],
  genderOptions: ['Male', 'Female', 'Transgender'], loadDelayMs: 1200, countLayout: 'stacked',
  title: 'Special Entry Darshan (Sri PAT)', countLabel: 'No. of Tickets', rowTitles: false, extraFields: false,
  labels: { name: 'Name', age: 'Age', gender: 'Gender', idType: 'Photo ID Proof', idNumber: 'Photo Id Number' },
}, window.__CFG || {});
const LB = Object.assign({ name: 'Name', age: 'Age', gender: 'Gender', idType: 'Photo ID Proof', idNumber: 'Photo Id Number' }, cfg.labels || {});

window.__store = { rows: [], continued: false };

/* TTD-style dropdown seen on the live Sri PAT page: a plain editable text input
 * (no ARIA roles) with a chevron; clicking opens a rounded card of plain <div>
 * items; typed text that is not picked from the list reverts on blur. */
function TtdDropdown({ id, label, value, options, onChange }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(value);
  const valueRef = useRef(value);
  useEffect(() => { valueRef.current = value; setText(value); }, [value]);
  const shown = options.filter((o) => !text || text === value || o.toLowerCase().includes(text.toLowerCase()));
  return (
    <Box sx={{ position: 'relative' }} className="ttd-dd">
      <TextField id={id} variant="standard" label={label} required fullWidth value={text} autoComplete="off"
        onClick={() => setOpen(true)}
        onChange={(e) => { setText(e.target.value); setOpen(true); }}
        onBlur={() => setTimeout(() => { setOpen(false); setText(valueRef.current); }, 150)}
        slotProps={{ input: { endAdornment: (
          <svg className="ttd-chev" width="18" height="18" viewBox="0 0 24 24" style={{ cursor: 'pointer' }} onClick={() => setOpen((o) => !o)}>
            <path d={open ? 'M7 14l5-5 5 5' : 'M7 10l5 5 5-5'} stroke="#555" strokeWidth="2" fill="none" />
          </svg>) } }} />
      {/* Like the live page: the list stays in the page while closed, only made invisible. */}
      {(open || cfg.ddAlwaysRendered) && (
        <div className="ttd-list" style={{ position: 'absolute', top: '100%', left: 0, right: 0, background: '#fff', borderRadius: 12, boxShadow: '0 4px 16px rgba(0,0,0,.15)', zIndex: 20, padding: '6px 0',
          ...(cfg.ddHide === 'clip'
            ? { maxHeight: open ? 300 : 0, overflow: 'hidden', paddingTop: open ? 6 : 0, paddingBottom: open ? 6 : 0, boxShadow: open ? '0 4px 16px rgba(0,0,0,.15)' : 'none' }
            : { opacity: open ? 1 : 0, pointerEvents: open ? 'auto' : 'none', transition: 'opacity .12s' }) }}>
          {(open ? shown : options).map((o) => (
            <div key={o} style={{ padding: '8px 16px', color: '#666', cursor: 'pointer' }}
              onMouseDown={(e) => e.preventDefault()} onClick={(e) => { if (cfg.strictClicks && !e.nativeEvent.isTrusted) return; onChange(o); setText(o); setOpen(false); }}>{o}</div>
          ))}
        </div>
      )}
    </Box>
  );
}

function Choice({ label, value, options, onChange, id }) {
  if (cfg.dropdown === 'ttd') return <TtdDropdown id={id} label={label} value={value} options={options} onChange={onChange} />;
  if (cfg.dropdown === 'autocomplete') {
    return (
      <Autocomplete id={id} options={options} value={value || null} onChange={(e, v) => onChange(v || '')}
        renderInput={(params) => <TextField {...params} variant="standard" label={label} required fullWidth />} />
    );
  }
  return (
    <TextField id={id} select variant="standard" label={label} required fullWidth value={value} onChange={(e) => onChange(e.target.value)}>
      {options.map((o) => <MenuItem key={o} value={o}>{o}</MenuItem>)}
    </TextField>
  );
}

/* Text box. In strict mode (modelled on the live failure) it keeps its own text, records
 * only real (trusted) typing, and is rebuilt from recorded values whenever a dropdown in the
 * row changes — so script-typed text vanishes later, as on the live page. */
function StrictText({ id, label, value, onValue, extra }) {
  // Like the live page: after you leave the field, "<Label> cannot be empty" shows while the
  // page's own record of the value is empty, even if text is visible in the box.
  const [touched, setTouched] = useState(false);
  const err = touched && !value && !extra.disabled;
  return <TextField id={id} variant="standard" label={label} required fullWidth defaultValue={value} disabled={extra.disabled}
    error={err} helperText={err ? `${label} cannot be empty` : ''}
    slotProps={{ htmlInput: { maxLength: extra.maxLength } }} onBlur={() => setTouched(true)}
    onChange={(e) => { if (e.nativeEvent.isTrusted) onValue(e.target.value); }} />;
}

function textBox(id, label, value, onValue, extra) {
  extra = extra || {};
  if (cfg.strict) return <StrictText id={id} label={label} value={value} onValue={onValue} extra={extra} />;
  return <TextField id={id} variant="standard" label={label} required fullWidth value={value} disabled={extra.disabled}
    slotProps={{ htmlInput: { maxLength: extra.maxLength } }} onChange={(e) => onValue(e.target.value)} />;
}

function fieldsFor(i, r, set) {
  const gated = cfg.idGate === 'disabled' && !r.idType;
  const isAadhaar = /aadha?ar/i.test(r.idType || '');
  const out = [
    <Grid key={`n${i}`} size={{ xs: 12, md: 3 }}>{textBox(`name-${i}`, LB.name, r.name, (v) => set('name', v))}</Grid>,
    <Grid key={`a${i}`} size={{ xs: 12, md: 2 }}>{textBox(`age-${i}`, LB.age, r.age, (v) => set('age', v.replace(/\D/g, '').slice(0, 3)))}</Grid>,
    <Grid key={`g${i}`} size={{ xs: 12, md: 2 }}><Choice id={`gender-${i}`} label={LB.gender} value={r.gender} options={cfg.genderOptions} onChange={(v) => set('gender', v)} /></Grid>,
    <Grid key={`t${i}`} size={{ xs: 12, md: 2.5 }}><Choice id={`proof-${i}`} label={LB.idType} value={r.idType} options={cfg.idOptions} onChange={(v) => set('idType', v)} /></Grid>,
    <Grid key={`p${i}`} size={{ xs: 12, md: 2.5 }}>{textBox(`idnum-${i}`, LB.idNumber, r.idNumber, (v) => set('idNumber', isAadhaar ? v.replace(/\D/g, '') : v.toUpperCase()), { disabled: gated, maxLength: isAadhaar ? 12 : 10 })}</Grid>,
  ];
  if (cfg.extraFields) {
    out.push(
      <Grid key={`m${i}`} size={{ xs: 12, md: 3 }}><TextField id={`mobile-${i}`} variant="standard" label="Mobile Number" fullWidth value={r.mobile || ''} onChange={(e) => set('mobile', e.target.value)} /></Grid>,
      <Grid key={`s${i}`} size={{ xs: 12, md: 3 }}><Choice id={`state-${i}`} label="State" value={r.state || ''} options={['Andhra Pradesh', 'Telangana', 'Tamil Nadu']} onChange={(v) => set('state', v)} /></Grid>,
    );
  }
  return out;
}

function DarshanDetails() {
  const items = [['Darshan Date', '16/12/2026'], ['Darshan Slot', '9:00 AM'], [cfg.countLabel, String(cfg.ticketsShown || cfg.tickets).padStart(cfg.padCount ? 2 : 1, '0')], ['Total Cost', '₹' + 200 * cfg.tickets]];
  return (
    <Card sx={{ borderRadius: 4, mb: 3 }}><CardContent sx={{ px: 4 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
        <Typography sx={{ fontWeight: 700 }}>Darshan Details</Typography>
        <Button size="small" sx={{ fontWeight: 700, textTransform: 'none' }}>Edit ✎</Button>
      </Box>
      {cfg.countLayout === 'stacked' ? (
        <Grid container sx={{ mt: 2 }}>
          {items.map(([k, v]) => <Grid key={k} size={3}><Typography variant="body2" color="text.secondary">{k}</Typography><Typography>{v}</Typography></Grid>)}
        </Grid>
      ) : (
        <Box sx={{ mt: 2 }}>
          <Grid container>{items.map(([k]) => <Grid key={k} size={3}><Typography variant="body2" color="text.secondary">{k}</Typography></Grid>)}</Grid>
          <Grid container>{items.map(([k, v]) => <Grid key={k} size={3}><Typography>{v}</Typography></Grid>)}</Grid>
        </Box>
      )}
    </CardContent></Card>
  );
}

function PilgrimDetails() {
  const [rows, setRows] = useState(() => Array.from({ length: cfg.tickets }, () => ({ name: '', age: '', gender: '', idType: '', idNumber: '' })));
  window.__store.rows = rows;
  const setField = (i, k, v) => setRows((rs) => rs.map((r, j) => {
    if (j !== i) return r;
    const n = Object.assign({}, r, { [k]: v });
    if (k === 'idType' && v !== r.idType) n.idNumber = ''; // switching proof clears the number, like many forms
    return n;
  }));
  const all = rows.map((r, i) => fieldsFor(i, r, (k, v) => setField(i, k, v)));
  const [gen, setGen] = useState(() => Object.assign({ email: '', country: '', state: '', city: '', pincode: '' }, cfg.prefillGeneral || {}));
  window.__store.general = gen;
  const setG = (k, v) => setGen((g) => Object.assign({}, g, { [k]: v }));
  return (
    <Card sx={{ borderRadius: 4 }}><CardContent sx={{ px: 3 }}>
      <Typography sx={{ fontWeight: 700, mb: 2 }}>Pilgrim Details</Typography>
      {cfg.layout === 'flat'
        ? <Grid container spacing={3}>{all.flat()}</Grid>
        : rows.map((r, i) => (
          <Box key={cfg.strict ? `${i}|${r.gender}|${r.idType}` : i} sx={{ mb: 2 }}>
            {cfg.rowTitles && <Typography variant="subtitle2" sx={{ mb: 1 }}>Pilgrim {i + 1}</Typography>}
            <Grid container spacing={3}>{all[i]}</Grid>
          </Box>))}
      {cfg.general && (
        <Box key={cfg.strict ? `gen|${gen.country}` : 'gen'} sx={{ mt: 3 }}>
          <Typography sx={{ fontWeight: 700, mb: 2 }}>General Details</Typography>
          <Grid container spacing={3}>
            <Grid size={{ xs: 12, md: 4 }}>{textBox('g-email', 'Email Address', gen.email, (v) => setG('email', v))}</Grid>
            <Grid size={{ xs: 12, md: 4 }}><Choice id="g-country" label="Country" value={gen.country} options={['India', 'Nepal', 'Sri Lanka', 'United States']} onChange={(v) => setG('country', v)} /></Grid>
            <Grid size={{ xs: 12, md: 4 }}>{textBox('g-state', 'State', gen.state, (v) => setG('state', v))}</Grid>
            <Grid size={{ xs: 12, md: 4 }}>{textBox('g-city', 'City', gen.city, (v) => setG('city', v))}</Grid>
            <Grid size={{ xs: 12, md: 4 }}>{textBox('g-pin', 'Pincode', gen.pincode, (v) => setG('pincode', v.replace(/\D/g, '').slice(0, 6)), { maxLength: 6 })}</Grid>
          </Grid>
        </Box>
      )}
      <Box sx={{ display: 'flex', justifyContent: 'flex-end', mt: 3 }}>
        <Button variant="contained" onClick={() => { window.__store.continued = true; }}>Continue</Button>
      </Box>
    </CardContent></Card>
  );
}

function App() {
  const [loaded, setLoaded] = useState(!cfg.loadDelayMs);
  useEffect(() => { if (!loaded) { const t = setTimeout(() => setLoaded(true), cfg.loadDelayMs); return () => clearTimeout(t); } }, []);
  return (
    <Box sx={{ bgcolor: '#fdf0f2', minHeight: '100vh', p: 2 }}>
      <Typography variant="h5" sx={{ fontWeight: 700, mb: 2 }}>{cfg.title}</Typography>
      {loaded ? <><DarshanDetails /><PilgrimDetails /></> : <Skeleton variant="rounded" height={300} />}
    </Box>
  );
}

createRoot(document.getElementById('root')).render(<App />);
