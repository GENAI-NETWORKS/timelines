import { useState } from 'react';
import { Printer, FileText } from 'lucide-react';
import Modal from '../../../components/UI/Modal';
import { getItemMeta } from './ParticularRow';
import toast from 'react-hot-toast';

const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/api$/, '');

function resolveImg(url) {
  if (!url) return '';
  if (url.startsWith('http') || url.startsWith('data:') || url.startsWith('blob:')) return url;
  return `${API_BASE}${url}`;
}

function esc(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fmtDate(d) {
  if (!d) return '';
  try {
    return new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  } catch {
    return String(d);
  }
}

export default function ItemPrintModal({ item, rowIndex = 0, order, customer, measOrder = [], onClose }) {
  const [paperSize, setPaperSize] = useState('thermal'); // 'thermal' | 'a5' | 'a4'

  if (!item) return null;

  const baseMeta = getItemMeta(item.itemType);
  const customCfg = item.customConfig || item.details?.customConfig;
  const meta = customCfg ? { ...baseMeta, ...customCfg } : baseMeta;
  const itemName = item.customName || item.details?.customName || meta.label || 'Item';
  const subs = Array.isArray(item.subItems) && item.subItems.length > 0 ? item.subItems : [{}];
  const qty = Number(item.quantity) || subs.length || 1;
  const details = item.details || {};

  const measList = measOrder.length > 0 ? measOrder : [
    { key: 'SL', label: 'SL' }, { key: 'SA', label: 'SA' }, { key: 'ARM', label: 'ARM' },
    { key: 'BACK_L', label: 'Back L' }, { key: 'HIP', label: 'HIP' }, { key: 'PAKKA', label: 'Pakka' },
    { key: 'SHOULDER', label: 'Shoulder' }, { key: 'BACKNECK', label: 'Back Neck' }, { key: 'CHEST', label: 'Chest' },
    { key: 'FRONT_NECK', label: 'Front Neck' }, { key: 'FRONT_LEN', label: 'Front Len' },
    { key: 'SEAT', label: 'Seat' }, { key: 'OPEN', label: 'Open' }, { key: 'UPPER_CHEST', label: 'Upper Chest' },
  ];

  const getSubImages = (sub) => [
    { label: 'Ref', url: sub.referenceImageUrl },
    { label: 'Meas', url: sub.measurementBlouseImageUrl },
    { label: 'Sample', url: sub.sampleBlouseImageUrl },
    { label: 'Front Sketch', url: sub.frontCanvasDataUrl || sub.frontCanvasImageUrl },
    { label: 'Front Ref', url: sub.frontDesignImageUrl },
    { label: 'Back Sketch', url: sub.backCanvasDataUrl || sub.backCanvasImageUrl },
    { label: 'Back Ref', url: sub.backDesignImageUrl },
    { label: 'Sleeve Sketch', url: sub.sleeveCanvasDataUrl || sub.sleeveCanvasImageUrl },
    { label: 'Sleeve Ref', url: sub.sleeveDesignImageUrl },
  ].filter((x) => x.url);

  const handlePrint = () => {
    const printWin = window.open('', '_blank', 'width=850,height=950');
    if (!printWin) {
      toast.error('Please allow popups to print the item slip');
      return;
    }

    const isThermal = paperSize === 'thermal';
    const isA5 = paperSize === 'a5';
    const isA4 = paperSize === 'a4';

    const subHtml = subs.map((sub, sIdx) => {
      const blouseMode = sub.blouseMode || 'measurement';
      const hasNotes = sub.notes || sub.description;

      const measCells = measList.map((m) => {
        const val = sub[`measurement_${m.key}`] || '';
        return `
          <div class="m-cell">
            <div class="m-lbl">${esc(m.label)}</div>
            <div class="m-val">${val ? esc(val) : '&nbsp;'}</div>
          </div>
        `;
      }).join('');

      const imgs = getSubImages(sub);

      return `
        <div class="sub-block">
          ${subs.length > 1 ? `<div class="sub-title">PIECE ${sIdx + 1} OF ${subs.length}</div>` : ''}

          ${hasNotes ? `
            <div class="row"><strong>Notes:</strong> ${esc(sub.notes || '')} ${sub.description ? `(${esc(sub.description)})` : ''}</div>
          ` : ''}

          ${meta.hasMeter ? `
            <div class="row"><strong>Cloth:</strong> ${esc(sub.source || 'SHOP')}${sub.meter ? ` · ${esc(sub.meter)} m` : ''}</div>
          ` : ''}

          ${meta.hasLining ? `
            <div class="row"><strong>Lining:</strong> ${esc(sub.liningSource || 'SHOP')}${sub.liningMeter ? ` · ${esc(sub.liningMeter)} m` : ''}</div>
          ` : ''}

          ${meta.hasSaree ? `
            <div class="row"><strong>Sarees:</strong> ${esc(sub.numberOfSarees || '-')} · <strong>Falls:</strong> ${esc(sub.numberOfFalls || '-')} (${esc(sub.fallsSource || 'SHOP')})${sub.sareeColour ? ` · ${esc(sub.sareeColour)}` : ''}</div>
          ` : ''}

          ${(sub.bagNo || sub.bagColour) ? `
            <div class="row"><strong>Bag:</strong> ${esc(sub.bagNo || '')} ${sub.bagColour ? `(${esc(sub.bagColour)})` : ''}</div>
          ` : ''}

          ${meta.hasMeasurements ? `
            <div class="row"><strong>Type:</strong> ${blouseMode === 'sample' ? 'Sample Blouse' : 'Measurements'}</div>
            ${blouseMode === 'sample' && sub.sampleBlouseDescription ? `
              <div class="row"><strong>Sample Note:</strong> ${esc(sub.sampleBlouseDescription)}</div>
            ` : ''}
            ${blouseMode === 'measurement' ? `
              <div class="m-grid">${measCells}</div>
            ` : ''}
          ` : ''}

          ${meta.hasDesign ? `
            ${sub.frontDesignNotes ? `<div class="row"><strong>Front:</strong> ${esc(sub.frontDesignNotes)}</div>` : ''}
            ${sub.backDesignNotes ? `<div class="row"><strong>Back:</strong> ${esc(sub.backDesignNotes)}</div>` : ''}
            ${sub.sleeveDesignNotes ? `<div class="row"><strong>Sleeve:</strong> ${esc(sub.sleeveDesignNotes)}</div>` : ''}
          ` : ''}

          ${meta.isArya && sub.aryaWorkNotes ? `
            <div class="row"><strong>Aari Work:</strong> ${esc(sub.aryaWorkNotes)}</div>
          ` : ''}

          ${imgs.length > 0 ? `
            <div class="img-grid">
              ${imgs.map((im) => `
                <div class="img-box">
                  <div class="img-lbl">${esc(im.label)}</div>
                  <img src="${resolveImg(im.url)}" alt="${esc(im.label)}" />
                </div>
              `).join('')}
            </div>
          ` : ''}
        </div>
      `;
    }).join('<hr class="divider" />');

    const html = `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8" />
          <title>Item Slip - ${esc(itemName)}</title>
          <style>
            @page {
              size: ${isThermal ? '80mm auto' : isA5 ? 'A5 portrait' : 'A4 portrait'};
              margin: ${isThermal ? '0mm !important' : isA5 ? '6mm 8mm' : '8mm 12mm'};
            }
            * {
              box-sizing: border-box;
              margin: 0;
              padding: 0;
              color: #000000 !important;
              font-weight: 700 !important;
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
            }
            html, body {
              margin: 0 !important;
              padding: 0 !important;
              height: auto !important;
              min-height: 0 !important;
              background: #fff;
              font-family: ${isThermal ? `'Courier New', Courier, monospace` : `'Inter', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif`};
              color: #000000 !important;
              font-size: ${isA4 ? '16px' : isA5 ? '15px' : '14px'};
              font-weight: 700 !important;
              line-height: ${isThermal ? '1.3' : '1.45'};
              width: 100%;
            }
            .bill-wrapper {
              width: ${isThermal ? '74mm' : '100%'};
              max-width: ${isThermal ? '74mm' : '100%'};
              margin: 0 auto;
              padding: 0 !important;
            }
            .store-header {
              text-align: center;
              margin-bottom: ${isA4 ? '8px' : '4px'};
            }
            .store-name {
              font-size: ${isA4 ? '24px' : isA5 ? '20px' : '16px'};
              font-weight: 900 !important;
              letter-spacing: 0.4px;
              white-space: nowrap;
            }
            .store-sub {
              font-size: ${isA4 ? '14px' : isA5 ? '13px' : '12px'};
              margin-top: 1px;
            }
            .divider {
              border: none;
              border-top: 2px dashed #000000 !important;
              margin: ${isA4 ? '8px 0' : '4px 0'};
            }
            .bill-title {
              text-align: center;
              font-weight: 900 !important;
              font-size: ${isA4 ? '18px' : isA5 ? '16px' : '15px'};
              letter-spacing: 1.2px;
              margin: 3px 0;
            }
            .meta-grid {
              font-size: ${isA4 ? '15px' : isA5 ? '14px' : '13px'};
              margin: ${isA4 ? '6px 0' : '4px 0'};
            }
            .meta-row {
              display: flex;
              justify-content: space-between;
              gap: 6px;
              margin-bottom: 2px;
              flex-wrap: wrap;
            }
            .meta-row strong { font-weight: 900 !important; }
            .item-head {
              font-size: ${isA4 ? '18px' : isA5 ? '16px' : '15px'};
              font-weight: 900 !important;
              padding: ${isA4 ? '6px 0' : '4px 0'};
              border-top: 2px dashed #000000 !important;
              border-bottom: 2px dashed #000000 !important;
              margin: ${isA4 ? '8px 0' : '5px 0'};
              display: flex;
              justify-content: space-between;
            }
            .sub-title {
              font-weight: 900 !important;
              font-size: ${isA4 ? '14px' : '13px'};
              margin-bottom: 4px;
              text-decoration: underline;
            }
            .row {
              font-size: ${isA4 ? '15px' : isA5 ? '14px' : '13px'};
              margin-bottom: 3px;
              word-break: break-word;
            }
            .row strong { font-weight: 900 !important; }
            .m-grid {
              display: grid;
              grid-template-columns: ${isThermal ? 'repeat(2, 1fr)' : 'repeat(4, 1fr)'};
              gap: ${isThermal ? '4px' : '6px'};
              margin: 6px 0;
            }
            .m-cell {
              border: 1.5px solid #000000;
              padding: ${isThermal ? '4px 4px' : '5px 6px'};
              text-align: center;
            }
            .m-lbl {
              font-size: ${isThermal ? '11px' : '12px'};
              font-weight: 800 !important;
              text-transform: uppercase;
              border-bottom: 1px dashed #000;
              padding-bottom: 2px;
            }
            .m-val {
              font-size: ${isThermal ? '15px' : '16px'};
              font-weight: 900 !important;
              padding-top: 2px;
            }
            .img-grid {
              display: grid;
              grid-template-columns: ${isThermal ? 'repeat(2, 1fr)' : 'repeat(3, 1fr)'};
              gap: 6px;
              margin-top: 6px;
            }
            .img-box {
              border: 1.5px solid #000000;
              padding: 3px;
              text-align: center;
            }
            .img-lbl {
              font-size: 11px;
              font-weight: 800 !important;
              margin-bottom: 2px;
            }
            .img-box img {
              max-width: 100%;
              max-height: ${isThermal ? '100px' : '160px'};
              object-fit: contain;
              display: block;
              margin: 0 auto;
            }
            .footer-notes {
              text-align: center;
              font-size: ${isA4 ? '13px' : '12px'};
              margin-top: 4px;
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
            <div class="store-header">
              <div class="store-name">TIMELINES COSTUME DESIGNERS</div>
              <div class="store-sub">Boutique &amp; Tailoring Studio</div>
            </div>
            <hr class="divider" />
            <div class="bill-title">TAILOR ITEM SLIP</div>
            <hr class="divider" />
            <div class="meta-grid">
              ${order?.orderNo ? `<div class="meta-row"><span>Order No: <strong>${esc(order.orderNo)}</strong></span></div>` : ''}
              ${order?.deliveryDate ? `<div class="meta-row"><span>Delivery: <strong>${esc(fmtDate(order.deliveryDate))}</strong></span></div>` : ''}
              ${(customer?.name || customer?.phone) ? `
                <div class="meta-row">
                  <span>Customer: <strong>${esc(customer?.name || '')}</strong></span>
                  ${customer?.phone ? `<span>Ph: <strong>${esc(customer.phone)}</strong></span>` : ''}
                </div>
              ` : ''}
            </div>
            <div class="item-head">
              <span>#${rowIndex + 1} ${esc(itemName)}</span>
              <span>Qty: ${qty}</span>
            </div>
            ${details.bagNo || details.bagColour ? `<div class="row"><strong>Bag:</strong> ${esc(details.bagNo || '')} ${details.bagColour ? `(${esc(details.bagColour)})` : ''}</div>` : ''}
            ${subHtml}
            <hr class="divider" />
            <div class="footer-notes">
              Printed ${new Date().toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}
            </div>
          </div>
          <script>
            window.onload = function() {
              setTimeout(function() {
                window.focus();
                window.print();
                setTimeout(function() { window.close(); }, 600);
              }, 250);
            };
          </script>
        </body>
      </html>
    `;

    printWin.document.write(html);
    printWin.document.close();
  };

  return (
    <Modal title={`Item Printout — #${rowIndex + 1} ${itemName}`} onClose={onClose} size="max-w-3xl">
      <div className="space-y-4">
        {/* Top Bar: Paper Size & Print Action (Matches Bill Designer) */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-gray-200">
          <div className="flex items-center bg-gray-100 p-1 rounded-lg">
            <span className="text-xs font-semibold text-gray-500 px-2">PAPER SIZE:</span>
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
            onClick={handlePrint}
            className="btn-sm btn-primary shadow-md flex items-center gap-1.5"
          >
            <Printer className="w-4 h-4" /> Print Slip
          </button>
        </div>

        {/* Live Slip Preview */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-gray-700 uppercase tracking-wider flex items-center gap-1.5">
              <FileText className="w-4 h-4 text-brand-600" /> Live Item Slip Preview
            </span>
            <span className="badge badge-admin text-[11px]">
              {paperSize === 'a4' ? 'A4 (Fit to Paper)' : paperSize === 'a5' ? 'A5 (Half Sheet)' : 'Thermal (80mm POS)'}
            </span>
          </div>

          <div className="bg-amber-50/40 p-4 border border-amber-200/60 rounded-xl shadow-inner max-h-[580px] overflow-y-auto">
            <div
              className={`bg-white border border-gray-300 shadow-md mx-auto p-4 transition-all text-gray-900 ${
                paperSize === 'thermal'
                  ? 'max-w-[360px] font-mono text-[13px] leading-snug'
                  : paperSize === 'a5'
                  ? 'max-w-[460px] text-sm'
                  : 'w-full text-sm'
              }`}
              style={{
                fontFamily: paperSize === 'thermal' ? "'Courier New', Courier, monospace" : 'inherit',
              }}
            >
              {/* Store Header */}
              <div className="text-center space-y-0.5 pb-1">
                <div className="font-extrabold text-base tracking-wide text-gray-900 uppercase">
                  TIMELINES COSTUME DESIGNERS
                </div>
                <div className="text-xs text-gray-600">Boutique &amp; Tailoring Studio</div>
              </div>

              <div className="border-t border-dashed border-gray-400 my-2" />
              <div className="text-center font-extrabold text-sm uppercase tracking-wider">
                TAILOR ITEM SLIP
              </div>
              <div className="border-t border-dashed border-gray-400 my-2" />

              {/* Order & Customer Metadata */}
              <div className="space-y-1 text-xs">
                {order?.orderNo && (
                  <div>Order No: <strong>{order.orderNo}</strong></div>
                )}
                {order?.deliveryDate && (
                  <div>Delivery: <strong>{fmtDate(order.deliveryDate)}</strong></div>
                )}
                {(customer?.name || customer?.phone) && (
                  <div className="flex justify-between gap-2 flex-wrap">
                    <span>Customer: <strong>{customer?.name || ''}</strong></span>
                    {customer?.phone && <span>Ph: <strong>{customer.phone}</strong></span>}
                  </div>
                )}
              </div>

              {/* Item Header */}
              <div className="border-t-2 border-b-2 border-dashed border-gray-900 my-2 py-1.5 flex justify-between font-black text-sm">
                <span>#{rowIndex + 1} {itemName}</span>
                <span>Qty: {qty}</span>
              </div>

              {(details.bagNo || details.bagColour) && (
                <div className="text-xs mb-2">
                  <strong>Bag:</strong> {details.bagNo || ''} {details.bagColour ? `(${details.bagColour})` : ''}
                </div>
              )}

              {/* Sub-items */}
              <div className="space-y-3">
                {subs.map((sub, sIdx) => {
                  const blouseMode = sub.blouseMode || 'measurement';
                  const hasNotes = sub.notes || sub.description;
                  const imgs = getSubImages(sub);

                  return (
                    <div key={sIdx} className={sIdx > 0 ? 'pt-2 border-t border-dashed border-gray-400 space-y-1.5' : 'space-y-1.5'}>
                      {subs.length > 1 && (
                        <div className="text-xs font-extrabold underline">PIECE {sIdx + 1} OF {subs.length}</div>
                      )}
                      {hasNotes && (
                        <div className="text-xs">
                          <strong>Notes:</strong> {sub.notes || ''} {sub.description ? `(${sub.description})` : ''}
                        </div>
                      )}
                      {meta.hasMeter && (
                        <div className="text-xs">
                          <strong>Cloth:</strong> {sub.source || 'SHOP'}{sub.meter ? ` · ${sub.meter} m` : ''}
                        </div>
                      )}
                      {meta.hasLining && (
                        <div className="text-xs">
                          <strong>Lining:</strong> {sub.liningSource || 'SHOP'}{sub.liningMeter ? ` · ${sub.liningMeter} m` : ''}
                        </div>
                      )}
                      {meta.hasSaree && (
                        <div className="text-xs">
                          <strong>Sarees:</strong> {sub.numberOfSarees || '-'} · <strong>Falls:</strong> {sub.numberOfFalls || '-'} ({sub.fallsSource || 'SHOP'}){sub.sareeColour ? ` · ${sub.sareeColour}` : ''}
                        </div>
                      )}
                      {(sub.bagNo || sub.bagColour) && (
                        <div className="text-xs">
                          <strong>Bag:</strong> {sub.bagNo || ''} {sub.bagColour ? `(${sub.bagColour})` : ''}
                        </div>
                      )}
                      {meta.hasMeasurements && (
                        <>
                          <div className="text-xs">
                            <strong>Type:</strong> {blouseMode === 'sample' ? 'Sample Blouse' : 'Measurements'}
                          </div>
                          {blouseMode === 'sample' && sub.sampleBlouseDescription && (
                            <div className="text-xs"><strong>Sample Note:</strong> {sub.sampleBlouseDescription}</div>
                          )}
                          {blouseMode === 'measurement' && (
                            <div className={`grid gap-1.5 my-1 ${paperSize === 'thermal' ? 'grid-cols-2' : 'grid-cols-4'}`}>
                              {measList.map((m) => (
                                <div key={m.key} className="border border-gray-800 p-1 text-center">
                                  <div className="text-[10px] font-bold uppercase border-b border-dashed border-gray-400 pb-0.5">
                                    {m.label}
                                  </div>
                                  <div className="text-sm font-black pt-0.5">
                                    {sub[`measurement_${m.key}`] || '\u00A0'}
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </>
                      )}
                      {meta.hasDesign && (
                        <>
                          {sub.frontDesignNotes && <div className="text-xs"><strong>Front:</strong> {sub.frontDesignNotes}</div>}
                          {sub.backDesignNotes && <div className="text-xs"><strong>Back:</strong> {sub.backDesignNotes}</div>}
                          {sub.sleeveDesignNotes && <div className="text-xs"><strong>Sleeve:</strong> {sub.sleeveDesignNotes}</div>}
                        </>
                      )}
                      {meta.isArya && sub.aryaWorkNotes && (
                        <div className="text-xs"><strong>Aari Work:</strong> {sub.aryaWorkNotes}</div>
                      )}
                      {imgs.length > 0 && (
                        <div className={`grid gap-2 pt-1 ${paperSize === 'thermal' ? 'grid-cols-2' : 'grid-cols-3'}`}>
                          {imgs.map((im) => (
                            <div key={im.label} className="border border-gray-800 p-1 text-center">
                              <div className="text-[10px] font-bold mb-1">{im.label}</div>
                              <img src={resolveImg(im.url)} alt={im.label} className="max-w-full max-h-24 mx-auto object-contain" />
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="border-t border-dashed border-gray-400 my-2" />
              <div className="text-center text-xs text-gray-600">
                Printed {new Date().toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </Modal>
  );
}
