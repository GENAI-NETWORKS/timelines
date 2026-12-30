import { useState, useEffect, useRef, useMemo } from 'react';
import {
  Printer, Plus, Minus, Trash2, Search, QrCode, ShoppingCart,
  Settings2, RefreshCw, Check, IndianRupee, Store, User, FileText,
  Sliders, ArrowRight, Clock, ShieldCheck, Tag, X, ChevronDown, ChevronUp, History,
  Loader, CheckCircle2, Wallet, ImagePlus, Eye, Camera
} from 'lucide-react';
import Modal from '../../components/UI/Modal';
import { numberToWordsIndian, generateBillNumber, formatINR, parseScannedCode, parseProofUrls, serializeProofUrls, getBillOrderNumbers } from './billUtils';
import { getBillingRecords, saveBillingRecord, updateBillingRecord } from '../../api/billingRecords';
import { getProductByBarcode } from '../../api/billingProducts';
import { searchCustomers } from '../../api/customers';
import { getAssignableUsers } from '../../api/panelUsers';
import { useAuth } from '../../context/AuthContext';
import CameraQrScannerModal from './CameraQrScannerModal';
import { getTailoringOrders, getTailoringOrder } from '../../api/tailoringOrders';
import { getItemMeta } from '../Customer/components/ParticularRow';
import toast from 'react-hot-toast';

const HISTORY_KEY = 'timelines_billing_history';
const BILL_SETTINGS_KEY = 'timelines_bill_settings';

const DEFAULT_STORE_INFO = {
  name: 'TIMELINES COSTUME DESIGNERS',
  tagline: 'Boutique & Tailoring Studio',
  address: 'No. 12, Fashion Street, Main Road',
  phone: '+91 98765 43210',
};

