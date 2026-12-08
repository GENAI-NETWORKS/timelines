import { getItemMeta } from './ParticularRow';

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

export function printThermalItem(item, rowIndex, order, customer, measOrder = []) {
  const win = window.open('', '_blank', 'width=850,height=950');
  if (!win) {
    alert('Please allow popups to print the item slip.');
    return;
  }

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

  const subHtml = subs.map((sub, sIdx) => {
    const blouseMode = sub.blouseMode || 'measurement';
    const hasNotes = sub.notes || sub.description;

    const measCells = measList.map(m => {
      const val = sub[`measurement_${m.key}`] || '';
      return `
        <div class="m-cell">
          <div class="m-lbl">${esc(m.label)}</div>
          <div class="m-val">${val ? esc(val) : '&nbsp;'}</div>
        </div>
      `;
    }).join('');

    const imgs = [
      { label: 'Ref', url: sub.referenceImageUrl },
      { label: 'Meas', url: sub.measurementBlouseImageUrl },
      { label: 'Sample', url: sub.sampleBlouseImageUrl },
      { label: 'Front Sketch', url: sub.frontCanvasDataUrl || sub.frontCanvasImageUrl },
      { label: 'Front Ref', url: sub.frontDesignImageUrl },
      { label: 'Back Sketch', url: sub.backCanvasDataUrl || sub.backCanvasImageUrl },
      { label: 'Back Ref', url: sub.backDesignImageUrl },
      { label: 'Sleeve Sketch', url: sub.sleeveCanvasDataUrl || sub.sleeveCanvasImageUrl },
      { label: 'Sleeve Ref', url: sub.sleeveDesignImageUrl },
    ].filter(x => x.url);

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
            ${imgs.map(im => `
              <div class="img-box">
                <div class="img-lbl">${esc(im.label)}</div>
                <img src="${resolveImg(im.url)}" alt="${esc(im.label)}" />
              </div>
            `).join('')}
          </div>
        ` : ''}
      </div>
    `;
  }).join('<hr class="dash" />');

  const html = `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8" />
        <title>Item Slip - ${esc(itemName)}</title>
        <style>
          @page {
            size: 80mm auto;
            margin: 0mm !important;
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
            font-family: 'Courier New', Courier, monospace;
            font-size: 14px;
            font-weight: 700 !important;
            line-height: 1.3;
            color: #000000 !important;
            width: 100%;
          }
          .bill-wrapper {
            width: 74mm;
            max-width: 74mm;
            margin: 0 auto;
            padding: 0 !important;
          }
          .center { text-align: center; }
          .bold { font-weight: 800 !important; }
          .store { font-size: 20px; font-weight: 900 !important; letter-spacing: 0.5px; }
          .slip-title { font-size: 15px; font-weight: 900 !important; letter-spacing: 1px; margin-top: 2px; }
          hr.dash { border: none; border-top: 2px dashed #000000 !important; margin: 4px 0; }
          .meta { font-size: 13px; margin: 4px 0; }
          .meta-row { display: flex; justify-content: space-between; gap: 6px; margin-bottom: 2px; }
          .meta-row strong { font-weight: 900 !important; }
          .item-head {
            font-size: 16px;
            font-weight: 900 !important;
            padding: 4px 0;
            border-top: 2px dashed #000000 !important;
            border-bottom: 2px dashed #000000 !important;
            margin: 4px 0;
            display: flex;
            justify-content: space-between;
          }
          .sub-title { font-weight: 900 !important; font-size: 13px; margin-bottom: 4px; text-decoration: underline; }
          .row { font-size: 13px; margin-bottom: 3px; word-break: break-word; }
          .row strong { font-weight: 900 !important; }
          .m-grid {
            display: grid;
            grid-template-columns: repeat(3, 1fr);
            gap: 3px;
            margin: 5px 0;
          }
          .m-cell {
            border: 1.5px solid #000000;
            padding: 3px 2px;
            text-align: center;
          }
          .m-lbl { font-size: 10px; font-weight: 800 !important; text-transform: uppercase; border-bottom: 1px dashed #000; padding-bottom: 1px; }
          .m-val { font-size: 13px; font-weight: 900 !important; padding-top: 2px; }
          .img-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 4px; margin-top: 5px; }
          .img-box { border: 1.5px solid #000000; padding: 2px; text-align: center; }
          .img-lbl { font-size: 10px; font-weight: 800 !important; margin-bottom: 2px; }
          .img-box img { max-width: 100%; max-height: 95px; object-fit: contain; display: block; margin: 0 auto; }
          @media print {
            @page {
              size: 80mm auto;
              margin: 0mm !important;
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
          <div class="center">
            <div class="store">TIMELINES COSTUME DESIGNERS</div>
            <div class="slip-title">TAILOR ITEM SLIP</div>
          </div>
          <hr class="dash" />
          <div class="meta">
            ${order?.orderNo ? `<div class="meta-row"><span>Order: <strong>${esc(order.orderNo)}</strong></span><span>${order.deliveryDate ? `Del: ${esc(fmtDate(order.deliveryDate))}` : ''}</span></div>` : ''}
            ${customer?.name ? `<div class="meta-row"><span>Cust: <strong>${esc(customer.name)}</strong></span><span>${customer.phone ? esc(customer.phone) : ''}</span></div>` : ''}
          </div>
          <div class="item-head">
            <span>#${rowIndex + 1} ${esc(itemName)}</span>
            <span>Qty: ${qty}</span>
          </div>
          ${details.bagNo || details.bagColour ? `<div class="row"><strong>Bag:</strong> ${esc(details.bagNo || '')} ${details.bagColour ? `(${esc(details.bagColour)})` : ''}</div>` : ''}
          ${subHtml}
          <hr class="dash" />
          <div class="center" style="font-size: 12px; font-weight: 800 !important;">Printed ${new Date().toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}</div>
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

  win.document.write(html);
  win.document.close();
}
