/**
 * CustomerOrderPage.jsx
 *
 * The unified Customer → Order workflow:
 *  Step 1: Fill Customer Name, Phone, Order Date, Delivery Date → Create Order
 *  Step 2: Add particulars (product items) → edit per-sub-item details
 *  Step 3: Submit Order → Print tailor worksheet
 */
import { useState, useCallback, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Printer, CheckCircle2, Loader, ArrowLeft, Search, UserPlus, X, Save } from 'lucide-react';
import toast from 'react-hot-toast';
import { format } from 'date-fns';

import {
  createTailoringOrder, getTailoringOrder, getDeliveryCapacity, checkBagNo,
  updateTailoringOrder, submitTailoringOrder, assignTailoringOrder,
  addOrderItem, updateOrderItem, deleteOrderItem, saveItemCanvas,
} from '../../api/tailoringOrders';
import { searchCustomers } from '../../api/customers';
import { getAssignableUsers } from '../../api/panelUsers';
import { useAuth } from '../../context/AuthContext';

import QuickEntryTable from './components/QuickEntryTable';
import DesignModal from './components/DesignModal';
import TailorPrintout from './components/TailorPrintout';
import { ITEM_TYPES } from './components/ParticularRow';

// ─── Customer step ────────────────────────────────────────────────────────
function CustomerStep({ onOrderCreated }) {
  const [mode, setMode]         = useState('search'); // 'search' | 'new'
  const [query, setQuery]       = useState('');
  const [results, setResults]   = useState([]);
  const [searching, setSearching] = useState(false);
  const [selected, setSelected] = useState(null);
  const [assignableUsers, setAssignableUsers] = useState([]);
  const [newForm, setNewForm]   = useState({
    name: '',
    phone: '',
    address: '',
    orderDate: new Date().toISOString().slice(0, 10),
    deliveryDate: '',
    bagNo: '',
    bagName: '',
    assignedToId: '',
    assignedToName: '',
    entryByName: '',
  });
  const [creating, setCreating] = useState(false);
  const [bagExists, setBagExists] = useState(false);
  const [deliveryCapacity, setDeliveryCapacity] = useState(null);
  const deliveryDate = newForm.deliveryDate;
  const debounceRef = useRef(null);
  const wrapperRef  = useRef(null);

  useEffect(() => {
    if (!deliveryDate) return;
    const controller = new AbortController();
    getDeliveryCapacity(deliveryDate, controller.signal)
      .then(({ data }) => {
        if (!controller.signal.aborted) setDeliveryCapacity({ date: deliveryDate, ...data });
      })
      .catch(() => {
        if (!controller.signal.aborted) setDeliveryCapacity({ date: deliveryDate, failed: true });
      });
    return () => controller.abort();
  }, [deliveryDate]);

  const capacityForDate = deliveryCapacity?.date === deliveryDate ? deliveryCapacity : null;

  useEffect(() => {
    getAssignableUsers()
      .then(res => setAssignableUsers(res.data || []))
      .catch(() => {});
  }, []);

  const doSearch = useCallback((q) => {
    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(async () => {
      if (!q.trim()) { setResults([]); return; }
      setSearching(true);
      try { const r = await searchCustomers(q); setResults(r.data || []); }
      catch { setResults([]); }
      finally { setSearching(false); }
    }, 280);
  }, []);

  useEffect(() => { doSearch(query); }, [query, doSearch]);

  useEffect(() => {
    const h = (e) => { if (wrapperRef.current && !wrapperRef.current.contains(e.target)) setResults([]); };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, []);

  useEffect(() => {
    const trimmed = newForm.bagNo.trim();
    if (!trimmed) {
      setBagExists(false);
      return;
    }
    let active = true;
    const timer = setTimeout(async () => {
      try {
        const res = await checkBagNo(trimmed);
        if (active) setBagExists(Boolean(res.data?.exists));
      } catch {
        if (active) setBagExists(false);
      }
    }, 300);
    return () => { active = false; clearTimeout(timer); };
  }, [newForm.bagNo]);

  const handleCreate = async () => {
    const name    = mode === 'new' ? newForm.name.trim()    : selected?.name;
    const phone   = mode === 'new' ? newForm.phone.trim()   : selected?.phone;
    const address = mode === 'new' ? newForm.address.trim() : '';
    const od      = newForm.orderDate;
    const dd      = newForm.deliveryDate;

    if (!name)  { toast.error('Customer name is required.'); return; }
    if (!phone && mode === 'new') { toast.error('Phone number is required.'); return; }
    if (!od)    { toast.error('Order date is required.'); return; }
    if (!dd)    { toast.error('Expected delivery date is required.'); return; }
    if (bagExists) { toast.error('Bag no already exist.'); return; }

    setCreating(true);
    try {
      const payload = {
        orderDate:    od,
        deliveryDate: dd,
        bagNo:        newForm.bagNo,
        bagName:      newForm.bagName,
        assignedToId:   newForm.assignedToId || null,
        assignedToName: newForm.assignedToName || '',
        entryByName:    newForm.entryByName || '',
        ...(mode === 'search' && selected
          ? { customerId: selected.customerId }
          : { customerName: name, customerPhone: phone, customerAddress: address }),
      };
      const res = await createTailoringOrder(payload);
      onOrderCreated(res.data);
      toast.success('Order created!');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to create order.');
    } finally { setCreating(false); }
  };

  const orderFields = (
    <>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-4 pt-4 border-t border-surface-border">
        <div>
          <label className="label">Order Date *</label>
          <input id="order-date" className="input" type="date" value={newForm.orderDate}
            onChange={e => setNewForm(f => ({ ...f, orderDate: e.target.value }))} />
        </div>
        <div>
          <label className="label" htmlFor="delivery-date">Expected Stitching / Delivery Date *</label>
          <input id="delivery-date" className="input" type="date" value={newForm.deliveryDate}
            aria-describedby="delivery-capacity"
            onChange={e => {
              setDeliveryCapacity(null);
              setNewForm(f => ({ ...f, deliveryDate: e.target.value }));
            }} />
          <div id="delivery-capacity" aria-live="polite">
            {capacityForDate?.failed && <p className="mt-2 text-sm text-amber-800">Could not check delivery capacity.</p>}
            {capacityForDate?.count >= capacityForDate?.capacity && (
              <p className="mt-2 rounded-md bg-amber-50 p-2 text-sm font-medium text-amber-900">
                This date is at capacity. {capacityForDate.count} orders are already scheduled (limit {capacityForDate.capacity}). Please choose another delivery date if possible.
              </p>
            )}
          </div>
        </div>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-4">
        <div>
          <label className="label">Bag No</label>
          <input id="bag-no" className={`input ${bagExists ? 'border-rose-500 focus:border-rose-500 focus:ring-rose-200' : ''}`} placeholder="e.g. B001" value={newForm.bagNo}
            onChange={e => {
              setBagExists(false);
              setNewForm(f => ({ ...f, bagNo: e.target.value }));
            }} />
          {bagExists && (
            <p className="mt-1 text-xs font-semibold text-rose-600">Bag no already exist</p>
          )}
        </div>
        <div>
          <label className="label uppercase">Bag Name</label>
          <input id="bag-name" className="input" placeholder="e.g. Red Bag, Cover..." value={newForm.bagName}
            onChange={e => setNewForm(f => ({ ...f, bagName: e.target.value }))} />
        </div>
      </div>
      <div className="mt-4">
        <label className="label">Assign Work To (Panel User)</label>
        <select
          className="input"
          value={newForm.assignedToId || ''}
          onChange={e => {
            const sel = assignableUsers.find(u => u.id === e.target.value);
            setNewForm(f => ({
              ...f,
              assignedToId: e.target.value,
              assignedToName: sel ? sel.name : ''
            }));
          }}
        >
          <option value="">Unassigned (Can be assigned later)</option>
          {assignableUsers.map(u => (
            <option key={u.id} value={u.id}>
              {u.name} ({u.role})
            </option>
          ))}
        </select>
      </div>
      <div className="mt-4">
        <label className="label">Entry Done By</label>
        <select
          className="input"
          value={newForm.entryByName || ''}
          onChange={e => setNewForm(f => ({ ...f, entryByName: e.target.value }))}
        >
          <option value="">— Select person —</option>
          <option value="Admin">Admin</option>
          {assignableUsers.map(u => (
            <option key={u.id} value={u.name}>
              {u.name} ({u.role})
            </option>
          ))}
        </select>
      </div>
    </>
  );

  return (
    <div className="card p-6 max-w-2xl mx-auto space-y-5">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-gradient-brand flex items-center justify-center"><UserPlus className="w-5 h-5 text-gray-900" /></div>
        <div>
          <h2 className="font-display font-bold text-xl text-gray-900">Customer Details</h2>
          <p className="text-sm text-gray-500">Step 1 - Find existing or create new customer</p>
        </div>
      </div>

      {/* Mode toggle */}
      <div className="flex gap-2">
        <button onClick={() => { setMode('search'); setSelected(null); }} className={`px-4 py-1.5 rounded-full text-sm font-medium transition-colors ${mode === 'search' ? 'bg-gradient-brand text-white' : 'bg-surface-elevated text-gray-600 hover:text-gray-900'}`}>
          Search Existing
        </button>
        <button onClick={() => { setMode('new'); setSelected(null); setResults([]); }} className={`px-4 py-1.5 rounded-full text-sm font-medium transition-colors ${mode === 'new' ? 'bg-gradient-brand text-white' : 'bg-surface-elevated text-gray-600 hover:text-gray-900'}`}>
          + New Customer
        </button>
      </div>

      {mode === 'search' ? (
        <div className="space-y-4">
          {selected ? (
            <div className="flex items-center gap-3 p-3 bg-green-900/20 border border-green-700/40 rounded-xl">
              <div className="w-9 h-9 rounded-full bg-gradient-brand flex items-center justify-center text-white font-bold">{selected.name?.[0]}</div>
              <div className="flex-1">
                <p className="font-semibold text-gray-900">{selected.name}</p>
                <p className="text-xs text-gray-600">{selected.customerId} · {selected.phone}</p>
              </div>
              <CheckCircle2 className="w-5 h-5 text-green-400" />
              <button onClick={() => setSelected(null)} className="btn-icon text-gray-500"><X className="w-4 h-4" /></button>
            </div>
          ) : (
            <div ref={wrapperRef} className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500 pointer-events-none" />
              {searching && <div className="absolute right-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" />}
              <input id="customer-search" className="input pl-9" placeholder="Search by name or phone…" value={query}
                onChange={e => setQuery(e.target.value)} autoComplete="off" />
              {results.length > 0 && (
                <div className="absolute z-50 left-0 right-0 top-full mt-1 bg-surface-card border border-surface-border rounded-xl shadow-2xl overflow-hidden">
                  {results.map(c => (
                    <button key={c.customerId} onClick={() => { setSelected(c); setQuery(''); setResults([]); }}
                      className="w-full text-left px-4 py-3 hover:bg-surface-elevated transition-colors flex items-center gap-3 border-b border-surface-border last:border-0">
                      <div className="w-8 h-8 rounded-full bg-gradient-brand flex items-center justify-center text-white text-xs font-bold">{c.name?.[0]}</div>
                      <div><p className="text-sm font-medium text-gray-900">{c.name}</p><p className="text-xs text-gray-600">{c.phone}</p></div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
          {orderFields}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="label">Customer Name *</label>
              <input id="cust-name" className="input" placeholder="Full name" value={newForm.name}
                onChange={e => setNewForm(f => ({ ...f, name: e.target.value }))} />
            </div>
            <div>
              <label className="label">Phone Number *</label>
              <input id="cust-phone" className="input" type="tel" placeholder="Mobile number" value={newForm.phone}
                onChange={e => setNewForm(f => ({ ...f, phone: e.target.value }))} />
            </div>
          </div>
          <div>
            <label className="label">Address</label>
            <textarea
              id="cust-address"
              className="input"
              rows={2}
              placeholder="Street, City, State…"
              value={newForm.address}
              onChange={e => setNewForm(f => ({ ...f, address: e.target.value }))}
              style={{ resize: 'vertical', minHeight: '64px' }}
            />
          </div>
          {orderFields}
        </div>
      )}

      <button onClick={handleCreate} disabled={creating || (mode === 'search' && !selected)} className="btn-primary w-full justify-center py-3">
        {creating ? <><Loader className="w-4 h-4 animate-spin" /> Creating…</> : <>Create Order →</>}
      </button>
    </div>
  );
}



// ─── Main page ────────────────────────────────────────────────────────────
export default function CustomerOrderPage() {
  const { id: editId } = useParams();
  const navigate = useNavigate();
  const { user, isAdmin, hasPermission } = useAuth();
  const canViewPrices = isAdmin || hasPermission('billing');
  const canViewPhone = canViewPrices || hasPermission('customers');
  const isStaff = !canViewPrices;

  const [order,     setOrder]     = useState(null);   // TailoringOrder from server
  const [items,     setItems]     = useState([]);      // local item array
  const [loading,   setLoading]   = useState(Boolean(editId));
  const [adding,    setAdding]    = useState(false);
  const [submitting,setSubmitting]= useState(false);
  const [savingAll, setSavingAll] = useState(false);
  const [designModalState, setDesignModalState] = useState(null); // { item, activeSub, section }
  const [assignableUsers, setAssignableUsers] = useState([]);
  const saveTimers  = useRef({});

  useEffect(() => {
    getAssignableUsers()
      .then(res => setAssignableUsers(res.data || []))
      .catch(() => {});
  }, []);

  const handleOrderAssign = async (assignedToId) => {
    if (!order) return;
    const sel = assignableUsers.find(u => u.id === assignedToId);
    const assignedToName = sel ? sel.name : '';
    try {
      await assignTailoringOrder(order.id, { assignedToId, assignedToName });
      setOrder(prev => ({ ...prev, assignedToId, assignedToName }));
      toast.success(assignedToName ? `Order assigned to ${assignedToName}` : 'Order unassigned');
    } catch {
      toast.error('Failed to update assignment');
    }
  };

  const mapLoadedItem = (i, local = null) => {
    let details = i.details;
    if (typeof details === 'string') {
      try { details = JSON.parse(details); } catch(e) { details = {}; }
    }
    details = details || {};
    return {
      ...i,
      details,
      customConfig: details.customConfig || i.customConfig || (local && local.customConfig) || null,
      customName: details.customName || i.customName || (local && local.customName) || '',
    };
  };

  // Load existing order
  useEffect(() => {
    if (!editId) return;
    setLoading(true);
    getTailoringOrder(editId)
      .then(r => {
        setOrder(r.data);
        const loadedItems = (r.data.items || []).map(i => mapLoadedItem(i));
        setItems(loadedItems);
      })
      .catch(() => { toast.error('Order not found.'); navigate('/customer'); })
      .finally(() => setLoading(false));
  }, [editId]);

  const handleOrderCreated = (o) => {
    setOrder(o);
    setItems(o.items || []);
    navigate(`/customer/${o.id}`, { replace: true });
  };

  // Add a new particular
  const handleAddItem = async (itemType, customData = null) => {
    if (!order) return;
    setAdding(true);
    try {
      const payload = { itemType, quantity: 1 };
      if (customData) {
        payload.details = {
          customName: customData.customName,
          customConfig: customData.customConfig,
        };
        if (!isStaff && customData.defaultPrice) {
          payload.subItems = [{
            number: 1,
            price: String(customData.defaultPrice),
          }];
        }
      }
      const res = await addOrderItem(order.id, payload);
      setItems(prev => [...prev, mapLoadedItem(res.data)]);
      toast.success(`${customData?.customName || ITEM_TYPES.find(t => t.value === itemType)?.label || 'Item'} added!`);
    } catch { toast.error('Failed to add item.'); }
    finally { setAdding(false); }
  };

  // Update item in local state, debounce-save to server
  const handleUpdateItem = useCallback((updated) => {
    const updatedDetails = {
      ...(updated.details || {}),
      customConfig: updated.customConfig,
      customName: updated.customName
    };
    const itemWithDetails = {
      ...updated,
      details: updatedDetails
    };
    setItems(prev => prev.map(i => i.id === updated.id ? itemWithDetails : i));

    // Debounce server save by 1.5s
    clearTimeout(saveTimers.current[updated.id]);
    saveTimers.current[updated.id] = setTimeout(async () => {
      if (!order || !updated.id) return;
      try {
        await updateOrderItem(order.id, updated.id, {
          quantity: itemWithDetails.quantity,
          details:  itemWithDetails.details,
          subItems: itemWithDetails.subItems,
        });
        // Removed `setItems` here to prevent overwriting active typing
      } catch {}
    }, 1500);
  }, [order]);

  // Delete an item
  const handleDeleteItem = async (itemId) => {
    if (!order) return;
    try {
      await deleteOrderItem(order.id, itemId);
      setItems(prev => prev.filter(i => i.id !== itemId));
      toast.success('Item removed.');
    } catch { toast.error('Failed to delete.'); }
  };

  // Submit order
  const handleSubmit = async () => {
    if (!order) return;
    setSubmitting(true);
    try {
      const res = await submitTailoringOrder(order.id);
      setOrder(res.data);
      toast.success('Order submitted!');
    } catch { toast.error('Submit failed.'); }
    finally { setSubmitting(false); }
  };

  // ── Save ALL: flush debounces + upload all unsaved canvases ──────────────
  const handleSaveAll = async () => {
    if (!order) return;
    setSavingAll(true);
    const toastId = toast.loading('Saving all changes…');
    try {
      // Cancel any pending debounce timers first
      Object.values(saveTimers.current).forEach(t => clearTimeout(t));
      saveTimers.current = {};

      // Get latest items from state ref (capture once)
      const currentItems = items;

      await Promise.all(currentItems.map(async (item) => {
        // 1) Save text fields / subItems JSON to server
        // Make sure we include customConfig and customName inside details!
        const savedDetails = {
          ...item.details,
          customConfig: item.customConfig,
          customName: item.customName
        };
        const savedItem = await updateOrderItem(order.id, item.id, {
          quantity: item.quantity,
          details:  savedDetails,
          subItems: item.subItems || [],
        });

        // 2) Upload any canvas drawings that have a local dataUrl
        const subs = Array.isArray(item.subItems) ? item.subItems : [];
        for (let si = 0; si < subs.length; si++) {
          const sub = subs[si];
          for (const section of ['front', 'back', 'sleeve']) {
            const dataUrl = sub[`${section}CanvasDataUrl`];
            const json    = sub[`${section}CanvasJSON`];
            if (!dataUrl || !json) continue;          // nothing drawn yet
            try {
              const blob = await (await fetch(dataUrl)).blob();
              const file = new File([blob], `${section}-canvas.png`, { type: 'image/png' });
              const fd = new FormData();
              fd.append('canvas', file);
              fd.append('subItemNumber', String(si + 1));
              fd.append('section', section);
              fd.append('canvasJSON', json);
              await saveItemCanvas(order.id, item.id, fd);
            } catch { /* skip failed canvas, continue */ }
          }
        }
      }));

      // Reload fresh server state
      const res = await getTailoringOrder(order.id);
      setOrder(res.data);
      // Preserve local dataUrls (server response won't have them)
      const serverItems = res.data.items || [];
      setItems(serverItems.map(si => {
        const local = currentItems.find(li => li.id === si.id);
        const mergedSubs = (si.subItems || []).map((ss, idx) => {
          const ls = (local?.subItems || [])[idx] || {};
          return {
            ...ss,
            // Keep local dataUrls for immediate print
            frontCanvasDataUrl:  ls.frontCanvasDataUrl  || ss.frontCanvasDataUrl,
            backCanvasDataUrl:   ls.backCanvasDataUrl   || ss.backCanvasDataUrl,
            sleeveCanvasDataUrl: ls.sleeveCanvasDataUrl || ss.sleeveCanvasDataUrl,
          };
        });
        const mapped = mapLoadedItem(si, local);
        return {
          ...mapped,
          subItems: mergedSubs
        };
      }));

      toast.success('All changes saved!', { id: toastId });
    } catch (err) {
      toast.error('Save failed. Please try again.', { id: toastId });
    } finally {
      setSavingAll(false);
    }
  };

  const handlePrint = () => window.print();

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[50vh]">
        <Loader className="w-8 h-8 text-brand-400 animate-spin" />
      </div>
    );
  }

  const isSubmitted = order?.status === 'Submitted';

  return (
    <>
      {/* Tailor printout (hidden on screen) */}
      <TailorPrintout order={order ? { ...order, items } : null} customer={order?.customer} showPrices={!isStaff} />

      {/* Screen UI */}
      <div className="space-y-6 animate-fade-in no-print">

        {/* Page header */}
        <div className="flex items-center gap-3">
          {editId && (
            <button onClick={() => navigate('/customer/list')} className="btn-icon">
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}
          <div>
            <h1 className="font-display font-bold text-2xl text-gray-900">
              {order ? `Order - ${order.customer?.name || ''}` : 'New Customer Order'}
            </h1>
            <p className="text-sm text-gray-500">
              {order ? (
                <>
                  {format(new Date(order.orderDate), 'dd MMM yyyy')}
                  {order.deliveryDate && ` · Due ${format(new Date(order.deliveryDate), 'dd MMM yyyy')}`}
                  <span className={`ml-2 badge ${order.status === 'Submitted' ? 'badge-ready' : 'badge-pending'}`}>
                    {order.status}
                  </span>
                </>
              ) : 'Fill in the customer details to begin'}
            </p>
          </div>
          {order && (
            <div className="flex gap-2 ml-auto flex-wrap items-center justify-end">
              <div className="flex items-center gap-1.5 bg-white border border-gray-200 rounded-xl px-3 py-1.5 shadow-xs">
                <span className="text-xs font-semibold text-gray-500 uppercase">Assigned To:</span>
                {isAdmin ? (
                  <select
                    value={order.assignedToId || ''}
                    onChange={(e) => handleOrderAssign(e.target.value)}
                    className="text-xs font-semibold text-purple-700 bg-purple-50 border-0 rounded-lg px-2 py-1 cursor-pointer focus:ring-1 focus:ring-purple-400"
                  >
                    <option value="">Unassigned</option>
                    {assignableUsers.map(u => (
                      <option key={u.id} value={u.id}>{u.name} ({u.role})</option>
                    ))}
                  </select>
                ) : (
                  <span className="text-xs font-semibold text-purple-700 bg-purple-50 px-2.5 py-1 rounded-lg">
                    {order.assignedToName || user?.name || 'Assigned'}
                  </span>
                )}
              </div>
              <button onClick={handlePrint} className="btn-secondary">
                <Printer className="w-4 h-4" /> Print
              </button>
              {!isSubmitted && (
                <button onClick={handleSubmit} disabled={submitting || items.length === 0} className="btn-primary">
                  {submitting ? <Loader className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                  {submitting ? 'Submitting…' : 'Submit Order'}
                </button>
              )}
            </div>
          )}

        </div>

        {/* Step 1 — Customer form (shown only when no order yet) */}
        {!order && <CustomerStep onOrderCreated={handleOrderCreated} />}

        {/* Step 2 — Particulars */}
        {order && (
          <div className="space-y-4">
            {/* Customer info card */}
            <div className="card p-4 flex flex-wrap items-center gap-4">
              <div className="w-10 h-10 rounded-full bg-gradient-brand flex items-center justify-center text-white font-bold text-sm flex-shrink-0">
                {order.customer?.name?.[0]?.toUpperCase()}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-3 flex-wrap">
                  <p className="font-semibold text-gray-900">{order.customer?.name}</p>
                  {canViewPhone && order.customer?.phone && (
                    <a
                      href={`tel:${order.customer.phone}`}
                      className="text-xs font-medium text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200 hover:bg-emerald-100 transition-colors"
                    >
                      {order.customer.phone}
                    </a>
                  )}
                </div>
                <p className="text-xs text-gray-500 mt-0.5">
                  Order: {format(new Date(order.orderDate), 'dd MMM yyyy')}
                  {order.deliveryDate && ` · Delivery: ${format(new Date(order.deliveryDate), 'dd MMM yyyy')}`}
                </p>
                {order.customer?.address && (
                  <p className="text-xs text-gray-500 mt-0.5">📍 {order.customer.address}</p>
                )}
                {(order.bagNo || order.bagName) && (
                  <p className="text-xs text-amber-500 font-medium mt-0.5">
                    {order.bagNo && `Bag No: ${order.bagNo}`}
                    {order.bagNo && order.bagName && ' · '}
                    {order.bagName && `Bag Name: ${order.bagName}`}
                  </p>
                )}
              </div>
              {/* Count badge */}
              {items.length > 0 && (
                <span className="badge badge-progress text-xs">
                  {items.length} {items.length === 1 ? 'item' : 'items'}
                </span>
              )}
            </div>

            {/* Quick-entry spreadsheet table */}
            <QuickEntryTable
              orderId={order.id}
              order={order}
              customer={order?.customer}
              items={items}
              hidePrices={isStaff}
              onAdd={handleAddItem}
              onUpdate={handleUpdateItem}
              onDelete={handleDeleteItem}
              onOpenDesignModal={(item, activeSub, section) => setDesignModalState({ item, activeSub, section })}
              onImageUpload={async (itemId, fd) => {
                const { uploadItemImage } = await import('../../api/tailoringOrders');
                await uploadItemImage(order.id, itemId, fd);
                const res = await getTailoringOrder(order.id);
                setOrder(res.data);
                setItems((res.data.items || []).map(i => mapLoadedItem(i, items.find(li => li.id === i.id))));
              }}
              adding={adding}
            />

            {/* ── Bottom action bar ── */}
            {items.length > 0 && (
              <div className="card p-4 flex flex-wrap items-center gap-3">

                {/* Submitted status badge */}
                {isSubmitted && (
                  <div className="flex items-center gap-2 flex-1 min-w-0">
                    <CheckCircle2 className="w-4 h-4 text-green-400 flex-shrink-0" />
                    <span className="text-sm text-green-300 font-medium">Order Submitted</span>
                  </div>
                )}

                {/* Action buttons */}
                <div className="flex gap-2 ml-auto flex-wrap justify-end">
                  <button onClick={handleSaveAll} disabled={savingAll} className="btn-secondary text-xs px-3 py-1.5 sm:text-sm sm:px-4 sm:py-2">
                    {savingAll ? <Loader className="w-3.5 h-3.5 sm:w-4 sm:h-4 animate-spin" /> : <Save className="w-3.5 h-3.5 sm:w-4 sm:h-4" />}
                    <span className="hidden sm:inline">{savingAll ? 'Saving…' : 'Save Changes'}</span>
                    <span className="sm:hidden">{savingAll ? 'Saving…' : 'Save'}</span>
                  </button>
                  <button onClick={handlePrint} className="btn-secondary text-xs px-3 py-1.5 sm:text-sm sm:px-4 sm:py-2">
                    <Printer className="w-3.5 h-3.5 sm:w-4 sm:h-4" /> Print
                  </button>
                  {!isSubmitted && (
                    <button onClick={handleSubmit} disabled={submitting} className="btn-primary text-xs px-3 py-1.5 sm:text-sm sm:px-4 sm:py-2">
                      {submitting ? <Loader className="w-3.5 h-3.5 sm:w-4 sm:h-4 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />}
                      <span className="hidden sm:inline">{submitting ? 'Submitting…' : 'Submit Order'}</span>
                      <span className="sm:hidden">{submitting ? 'Submitting…' : 'Submit'}</span>
                    </button>
                  )}
                </div>
              </div>
            )}

          </div>
        )}

        {/* Design Modal — opens when user clicks 🎨 on a subItem */}
        {designModalState && (
          <DesignModal
            orderId={order?.id}
            item={designModalState.item}
            activeSub={designModalState.activeSub}
            section={designModalState.section}
            onUpdate={handleUpdateItem}
            onClose={() => setDesignModalState(null)}
          />
        )}
      </div>
    </>
  );
}
