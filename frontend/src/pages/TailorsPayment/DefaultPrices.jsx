import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { getDefaultPrices, saveDefaultPrice, deleteDefaultPrice } from '../../api/tailorStaff';

const empty = { name: '', price: '' };
const money = price => Number(price).toLocaleString('en-IN', { minimumFractionDigits: 2 });

function usePrices() {
  const [rows, setRows] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    getDefaultPrices().then(({ data }) => {
      if (!Array.isArray(data)) throw new Error('Invalid price list');
      if (active) setRows(data);
    }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [attempt]);

  const status = failed ? (
    <button type="button" className="text-xs text-purple-700 underline"
      onClick={() => { setFailed(false); setAttempt(n => n + 1); }}>
      Could not load default prices. Retry
    </button>
  ) : !rows ? 'Loading default prices…' : !rows.length ? 'No default prices saved yet.' : null;
  return { rows, setRows, status };
}

export function DefaultPricePicker({ onPick }) {
  const { rows, status } = usePrices();
  return (
    <div className="mt-2 text-xs text-gray-500">
      {status || (
        <select className="input" aria-label="Use default price" value=""
          onChange={e => {
            const row = rows.find(r => r.id === e.target.value);
            if (row) onPick(Number(row.price).toFixed(2));
          }}>
          <option value="">Use default price…</option>
          {rows.map(row => <option key={row.id} value={row.id}>{row.name} — ₹{money(row.price)}</option>)}
        </select>
      )}
    </div>
  );
}

export function DefaultPriceManager() {
  const { rows, setRows, status } = usePrices();
  const [draft, setDraft] = useState(empty);
  const [busy, setBusy] = useState(false);

  async function save(event) {
    event.preventDefault();
    if (!draft.name.trim()) return toast.error('Enter an item name.');
    setBusy(true);
    try {
      const { data } = await saveDefaultPrice(draft);
      setRows(current => [...current.filter(row => row.id !== data.id), data]
        .sort((a, b) => a.name.localeCompare(b.name)));
      setDraft(empty);
      toast.success('Default price saved');
    } catch (error) {
      toast.error(error.response?.data?.message || 'Could not save price.');
    } finally { setBusy(false); }
  }

  async function remove(row) {
    if (!window.confirm(`Delete the default price for ${row.name}? Existing work entries will stay unchanged.`)) return;
    setBusy(true);
    try {
      await deleteDefaultPrice(row.id);
      setRows(current => current.filter(r => r.id !== row.id));
      if (draft.id === row.id) setDraft(empty);
      toast.success('Default price deleted');
    } catch { toast.error('Could not delete price.'); }
    finally { setBusy(false); }
  }

  return (
    <div className="space-y-5">
      <form onSubmit={save}>
        <fieldset disabled={busy || !rows} className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm font-medium">Item Name
            <input className="input mt-1" required maxLength={150} placeholder="e.g. Blouse"
              value={draft.name} onChange={e => setDraft({ ...draft, name: e.target.value })} />
          </label>
          <label className="text-sm font-medium">Price (₹)
            <input className="input mt-1" required type="number" min="0" max="99999999.99" step="0.01" placeholder="0.00"
              value={draft.price} onChange={e => setDraft({ ...draft, price: e.target.value })} />
          </label>
          <div className="sm:col-span-2 flex justify-end gap-2">
            {draft.id && <button type="button" className="btn" onClick={() => setDraft(empty)}>Cancel edit</button>}
            <button type="submit" className="btn bg-purple-600 text-white disabled:opacity-50">{draft.id ? 'Update Price' : 'Save'}</button>
          </div>
        </fieldset>
      </form>
      <section className="border-t pt-4 text-sm">
        <h3 className="font-bold mb-2">Manage Default Prices</h3>
        {status || rows.map(row => (
          <div key={row.id} className="flex items-center gap-3 py-3 border-b">
            <span className="flex-1 min-w-0 break-words">{row.name}</span>
            <strong>₹{money(row.price)}</strong>
            <button type="button" disabled={busy} className="text-purple-700" onClick={() => setDraft(row)}>Edit</button>
            <button type="button" disabled={busy} className="text-red-600" onClick={() => remove(row)}>Delete</button>
          </div>
        ))}
      </section>
    </div>
  );
}