function loadSavedBillSettings() {
  try {
    const raw = localStorage.getItem(BILL_SETTINGS_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}
const THERMAL_FONT_FAMILY = 'Arial, Helvetica, sans-serif';

function stripGeneratedOrderNote(item) {
  if (item.barcode && item.note === `Order ${item.barcode}`) {
    return { ...item, note: '' };
  }
  return item;
}

// ── Customer Select Dropdown Combobox ───────────────────────────────────────
function CustomerSelectDropdown({
  customerName,
  setCustomerName,
  customerPhone,
  setCustomerPhone,
  onSelectCustomer
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(false);
  const wrapperRef = useRef(null);
  const searchInputRef = useRef(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    searchCustomers('')
      .then((res) => {
        if (active) setCustomers(Array.isArray(res.data) ? res.data : []);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  // Close on outside click
  useEffect(() => {
    const handleOutside = (e) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        (c.name && c.name.toLowerCase().includes(q)) ||
        (c.phone && c.phone.includes(q)) ||
        (c.customerId && c.customerId.toLowerCase().includes(q)) ||
        (c.bagNo && c.bagNo.toLowerCase().includes(q))
    );
  }, [customers, search]);

  const handleSelect = (cust) => {
    if (!cust) {
      setCustomerName('Walk-in Customer');
      setCustomerPhone('');
      onSelectCustomer?.(null);
      toast.success('Selected Walk-in Customer');
    } else {
      setCustomerName(cust.name || 'Customer');
      setCustomerPhone(cust.phone || '');
      onSelectCustomer?.(cust);
      toast.success(`Selected: ${cust.name}`);
    }
    setOpen(false);
    setSearch('');
  };

  const handleUseTyped = () => {
    if (search.trim()) {
      setCustomerName(search.trim());
      setOpen(false);
      setSearch('');
    }
  };

  return (
    <div ref={wrapperRef} className={`relative ${open ? 'z-50' : 'z-20'}`}>
      <div className="flex items-center justify-between mb-1">
        <label className="label mb-0 flex items-center gap-1">
          <User className="w-3 h-3 text-purple-600" /> Customer Name
        </label>
        {customerName !== 'Walk-in Customer' && (
          <button
            type="button"
            onClick={() => handleSelect(null)}
            className="text-[10px] text-purple-600 hover:underline"
            title="Reset to Walk-in Customer"
          >
            Walk-in
          </button>
        )}
      </div>

      {/* Main Trigger Input */}
      <div className="relative">
        <input
          type="text"
          className="input text-xs pr-8 font-medium cursor-pointer"
          placeholder="Select customer or type name..."
          value={customerName}
          onChange={(e) => setCustomerName(e.target.value)}
          onClick={() => {
            setOpen(true);
            setTimeout(() => searchInputRef.current?.focus(), 50);
          }}
          onFocus={() => {
            setOpen(true);
            setTimeout(() => searchInputRef.current?.focus(), 50);
          }}
        />
        <button
          type="button"
          onClick={() => {
            setOpen(!open);
            if (!open) setTimeout(() => searchInputRef.current?.focus(), 50);
          }}
          className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-purple-600 p-1"
          title="Toggle customer list"
        >
          <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-200 ${open ? 'rotate-180 text-purple-600' : ''}`} />
        </button>
      </div>

      {/* Linked Phone Number display / edit */}
      {customerName !== 'Walk-in Customer' && (
        <div className="mt-1 flex items-center gap-1.5 text-[11px]">
          <span className="font-mono text-purple-700 bg-purple-50 px-2 py-0.5 rounded border border-purple-200 flex items-center gap-1">
            <span>📞</span>
            <input
              type="text"
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              placeholder="Add phone..."
              className="bg-transparent border-none p-0 focus:outline-none w-28 text-[11px] font-mono text-purple-900"
              title="Customer phone number"
            />
          </span>
        </div>
      )}

      {/* Dropdown Menu */}
      {open && (
        <div className="absolute z-50 right-0 w-[300px] sm:w-[340px] max-w-[calc(100vw-2rem)] mt-1 bg-white border border-purple-200 rounded-xl shadow-2xl max-h-72 flex flex-col overflow-hidden text-xs">
          {/* Quick Search Header */}
          <div className="p-2 border-b border-gray-100 bg-gray-50/80 sticky top-0">
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                ref={searchInputRef}
                type="text"
                className="w-full text-xs bg-white border border-gray-200 rounded-lg pl-8 pr-2 py-1.5 focus:outline-none focus:ring-1 focus:ring-purple-400"
                placeholder="Search by name, phone, ID, or bag no..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    if (filtered.length > 0) handleSelect(filtered[0]);
                    else handleUseTyped();
                  }
                  if (e.key === 'Escape') setOpen(false);
                }}
              />
            </div>
          </div>

          {/* List Options */}
          <div className="overflow-y-auto divide-y divide-gray-50 flex-1">
            {/* Walk-in Customer Option */}
            <button
              type="button"
              onClick={() => handleSelect(null)}
              className={`w-full text-left px-3 py-2 flex items-center justify-between hover:bg-purple-50 transition-colors ${
                customerName === 'Walk-in Customer' ? 'bg-purple-50/80 font-bold text-purple-900' : 'text-gray-700'
              }`}
            >
              <div className="flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-gray-100 flex items-center justify-center text-[11px]">🚶</span>
                <div>
                  <div className="font-semibold text-gray-800">Walk-in Customer</div>
                  <div className="text-[10px] text-gray-400">Regular walk-in / anonymous customer</div>
                </div>
              </div>
              {customerName === 'Walk-in Customer' && <Check className="w-3.5 h-3.5 text-purple-600 flex-shrink-0" />}
            </button>

            {/* Custom typed option if user typed something new */}
            {search.trim() && search.trim() !== 'Walk-in Customer' && (
              <button
                type="button"
                onClick={handleUseTyped}
                className="w-full text-left px-3 py-2 flex items-center gap-2 hover:bg-purple-50 transition-colors text-purple-700 bg-purple-50/40"
              >
                <Plus className="w-3.5 h-3.5 text-purple-600 flex-shrink-0" />
                <span className="truncate">
                  Use "<strong>{search.trim()}</strong>" as customer name
                </span>
              </button>
            )}

            {loading ? (
              <div className="p-4 text-center text-xs text-gray-400 flex items-center justify-center gap-2">
                <Loader className="w-3.5 h-3.5 animate-spin text-purple-600" />
                <span>Loading customers...</span>
              </div>
            ) : filtered.length === 0 ? (
              <div className="p-4 text-center text-xs text-gray-400">
                No matching customers found.
              </div>
            ) : (
              filtered.map((c) => {
                const isSelected = customerName === c.name;
                return (
                  <button
                    key={c.customerId || c.id}
                    type="button"
                    onClick={() => handleSelect(c)}
                    className={`w-full text-left px-3 py-2 hover:bg-purple-50 flex items-center justify-between gap-2 transition-colors ${
                      isSelected ? 'bg-purple-50 text-purple-900 font-bold' : 'text-gray-700'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-gray-900 truncate">{c.name}</div>
                      <div className="text-[10px] text-gray-500 font-mono flex items-center gap-2">
                        {c.phone && <span>📞 {c.phone}</span>}
                        {c.customerId && (
                          <span className="bg-gray-100 text-gray-600 px-1 py-0.2 rounded text-[9px]">
                            {c.customerId}
                          </span>
                        )}
                        {c.bagNo && (
                          <span className="bg-purple-50 text-purple-700 px-1 py-0.2 rounded text-[9px]">
                            Bag {c.bagNo}
                          </span>
                        )}
                      </div>
                    </div>
                    {isSelected && <Check className="w-3.5 h-3.5 text-purple-600 flex-shrink-0" />}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function BillDesignerModal({
  availableProducts = [],
  initialProduct = null,
  editRecord = null,
  onClose,
  onBillSaved = null,
}) {
  const savedSettings = useMemo(() => loadSavedBillSettings(), []);

  // Store & Branding Settings
  const [storeInfo, setStoreInfo] = useState(() => ({
    ...DEFAULT_STORE_INFO,
    ...(savedSettings?.storeInfo || {}),
  }));

  const { user } = useAuth();

  // Bill Metadata
  const [billNo, setBillNo] = useState(() => editRecord?.billNo || generateBillNumber());
  const [billDate, setBillDate] = useState(() => {
    if (editRecord?.billDate) {
      const s = String(editRecord.billDate);
      return s.includes('T') ? s.slice(0, 16) : s.slice(0, 10) + 'T12:00';
    }
    const d = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  });
  const [cashier, setCashier] = useState(() => user?.name || editRecord?.cashier || 'Admin');
  const [panelUsers, setPanelUsers] = useState([]);
  const [billTitle, setBillTitle] = useState(() => editRecord?.billTitle || savedSettings?.billTitle || 'RETAIL CASH MEMO / BILL');
  const [customerName, setCustomerName] = useState(() => editRecord?.customerName || 'Walk-in Customer');
  const [customerPhone, setCustomerPhone] = useState(() => editRecord?.customerPhone || '');
  const [customerAddress, setCustomerAddress] = useState(() => editRecord?.customerAddress || '');
  const [paymentMode, setPaymentMode] = useState(() => editRecord?.paymentMode || 'Cash');
  const [cashTendered, setCashTendered] = useState('');
  const [footerNotes, setFooterNotes] = useState(() => savedSettings?.footerNotes ?? 'Thank you for shopping with us! Please visit again.');
  const [termsText, setTermsText] = useState(() => savedSettings?.termsText ?? 'Goods once sold cannot be returned without bill.');
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Advance Payment & Proof (supports up to 2 photos)
  const [advanceAmount, setAdvanceAmount] = useState(() => Number(editRecord?.advanceAmount) || 0);
  const [advanceProofPhotos, setAdvanceProofPhotos] = useState(() => {
    const arr = parseProofUrls(editRecord?.advanceProofUrl);
    return [arr[0] || '', arr[1] || ''];
  });
  const advanceProofUrl = useMemo(() => serializeProofUrls(advanceProofPhotos), [advanceProofPhotos]);

  // Order auto-generation state
  const [ordersList, setOrdersList] = useState([]);
  const [orderSearch, setOrderSearch] = useState('');
  const [orderDropdownOpen, setOrderDropdownOpen] = useState(false);
  const [loadingOrder, setLoadingOrder] = useState(false);
  const [linkedOrder, setLinkedOrder] = useState(null);
  const [customerOrders, setCustomerOrders] = useState([]);
  const orderPickerRef = useRef(null);

  useEffect(() => {
    let active = true;
    getTailoringOrders({ limit: 50 })
      .then((res) => {
        if (active) setOrdersList(res.data?.orders || []);
      })
      .catch(() => {});
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const handleOutside = (e) => {
      if (orderPickerRef.current && !orderPickerRef.current.contains(e.target)) {
        setOrderDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    if (!q) return ordersList;
    return ordersList.filter((o) =>
      (o.orderNo && o.orderNo.toLowerCase().includes(q)) ||
      (o.customer?.name && o.customer.name.toLowerCase().includes(q)) ||
      (o.customer?.phone && o.customer.phone.includes(q))
    );
  }, [ordersList, orderSearch]);

  // Reset submitted state whenever a new bill is generated/changed
  useEffect(() => {
    setIsSubmitted(false);
  }, [billNo]);

  // Fetch panel users for cashier dropdown
  useEffect(() => {
    getAssignableUsers()
      .then(res => {
        const users = res.data || [];
        setPanelUsers(users);
        // Always pre-select the currently logged-in user (for both create and edit)
        if (user?.name) setCashier(user.name);
      })
      .catch(() => {});
  }, []);

  // Paper Size: Defaults to saved setting or A4 (Fit to Paper)
  const [paperSize, setPaperSize] = useState(() => savedSettings?.paperSize || 'a4'); // 'a4' (Fit to Paper), 'a5' (Half Sheet), 'thermal' (80mm Roll)
  const [showSettings, setShowSettings] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [showStoreHeader, setShowStoreHeader] = useState(() => savedSettings?.showStoreHeader ?? true);
  const [showCustomerDetails, setShowCustomerDetails] = useState(() => savedSettings?.showCustomerDetails ?? true);
  const [showTaxBreakup, setShowTaxBreakup] = useState(() => savedSettings?.showTaxBreakup ?? true);
  const [showWords, setShowWords] = useState(() => savedSettings?.showWords ?? true);

  const handleSaveBillSettings = () => {
    try {
      localStorage.setItem(BILL_SETTINGS_KEY, JSON.stringify({
        storeInfo,
        billTitle,
        termsText,
        footerNotes,
        paperSize,
        showStoreHeader,
        showCustomerDetails,
        showTaxBreakup,
        showWords,
      }));
      toast.success('Store & bill settings saved as default for all new bills!');
    } catch {
      toast.error('Could not save settings');
    }
  };

  const handleResetBillSettings = () => {
    localStorage.removeItem(BILL_SETTINGS_KEY);
    setStoreInfo(DEFAULT_STORE_INFO);
    setBillTitle('RETAIL CASH MEMO / BILL');
    setTermsText('Goods once sold cannot be returned without bill.');
    setFooterNotes('Thank you for shopping with us! Please visit again.');
    setPaperSize('a4');
    setShowStoreHeader(true);
    setShowCustomerDetails(true);
    setShowTaxBreakup(true);
    setShowWords(true);
    toast.success('Restored default store & bill settings');
  };

  // Discount (flat ₹ or %)
  const [discountVal, setDiscountVal] = useState(() => Number(editRecord?.discountAmount) || 0);
  const [discountType, setDiscountType] = useState('flat'); // 'flat' | 'percent'
  const [taxRate, setTaxRate] = useState(() => Number(editRecord?.taxRate) || 0); // 0%, 5%, 12%, 18%, or custom
  const [roundOff, setRoundOff] = useState(true);

  // Bill Items
  const [items, setItems] = useState(() => {
    if (editRecord?.items && Array.isArray(editRecord.items)) {
      return editRecord.items.map((it, i) => ({
        id: it.id || 'item_' + Date.now() + '_' + i,
        productId: it.productId || '',
        barcode: it.barcode || '',
        orderNo: it.orderNo || '',
        name: it.name || '',
        note: stripGeneratedOrderNote(it).note || '',
        quantity: Number(it.quantity) || 1,
        price: Number(it.price) || 0,
      }));
    }
    if (initialProduct) {
      return [{
        id: 'item_' + Date.now(),
        productId: initialProduct.id,
        barcode: initialProduct.barcode || '',
        name: initialProduct.name,
        quantity: 1,
        price: Number(initialProduct.price) || 0,
      }];
    }
    return [];
  });

  const activeItems = useMemo(() => items.filter((it) => !it.alreadyBilled), [items]);
  const orderNumbers = getBillOrderNumbers(activeItems.length > 0 ? activeItems : items);

  // Product Search & Custom Item states
  const [searchQuery, setSearchQuery] = useState('');
  const [showCameraScanner, setShowCameraScanner] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customPrice, setCustomPrice] = useState('');
  const [customQty, setCustomQty] = useState(1);
  const [showCustomForm, setShowCustomForm] = useState(false);

  // History bills stored in localStorage
  const [historyList, setHistoryList] = useState(() => {
    try {
      const saved = localStorage.getItem(HISTORY_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  // Filtered products for quick add
  const searchResults = useMemo(() => {
    if (!searchQuery.trim()) return [];
    const q = searchQuery.toLowerCase().trim();
    return availableProducts.filter((p) =>
      p.name?.toLowerCase().includes(q) ||
      p.barcode?.toLowerCase().includes(q) ||
      p.category?.toLowerCase().includes(q)
    ).slice(0, 6);
  }, [searchQuery, availableProducts]);

  // Add product from inventory
  const handleAddProduct = (prod) => {
    setItems((prev) => {
      const existingIndex = prev.findIndex((i) => i.productId === prod.id || (i.barcode && i.barcode === prod.barcode));
      if (existingIndex > -1) {
        const next = [...prev];
        next[existingIndex] = {
          ...next[existingIndex],
          quantity: next[existingIndex].quantity + 1,
        };
        return next;
      }
      return [
        ...prev,
        {
          id: 'item_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4),
          productId: prod.id,
          barcode: prod.barcode || '',
          name: prod.name,
          quantity: 1,
          price: Number(prod.price) || 0,
        },
      ];
    });
    setSearchQuery('');
    toast.success(`Added ${prod.name}`);
  };

  // Direct QR / Barcode Scan Code Handler (handles raw barcode or full URL from scanner/camera)
  const handleScanProductCode = async (rawCode) => {
    if (!rawCode || !rawCode.trim()) return;
    const cleanCode = parseScannedCode(rawCode);

    // 1. Check in availableProducts first
    let match = availableProducts.find(
      (p) =>
        p.barcode?.toLowerCase() === cleanCode.toLowerCase() ||
        p.name?.toLowerCase() === cleanCode.toLowerCase()
    );

    // 2. Query backend API if not found in current page
    if (!match) {
      try {
        const res = await getProductByBarcode(cleanCode);
        if (res.data) match = res.data;
      } catch {}
    }

    if (match) {
      handleAddProduct(match);
      setSearchQuery('');
    } else {
      toast.error(`No product found for code "${cleanCode}"`);
    }
  };

  // Hardware Scanner Listener inside Bill Designer
  useEffect(() => {
    let buffer = '';
    let lastKeyTime = Date.now();

    const handleKeyDown = (e) => {
      const activeTag = document.activeElement?.tagName?.toLowerCase();
      const isInput = activeTag === 'input' || activeTag === 'textarea';

      const currentTime = Date.now();
      const charDiff = currentTime - lastKeyTime;
      lastKeyTime = currentTime;

      if (e.key === 'Enter') {
        if (buffer.length >= 3 && !isInput) {
          e.preventDefault();
          handleScanProductCode(buffer);
          buffer = '';
        }
      } else if (e.key.length === 1) {
        if (charDiff > 80 && !isInput) {
          buffer = '';
        }
        if (!isInput) {
          buffer += e.key;
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [availableProducts]);

  // Add custom unlisted item
  const handleAddCustom = (e) => {
    e?.preventDefault();
    if (!customName.trim()) {
      toast.error('Please enter an item name');
      return;
    }
    const price = parseFloat(customPrice) || 0;
    const parsedQty = parseFloat(customQty);
    const qty = !isNaN(parsedQty) && parsedQty > 0 ? parsedQty : 1;

    setItems((prev) => [
      ...prev,
      {
        id: 'item_' + Date.now(),
        productId: null,
        barcode: '',
        name: customName.trim(),
        quantity: qty,
        price: Math.max(0, price),
      },
    ]);

    setCustomName('');
    setCustomPrice('');
    setCustomQty(1);
    setShowCustomForm(false);
    toast.success('Custom item added');
  };

  // Update item quantity
  const handleUpdateQty = (id, delta) => {
    setItems((prev) =>
      prev
        .map((item) => {
          if (item.id === id) {
            const newQty = item.quantity + delta;
            return newQty > 0 ? { ...item, quantity: newQty } : null;
          }
          return item;
        })
        .filter(Boolean)
    );
  };

  // Update item field directly (e.g. price or direct qty input)
  const handleUpdateItem = (id, field, value) => {
    setItems((prev) =>
      prev.map((item) => {
        if (item.id === id) {
          return { ...item, [field]: value };
        }
        return item;
      })
    );
  };

  const mapOrderToBillItems = (order) => {
    const result = [];
    const ts = Date.now();

    (order.items || []).forEach((item, idx) => {
      const baseMeta = getItemMeta(item.itemType);
      const customCfg = item.customConfig || item.details?.customConfig;
      const meta = customCfg ? { ...baseMeta, ...customCfg } : baseMeta;
      const displayName = item.customName || item.details?.customName || meta.label || 'Tailoring Item';
      const subs = Array.isArray(item.subItems) ? item.subItems : [];
      const orderNo = order.orderNo || '';
      const baseId = `order_item_${item.id || idx}_${ts}`;

      const pushEntry = (label, price, suffix, qty = 1) => {
        result.push({
          id: `${baseId}_${suffix}_${Math.random().toString(36).slice(2, 5)}`,
          orderItemKey: `${orderNo}::${item.id || idx}::${suffix}`,
          productId: null,
          barcode: orderNo,
          orderNo,
          name: label,
          note: '',
          quantity: qty,
          price: Number(price.toFixed(2)),
        });
      };

      const startLen = result.length;

      subs.forEach((sub, sIdx) => {
        const subSuffix = subs.length > 1 ? ` ${sIdx + 1}` : '';
        const stitchingPrice = parseFloat(sub.price || 0);
        const sourcePrice = sub.source !== 'CUSTOMER' ? parseFloat(sub.sourcePrice || 0) : 0;
        const liningPrice = meta.hasLining && sub.liningSource !== 'CUSTOMER' ? parseFloat(sub.liningPrice || 0) : 0;
        const aariPrice = parseFloat(sub.aryaWorkPrice || 0);

        if (stitchingPrice > 0) {
          pushEntry(`${displayName}${subSuffix}`, stitchingPrice, `s${sIdx}_stitch`);
        }
        if (sourcePrice > 0) {
          pushEntry(`${displayName}${subSuffix} - Material`, sourcePrice, `s${sIdx}_source`);
        }
        if (liningPrice > 0) {
          pushEntry(`${displayName}${subSuffix} - Lining`, liningPrice, `s${sIdx}_lining`);
        }
        if (aariPrice > 0) {
          pushEntry(`${displayName}${subSuffix} - Aari Work`, aariPrice, `s${sIdx}_aari`);
        }
      });

      if (result.length === startLen) {
        const qty = Number(item.quantity) || subs.length || 1;
        pushEntry(displayName, 0, 'zero', qty);
      }
    });

    return result;
  };

  // Mark items that were already billed in previous saved bills for the same order
  const markAlreadyBilledItems = async (generatedItems, orderNos = [], fallbackSearchTerms = []) => {
    const uniqueOrderNos = [...new Set(orderNos.filter(Boolean))];
    const searchTerms = [...new Set([...uniqueOrderNos, ...fallbackSearchTerms.filter(Boolean)])];
    if (searchTerms.length === 0 || generatedItems.length === 0) return generatedItems;
    try {
      const responses = await Promise.all(
        searchTerms.map((term) => getBillingRecords({ search: term, limit: 50 }).catch(() => null))
      );
      const seenRecordIds = new Set();
      const allRecords = [];
      responses.forEach((res) => {
        (res?.data?.records || []).forEach((rec) => {
          if (editRecord?.id && rec.id === editRecord.id) return;
          if (rec.id && seenRecordIds.has(rec.id)) return;
          if (rec.id) seenRecordIds.add(rec.id);
          allRecords.push(rec);
        });
      });

      const billedByKey = new Map();
      const billedByOrderAndName = new Map();

      allRecords.forEach((rec) => {
        const recItems = Array.isArray(rec.items) ? rec.items : [];
        recItems.forEach((bi) => {
          if (bi.alreadyBilled) return;
          if (bi.orderItemKey && !billedByKey.has(bi.orderItemKey)) {
            billedByKey.set(bi.orderItemKey, rec.billNo || 'Previous Bill');
          }
          const oNo = String(bi.orderNo || bi.barcode || '').trim();
          const bName = String(bi.name || '').trim().toLowerCase();
          if (oNo && bName) {
            const pairKey = `${oNo}::${bName}`;
            if (!billedByOrderAndName.has(pairKey)) {
              billedByOrderAndName.set(pairKey, []);
            }
            billedByOrderAndName.get(pairKey).push(rec.billNo || 'Previous Bill');
          }
        });
      });

      return generatedItems.map((it) => {
        const pairKey = `${String(it.orderNo || '').trim()}::${String(it.name || '').trim().toLowerCase()}`;
        const keyMatch = it.orderItemKey && billedByKey.get(it.orderItemKey);
        const nameQueue = billedByOrderAndName.get(pairKey);
        const nameMatch = nameQueue && nameQueue.length > 0 ? nameQueue.shift() : '';
        const matchedBillNo = keyMatch || nameMatch || '';
        if (matchedBillNo) {
          return { ...it, alreadyBilled: true, billedInBillNo: matchedBillNo };
        }
        return { ...it, alreadyBilled: false, billedInBillNo: '' };
      });
    } catch {
      return generatedItems;
    }
  };

  // Auto-generate bill items & customer info from a TailoringOrder
  const loadOrderIntoBill = async (orderId) => {
    if (!orderId) return;
    setLoadingOrder(true);
    try {
      const res = await getTailoringOrder(orderId);
      const order = res.data;
      if (!order) {
        toast.error('Order not found');
        return;
      }

      if (order.customer) {
        setCustomerName(order.customer.name || 'Customer');
        setCustomerPhone(order.customer.phone || '');
        setCustomerAddress(order.customer.address || '');
      }

      const rawGenerated = mapOrderToBillItems(order);
      const generatedItems = await markAlreadyBilledItems(
        rawGenerated,
        [order.orderNo],
        [order.customer?.phone, order.customer?.name]
      );
      const billedCount = generatedItems.filter((i) => i.alreadyBilled).length;

      setItems(generatedItems);
      setLinkedOrder({
        id: order.id,
        orderNo: order.orderNo,
        status: order.status,
        deliveryDate: order.deliveryDate,
      });
      setIsSubmitted(false);
      setOrderDropdownOpen(false);
      setOrderSearch('');
      if (billedCount > 0) {
        toast.success(`Loaded ${order.orderNo}: ${billedCount} already billed (blurred), ${generatedItems.length - billedCount} to bill`);
      } else {
        toast.success(`Bill generated from ${order.orderNo || 'order'} (${generatedItems.length} items)`);
      }
    } catch (err) {
      console.error('Failed to load order for billing:', err);
      toast.error('Could not load order details');
    } finally {
      setLoadingOrder(false);
    }
  };

  const loadAllCustomerOrdersIntoBill = async (ordersToLoad) => {
    if (!ordersToLoad?.length) return;
    setLoadingOrder(true);
    try {
      const results = await Promise.all(ordersToLoad.map((o) => getTailoringOrder(o.id)));
      const loadedOrders = results.map((r) => r.data).filter(Boolean);
      const rawItems = loadedOrders.flatMap((o) => mapOrderToBillItems(o));
      const allItems = await markAlreadyBilledItems(
        rawItems,
        loadedOrders.map((o) => o.orderNo),
        loadedOrders.flatMap((o) => [o.customer?.phone, o.customer?.name])
      );
      const billedCount = allItems.filter((i) => i.alreadyBilled).length;

      setItems(allItems);
      setLinkedOrder({
        id: 'ALL',
        orderNo: `${ordersToLoad.length} Orders`,
      });
      setIsSubmitted(false);
      if (billedCount > 0) {
        toast.success(`Loaded ${ordersToLoad.length} orders: ${billedCount} already billed (blurred), ${allItems.length - billedCount} to bill`);
      } else {
        toast.success(`Bill generated from all ${ordersToLoad.length} orders (${allItems.length} items)`);
      }
    } catch {
      toast.error('Could not load all orders');
    } finally {
      setLoadingOrder(false);
    }
  };

  const handleCustomerSelected = async (cust) => {
    if (!cust) {
      setCustomerAddress('');
      setLinkedOrder(null);
      setCustomerOrders([]);
      return;
    }
    setCustomerAddress(cust.address || '');
    setLoadingOrder(true);
    try {
      const res = await getTailoringOrders({
        customerId: cust.customerId,
        search: cust.phone || cust.name || '',
        limit: 25,
      });
      const rawOrders = res.data?.orders || [];
      const custOrders = rawOrders.filter(
        (o) => o.customerId === cust.customerId || o.customer?.customerId === cust.customerId
      );
      setCustomerOrders(custOrders);
      if (custOrders.length > 0) {
        await loadOrderIntoBill(custOrders[0].id);
      } else {
        setLinkedOrder(null);
        toast(`No tailoring orders found for ${cust.name}`, { icon: 'ℹ️' });
      }
    } catch {
      toast.error('Could not fetch customer orders');
    } finally {
      setLoadingOrder(false);
    }
  };

  // Add a blank editable row directly in the table
  const handleAddBlankRow = () => {
    setItems((prev) => [
      ...prev,
      {
        id: 'item_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4),
        productId: null,
        barcode: '',
        name: 'New Item',
        note: '',
        quantity: 1,
        price: 0,
      },
    ]);
  };

  // Remove single item
  const handleRemoveItem = (id) => {
    setItems((prev) => prev.filter((i) => i.id !== id));
  };

  // Clear entire bill
  const handleClearBill = () => {
    if (items.length > 0 && !window.confirm('Clear all items from this bill?')) return;
    setItems([]);
    setLinkedOrder(null);
    setCustomerOrders([]);
    setDiscountVal(0);
    setAdvanceAmount(0);
    setAdvanceProofPhotos(['', '']);
    setBillNo(generateBillNumber());
    setCashTendered('');
    setIsSubmitted(false);
    toast.success('Bill cleared');
  };

  // Financial Calculations (only active / unbilled items)
  const subtotal = useMemo(() => {
    return activeItems.reduce((sum, item) => sum + (Number(item.quantity) || 0) * (Number(item.price) || 0), 0);
  }, [activeItems]);

  const discountAmount = useMemo(() => {
    const val = Number(discountVal) || 0;
    if (val <= 0) return 0;
    if (discountType === 'percent') {
      return Math.min(subtotal, (subtotal * Math.min(100, val)) / 100);
    }
    return Math.min(subtotal, val);
  }, [subtotal, discountVal, discountType]);

  const taxableAmount = Math.max(0, subtotal - discountAmount);
  const taxAmount = (taxableAmount * (Number(taxRate) || 0)) / 100;
  const cgstAmount = taxRate > 0 ? taxAmount / 2 : 0;
  const sgstAmount = taxRate > 0 ? taxAmount / 2 : 0;

  const rawGrandTotal = taxableAmount + taxAmount;
  const grandTotal = roundOff ? Math.round(rawGrandTotal) : rawGrandTotal;
  const roundOffAmount = roundOff ? (grandTotal - rawGrandTotal) : 0;

  // Advance Payment calculations
  const advanceAmountNum = Math.max(0, Number(advanceAmount) || 0);
  const balanceAmount = Math.max(0, grandTotal - advanceAmountNum);

  const totalQuantity = Number(activeItems.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0).toFixed(2));
  const totalItemsCount = activeItems.length;

  const changeDue = useMemo(() => {
    if (paymentMode?.toLowerCase() !== 'cash' || !cashTendered) return 0;
    const rcvd = parseFloat(cashTendered) || 0;
    const effectiveDue = advanceAmountNum > 0 ? balanceAmount : grandTotal;
    return rcvd >= effectiveDue ? rcvd - effectiveDue : 0;
  }, [paymentMode, cashTendered, grandTotal, advanceAmountNum, balanceAmount]);

  const wordsTotal = useMemo(() => {
    return numberToWordsIndian(advanceAmountNum > 0 ? balanceAmount : grandTotal);
  }, [grandTotal, advanceAmountNum, balanceAmount]);

  // Formatted date string for display
  const formattedDateTime = useMemo(() => {
    try {
      const d = new Date(billDate);
      return d.toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      });
    } catch {
      return billDate;
    }
  }, [billDate]);

  // Save current bill to history
  const saveToHistory = () => {
    const billRecord = {
      billNo,
      billTitle,
      date: billDate,
      items: activeItems,
      subtotal,
      discountAmount,
      taxRate,
      grandTotal,
      advanceAmount: advanceAmountNum,
      advanceProofUrl,
      balanceAmount,
      customerName,
      customerPhone,
      customerAddress,
      paymentMode,
      paperSize,
      storeInfo,
      footerNotes,
      termsText,
      timestamp: Date.now(),
    };
    try {
      const updated = [billRecord, ...historyList.filter((b) => b.billNo !== billNo)].slice(0, 30);
      setHistoryList(updated);
      localStorage.setItem(HISTORY_KEY, JSON.stringify(updated));
    } catch (e) {
      console.error('History save error', e);
    }
  };

  // Load a bill from history
  const handleLoadBill = (histBill) => {
    setBillNo(histBill.billNo);
    if (histBill.billTitle) setBillTitle(histBill.billTitle);
    setBillDate(histBill.date || new Date().toISOString().slice(0, 16));
    setItems((histBill.items || []).map(stripGeneratedOrderNote));
    setCustomerName(histBill.customerName || 'Walk-in Customer');
    setCustomerPhone(histBill.customerPhone || '');
    setCustomerAddress(histBill.customerAddress || '');
    setAdvanceAmount(histBill.advanceAmount ?? histBill.advancePaid ?? 0);
    setPaymentMode(histBill.paymentMode || 'Cash');
    if (histBill.advanceAmount !== undefined) setAdvanceAmount(Number(histBill.advanceAmount) || 0);
    if (histBill.advanceProofUrl) {
      const arr = parseProofUrls(histBill.advanceProofUrl);
      setAdvanceProofPhotos([arr[0] || '', arr[1] || '']);
    } else {
      setAdvanceProofPhotos(['', '']);
    }
    if (histBill.taxRate !== undefined) setTaxRate(histBill.taxRate);
    if (histBill.footerNotes) setFooterNotes(histBill.footerNotes);
    if (histBill.termsText) setTermsText(histBill.termsText);
    if (histBill.paperSize) setPaperSize(histBill.paperSize);
    else if (histBill.layoutMode) setPaperSize(histBill.layoutMode === 'thermal' ? 'thermal' : 'a4');
    setShowHistory(false);
    toast.success(`Loaded Bill ${histBill.billNo}`);
  };

  // Upload proof photo of advance payment (converts to base64 immediately)
  const handleAdvanceProofFile = (slotIndex, e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast.error('Please choose a valid image file');
      return;
    }
    const reader = new FileReader();
    reader.onload = (ev) => {
      setAdvanceProofPhotos((prev) => {
        const next = [...prev];
        next[slotIndex] = ev.target.result;
        return next;
      });
      toast.success(`Advance proof photo ${slotIndex + 1} attached!`);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  // Submit bill to payment records database (handles both create and edit)
  const handleSubmitBill = async () => {
    if (activeItems.length === 0) {
      toast.error('Add at least one unbilled item before submitting the bill');
      return;
    }
    if (isSubmitted && !editRecord) {
      toast('Bill already submitted to Payment Records', { icon: 'ℹ️' });
      return;
    }

    // Mandatory actor validation
    if (!cashier || !cashier.trim()) {
      toast.error(
        editRecord
          ? '⚠️ Please select who is editing this bill (Mandatory)'
          : '⚠️ Please select who is creating this bill (Mandatory)'
      );
      return;
    }

    setIsSubmitting(true);
    try {
      saveToHistory();
      const payload = {
        billNo,
        billDate,
        customerName,
        customerPhone,
        paymentMode,
        items: activeItems,
        subtotal,
        discountAmount,
        taxRate,
        grandTotal,
        advanceAmount: advanceAmountNum,
        advanceProofUrl,
        balanceAmount,
        cashier: cashier.trim(),
        // Explicit actor fields for backend validation
        ...(editRecord?.id
          ? { lastEditedBy: cashier.trim() }
          : { createdBy: cashier.trim() }
        ),
      };

      let res;
      if (editRecord?.id) {
        res = await updateBillingRecord(editRecord.id, payload);
        toast.success(`Bill ${billNo} updated successfully!`);
      } else {
        res = await saveBillingRecord(payload);
        toast.success(`Bill ${billNo} submitted & saved to Payment Records!`);
      }
      setIsSubmitted(true);
      onBillSaved?.(res?.data);
    } catch (err) {
      console.error('Submit bill error:', err);
      toast.error(err?.response?.data?.message || 'Failed to submit bill');
    } finally {
      setIsSubmitting(false);
    }
  };

  // High-Precision Print Engine that fits the paper and includes scannable QR Code
  const handlePrint = () => {
    if (activeItems.length === 0) {
      toast.error('Add at least one unbilled item to print the bill');
      return;
    }

    saveToHistory();

    const printWin = window.open('', '_blank', 'width=850,height=950');
    if (!printWin) {
      toast.error('Please allow popups to print the bill');
      return;
    }

    const isThermal = paperSize === 'thermal';
    const isA5 = paperSize === 'a5';
    const isA4 = paperSize === 'a4';

    const html = `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8" />
          <title>Bill Receipt - ${billNo}</title>
          <style>
            :root { --receipt-font-weight: ${isThermal ? 700 : 400}; }
            @page {
              size: ${isThermal ? '80mm auto' : isA5 ? 'A5 portrait' : 'A4 portrait'};
              margin: ${isThermal ? '0mm !important' : isA5 ? '6mm 8mm' : '8mm 12mm'};
            }
            * {
              box-sizing: border-box;
              margin: 0;
              padding: 0;
              color: #000000 !important;
              font-weight: var(--receipt-font-weight) !important;
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
            }
            html, body {
              margin: 0 !important;
              padding: 0 !important;
              height: auto !important;
              min-height: 0 !important;
              background: #fff;
              font-family: ${isThermal ? THERMAL_FONT_FAMILY : `'Inter', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif`};
              color: #000000 !important;
              font-size: ${isA4 ? '16px' : isA5 ? '15px' : '14px'};
              font-weight: var(--receipt-font-weight) !important;
              line-height: ${isThermal ? '1.4' : '1.45'};
              width: 100%;
            }
            .bill-wrapper {
              width: ${isThermal ? '74mm' : '100%'};
              max-width: ${isThermal ? '74mm' : '100%'};
              margin: 0 auto;
              padding: 0 !important; /* Eliminates white gap at starting and ending */
            }
            .text-center { text-align: center; }
            .text-right { text-align: right; }
            .text-left { text-align: left; }
            .bold { font-weight: var(--receipt-font-weight) !important; }
            .extra-bold { font-weight: var(--receipt-font-weight) !important; }
            .uppercase { text-transform: uppercase; }

            .store-header {
              text-align: center;
              margin-top: 0 !important;
              padding-top: 0 !important;
              margin-bottom: ${isA4 ? '8px' : '4px'};
              padding-bottom: 2px;
            }
            .store-name {
              font-size: ${isA4 ? '26px' : isA5 ? '22px' : '20px'};
              font-weight: var(--receipt-font-weight) !important;
              letter-spacing: 0.5px;
              color: #000000 !important;
            }
            .store-sub {
              font-size: ${isA4 ? '15px' : isA5 ? '13.5px' : '12.5px'};
              font-weight: var(--receipt-font-weight) !important;
              color: #000000 !important;
              margin-top: 1px;
            }
            .store-contact {
              font-size: ${isA4 ? '15px' : isA5 ? '13.5px' : '12.5px'};
              font-weight: var(--receipt-font-weight) !important;
              color: #000000 !important;
              margin-top: 1px;
            }

            .section-gap {
              padding: ${isA4 ? '8px 0' : '4px 0'};
            }

            .bill-title {
              text-align: center;
              font-weight: var(--receipt-font-weight) !important;
              font-size: ${isA4 ? '18px' : isA5 ? '16px' : '15px'};
              letter-spacing: 1.5px;
              margin: 3px 0;
              color: #000000 !important;
            }

            .meta-grid {
              font-size: ${isA4 ? '15px' : isA5 ? '14px' : '13px'};
              font-weight: var(--receipt-font-weight) !important;
              margin: ${isA4 ? '6px 0' : '4px 0'};
              color: #000000 !important;
            }
            .meta-row {
              display: flex;
              justify-content: space-between;
              ${isThermal ? 'gap: 2px 8px; flex-wrap: wrap; overflow-wrap: anywhere;' : ''}
              margin-bottom: 2px;
              font-weight: var(--receipt-font-weight) !important;
              color: #000000 !important;
            }
            .meta-row strong {
              font-weight: var(--receipt-font-weight) !important;
              color: #000000 !important;
            }

            table.items-table {
              width: 100%;
              border-collapse: collapse;
              margin: ${isA4 ? '8px 0' : '4px 0'};
              font-size: ${isA4 ? '15px' : isA5 ? '14px' : '13px'};
              font-weight: var(--receipt-font-weight) !important;
              color: #000000 !important;
            }
            table.items-table th {
              padding: ${isA4 ? '6px 4px' : isA5 ? '5px 3px' : '4px 2px'};
              font-weight: var(--receipt-font-weight) !important;
              color: #000000 !important;
            }
            table.items-table td {
              padding: ${isA4 ? '6px 4px' : isA5 ? '5px 3px' : '3px 2px'};
              vertical-align: top;
              font-weight: var(--receipt-font-weight) !important;
              color: #000000 !important;
            }

            .summary-row {
              display: flex;
              justify-content: space-between;
              font-size: ${isA4 ? '15px' : isA5 ? '14px' : '13px'};
              margin-bottom: 2px;
              font-weight: var(--receipt-font-weight) !important;
              color: #000000 !important;
            }
            .grand-total-row {
              display: flex;
              justify-content: space-between;
              font-size: ${isA4 ? '22px' : isA5 ? '20px' : '18px'};
              font-weight: var(--receipt-font-weight) !important;
              padding: ${isA4 ? '6px 0' : '4px 0'};
              margin: ${isA4 ? '6px 0' : '4px 0'};
              color: #000000 !important;
            }

            .advance-row {
              display: flex;
              justify-content: space-between;
              font-size: ${isA4 ? '15px' : isA5 ? '14px' : '13px'};
              font-weight: var(--receipt-font-weight) !important;
              color: #000000 !important;
              margin-bottom: 2px;
            }
            .balance-row {
              display: flex;
              justify-content: space-between;
              font-size: ${isA4 ? '20px' : isA5 ? '18px' : '17px'};
              font-weight: var(--receipt-font-weight) !important;
              padding: ${isA4 ? '6px 0' : '4px 0'};
              margin: ${isA4 ? '6px 0' : '4px 0'};
              color: #000000 !important;
            }

            .words-block {
              font-size: ${isA4 ? '14px' : isA5 ? '13px' : '12px'};
              font-weight: var(--receipt-font-weight) !important;
              font-style: normal;
              margin: ${isA4 ? '6px 0' : '4px 0'};
              text-align: center;
              padding: 4px;
              color: #000000 !important;
            }

            .footer-notes {
              text-align: center;
              font-size: ${isA4 ? '14px' : isA5 ? '13px' : '12px'};
              color: #000000 !important;
              font-weight: var(--receipt-font-weight) !important;
              margin-top: ${isA4 ? '8px' : '4px'};
              margin-bottom: 0 !important;
              padding-bottom: 0 !important;
              line-height: 1.35;
            }

            .sign-box {
              margin-top: 25px;
              display: flex;
              justify-content: space-between;
              font-size: 14px;
              font-weight: var(--receipt-font-weight) !important;
              color: #000000 !important;
            }

            @media print {
              @page {
                size: ${isThermal ? '80mm auto' : isA5 ? 'A5 portrait' : 'A4 portrait'};
                margin: ${isThermal ? '0mm !important' : isA5 ? '6mm 8mm' : '8mm 12mm'};
              }
              html, body {
                margin: 0 !important;
                padding: 0 !important;
                height: auto !important;
                min-height: 0 !important;
                -webkit-print-color-adjust: exact !important;
                print-color-adjust: exact !important;
              }
              .bill-wrapper {
                margin: 0 auto !important;
                padding: 0 !important;
              }
            }
          </style>
        </head>
        <body>
          <div class="bill-wrapper">
            ${showStoreHeader ? `
              <div class="store-header">
                <div class="store-name">${storeInfo.name}</div>
                ${storeInfo.tagline ? `<div class="store-sub">${storeInfo.tagline}</div>` : ''}
                ${storeInfo.address ? `<div class="store-contact">${storeInfo.address}</div>` : ''}
                ${storeInfo.phone ? `<div class="store-contact">Ph: ${storeInfo.phone}</div>` : ''}
              </div>
            ` : ''}

            <div class="section-gap" aria-hidden="true"></div>
            <div class="bill-title">${billTitle || 'RETAIL INVOICE / CASH BILL'}</div>
            <div class="section-gap" aria-hidden="true"></div>

            <div class="meta-grid">
              <div class="meta-row">
                <span>Bill No: <strong>${billNo}</strong></span>
                <span>Date: ${formattedDateTime}</span>
              </div>
              ${orderNumbers ? `<div class="meta-row" style="overflow-wrap: anywhere"><span>Order No: <strong>${orderNumbers.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')}</strong></span></div>` : ''}
              <div class="meta-row">
                <span>Cashier: ${cashier}</span>
                <span>Mode: <strong>${paymentMode}</strong></span>
              </div>
              ${showCustomerDetails && (customerName || customerPhone || customerAddress) ? `
                <div class="meta-row">
                  <span>Customer: <strong>${customerName || 'Walk-in'}</strong></span>
                  ${customerPhone ? `<span>Ph: <strong>${customerPhone}</strong></span>` : ''}
                </div>
                ${customerAddress ? `<div class="meta-row"><span>Address: ${customerAddress}</span></div>` : ''}
              ` : ''}
            </div>

            <!-- Items Table -->
            <table class="items-table">
              <thead>
                <tr>
                  <th style="width: 6%;" class="text-left">#</th>
                  <th style="width: 48%;" class="text-left">Item Description</th>
                  <th style="width: 14%;" class="text-center">Qty</th>
                  <th style="width: 16%;" class="text-right">Rate</th>
                  <th style="width: 16%;" class="text-right">Total</th>
                </tr>
              </thead>
              <tbody>
                ${activeItems.map((it, idx) => `
                  <tr>
                    <td class="text-left">${idx + 1}</td>
                    <td class="text-left">
                      <div class="bold">${it.name}</div>
                      ${it.note ? `<div style="font-size: ${isA4 ? '12px' : '11px'}; font-weight: 600; color: #333;">${it.note}</div>` : ''}
                    </td>
                    <td class="text-center">${it.quantity}</td>
                    <td class="text-right">${formatINR(it.price)}</td>
                    <td class="text-right bold">${formatINR(it.quantity * it.price)}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>

            <div class="section-gap" aria-hidden="true"></div>

            <!-- Summary Totals -->
            <div class="meta-row" style="font-size: ${isA4 ? '15px' : '13px'}; margin-bottom: 4px;">
              <span>Total Items: <strong>${totalItemsCount}</strong></span>
              <span>Total Qty: <strong>${totalQuantity}</strong></span>
            </div>

            <div class="summary-row">
              <span>Subtotal:</span>
              <span>₹ ${formatINR(subtotal)}</span>
            </div>

            ${discountAmount > 0 ? `
              <div class="summary-row">
                <span>Discount:</span>
                <span>- ₹ ${formatINR(discountAmount)}</span>
              </div>
            ` : ''}

            ${showTaxBreakup && taxRate > 0 ? `
              <div class="summary-row">
                <span>CGST (${taxRate / 2}%):</span>
                <span>₹ ${formatINR(cgstAmount)}</span>
              </div>
              <div class="summary-row">
                <span>SGST (${taxRate / 2}%):</span>
                <span>₹ ${formatINR(sgstAmount)}</span>
              </div>
            ` : ''}

            ${roundOff && Math.abs(roundOffAmount) > 0.001 ? `
              <div class="summary-row">
                <span>Round Off:</span>
                <span>${roundOffAmount > 0 ? '+' : ''} ₹ ${formatINR(roundOffAmount)}</span>
              </div>
            ` : ''}

            <div class="grand-total-row">
              <span>TOTAL AMOUNT:</span>
              <span>₹ ${formatINR(grandTotal)}</span>
            </div>

            ${advanceAmountNum > 0 ? `
              <div class="advance-row">
                <span>ADVANCE PAID (-):</span>
                <span>- ₹ ${formatINR(advanceAmountNum)}</span>
              </div>
              <div class="balance-row">
                <span>BALANCE DUE / PAYABLE:</span>
                <span>₹ ${formatINR(balanceAmount)}</span>
              </div>
            ` : ''}

            ${showWords && wordsTotal ? `
              <div class="words-block">
                ${wordsTotal}
              </div>
            ` : ''}

            <div class="section-gap" aria-hidden="true"></div>
            <div class="footer-notes">
              <p style="font-weight: 400; color: #000;">${footerNotes}</p>
              ${termsText ? `<p style="font-size: ${isA4 ? '12px' : '11px'}; font-weight: 400; margin-top: 2px; color: #000;">${termsText}</p>` : ''}
            </div>

            ${!isThermal ? `
              <div class="sign-box">
                <div>Customer Signature</div>
                <div>Authorized Signatory / Timelines</div>
              </div>
            ` : ''}
          </div>

          <script>
            window.onload = function() {
              window.focus();
              window.print();
              setTimeout(() => { window.close(); }, 600);
            };
          </script>
        </body>
      </html>
    `;

    printWin.document.write(html);
    printWin.document.close();
  };

  return (
    <Modal
      title={editRecord ? `Edit Bill — ${billNo}` : "Bill Designer & Printout"}
      onClose={onClose}
      size="max-w-7xl"
    >
      <div className="space-y-4">
        {/* Top Control Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 p-3 bg-surface-elevated border border-surface-border rounded-xl">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-semibold uppercase tracking-wider text-gray-500">
              Paper Size:
            </span>
            <div className="inline-flex p-1 bg-surface-card border border-surface-border rounded-lg">
              <button
                type="button"
                onClick={() => setPaperSize('a4')}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-all ${
                  paperSize === 'a4'
                    ? 'bg-gradient-brand text-white shadow-sm'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                A4 (Fit to Paper)
              </button>
              <button
                type="button"
                onClick={() => setPaperSize('a5')}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-all ${
                  paperSize === 'a5'
                    ? 'bg-gradient-brand text-white shadow-sm'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                A5 (Half Sheet)
              </button>
              <button
                type="button"
                onClick={() => setPaperSize('thermal')}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-all ${
                  paperSize === 'thermal'
                    ? 'bg-gradient-brand text-white shadow-sm'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                Thermal (80mm Roll)
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowSettings(!showSettings)}
              className={`btn-sm ${showSettings ? 'btn-primary' : 'btn-secondary'} flex items-center gap-1.5`}
            >
              <Settings2 className="w-3.5 h-3.5" />
              Store & Bill Settings
              {showSettings ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
            </button>

            {historyList.length > 0 && (
              <button
                type="button"
                onClick={() => setShowHistory(!showHistory)}
                className={`btn-sm ${showHistory ? 'btn-primary' : 'btn-secondary'} flex items-center gap-1.5`}
              >
                <History className="w-3.5 h-3.5" />
                Recent Bills ({historyList.length})
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleClearBill}
              className="btn-sm btn-ghost text-rose-600 hover:bg-rose-50"
            >
              <Trash2 className="w-3.5 h-3.5" /> Clear Bill
            </button>

            <button
              type="button"
              onClick={handleSubmitBill}
              disabled={activeItems.length === 0 || isSubmitting || (isSubmitted && !editRecord)}
              className={`btn-sm font-semibold flex items-center gap-1.5 shadow-sm transition-all ${
                isSubmitted && !editRecord
                  ? 'bg-emerald-100 text-emerald-800 border border-emerald-300 cursor-default'
                  : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-100 cursor-pointer'
              }`}
            >
              {isSubmitting ? <Loader className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
              {editRecord ? (isSubmitting ? 'Updating…' : 'Update Bill') : (isSubmitted ? 'Submitted ✓' : 'Submit Bill')}
            </button>

            <button
              type="button"
              onClick={handlePrint}
              disabled={activeItems.length === 0}
              className="btn-sm btn-primary shadow-md flex items-center gap-1.5"
            >
              <Printer className="w-4 h-4" /> Print Bill
            </button>
          </div>
        </div>

        {/* Collapsible Store & Invoice Settings Panel */}
        {showSettings && (
          <div className="p-4 bg-gray-50 border border-gray-200 rounded-xl space-y-4 animate-fade-in text-xs">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="font-bold text-gray-900 text-sm flex items-center gap-1.5">
                <Store className="w-4 h-4 text-brand-600" /> Store & Bill Header Configuration
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleResetBillSettings}
                  className="btn-sm btn-ghost text-gray-600 hover:bg-gray-200 text-xs"
                  title="Restore default store & bill settings"
                >
                  Reset Defaults
                </button>
                <button
                  type="button"
                  onClick={handleSaveBillSettings}
                  className="btn-sm bg-emerald-600 hover:bg-emerald-700 text-white font-semibold flex items-center gap-1.5 shadow-sm"
                >
                  <Check className="w-3.5 h-3.5" /> Save Settings as Default
                </button>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="label">Store / Shop Name</label>
                <input
                  type="text"
                  className="input text-xs"
                  value={storeInfo.name}
                  onChange={(e) => setStoreInfo({ ...storeInfo, name: e.target.value })}
                />
              </div>
              <div>
                <label className="label">Subtitle / Category</label>
                <input
                  type="text"
                  className="input text-xs"
                  value={storeInfo.tagline}
                  onChange={(e) => setStoreInfo({ ...storeInfo, tagline: e.target.value })}
                />
              </div>
              <div>
                <label className="label">Store Phone</label>
                <input
                  type="text"
                  className="input text-xs"
                  value={storeInfo.phone}
                  onChange={(e) => setStoreInfo({ ...storeInfo, phone: e.target.value })}
                />
              </div>
              <div>
                <label className="label">Address / Location</label>
                <input
                  type="text"
                  className="input text-xs"
                  value={storeInfo.address}
                  onChange={(e) => setStoreInfo({ ...storeInfo, address: e.target.value })}
                />
              </div>
              <div>
                <label className="label font-bold text-gray-800">
                  {editRecord ? 'Bill Edited By * (Mandatory)' : 'Bill Created By * (Mandatory)'}
                  <span className="ml-1 text-rose-500 text-[11px] font-semibold">(Required)</span>
                </label>
                <select
                  className={`input text-xs mb-1 font-semibold ${!cashier || !cashier.trim() ? 'border-rose-400 ring-1 ring-rose-300' : 'border-purple-300'}`}
                  value={panelUsers.some(u => u.name === cashier) ? cashier : '__other__'}
                  onChange={(e) => {
                    if (e.target.value !== '__other__') setCashier(e.target.value);
                  }}
                  required
                >
                  <option value="">-- Select Person (Required) --</option>
                  {panelUsers.map(u => (
                    <option key={u.id} value={u.name}>{u.name} ({u.role})</option>
                  ))}
                  <option value="__other__">— Type custom name —</option>
                </select>
                <input
                  type="text"
                  className={`input text-xs ${!cashier || !cashier.trim() ? 'border-rose-400' : ''}`}
                  placeholder="Or type custom name here (required)..."
                  value={cashier}
                  onChange={(e) => setCashier(e.target.value)}
                  required
                />
                {(!cashier || !cashier.trim()) && (
                  <p className="text-[11px] text-rose-500 mt-1 font-semibold">
                    ⚠️ This field is mandatory before submitting.
                  </p>
                )}
              </div>
              <div>
                <label className="label">Bill Heading / Title</label>
                <input
                  type="text"
                  className="input text-xs"
                  value={billTitle}
                  onChange={(e) => setBillTitle(e.target.value)}
                  placeholder="RETAIL CASH MEMO / BILL"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="label">Terms / Return Policy</label>
                <input
                  type="text"
                  className="input text-xs"
                  value={termsText}
                  onChange={(e) => setTermsText(e.target.value)}
                  placeholder="Goods once sold cannot be returned without bill."
                />
              </div>
            </div>

            <div className="pt-2 border-t border-gray-200">
              <div className="text-xs font-semibold text-gray-700 mb-2">Display Elements On Printout:</div>
              <div className="flex flex-wrap gap-4">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showStoreHeader}
                    onChange={(e) => setShowStoreHeader(e.target.checked)}
                    className="rounded text-brand-600"
                  />
                  <span>Show Store Header & Address</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showCustomerDetails}
                    onChange={(e) => setShowCustomerDetails(e.target.checked)}
                    className="rounded text-brand-600"
                  />
                  <span>Show Customer Info</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showTaxBreakup}
                    onChange={(e) => setShowTaxBreakup(e.target.checked)}
                    className="rounded text-brand-600"
                  />
                  <span>Show CGST / SGST Breakup</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showWords}
                    onChange={(e) => setShowWords(e.target.checked)}
                    className="rounded text-brand-600"
                  />
                  <span>Show Amount in Words</span>
                </label>
              </div>
            </div>
          </div>
        )}

        {/* Collapsible Recent Bills History Panel */}
        {showHistory && (
          <div className="p-4 bg-purple-50/70 border border-purple-200 rounded-xl space-y-2 animate-fade-in text-xs">
            <div className="flex items-center justify-between">
              <span className="font-bold text-purple-900 text-sm flex items-center gap-1.5">
                <History className="w-4 h-4 text-purple-600" /> Recent Bills History
              </span>
              <button
                onClick={() => setShowHistory(false)}
                className="btn-icon text-gray-500 hover:text-gray-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 max-h-48 overflow-y-auto pt-1">
              {historyList.map((hist) => (
                <div
                  key={hist.billNo}
                  onClick={() => handleLoadBill(hist)}
                  className="p-2.5 bg-white border border-purple-200 rounded-lg hover:border-brand-500 hover:shadow-sm cursor-pointer transition-all flex items-center justify-between"
                >
                  <div>
                    <div className="font-bold text-gray-900">{hist.billNo}</div>
                    <div className="text-[11px] text-gray-500">{hist.customerName || 'Walk-in'} • {hist.items?.length || 0} items</div>
                  </div>
                  <div className="text-right">
                    <div className="font-bold text-brand-600">₹ {formatINR(hist.grandTotal)}</div>
                    <div className="text-[10px] text-gray-400">{hist.paymentMode}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 2-Column Main Workspace */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* LEFT: Bill Builder (7 Cols) */}
          <div className="lg:col-span-7 space-y-4">
            {/* Auto-Generate Bill from Order */}
            <div ref={orderPickerRef} className="card p-3.5 space-y-2 relative z-40 border-brand-200 bg-brand-50/30">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-xs font-bold text-gray-800 uppercase tracking-wider flex items-center gap-1.5">
                  <FileText className="w-4 h-4 text-brand-600" /> Auto-Generate Bill from Order
                </span>
                {linkedOrder && (
                  <div className="flex items-center gap-2 text-[11px]">
                    <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold font-mono">
                      Linked: {linkedOrder.orderNo || 'Order'}
                    </span>
                    <button
                      type="button"
                      onClick={() => loadOrderIntoBill(linkedOrder.id)}
                      className="text-brand-600 hover:underline font-semibold"
                      title="Reload latest items & prices from this order"
                    >
                      Re-sync
                    </button>
                    <button
                      type="button"
                      onClick={() => setLinkedOrder(null)}
                      className="text-gray-400 hover:text-rose-600"
                      title="Unlink order"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  className="input pl-8 pr-8 text-xs bg-white"
                  placeholder="Search order by Order No (ORD-...), Bag No, customer name, or phone..."
                  value={orderSearch}
                  onFocus={() => setOrderDropdownOpen(true)}
                  onChange={(e) => {
                    setOrderSearch(e.target.value);
                    setOrderDropdownOpen(true);
                  }}
                />
                {loadingOrder && (
                  <Loader className="w-3.5 h-3.5 animate-spin text-brand-600 absolute right-3 top-1/2 -translate-y-1/2" />
                )}

                {orderDropdownOpen && (
                  <div className="absolute left-0 right-0 top-full mt-1 bg-white border border-brand-200 rounded-xl shadow-2xl max-h-60 overflow-y-auto z-50 divide-y divide-gray-100 text-xs">
                    {filteredOrders.length === 0 ? (
                      <div className="p-3 text-center text-gray-400">No matching orders found.</div>
                    ) : (
                      filteredOrders.slice(0, 15).map((o) => (
                        <button
                          key={o.id}
                          type="button"
                          onClick={() => loadOrderIntoBill(o.id)}
                          className="w-full text-left px-3 py-2 hover:bg-brand-50 flex items-center justify-between gap-2 transition-colors"
                        >
                          <div className="min-w-0">
                            <div className="font-bold text-gray-900 flex items-center gap-2">
                              <span className="font-mono text-brand-700">{o.orderNo || 'No Order #'}</span>
                              <span className="truncate">{o.customer?.name || 'Walk-in'}</span>
                            </div>
                            <div className="text-[10px] text-gray-500 flex items-center gap-2">
                              {o.customer?.phone && <span>📞 {o.customer.phone}</span>}
                              <span>{o._count?.items || 0} item(s)</span>
                              {o.status && <span className="px-1.5 py-0.2 rounded bg-gray-100 text-gray-700">{o.status}</span>}
                            </div>
                          </div>
                          <span className="text-[11px] font-semibold text-brand-600 shrink-0 flex items-center gap-1">
                            Load <ArrowRight className="w-3 h-3" />
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Bill Meta Row: Bill No, Date, Customer */}
            <div className="card p-3.5 space-y-3 relative z-30">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div>
                  <label className="label flex items-center justify-between">
                    <span>Bill / Invoice No</span>
                    <button
                      type="button"
                      onClick={() => setBillNo(generateBillNumber())}
                      className="text-brand-600 hover:underline flex items-center gap-0.5"
                    >
                      <RefreshCw className="w-3 h-3" /> New
                    </button>
                  </label>
                  <input
                    type="text"
                    className="input font-mono font-bold text-xs"
                    value={billNo}
                    onChange={(e) => setBillNo(e.target.value)}
                  />
                </div>

                <div>
                  <label className="label">Date & Time</label>
                  <input
                    type="datetime-local"
                    className="input text-xs"
                    value={billDate}
                    onChange={(e) => setBillDate(e.target.value)}
                  />
                </div>

                <CustomerSelectDropdown
                  customerName={customerName}
                  setCustomerName={setCustomerName}
                  customerPhone={customerPhone}
                  setCustomerPhone={setCustomerPhone}
                  onSelectCustomer={handleCustomerSelected}
                />
              </div>

              {customerName !== 'Walk-in Customer' && (
                <div className="space-y-2 text-xs">
                  <div>
                    <label className="label">Customer Address (Optional)</label>
                    <input
                      type="text"
                      className="input text-xs"
                      placeholder="Customer address on bill..."
                      value={customerAddress}
                      onChange={(e) => setCustomerAddress(e.target.value)}
                    />
                  </div>
                  {customerOrders.length > 1 && (
                    <div className="flex items-center gap-1.5 flex-wrap pt-1">
                      <span className="text-[11px] font-semibold text-gray-500">Customer Orders:</span>
                      {customerOrders.map((o) => (
                        <button
                          key={o.id}
                          type="button"
                          onClick={() => loadOrderIntoBill(o.id)}
                          className={`px-2 py-0.5 rounded-md text-[11px] font-mono font-semibold border transition-colors ${
                            linkedOrder?.id === o.id
                              ? 'bg-brand-600 text-white border-brand-600'
                              : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-brand-50 hover:border-brand-300'
                          }`}
                        >
                          {o.orderNo || 'Order'}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => loadAllCustomerOrdersIntoBill(customerOrders)}
                        className={`px-2 py-0.5 rounded-md text-[11px] font-semibold border transition-colors ${
                          linkedOrder?.id === 'ALL'
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                        }`}
                      >
                        All Orders ({customerOrders.length})
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Product Scanner / Picker & Custom Item Bar */}
            <div className="card p-3.5 space-y-2 relative z-10">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-gray-800 uppercase tracking-wider flex items-center gap-1.5">
                  <ShoppingCart className="w-4 h-4 text-brand-600" /> Add Items to Bill
                </span>
                <button
                  type="button"
                  onClick={() => setShowCustomForm(!showCustomForm)}
                  className="text-xs text-brand-600 font-semibold hover:underline flex items-center gap-1"
                >
                  <Plus className="w-3 h-3" /> {showCustomForm ? 'Cancel Custom' : 'Add Custom Item'}
                </button>
              </div>

              {/* QR Code / Product Search Bar */}
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    className="input pl-9 pr-8 text-xs w-full"
                    placeholder="Scan QR code or search product name / item code…"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && searchQuery.trim()) {
                        e.preventDefault();
                        handleScanProductCode(searchQuery);
                      }
                    }}
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}

                  {/* Autocomplete Dropdown */}
                  {searchResults.length > 0 && (
                    <div className="absolute left-0 right-0 top-full mt-1 bg-white border border-gray-200 rounded-xl shadow-lg z-30 divide-y divide-gray-100 overflow-hidden">
                      {searchResults.map((p) => (
                        <div
                          key={p.id}
                          onClick={() => handleAddProduct(p)}
                          className="p-2.5 hover:bg-brand-50 cursor-pointer flex items-center justify-between transition-colors"
                        >
                          <div>
                            <div className="font-semibold text-xs text-gray-900">{p.name}</div>
                            <div className="text-[11px] text-gray-400 font-mono flex items-center gap-1 mt-0.5">
                              <QrCode className="w-3 h-3 text-brand-600" /> Code: {p.barcode} • Available: {p.quantity}
                            </div>
                          </div>
                          <div className="flex items-center gap-3">
                            <span className="font-bold text-xs text-brand-600">₹ {formatINR(p.price)}</span>
                            <span className="btn-sm btn-primary py-0.5 px-2 text-[11px]">+ Add</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setShowCameraScanner(true)}
                  className="btn bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-200 text-xs px-3 py-2 rounded-xl flex items-center gap-1.5 font-bold transition-all flex-shrink-0 shadow-xs"
                  title="Scan product QR code using device camera"
                >
                  <Camera className="w-3.5 h-3.5" /> Scan QR
                </button>
              </div>

              {/* Quick-add chips for available products */}
              {availableProducts.length > 0 && !searchQuery && (
                <div className="flex items-center gap-1.5 flex-wrap pt-1">
                  <span className="text-[11px] text-gray-400 font-medium">Quick Pick:</span>
                  {availableProducts.slice(0, 5).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handleAddProduct(p)}
                      className="px-2 py-0.5 bg-gray-100 hover:bg-brand-50 hover:text-brand-700 hover:border-brand-300 border border-transparent rounded-md text-[11px] font-medium text-gray-700 transition-colors"
                    >
                      + {p.name} (₹{formatINR(p.price)})
                    </button>
                  ))}
                </div>
              )}

              {/* Inline Custom Item Form */}
              {showCustomForm && (
                <form
                  onSubmit={handleAddCustom}
                  className="p-3 bg-brand-50/50 border border-brand-200 rounded-lg space-y-2.5 animate-fade-in text-xs"
                >
                  <div className="font-semibold text-gray-800 text-xs">New Custom Item</div>
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                    <div className="sm:col-span-2">
                      <input
                        type="text"
                        className="input text-xs"
                        placeholder="Item description (e.g., Alteration, Lining)"
                        value={customName}
                        onChange={(e) => setCustomName(e.target.value)}
                        autoFocus
                      />
                    </div>
                    <div>
                      <input
                        type="number"
                        min="0.01"
                        step="any"
                        className="input text-xs"
                        placeholder="Qty"
                        value={customQty}
                        onChange={(e) => setCustomQty(e.target.value)}
                      />
                    </div>
                    <div>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        className="input text-xs"
                        placeholder="Unit Price ₹"
                        value={customPrice}
                        onChange={(e) => setCustomPrice(e.target.value)}
                      />
                    </div>
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowCustomForm(false)}
                      className="btn-sm btn-secondary"
                    >
                      Cancel
                    </button>
                    <button type="submit" className="btn-sm btn-primary">
                      Add to Bill
                    </button>
                  </div>
                </form>
              )}
            </div>

            {/* Bill Items Table */}
            <div className="card overflow-hidden">
              <div className="p-3 bg-surface-elevated border-b border-surface-border flex items-center justify-between">
                <span className="text-xs font-bold text-gray-800 uppercase tracking-wider">
                  Bill Line Items ({activeItems.length}{items.length !== activeItems.length ? ` of ${items.length}` : ''})
                </span>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={handleAddBlankRow}
                    className="text-xs text-brand-600 font-semibold hover:underline flex items-center gap-1"
                  >
                    <Plus className="w-3 h-3" /> Add Row
                  </button>
                  <span className="text-xs text-gray-500">
                    Total Qty: <strong className="text-gray-900">{totalQuantity}</strong>
                  </span>
                </div>
              </div>

              <div className="table-wrapper border-0 rounded-none max-h-72 overflow-y-auto">
                <table className="table text-xs">
                  <thead>
                    <tr>
                      <th className="w-8">#</th>
                      <th>Product Name</th>
                      <th className="w-28 text-center">Qty</th>
                      <th className="w-28 text-right">Unit Price (₹)</th>
                      <th className="w-28 text-right">Total Price (₹)</th>
                      <th className="w-10 text-center"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="text-center py-8 text-gray-400">
                          <ShoppingCart className="w-8 h-8 mx-auto mb-1 opacity-30" />
                          <p className="font-medium text-xs">No items added to the bill yet.</p>
                          <p className="text-[11px] text-gray-400">Scan QR code, search product, or click quick pick above.</p>
                        </td>
                      </tr>
                    ) : (
                      items.map((it, idx) => (
                        <tr
                          key={it.id}
                          className={it.alreadyBilled ? 'bg-gray-100/80 opacity-60' : 'hover:bg-brand-50/20'}
                        >
                          <td className={`font-mono text-gray-500 ${it.alreadyBilled ? 'blur-[0.6px]' : ''}`}>{idx + 1}</td>
                          <td>
                            <div className={it.alreadyBilled ? 'blur-[0.6px] pointer-events-none select-none' : ''}>
                              <input
                                type="text"
                                className="w-full bg-transparent font-medium text-gray-900 focus:outline-none focus:border-b border-brand-500"
                                value={it.name}
                                onChange={(e) => handleUpdateItem(it.id, 'name', e.target.value)}
                                disabled={it.alreadyBilled}
                              />
                              <input
                                type="text"
                                className="w-full bg-transparent text-[10px] text-gray-500 focus:outline-none focus:border-b border-brand-300 mt-0.5"
                                placeholder="Optional note / details..."
                                value={it.note || ''}
                                onChange={(e) => handleUpdateItem(it.id, 'note', e.target.value)}
                                disabled={it.alreadyBilled}
                              />
                            </div>
                            {it.alreadyBilled && (
                              <div className="mt-1 flex items-center gap-2">
                                <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-300 text-[10px] font-bold">
                                  Already Billed{it.billedInBillNo ? ` (${it.billedInBillNo})` : ''}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleUpdateItem(it.id, 'alreadyBilled', false)}
                                  className="text-[10px] font-semibold text-purple-700 hover:underline"
                                  title="Include this item in this bill anyway"
                                >
                                  Re-bill
                                </button>
                              </div>
                            )}
                          </td>
                          <td className={it.alreadyBilled ? 'blur-[0.6px] pointer-events-none' : ''}>
                            <div className="flex items-center justify-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleUpdateQty(it.id, -1)}
                                className="w-6 h-6 rounded bg-gray-100 hover:bg-gray-200 flex items-center justify-center text-gray-700"
                              >
                                <Minus className="w-3 h-3" />
                              </button>
                              <input
                                type="number"
                                min="0.01"
                                step="any"
                                className="w-12 text-center font-bold text-xs bg-gray-50 border border-gray-200 rounded py-0.5"
                                value={it.quantity}
                                onChange={(e) => {
                                  const raw = e.target.value;
                                  if (raw === '') {
                                    handleUpdateItem(it.id, 'quantity', '');
                                    return;
                                  }
                                  const val = parseFloat(raw);
                                  handleUpdateItem(it.id, 'quantity', isNaN(val) ? 1 : Math.max(0, val));
                                }}
                                onBlur={(e) => {
                                  const val = parseFloat(e.target.value);
                                  if (isNaN(val) || val <= 0) handleUpdateItem(it.id, 'quantity', 1);
                                }}
                              />
                              <button
                                type="button"
                                onClick={() => handleUpdateQty(it.id, 1)}
                                className="w-6 h-6 rounded bg-gray-100 hover:bg-gray-200 flex items-center justify-center text-gray-700"
                              >
                                <Plus className="w-3 h-3" />
                              </button>
                            </div>
                          </td>
                          <td className={`text-right ${it.alreadyBilled ? 'blur-[0.6px] pointer-events-none' : ''}`}>
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              className="w-20 text-right font-medium text-xs bg-gray-50 border border-gray-200 rounded py-0.5 px-1.5"
                              value={it.price}
                              disabled={it.alreadyBilled}
                              onChange={(e) => {
                                const val = parseFloat(e.target.value);
                                handleUpdateItem(it.id, 'price', isNaN(val) ? 0 : Math.max(0, val));
                              }}
                            />
                          </td>
                          <td className={`text-right font-bold text-gray-900 font-mono ${it.alreadyBilled ? 'blur-[0.6px]' : ''}`}>
                            ₹ {formatINR((Number(it.quantity) || 0) * (Number(it.price) || 0))}
                          </td>
                          <td className="text-center">
                            <button
                              type="button"
                              onClick={() => handleRemoveItem(it.id)}
                              className="text-rose-400 hover:text-rose-600 p-1"
                              title="Remove item"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Calculations: Discounts, Tax, Advance, Payment */}
            <div className="card p-3.5 space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                {/* Discount */}
                <div>
                  <label className="label flex items-center justify-between">
                    <span>Discount ({discountType === 'percent' ? '%' : '₹'})</span>
                    <button
                      type="button"
                      onClick={() => setDiscountType(discountType === 'flat' ? 'percent' : 'flat')}
                      className="text-[10px] text-brand-600 font-semibold hover:underline"
                      title="Switch between flat ₹ and %"
                    >
                      Switch to {discountType === 'flat' ? '%' : '₹'}
                    </button>
                  </label>
                  <input
                    type="number"
                    min="0"
                    max={discountType === 'percent' ? 100 : undefined}
                    step="0.1"
                    className="input text-xs"
                    placeholder="0"
                    value={discountVal || ''}
                    onChange={(e) => setDiscountVal(parseFloat(e.target.value) || 0)}
                  />
                </div>

                {/* Tax / GST */}
                <div>
                  <label className="label">Tax / GST (%)</label>
                  <div className="flex gap-1">
                    <select
                      className="select text-xs flex-1"
                      value={[0, 5, 12, 18].includes(taxRate) ? taxRate : 'custom'}
                      onChange={(e) => {
                        if (e.target.value === 'custom') return;
                        setTaxRate(parseFloat(e.target.value) || 0);
                      }}
                    >
                      <option value={0}>0%</option>
                      <option value={5}>5%</option>
                      <option value={12}>12%</option>
                      <option value={18}>18%</option>
                      <option value="custom">Custom</option>
                    </select>
                    <input
                      type="number"
                      min="0"
                      max="100"
                      step="0.5"
                      className="input text-xs w-14 text-center"
                      value={taxRate}
                      onChange={(e) => setTaxRate(Math.max(0, parseFloat(e.target.value) || 0))}
                      title="Custom GST %"
                    />
                  </div>
                </div>

                {/* Advance Paid */}
                <div>
                  <label className="label">Advance Paid (₹)</label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    className="input text-xs"
                    placeholder="0"
                    value={advanceAmount || ''}
                    onChange={(e) => setAdvanceAmount(parseFloat(e.target.value) || 0)}
                  />
                </div>

                {/* Payment Mode */}
                <div>
                  <label className="label">Payment Mode</label>
                  <select
                    className="select text-xs"
                    value={paymentMode}
                    onChange={(e) => setPaymentMode(e.target.value)}
                  >
                    <option value="UPI">UPI</option>
                    <option value="Scanner">Scanner</option>
                    <option value="phone number">phone number</option>
                    <option value="Cash">Cash</option>
                    <option value="Card">Card</option>
                  </select>
                </div>
              </div>

              {/* Round Off Toggle & Footer note */}
              <div className="flex items-center justify-between gap-4 pt-1">
                <label className="inline-flex items-center gap-2 cursor-pointer text-xs text-gray-700">
                  <input
                    type="checkbox"
                    checked={roundOff}
                    onChange={(e) => setRoundOff(e.target.checked)}
                    className="rounded text-brand-600"
                  />
                  <span>Auto Round Off to nearest Rupee</span>
                </label>

                <div className="flex-1 max-w-xs">
                  <input
                    type="text"
                    className="input py-1 text-xs"
                    placeholder="Footer note on receipt…"
                    value={footerNotes}
                    onChange={(e) => setFooterNotes(e.target.value)}
                  />
                </div>
              </div>
            </div>

            {/* Advance Amount & Proof Upload Section */}
            <div className="card p-3.5 space-y-3 text-xs bg-purple-50/50 border border-purple-200">
              <div className="flex items-center justify-between">
                <div className="font-bold text-gray-900 flex items-center gap-1.5">
                  <Wallet className="w-4 h-4 text-purple-600" />
                  <span>Advance Payment Details</span>
                </div>
                {advanceAmountNum > 0 && (
                  <span className="badge bg-emerald-100 text-emerald-800 text-[11px] font-semibold">
                    ₹{formatINR(advanceAmountNum)} Advance Applied
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
                <div>
                  <label className="label">Advance Amount Paid (₹)</label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    className="input text-xs font-bold"
                    placeholder="e.g. 500"
                    value={advanceAmount || ''}
                    onChange={(e) => setAdvanceAmount(parseFloat(e.target.value) || 0)}
                  />
                  <p className="text-[10px] text-gray-500 mt-1">
                    Reduces the total amount payable on the customer bill.
                  </p>
                </div>

                <div>
                  <label className="label">Upload Advance Proof Photos</label>
                  <div className="grid grid-cols-2 gap-2.5">
                    {[0, 1].map((slotIdx) => {
                      const photoUrl = advanceProofPhotos[slotIdx];
                      return photoUrl ? (
                        <div key={slotIdx} className="relative h-16 rounded-xl border-2 border-purple-300 overflow-hidden group shadow-sm bg-white">
                          <img src={photoUrl} alt={`Advance Proof ${slotIdx + 1}`} className="w-full h-full object-cover" />
                          <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => window.open(photoUrl, '_blank')}
                              className="w-6 h-6 rounded-full bg-white/80 hover:bg-white text-gray-900 flex items-center justify-center cursor-pointer"
                              title={`View Photo ${slotIdx + 1}`}
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setAdvanceProofPhotos((prev) => {
                                const next = [...prev];
                                next[slotIdx] = '';
                                return next;
                              })}
                              className="w-6 h-6 rounded-full bg-rose-500 hover:bg-rose-600 text-white flex items-center justify-center cursor-pointer"
                              title={`Remove Photo ${slotIdx + 1}`}
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ) : (
                        <label key={slotIdx} className="h-16 cursor-pointer flex flex-col items-center justify-center gap-1 border-2 border-dashed border-purple-200 hover:border-purple-400 bg-white hover:bg-purple-50/50 px-2 rounded-xl transition-all text-center">
                          <ImagePlus className="w-4 h-4 text-purple-600" />
                          <span className="text-[11px] font-semibold text-purple-700">Photo {slotIdx + 1}</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => handleAdvanceProofFile(slotIdx, e)}
                          />
                        </label>
                      );
                    })}
                  </div>
                </div>
              </div>

              {advanceAmountNum > 0 && (
                <div className="bg-white rounded-xl p-2.5 border border-purple-100 flex items-center justify-between text-xs font-medium">
                  <div>
                    <span className="text-gray-500">Gross Total: </span>
                    <span className="font-bold text-gray-800">₹{formatINR(grandTotal)}</span>
                    <span className="mx-2 text-gray-300">|</span>
                    <span className="text-emerald-700">Advance: -₹{formatINR(advanceAmountNum)}</span>
                  </div>
                  <div className="text-right font-black text-purple-900 text-sm">
                    <span>Balance Due: ₹{formatINR(balanceAmount)}</span>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* RIGHT: Live Bill Preview (5 Cols) */}
          <div className="lg:col-span-5 space-y-3 sticky top-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-gray-700 uppercase tracking-wider flex items-center gap-1.5">
                <FileText className="w-4 h-4 text-brand-600" /> Live Receipt Preview
              </span>
              <span className="badge badge-admin text-[11px]">
                {paperSize === 'a4' ? 'A4 (Fit to Paper)' : paperSize === 'a5' ? 'A5 (Half Sheet)' : 'Thermal (80mm POS)'}
              </span>
            </div>

            {/* Simulated Receipt Paper Box */}
            <div className="bg-amber-50/40 p-4 border border-amber-200/60 rounded-xl shadow-inner max-h-[620px] overflow-y-auto">
              <div
                className={`bg-white border border-gray-300 shadow-md mx-auto p-4 transition-all font-normal [&_strong]:font-normal [&_th]:font-normal ${
                  paperSize === 'thermal'
                    ? 'max-w-[360px] text-sm leading-snug text-black [&_*]:!font-bold [&_*]:!text-black'
                    : paperSize === 'a5'
                    ? 'max-w-[460px] text-sm text-gray-900'
                    : 'w-full text-sm text-gray-900'
                }`}
                style={{
                  fontFamily: paperSize === 'thermal' ? THERMAL_FONT_FAMILY : 'inherit',
                }}
              >
                {/* Store Header */}
                {showStoreHeader && (
                  <div className="text-center space-y-1 pb-2">
                    <div className="font-normal text-base md:text-lg tracking-wide text-gray-900 uppercase">
                      {storeInfo.name}
                    </div>
                    {storeInfo.tagline && <div className="text-xs text-gray-600">{storeInfo.tagline}</div>}
                    {storeInfo.address && <div className="text-xs text-gray-600">{storeInfo.address}</div>}
                    {storeInfo.phone && <div className="text-xs text-gray-600">Ph: {storeInfo.phone}</div>}
                  </div>
                )}

                <div className="h-2" aria-hidden="true" />
                <div className="text-center font-normal text-sm uppercase tracking-wider">
                  {billTitle || 'RETAIL CASH MEMO / BILL'}
                </div>
                <div className="h-2" aria-hidden="true" />

                {/* Metadata */}
                <div className="space-y-1 text-xs">
                  <div className={`flex justify-between ${paperSize === 'thermal' ? 'flex-wrap gap-x-2' : ''}`}>
                    <span>Bill No: <strong>{billNo}</strong></span>
                    <span>Date: {formattedDateTime}</span>
                  </div>
                  {orderNumbers && <div className="break-words">Order No: <strong>{orderNumbers}</strong></div>}
                  <div className="flex justify-between">
                    <span>Cashier: {cashier}</span>
                    <span>Mode: <strong>{paymentMode}</strong></span>
                  </div>
                  {showCustomerDetails && (customerName || customerPhone || customerAddress) && (
                    <>
                      <div className="flex justify-between">
                        <span>Customer: {customerName}</span>
                        {customerPhone && <span>Ph: {customerPhone}</span>}
                      </div>
                      {customerAddress && (
                        <div className="text-[11px] text-gray-600">Address: {customerAddress}</div>
                      )}
                    </>
                  )}
                </div>

                <div className="h-2" aria-hidden="true" />

                {/* Items List */}
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-gray-700">
                      <th className="text-left py-1 w-5">#</th>
                      <th className="text-left py-1">Item</th>
                      <th className="text-center py-1 w-8">Qty</th>
                      <th className="text-right py-1 w-12">Rate</th>
                      <th className="text-right py-1 w-14">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {activeItems.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="text-center py-4 text-gray-400 italic">
                          (Items will appear here)
                        </td>
                      </tr>
                    ) : (
                      activeItems.map((it, idx) => (
                        <tr key={it.id} className="py-1">
                          <td className="text-left align-top">{idx + 1}</td>
                          <td className="text-left align-top font-normal">
                            <div>{it.name}</div>
                            {it.note && (
                              <div className="text-[11px] text-gray-500 font-normal">{it.note}</div>
                            )}
                          </td>
                          <td className="text-center align-top">{it.quantity}</td>
                          <td className="text-right align-top">{formatINR(it.price)}</td>
                          <td className="text-right align-top font-normal">
                            {formatINR(it.quantity * it.price)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>

                <div className="h-2" aria-hidden="true" />

                {/* Subtotals & Calculations */}
                <div className="space-y-1 text-xs">
                  <div className="flex justify-between text-gray-500">
                    <span>Total Items: {totalItemsCount}</span>
                    <span>Total Qty: {totalQuantity}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Subtotal:</span>
                    <span>₹ {formatINR(subtotal)}</span>
                  </div>

                  {discountAmount > 0 && (
                    <div className="flex justify-between text-emerald-700 font-normal">
                      <span>Discount:</span>
                      <span>- ₹ {formatINR(discountAmount)}</span>
                    </div>
                  )}

                  {showTaxBreakup && taxRate > 0 && (
                    <>
                      <div className="flex justify-between text-gray-600">
                        <span>CGST (${taxRate / 2}%):</span>
                        <span>₹ {formatINR(cgstAmount)}</span>
                      </div>
                      <div className="flex justify-between text-gray-600">
                        <span>SGST (${taxRate / 2}%):</span>
                        <span>₹ {formatINR(sgstAmount)}</span>
                      </div>
                    </>
                  )}

                  {roundOff && Math.abs(roundOffAmount) > 0.001 && (
                    <div className="flex justify-between text-gray-500">
                      <span>Round Off:</span>
                      <span>{roundOffAmount > 0 ? '+' : ''} ₹ {formatINR(roundOffAmount)}</span>
                    </div>
                  )}
                </div>

                <div className="flex justify-between text-xs font-normal text-gray-800 pt-1">
                  <span>TOTAL AMOUNT:</span>
                  <span>₹ {formatINR(grandTotal)}</span>
                </div>

                {advanceAmountNum > 0 && (
                  <>
                    <div className="flex justify-between text-xs font-normal text-emerald-700">
                      <span>ADVANCE PAID (-):</span>
                      <span>- ₹ {formatINR(advanceAmountNum)}</span>
                    </div>
                    <div className="my-2 py-1.5 flex justify-between text-base font-normal text-blue-900 bg-blue-50/50 px-2 rounded">
                      <span>BALANCE DUE / PAYABLE:</span>
                      <span>₹ {formatINR(balanceAmount)}</span>
                    </div>
                  </>
                )}

                {advanceAmountNum === 0 && (
                  <div className="my-2 py-1.5 flex justify-between text-base font-normal text-gray-900">
                    <span>NET PAYABLE:</span>
                    <span>₹ {formatINR(grandTotal)}</span>
                  </div>
                )}

                {/* Amount in words */}
                {showWords && wordsTotal && (
                  <div className="text-xs italic text-center py-1.5 bg-gray-50 rounded my-1 text-gray-700">
                    {wordsTotal}
                  </div>
                )}

                <div className="h-2" aria-hidden="true" />

                {/* Footer notes */}
                <div className="text-center text-xs text-gray-500 space-y-1">
                  <p>{footerNotes}</p>
                  {termsText && <p className="text-[11px] text-gray-400">{termsText}</p>}
                  <p>*** Have a Wonderful Day ***</p>
                </div>
              </div>
            </div>

            {/* Actions in Preview Column: Submit Bill & Print Bill */}
            <div className="grid grid-cols-2 gap-3 pt-2">
              <button
                type="button"
                onClick={handleSubmitBill}
                disabled={activeItems.length === 0 || isSubmitting || (isSubmitted && !editRecord)}
                className={`py-3 px-4 rounded-xl text-sm font-bold flex items-center justify-center gap-2 shadow-md transition-all ${
                  isSubmitted && !editRecord
                    ? 'bg-emerald-50 text-emerald-800 border-2 border-emerald-300 cursor-default shadow-xs'
                    : 'bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] text-white shadow-emerald-200 cursor-pointer'
                }`}
              >
                {isSubmitting ? (
                  <>
                    <Loader className="w-4 h-4 animate-spin" /> {editRecord ? 'Updating...' : 'Submitting...'}
                  </>
                ) : isSubmitted && !editRecord ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" /> Submitted
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" /> {editRecord ? 'Update Bill' : 'Submit Bill'}
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handlePrint}
                disabled={activeItems.length === 0}
                className="py-3 px-4 btn-primary rounded-xl text-sm font-bold flex items-center justify-center gap-2 shadow-lg active:scale-[0.98] transition-all cursor-pointer"
              >
                <Printer className="w-5 h-5" /> Print Bill
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Camera QR Code Live Scanner Modal */}
      {showCameraScanner && (
        <CameraQrScannerModal
          isOpen={showCameraScanner}
          onClose={() => setShowCameraScanner(false)}
          onScan={handleScanProductCode}
          title="Scan Product QR to Add to Bill"
        />
      )}
    </Modal>
  );
}
