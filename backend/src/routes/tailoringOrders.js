const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const db = require('../utils/db');
const { protect, adminOnly, requirePermission } = require('../middleware/auth');
const { v4: uuidv4 } = require('uuid');

// ── Multer ─────────────────────────────────────────────────────────────────
const { getStorage, resolveUploadedUrl } = require('../utils/cloudinary');
const storage = getStorage('timelines/tailoring');
const upload = multer({ storage, limits: { fileSize: 15 * 1024 * 1024 } });

// ── Ensure orderNo, assignedTo, entryBy columns exist ────────────────────────
async function ensureOrderNoColumn() {
  try {
    await db.query("ALTER TABLE TailoringOrder ADD COLUMN orderNo VARCHAR(100) DEFAULT '' AFTER id");
  } catch (_) {}
  try {
    await db.query("ALTER TABLE TailoringOrder ADD COLUMN assignedToId VARCHAR(64) DEFAULT ''");
  } catch (_) {}
  try {
    await db.query("ALTER TABLE TailoringOrder ADD COLUMN assignedToName VARCHAR(255) DEFAULT ''");
  } catch (_) {}
  try {
    await db.query("ALTER TABLE TailoringOrder ADD COLUMN entryByName VARCHAR(255) DEFAULT ''");
  } catch (_) {}
  // Ensure subItems and details columns are MEDIUMTEXT to hold base64 image data
  try {
    await db.query("ALTER TABLE TailoringOrderItem MODIFY COLUMN subItems MEDIUMTEXT");
  } catch (_) {}
  try {
    await db.query("ALTER TABLE TailoringOrderItem MODIFY COLUMN details MEDIUMTEXT");
  } catch (_) {}
  // Ensure DesignLibrary.url column can hold base64 image data
  try {
    await db.query("ALTER TABLE DesignLibrary MODIFY COLUMN url MEDIUMTEXT");
  } catch (_) {}
}
ensureOrderNoColumn().catch(() => {});

// ── Auto-generate Order No (ORD-YYYY-XXXX) ───────────────────────────────────
async function generateOrderNo() {
  const year = new Date().getFullYear();
  const prefix = `ORD-${year}-`;
  const [rows] = await db.query(`SELECT orderNo FROM TailoringOrder WHERE orderNo LIKE ? ORDER BY orderNo DESC LIMIT 1`, [`${prefix}%`]);
  const last = rows[0]?.orderNo;
  const num = last ? parseInt(last.split('-')[2] || '0', 10) + 1 : 1;
  return `${prefix}${String(num).padStart(4, '0')}`;
}

// ── Auto backfill older orders that don't have orderNo ───────────────────────
async function backfillOrderNos() {
  try {
    const [rows] = await db.query("SELECT id, orderDate, createdAt FROM TailoringOrder WHERE orderNo IS NULL OR orderNo = '' ORDER BY createdAt ASC");
    let count = 1;
    for (const r of rows) {
      const year = new Date(r.createdAt || r.orderDate || Date.now()).getFullYear();
      const num = String(count++).padStart(4, '0');
      await db.execute("UPDATE TailoringOrder SET orderNo=? WHERE id=?", [`ORD-${year}-${num}`, r.id]);
    }
  } catch (_) {}
}
backfillOrderNos().catch(() => {});

// ── Auto-generate Customer ID ──────────────────────────────────────────────
async function generateCustomerId() {
  const year = new Date().getFullYear();
  const prefix = `TC-${year}-`;
  const [rows] = await db.query(`SELECT customerId FROM Customer WHERE customerId LIKE ? ORDER BY customerId DESC LIMIT 1`, [`${prefix}%`]);
  const last = rows[0];
  const num = last ? parseInt(last.customerId.split('-')[2], 10) + 1 : 1;
  return `${prefix}${String(num).padStart(4, '0')}`;
}

// ── Default sub-items builder ──────────────────────────────────────────────
function buildDefaultSubItems(quantity, itemType) {
  return Array.from({ length: quantity }, (_, i) => ({
    number: i + 1,
    price: '',
    referenceImageUrl: null,
    meter: '',
    frontDesignNotes: '',
    backDesignNotes: '',
    sleeveDesignNotes: '',
    frontCanvasJSON: null,
    backCanvasJSON: null,
    sleeveCanvasJSON: null,
    frontCanvasImageUrl: null,
    backCanvasImageUrl: null,
    sleeveCanvasImageUrl: null,
    aryaWorkNotes: '',
    aryaWorkPrice: '',
    frontDesignImageUrl: null,
    backDesignImageUrl: null,
    sleeveDesignImageUrl: null,
    source: 'SHOP',
    liningSource: 'SHOP',
    liningMeter: '',
    liningPrice: '',
    description: '',
    numberOfSarees: '',
    numberOfFalls: '',
    fallsSource: 'SHOP',
  }));
}

const formatOrderList = (row) => {
  const formatted = { ...row, customer: null, _count: { items: row.itemCount || 0 } };
  if (row['customer.customerId']) {
    formatted.customer = {
      customerId: row['customer.customerId'],
      name: row['customer.name'],
      phone: row['customer.phone'],
      address: row['customer.address'] || '',
    };
  }
  delete formatted['customer.customerId'];
  delete formatted['customer.name'];
  delete formatted['customer.phone'];
  delete formatted['customer.address'];
  delete formatted.itemCount;
  return formatted;
};

const getOrderWithItems = async (id) => {
  const [rows] = await db.query(`
    SELECT o.*,
           c.customerId as 'customer.customerId', c.name as 'customer.name', 
           c.phone as 'customer.phone', c.address as 'customer.address', c.email as 'customer.email',
           c.notes as 'customer.notes', c.createdAt as 'customer.createdAt', c.updatedAt as 'customer.updatedAt'
    FROM TailoringOrder o
    LEFT JOIN Customer c ON o.customerId = c.customerId
    WHERE o.id = ?
  `, [id]);
  
  if (rows.length === 0) return null;
  const order = formatOrderList(rows[0]);
  
  if (order.customer) {
    order.customer.address = rows[0]['customer.address'];
    order.customer.email = rows[0]['customer.email'];
    order.customer.notes = rows[0]['customer.notes'];
    order.customer.createdAt = rows[0]['customer.createdAt'];
    order.customer.updatedAt = rows[0]['customer.updatedAt'];
  }
  
  const [items] = await db.query(`SELECT * FROM TailoringOrderItem WHERE orderId = ? ORDER BY sortOrder ASC`, [id]);
  
  order.items = items.map(item => {
    let details = typeof item.details === 'string' ? JSON.parse(item.details) : item.details || {};
    let subItems = typeof item.subItems === 'string' ? JSON.parse(item.subItems) : item.subItems || [];
    return { ...item, details, subItems };
  });
  
  return order;
};

// Helper: strip all price fields from a single item
const stripItemPrices = (item) => {
  if (!item) return item;
  const itemCopy = { ...item };
  if (itemCopy.details) {
    const d = { ...itemCopy.details };
    delete d.price;
    delete d.stitchingPrice;
    delete d.sourcePrice;
    delete d.liningPrice;
    delete d.aryaWorkPrice;
    itemCopy.details = d;
  }
  if (Array.isArray(itemCopy.subItems)) {
    itemCopy.subItems = itemCopy.subItems.map(sub => {
      const subCopy = { ...sub };
      delete subCopy.price;
      delete subCopy.sourcePrice;
      delete subCopy.liningPrice;
      delete subCopy.aryaWorkPrice;
      return subCopy;
    });
  }
  return itemCopy;
};

// Helper: check if user is allowed to view/edit order prices (admin or billing permission)
const canViewOrderPrices = (user) =>
  user?.role === 'admin' || Boolean(user?.permissions?.billing);

// Helper: check if user is allowed to view customer phone numbers
const canViewCustomerPhone = (user) =>
  user?.role === 'admin' || Boolean(user?.permissions?.billing) || Boolean(user?.permissions?.customers);

// Helper: strip phone and all item prices from an order
const stripOrderPricesForStaff = (order, hidePhone = true) => {
  if (!order) return order;
  if (hidePhone && order.customer) {
    delete order.customer.phone;
  }
  if (Array.isArray(order.items)) {
    order.items = order.items.map(stripItemPrices);
  }
  return order;
};

// Helper: check if user can access / modify an order
const canAccessOrEditOrder = async (req, orderId) => {
  if (req.user.role === 'admin') return true;
  if (req.user.permissions?.orders) return true;
  if (!orderId) return false;
  const [rows] = await db.query('SELECT assignedToId, assignedToName FROM TailoringOrder WHERE id = ?', [orderId]);
  if (!rows.length) return false;
  return rows[0].assignedToId === req.user.id || rows[0].assignedToName === req.user.name;
};

// ── GET /api/tailoring-orders ──────────────────────────────────────────────
const DELIVERY_CAPACITY = 20;
const DELIVERY_DATE_RANGE = 'o.deliveryDate >= ? AND o.deliveryDate < DATE_ADD(?, INTERVAL 1 DAY)';

function isDeliveryDate(value) {
  if (typeof value !== 'string' || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

router.get('/', protect, async (req, res, next) => {
  try {
    const { search = '', status, customerId, bagNo, deliveryDate, page = 1, limit = 20, includeStatusCounts } = req.query;
    const onProgress = `o.status IN ('On Progress', 'On progress', 'Submitted', 'Ready', 'In Progress')`;
    const notStarted = `(o.status IN ('Not yet started', 'Draft', '') OR o.status IS NULL)`;
    const skip = (parseInt(page) - 1) * parseInt(limit);
    const take = parseInt(limit);
    
    let whereClauses = [];
    let params = [];

    // If staff user without global orders permission, only return orders assigned to them
    if (req.user.role !== 'admin' && !req.user.permissions?.orders) {
      whereClauses.push('(o.assignedToId = ? OR o.assignedToName = ?)');
      params.push(req.user.id, req.user.name);
    }
    
    if (customerId) {
      whereClauses.push('o.customerId = ?');
      params.push(customerId);
    }
    if (typeof bagNo === 'string' && bagNo.trim()) {
      whereClauses.push('o.bagNo LIKE ?');
      params.push(`%${bagNo.trim()}%`);
    }
    if (deliveryDate !== undefined) {
      if (!isDeliveryDate(deliveryDate)) return res.status(400).json({ message: 'Invalid delivery date.' });
      whereClauses.push(DELIVERY_DATE_RANGE);
      params.push(deliveryDate, deliveryDate);
    }
    
    if (status) {
      if (status === 'On Progress' || status === 'On progress') {
        whereClauses.push(onProgress);
      } else if (status === 'Not yet started') {
        whereClauses.push(notStarted);
      } else {
        whereClauses.push('o.status = ?');
        params.push(status);
      }
    }
    if (search) {
      whereClauses.push('(o.orderNo LIKE ? OR o.bagNo LIKE ? OR o.assignedToName LIKE ? OR c.name LIKE ? OR c.phone LIKE ? OR c.address LIKE ? OR c.customerId LIKE ?)');
      const likeS = `%${search}%`;
      params.push(likeS, likeS, likeS, likeS, likeS, likeS, likeS);
    }
    
    let whereClause = whereClauses.length ? 'WHERE ' + whereClauses.join(' AND ') : '';
    
    const includeCounts = includeStatusCounts === 'true';
    const statusFields = includeCounts ? `,
      COUNT(DISTINCT CASE WHEN ${notStarted} THEN o.id END) AS notStarted,
      COUNT(DISTINCT CASE WHEN ${onProgress} THEN o.id END) AS onProgress,
      COUNT(DISTINCT CASE WHEN o.status = 'Stitching Completed' THEN o.id END) AS stitchingCompleted,
      COUNT(DISTINCT CASE WHEN o.status = 'Not yet Checked' THEN o.id END) AS notChecked,
      COUNT(DISTINCT CASE WHEN o.status = 'Delivered' THEN o.id END) AS delivered` : '';
    const countQuery = db.query(`
      SELECT COUNT(DISTINCT o.id) AS total${statusFields} FROM TailoringOrder o
      LEFT JOIN Customer c ON o.customerId = c.customerId
      ${whereClause}
    `, params);
    
    const ordersQuery = db.query(`
      SELECT o.*,
             c.customerId as 'customer.customerId', c.name as 'customer.name', c.phone as 'customer.phone', c.address as 'customer.address',
             (SELECT COUNT(*) FROM TailoringOrderItem i WHERE i.orderId = o.id) as itemCount
      FROM TailoringOrder o
      LEFT JOIN Customer c ON o.customerId = c.customerId
      ${whereClause}
      ORDER BY o.createdAt DESC, o.id DESC
      LIMIT ? OFFSET ?
    `, [...params, take, skip]);
    const [[[{ total, ...statusCounts }]], [rows]] = await Promise.all([countQuery, ordersQuery]);
    
    const hidePhone = !canViewCustomerPhone(req.user);
    const formattedOrders = rows.map(r => {
      const o = formatOrderList(r);
      if (hidePhone && o.customer) {
        delete o.customer.phone;
      }
      return o;
    });

    res.json({ orders: formattedOrders, total, page: parseInt(page), limit: take, ...(includeCounts ? { statusCounts } : {}) });
  } catch (err) { next(err); }
});

router.get('/delivery-capacity', protect, requirePermission('orders'), async (req, res, next) => {
  try {
    const { deliveryDate } = req.query;
    if (!isDeliveryDate(deliveryDate)) return res.status(400).json({ message: 'Invalid delivery date.' });
    const [[{ count }]] = await db.execute(
      `SELECT COUNT(*) AS count FROM TailoringOrder o WHERE ${DELIVERY_DATE_RANGE}`,
      [deliveryDate, deliveryDate]
    );
    res.json({ count, capacity: DELIVERY_CAPACITY });
  } catch (err) { next(err); }
});

router.get('/check-bag', protect, requirePermission('orders'), async (req, res, next) => {
  try {
    const trimmed = req.query.bagNo ? String(req.query.bagNo).trim() : '';
    if (!trimmed) return res.json({ exists: false });
    const [rows] = await db.query(
      `SELECT id FROM TailoringOrder WHERE LOWER(TRIM(bagNo)) = LOWER(?) LIMIT 1`,
      [trimmed]
    );
    res.json({ exists: rows.length > 0 });
  } catch (err) { next(err); }
});

// ── GET /api/tailoring-orders/:id ─────────────────────────────────────────
router.get('/:id', protect, async (req, res, next) => {
  try {
    const order = await getOrderWithItems(req.params.id);
    if (!order) return res.status(404).json({ message: 'Order not found.' });

    const isStaff = req.user.role !== 'admin';
    const hasOrderPerm = Boolean(req.user.permissions?.orders);
    const isAssigned = order.assignedToId === req.user.id || order.assignedToName === req.user.name;

    if (isStaff && !hasOrderPerm && !isAssigned) {
      return res.status(403).json({ message: 'You do not have permission to view this order.' });
    }

    // Hide item prices for users without billing access; hide phone if no billing/customers access
    if (!canViewOrderPrices(req.user)) {
      stripOrderPricesForStaff(order, !canViewCustomerPhone(req.user));
    } else if (!canViewCustomerPhone(req.user) && order.customer) {
      delete order.customer.phone;
    }

    res.json(order);
  } catch (err) { next(err); }
});

// ── POST /api/tailoring-orders ────────────────────────────────────────────
router.post('/', protect, requirePermission('orders'), async (req, res, next) => {
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    const { customerId, customerName, customerPhone, customerAddress, orderDate, deliveryDate, notes, bagNo, bagName, orderNo, assignedToId = '', assignedToName = '', entryByName = '' } = req.body;
    const trimmedBagNo = bagNo ? String(bagNo).trim() : '';
    if (trimmedBagNo) {
      const [dupBag] = await conn.query(
        `SELECT id FROM TailoringOrder WHERE LOWER(TRIM(bagNo)) = LOWER(?) LIMIT 1`,
        [trimmedBagNo]
      );
      if (dupBag.length > 0) {
        await conn.rollback();
        return res.status(400).json({ message: 'This bag no is already stored.' });
      }
    }
    let resolvedCustomerId = customerId;

    if (!customerId && customerName) {
      const year = new Date().getFullYear();
      const prefix = `TC-${year}-`;
      const [lastRows] = await conn.query(`SELECT customerId FROM Customer WHERE customerId LIKE ? ORDER BY customerId DESC LIMIT 1`, [`${prefix}%`]);
      const last = lastRows[0];
      const num = last ? parseInt(last.customerId.split('-')[2], 10) + 1 : 1;
      resolvedCustomerId = `${prefix}${String(num).padStart(4, '0')}`;
      
      await conn.execute(
        `INSERT INTO Customer (customerId, name, phone, email, address, notes, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?, ?, NOW(), NOW())`,
        [resolvedCustomerId, customerName, customerPhone || '', '', customerAddress || '', '']
      );
    }
    if (!resolvedCustomerId) {
      await conn.rollback();
      return res.status(400).json({ message: 'Customer required.' });
    }

    const id = uuidv4();
    const finalOrderNo = orderNo?.trim() || await generateOrderNo();
    await conn.execute(
      `INSERT INTO TailoringOrder (id, orderNo, customerId, orderDate, deliveryDate, notes, bagNo, bagName, assignedToId, assignedToName, entryByName, status, createdAt, updatedAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Not yet started', NOW(), NOW())`,
      [id, finalOrderNo, resolvedCustomerId, orderDate ? new Date(orderDate) : new Date(), deliveryDate ? new Date(deliveryDate) : null, notes || '', bagNo || '', bagName || '', assignedToId || '', assignedToName || '', entryByName || '']
    );

    await conn.commit();
    const order = await getOrderWithItems(id);
    res.status(201).json(order);
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
});

// ── PUT /api/tailoring-orders/:id ─────────────────────────────────────────
router.put('/:id', protect, requirePermission('orders'), async (req, res, next) => {
  try {
    const { orderDate, deliveryDate, status, notes, bagNo, bagName, orderNo, assignedToId, assignedToName } = req.body;
    
    let query = `UPDATE TailoringOrder SET status=?, notes=?, bagNo=?, bagName=?, updatedAt=NOW()`;
    let params = [status, notes, bagNo, bagName];
    if (orderNo !== undefined) { query += `, orderNo=?`; params.push(orderNo ? orderNo.trim() : ''); }
    if (orderDate !== undefined) { query += `, orderDate=?`; params.push(orderDate ? new Date(orderDate) : null); }
    if (deliveryDate !== undefined) { query += `, deliveryDate=?`; params.push(deliveryDate ? new Date(deliveryDate) : null); }
    if (assignedToId !== undefined) { query += `, assignedToId=?`; params.push(assignedToId || ''); }
    if (assignedToName !== undefined) { query += `, assignedToName=?`; params.push(assignedToName || ''); }
    query += ` WHERE id=?`;
    params.push(req.params.id);
    
    await db.execute(query, params);
    
    const order = await getOrderWithItems(req.params.id);
    res.json(order);
  } catch (err) { next(err); }
});

// ── PATCH /api/tailoring-orders/:id/assign ────────────────────────────────
router.patch('/:id/assign', protect, requirePermission('orders'), async (req, res, next) => {
  try {
    const { assignedToId = '', assignedToName = '' } = req.body;
    await db.execute(
      'UPDATE TailoringOrder SET assignedToId=?, assignedToName=?, updatedAt=NOW() WHERE id=?',
      [assignedToId || '', assignedToName || '', req.params.id]
    );
    res.json({ success: true, assignedToId, assignedToName });
  } catch (err) { next(err); }
});

// ── PATCH /api/tailoring-orders/:id/status ──────────────────────────────────
router.patch('/:id/status', protect, async (req, res, next) => {
  try {
    const allowed = await canAccessOrEditOrder(req, req.params.id);
    if (!allowed) return res.status(403).json({ message: 'You do not have permission to update status for this order.' });
    const { status } = req.body;
    if (!status) return res.status(400).json({ message: 'Status is required.' });
    await db.execute('UPDATE TailoringOrder SET status=?, updatedAt=NOW() WHERE id=?', [status, req.params.id]);
    res.json({ success: true, status });
  } catch (err) { next(err); }
});

// ── PATCH /api/tailoring-orders/:id/order-number ────────────────────────────
router.patch('/:id/order-number', protect, requirePermission('orders'), async (req, res, next) => {
  try {
    const { orderNo } = req.body;
    if (!orderNo?.trim()) return res.status(400).json({ message: 'Order number is required.' });
    await db.execute('UPDATE TailoringOrder SET orderNo=?, updatedAt=NOW() WHERE id=?', [orderNo.trim(), req.params.id]);
    res.json({ success: true, orderNo: orderNo.trim() });
  } catch (err) { next(err); }
});

// ── PATCH /api/tailoring-orders/:id/submit ────────────────────────────────
router.patch('/:id/submit', protect, requirePermission('orders'), async (req, res, next) => {
  try {
    await db.execute(`UPDATE TailoringOrder SET status=?, updatedAt=NOW() WHERE id=?`, ['Submitted', req.params.id]);
    const order = await getOrderWithItems(req.params.id);
    if (!canViewOrderPrices(req.user)) {
      stripOrderPricesForStaff(order, !canViewCustomerPhone(req.user));
    }
    res.json(order);
  } catch (err) { next(err); }
});

// ── DELETE /api/tailoring-orders/:id ──────────────────────────────────────
router.delete('/:id', protect, requirePermission('orders'), async (req, res, next) => {
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.query(`SELECT customerId FROM TailoringOrder WHERE id = ?`, [req.params.id]);
    const order = rows[0];
    if (!order) {
      await conn.rollback();
      return res.status(404).json({ message: 'Order not found.' });
    }

    await conn.execute(`DELETE FROM TailoringOrder WHERE id = ?`, [req.params.id]);

    if (order.customerId) {
      const [[{ tOrders }]] = await conn.query(`SELECT COUNT(*) as tOrders FROM TailoringOrder WHERE customerId = ?`, [order.customerId]);
      const [[{ dOrders }]] = await conn.query(`SELECT COUNT(*) as dOrders FROM DesignOrder WHERE customerId = ?`, [order.customerId]);
      const [[{ payments }]] = await conn.query(`SELECT COUNT(*) as payments FROM Payment WHERE customerId = ?`, [order.customerId]);
      
      if (tOrders === 0 && dOrders === 0 && payments === 0) {
        await conn.execute(`DELETE FROM Customer WHERE customerId = ?`, [order.customerId]);
      }
    }

    await conn.commit();
    res.json({ message: 'Order and orphaned customer deleted.' });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
});

// ── POST /api/tailoring-orders/:id/items ──────────────────────────────────
router.post('/:id/items', protect, requirePermission('orders'), async (req, res, next) => {
  try {
    const { itemType, quantity = 1, details = {}, subItems } = req.body;
    const [[{ count }]] = await db.query(`SELECT COUNT(*) as count FROM TailoringOrderItem WHERE orderId = ?`, [req.params.id]);
    const id = uuidv4();
    
    const defaults = buildDefaultSubItems(parseInt(quantity), itemType);
    const subItemsData = subItems
      ? subItems.map((s, idx) => ({ ...(defaults[idx] || defaults[0] || {}), ...s }))
      : defaults;
    
    await db.execute(
      `INSERT INTO TailoringOrderItem (id, orderId, itemType, quantity, sortOrder, details, subItems, createdAt, updatedAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, NOW(), NOW())`,
      [id, req.params.id, itemType, parseInt(quantity), count, JSON.stringify(details || {}), JSON.stringify(subItemsData)]
    );
    
    const [rows] = await db.query(`SELECT * FROM TailoringOrderItem WHERE id = ?`, [id]);
    const item = rows[0];
    item.details = typeof item.details === 'string' ? JSON.parse(item.details) : item.details || {};
    item.subItems = typeof item.subItems === 'string' ? JSON.parse(item.subItems) : item.subItems || [];
    res.status(201).json(!canViewOrderPrices(req.user) ? stripItemPrices(item) : item);
  } catch (err) { next(err); }
});

// ── PUT /api/tailoring-orders/:id/items/:itemId ───────────────────────────
router.put('/:id/items/:itemId', protect, async (req, res, next) => {
  try {
    const allowed = await canAccessOrEditOrder(req, req.params.id);
    if (!allowed) return res.status(403).json({ message: 'You do not have permission to modify this order.' });

    const { quantity, details, subItems, sortOrder } = req.body;
    const [rows] = await db.query(`SELECT * FROM TailoringOrderItem WHERE id = ?`, [req.params.itemId]);
    const existing = rows[0];
    if (!existing) return res.status(404).json({ message: 'Item not found.' });

    const newQty = quantity !== undefined ? parseInt(quantity) : existing.quantity;
    
    let existingSubItemsRaw = existing.subItems;
    if (typeof existingSubItemsRaw === 'string') {
      try { existingSubItemsRaw = JSON.parse(existingSubItemsRaw); } catch (e) { existingSubItemsRaw = []; }
    }
    let updatedSubItems = subItems !== undefined ? subItems : existingSubItemsRaw;

    if (quantity !== undefined && newQty !== existing.quantity) {
      const currentSubs = Array.isArray(updatedSubItems) ? updatedSubItems : [];
      if (newQty > currentSubs.length) {
        const extra = buildDefaultSubItems(newQty - currentSubs.length, existing.itemType)
          .map((s, i) => ({ ...s, number: currentSubs.length + i + 1 }));
        updatedSubItems = [...currentSubs, ...extra];
      } else {
        updatedSubItems = currentSubs.slice(0, newQty);
      }
    }

    // If user without billing/admin access edits item, preserve existing prices so they are not wiped
    if (!canViewOrderPrices(req.user)) {
      const oldSubs = Array.isArray(existingSubItemsRaw) ? existingSubItemsRaw : [];
      updatedSubItems = updatedSubItems.map((sub, idx) => {
        const old = oldSubs[idx] || {};
        return {
          ...sub,
          price: old.price !== undefined ? old.price : (sub.price || ''),
          sourcePrice: old.sourcePrice !== undefined ? old.sourcePrice : (sub.sourcePrice || ''),
          liningPrice: old.liningPrice !== undefined ? old.liningPrice : (sub.liningPrice || ''),
          aryaWorkPrice: old.aryaWorkPrice !== undefined ? old.aryaWorkPrice : (sub.aryaWorkPrice || ''),
        };
      });
    }

    let query = `UPDATE TailoringOrderItem SET quantity=?, sortOrder=?, details=?, subItems=?, updatedAt=NOW() WHERE id=?`;
    let params = [
      newQty, 
      sortOrder !== undefined ? parseInt(sortOrder) : existing.sortOrder,
      details ? JSON.stringify(details) : existing.details,
      JSON.stringify(updatedSubItems),
      req.params.itemId
    ];
    
    await db.execute(query, params);
    
    const [newRows] = await db.query(`SELECT * FROM TailoringOrderItem WHERE id = ?`, [req.params.itemId]);
    const updated = newRows[0];
    updated.details = typeof updated.details === 'string' ? JSON.parse(updated.details) : updated.details || {};
    updated.subItems = typeof updated.subItems === 'string' ? JSON.parse(updated.subItems) : updated.subItems || [];
    res.json(!canViewOrderPrices(req.user) ? stripItemPrices(updated) : updated);
  } catch (err) { next(err); }
});

// ── DELETE /api/tailoring-orders/:id/items/:itemId ────────────────────────
router.delete('/:id/items/:itemId', protect, async (req, res, next) => {
  try {
    const allowed = await canAccessOrEditOrder(req, req.params.id);
    if (!allowed) return res.status(403).json({ message: 'You do not have permission to delete items in this order.' });

    await db.execute(`DELETE FROM TailoringOrderItem WHERE id = ?`, [req.params.itemId]);
    res.json({ message: 'Item deleted.' });
  } catch (err) { next(err); }
});

// ── POST /:id/items/:itemId/upload ────────────────────────────────────────
router.post('/:id/items/:itemId/upload', protect, upload.single('image'), async (req, res, next) => {
  try {
    const allowed = await canAccessOrEditOrder(req, req.params.id);
    if (!allowed) return res.status(403).json({ message: 'You do not have permission to upload photos for this order.' });

    const { subItemNumber, field } = req.body;
    const allowedFields = ['referenceImageUrl', 'frontDesignImageUrl', 'backDesignImageUrl', 'sleeveDesignImageUrl', 'sampleBlouseImageUrl', 'measurementBlouseImageUrl'];
    if (!allowedFields.includes(field)) return res.status(400).json({ message: 'Invalid field.' });

    const [rows] = await db.query(`SELECT details, subItems FROM TailoringOrderItem WHERE id = ?`, [req.params.itemId]);
    const item = rows[0];
    if (!item) return res.status(404).json({ message: 'Item not found.' });

    const imageUrl = `data:${req.file.mimetype};base64,${req.file.buffer.toString('base64')}`;

    if (!subItemNumber || subItemNumber === 'null' || subItemNumber === 'undefined') {
      let detailsRaw = item.details;
      if (typeof detailsRaw === 'string') {
        try { detailsRaw = JSON.parse(detailsRaw); } catch (e) { detailsRaw = {}; }
      }
      const details = detailsRaw || {};
      details[field] = imageUrl;

      await db.execute(`UPDATE TailoringOrderItem SET details=?, updatedAt=NOW() WHERE id=?`, [JSON.stringify(details), req.params.itemId]);
      return res.json({ message: 'Image uploaded' });
    }

    const subNum = parseInt(subItemNumber);
    let subsRaw = item.subItems;
    if (typeof subsRaw === 'string') {
      try { subsRaw = JSON.parse(subsRaw); } catch (e) { subsRaw = []; }
    }
    const subs = Array.isArray(subsRaw) ? [...subsRaw] : [];
    
    let idx = subs.findIndex(s => Number(s.number) === subNum);
    if (idx === -1) idx = subNum - 1; 
    if (idx < 0 || idx >= subs.length) return res.status(404).json({ message: 'Sub-item not found.' });
    subs[idx] = { ...subs[idx], [field]: imageUrl };

    await db.execute(`UPDATE TailoringOrderItem SET subItems=?, updatedAt=NOW() WHERE id=?`, [JSON.stringify(subs), req.params.itemId]);
    res.json({ message: 'Image uploaded' });
  } catch (err) { next(err); }
});

// ── POST /:id/items/:itemId/canvas ────────────────────────────────────────
router.post('/:id/items/:itemId/canvas', protect, upload.single('canvas'), async (req, res, next) => {
  try {
    const allowed = await canAccessOrEditOrder(req, req.params.id);
    if (!allowed) return res.status(403).json({ message: 'You do not have permission to upload canvas drawings for this order.' });

    const { subItemNumber, section, canvasJSON } = req.body;
    if (!['front', 'back', 'sleeve'].includes(section)) {
      return res.status(400).json({ message: 'section must be front|back|sleeve' });
    }
    const [rows] = await db.query(`SELECT subItems FROM TailoringOrderItem WHERE id = ?`, [req.params.itemId]);
    const item = rows[0];
    if (!item) return res.status(404).json({ message: 'Item not found.' });

    const imageUrl = req.file ? `data:${req.file.mimetype};base64,${req.file.buffer.toString('base64')}` : null;
    const subNum = parseInt(subItemNumber);
    let subsRaw = item.subItems;
    if (typeof subsRaw === 'string') {
      try { subsRaw = JSON.parse(subsRaw); } catch (e) { subsRaw = []; }
    }
    const subs = Array.isArray(subsRaw) ? [...subsRaw] : [];

    let idx = subs.findIndex(s => Number(s.number) === subNum);
    if (idx === -1) idx = subNum - 1; 
    if (idx < 0 || idx >= subs.length) return res.status(404).json({ message: 'Sub-item not found.' });

    subs[idx] = {
      ...subs[idx],
      [`${section}CanvasJSON`]: canvasJSON || null,
      ...(imageUrl ? { [`${section}CanvasImageUrl`]: imageUrl } : {}),
    };

    await db.execute(`UPDATE TailoringOrderItem SET subItems=?, updatedAt=NOW() WHERE id=?`, [JSON.stringify(subs), req.params.itemId]);
    const safeSubs = !canViewOrderPrices(req.user) ? stripItemPrices({ subItems: subs }).subItems : subs;
    res.json({ imageUrl, subItems: safeSubs });
  } catch (err) { next(err); }
});

module.exports = router;
