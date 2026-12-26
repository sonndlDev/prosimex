// TEMPORARY: Functions not yet refactored
import pool from '../../config/db.js';

// Lấy danh sách phiếu (Outbound / All)
export const getRemainingQuantity = async (req, res) => {
  try {
    const { order_id, product_id, type } = req.query;
    if (!order_id || !product_id) {
      return res.status(400).json({ message: "Thiếu order_id hoặc product_id" });
    }

    const orderProductRes = await pool.query(
      `SELECT quantity FROM order_products WHERE order_id = $1 AND product_id = $2 LIMIT 1`,
      [order_id, product_id]
    );
    const orderQuantity = orderProductRes.rowCount > 0 ? parseFloat(orderProductRes.rows[0].quantity || 0) : 0;

    let dispatchedRes;
    if (type) {
      dispatchedRes = await pool.query(
        `SELECT COALESCE(SUM(i.quantity_out), 0) as total_dispatched
         FROM outsourcing_ticket_items i
         JOIN outsourcing_tickets t ON i.ticket_id = t.id
         WHERE i.order_id = $1 AND i.product_id = $2 AND t.type = $3 AND t.deleted_at IS NULL`,
        [order_id, product_id, type]
      );
    } else {
      dispatchedRes = await pool.query(
        `SELECT COALESCE(SUM(i.quantity_out), 0) as total_dispatched
         FROM outsourcing_ticket_items i
         JOIN outsourcing_tickets t ON i.ticket_id = t.id
         WHERE i.order_id = $1 AND i.product_id = $2 AND t.deleted_at IS NULL`,
        [order_id, product_id]
      );
    }
    const totalDispatched = parseFloat(dispatchedRes.rows[0].total_dispatched || 0);

    const remaining = orderQuantity - totalDispatched;

    res.json({ order_quantity: orderQuantity, total_dispatched: totalDispatched, remaining: Math.max(0, remaining) });
  } catch (error) {
    console.error("Get Remaining Quantity Error:", error);
    res.status(500).json({ message: "Lỗi khi lấy sản lượng còn thiếu" });
  }
};

export const getTickets = async (req, res) => {
  try {
    const { type, search = "", page = 1, limit = 10, order_id, product_id, date } = req.query;
    const pageInt = parseInt(page) || 1;
    const limitInt = parseInt(limit) || 10;
    const offsetInt = (pageInt - 1) * limitInt;

    let whereClause = "WHERE t.deleted_at IS NULL";
    const queryParams = [];

    if (type) {
      queryParams.push(type);
      whereClause += ` AND t.type = $${queryParams.length}`;
    }

    if (search) {
      queryParams.push(`%${search}%`);
      whereClause += ` AND (t.ticket_code ILIKE $${queryParams.length} OR s.name ILIKE $${queryParams.length})`;
    }

    if (order_id) {
      queryParams.push(order_id);
      whereClause += ` AND EXISTS (SELECT 1 FROM outsourcing_ticket_items i WHERE i.ticket_id = t.id AND i.order_id = $${queryParams.length})`;
    }

    if (product_id) {
      queryParams.push(product_id);
      whereClause += ` AND EXISTS (SELECT 1 FROM outsourcing_ticket_items i WHERE i.ticket_id = t.id AND i.product_id = $${queryParams.length})`;
    }

    if (date) {
      queryParams.push(date);
      if (type === 'PACKAGING') {
        whereClause += ` AND DATE(t.created_at) = $${queryParams.length}`;
      } else {
        whereClause += ` AND (DATE(t.dispatch_date) = $${queryParams.length} OR DATE(t.created_at) = $${queryParams.length})`;
      }
    }

    const countQuery = `
      SELECT COUNT(*)
      FROM outsourcing_tickets t
      LEFT JOIN suppliers s ON t.supplier_id = s.id
      ${whereClause}
    `;
    const countResult = await pool.query(countQuery, queryParams);
    const total = parseInt(countResult.rows[0].count);

    const dataQuery = `
      WITH ticket_items_agg AS (
        SELECT
          i.ticket_id,
          SUM(i.quantity_out) AS quantity_out,
          SUM(i.accessory_quantity) AS accessory_quantity,
          SUM(i.package_count) AS total_packages,
          string_agg(DISTINCT p.name, ', ' ORDER BY p.name) AS product_name,
          string_agg(
            DISTINCT NULLIF(BTRIM(CONCAT_WS(' - ', NULLIF(o.order_code, ''), o.name)), ''),
            ', '
            ORDER BY NULLIF(BTRIM(CONCAT_WS(' - ', NULLIF(o.order_code, ''), o.name)), '')
          ) AS order_code,
          string_agg(DISTINCT i.packing_specification, '; ' ORDER BY i.packing_specification) AS packing_specification
        FROM outsourcing_ticket_items i
        LEFT JOIN products p ON i.product_id = p.id
        LEFT JOIN orders o ON i.order_id = o.id
        GROUP BY i.ticket_id
      ),
      ticket_returns_agg AS (
        SELECT
          i.ticket_id,
          SUM(r.quantity_returned) AS total_returned
        FROM outsourcing_returns r
        JOIN outsourcing_ticket_items i ON r.ticket_item_id = i.id
        GROUP BY i.ticket_id
      )
      SELECT
        t.*,
        s.name as supplier,
        COALESCE(cu.full_name, cu.username) as creator_name,
        COALESCE(mu.full_name, mu.username) as modifier_name,
        COALESCE(tia.quantity_out, 0) as quantity_out,
        COALESCE(tia.accessory_quantity, 0) as accessory_quantity,
        COALESCE(tia.total_packages, 0) as total_packages,
        COALESCE(tra.total_returned, 0) as total_returned,
        tia.product_name,
        tia.order_code,
        tia.packing_specification
      FROM outsourcing_tickets t
      LEFT JOIN suppliers s ON t.supplier_id = s.id
      LEFT JOIN users cu ON t.created_by = cu.id
      LEFT JOIN users mu ON t.modified_by = mu.id
      LEFT JOIN ticket_items_agg tia ON tia.ticket_id = t.id
      LEFT JOIN ticket_returns_agg tra ON tra.ticket_id = t.id
      ${whereClause}
      ORDER BY t.created_at DESC
      LIMIT $${queryParams.length + 1} OFFSET $${queryParams.length + 2}
    `;

    const result = await pool.query(dataQuery, [...queryParams, limitInt, offsetInt]);

    res.json({
      data: result.rows,
      total,
      page: pageInt,
      limit: limitInt
    });
  } catch (error) {
    console.error("Get Tickets Error:", error);
    res.status(500).json({ message: "Error retrieving outsourcing tickets", error });
  }
};

// Lấy 1 phiếu theo mã (Dành cho chức năng Phiếu Về)
export const getTicketByCode = async (req, res) => {
  try {
    const { ticket_code } = req.params;
    const dataQuery = `
      WITH ticket_match AS (
        SELECT *
        FROM outsourcing_tickets
        WHERE ticket_code = $1 AND deleted_at IS NULL
        LIMIT 1
      ),
      ticket_items_agg AS (
        SELECT
          i.ticket_id,
          SUM(i.quantity_out) AS quantity_out,
          SUM(i.accessory_quantity) AS accessory_quantity,
          string_agg(DISTINCT p.name, ', ' ORDER BY p.name) AS product_name,
          string_agg(
            DISTINCT NULLIF(BTRIM(CONCAT_WS(' - ', NULLIF(o.order_code, ''), o.name)), ''),
            ', '
            ORDER BY NULLIF(BTRIM(CONCAT_WS(' - ', NULLIF(o.order_code, ''), o.name)), '')
          ) AS order_name
        FROM outsourcing_ticket_items i
        LEFT JOIN products p ON i.product_id = p.id
        LEFT JOIN orders o ON i.order_id = o.id
        WHERE i.ticket_id IN (SELECT id FROM ticket_match)
        GROUP BY i.ticket_id
      ),
      ticket_returns_agg AS (
        SELECT
          i.ticket_id,
          SUM(r.quantity_returned) AS total_returned
        FROM outsourcing_returns r
        JOIN outsourcing_ticket_items i ON r.ticket_item_id = i.id
        WHERE i.ticket_id IN (SELECT id FROM ticket_match)
        GROUP BY i.ticket_id
      )
      SELECT
        t.*,
        s.name as supplier,
        COALESCE(cu.full_name, cu.username) as creator_name,
        COALESCE(mu.full_name, mu.username) as modifier_name,
        COALESCE(tia.quantity_out, 0) as quantity_out,
        COALESCE(tia.accessory_quantity, 0) as accessory_quantity,
        COALESCE(tra.total_returned, 0) as total_returned,
        tia.product_name,
        tia.order_name
      FROM ticket_match t
      LEFT JOIN suppliers s ON t.supplier_id = s.id
      LEFT JOIN users cu ON t.created_by = cu.id
      LEFT JOIN users mu ON t.modified_by = mu.id
      LEFT JOIN ticket_items_agg tia ON tia.ticket_id = t.id
      LEFT JOIN ticket_returns_agg tra ON tra.ticket_id = t.id
    `;
    const result = await pool.query(dataQuery, [ticket_code]);
    if (result.rowCount === 0) {
      return res.status(404).json({ message: "Ticket not found" });
    }
    const ticket = result.rows[0];

    // Get items
    const itemsQuery = `
        WITH returns_agg AS (
          SELECT ticket_item_id, SUM(quantity_returned) AS total_returned
          FROM outsourcing_returns
          GROUP BY ticket_item_id
        )
        SELECT
          i.*,
          p.name as product_name,
          o.order_code,
          o.name as order_name,
          COALESCE(ra.total_returned, 0) as total_returned
        FROM outsourcing_ticket_items i
        JOIN products p ON i.product_id = p.id
        JOIN orders o ON i.order_id = o.id
        LEFT JOIN returns_agg ra ON ra.ticket_item_id = i.id
        WHERE i.ticket_id = $1
    `;
    const itemsResult = await pool.query(itemsQuery, [ticket.id]);
    ticket.items = itemsResult.rows;

    // Get return history
    const historyQuery = `
      SELECT r.*, u.username as created_by_username, p.name as product_name
      FROM outsourcing_returns r
      LEFT JOIN users u ON r.created_by = u.id
      JOIN outsourcing_ticket_items i ON r.ticket_item_id = i.id
      JOIN products p ON i.product_id = p.id
      WHERE i.ticket_id = $1
      ORDER BY r.returned_at DESC
    `;
    const historyResult = await pool.query(historyQuery, [ticket.id]);

    res.json({
      ticket,
      history: historyResult.rows
    });
  } catch (error) {
    console.error("Get Ticket by Code Error:", error);
    res.status(500).json({ message: "Error retrieving ticket", error });
  }
};

// Tạo Phiếu Đi mới
export const createTicket = async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const {
      type,
      supplier_id,
      dispatch_date,
      expected_return_date,
      items
    } = req.body;

    const created_by = req.user.id;

    // Generate auto ticket_code
    let prefix = type === "PLATING" ? "PRO" : "DG";

    // Fetch supplier code for PLATING
    if (type === "PLATING" && supplier_id) {
      const supplierRes = await client.query("SELECT code FROM suppliers WHERE id = $1", [supplier_id]);
      if (supplierRes.rowCount > 0 && supplierRes.rows[0].code) {
        prefix = `PRO-${supplierRes.rows[0].code}`;
      }
    }

    // FIX 1: Parse ngày trực tiếp từ chuỗi ISO, tránh lệch múi giờ UTC
    let datePart = "";
    if (dispatch_date) {
      const dateStr = dispatch_date.split("T")[0]; // "2026-05-25"
      const parts = dateStr.split("-");
      if (parts.length === 3) {
        const [yyyy, mm, dd] = parts;
        datePart = `${dd}${mm}${yyyy}`; // "25052026"
      }
    }

    if (!datePart) {
      // Fallback: dùng giờ UTC+7
      const now = new Date(Date.now() + 7 * 60 * 60 * 1000);
      const dd = String(now.getUTCDate()).padStart(2, "0");
      const mm = String(now.getUTCMonth() + 1).padStart(2, "0");
      const yyyy = now.getUTCFullYear();
      datePart = `${dd}${mm}${yyyy}`;
    }

    // FIX 2: Kiểm tra trùng ticket_code cho cả PLATING và PACKAGING
    let ticket_code = "";
    const baseCode = `${prefix}-${datePart}`;

    if (type === "PLATING") {
      // PLATING: PRO-XX-ddmmyyyy, nếu trùng thêm -001, -002...
      const exactRes = await client.query(
        "SELECT COUNT(*) FROM outsourcing_tickets WHERE ticket_code = $1",
        [baseCode]
      );
      if (parseInt(exactRes.rows[0].count) === 0) {
        ticket_code = baseCode;
      } else {
        const likeRes = await client.query(
          "SELECT COUNT(*) FROM outsourcing_tickets WHERE ticket_code LIKE $1",
          [`${baseCode}%`]
        );
        const seq = parseInt(likeRes.rows[0].count) + 1;
        ticket_code = `${baseCode}-${seq.toString().padStart(3, "0")}`;
      }
    } else {
      // PACKAGING: DG-ddmmyyyy-001, -002...
      const countRes = await client.query(
        "SELECT COUNT(*) FROM outsourcing_tickets WHERE ticket_code LIKE $1",
        [`${baseCode}-%`]
      );
      const seq = parseInt(countRes.rows[0].count) + 1;
      ticket_code = `${baseCode}-${seq.toString().padStart(3, "0")}`;
    }

    const insertRes = await client.query(
      `INSERT INTO outsourcing_tickets
        (ticket_code, type, supplier_id, dispatch_date, expected_return_date, created_by, modified_by)
       VALUES ($1, $2, $3, $4, $5, $6, $6) RETURNING *`,
      [ticket_code, type, supplier_id || null, dispatch_date || null, expected_return_date || null, created_by]
    );

    const newTicket = insertRes.rows[0];

    if (items && items.length > 0) {
      for (const item of items) {
        const stageCheck = await client.query(
          `SELECT psc.has_xi_ma, psc.has_dong_goi
           FROM product_stage_configs psc
           JOIN products p ON psc.product_id = p.id AND p.deleted_at IS NULL
           WHERE psc.product_id = $1
           AND psc.product_group_id = COALESCE(
             (SELECT product_group_id FROM order_products WHERE order_id = $2 AND product_id = $1 LIMIT 1),
             p.product_group_id
           )
           LIMIT 1`,
          [item.product_id, item.order_id]
        );
        if (stageCheck.rowCount > 0) {
          const cfg = stageCheck.rows[0];
          if (type === "PLATING" && !cfg.has_xi_ma) {
            const prodRes = await client.query("SELECT name FROM products WHERE id = $1", [item.product_id]);
            const prodName = prodRes.rows[0]?.name || item.product_id;
            await client.query("ROLLBACK");
            return res.status(400).json({
              message: `Mã hàng "${prodName}" không được cấu hình xi mạ. Vui lòng cấu hình giai đoạn ở nhóm mã hàng trước khi tạo phiếu gia công.`
            });
          }
          if (type === "PACKAGING" && !cfg.has_dong_goi) {
            const prodRes = await client.query("SELECT name FROM products WHERE id = $1", [item.product_id]);
            const prodName = prodRes.rows[0]?.name || item.product_id;
            await client.query("ROLLBACK");
            return res.status(400).json({
              message: `Mã hàng "${prodName}" không được cấu hình đóng gói. Vui lòng cấu hình giai đoạn ở nhóm mã hàng trước khi tạo phiếu gia công.`
            });
          }
        }

        await client.query(
          `INSERT INTO outsourcing_ticket_items
          (ticket_id, order_id, product_id, order_quantity, processing_type, quantity_out, accessory_quantity, gross_weight, pallet_weight, net_weight, notes, packing_specification, package_count, unit_net_weight)
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)`,
          [
            newTicket.id,
            item.order_id,
            item.product_id,
            item.order_quantity || 0,
            item.processing_type || null,
            item.quantity_out || 0,
            item.accessory_quantity || 0,
            item.gross_weight || null,
            item.pallet_weight || null,
            item.net_weight || null,
            item.notes || null,
            item.packing_specification || null,
            item.package_count || null,
            item.unit_net_weight || null
          ]
        );
      }
    }

    await client.query(
      `INSERT INTO audit_logs (user_id, action, entity, entity_id, after_data) VALUES ($1, 'CREATE', 'OutsourcingTicket', $2, $3)`,
      [created_by, newTicket.id, newTicket]
    );

    await client.query("COMMIT");
    res.status(201).json(newTicket);
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Create Ticket Error:", error);
    res.status(500).json({ message: "Error creating ticket", error: error.message });
  } finally {
    client.release();
  }
};

// Nhập bổ sung (Phiếu Về)
export const addReturnEntry = async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { ticket_id } = req.params;
    const { ticket_item_id, quantity_returned, accessory_quantity_returned, gross_weight, pallet_weight, net_weight, missing_weight, notes } = req.body;
    const created_by = req.user.id;

    // Insert return entry
    const insertRes = await client.query(
      `INSERT INTO outsourcing_returns (ticket_item_id, quantity_returned, accessory_quantity_returned, gross_weight, pallet_weight, net_weight, missing_weight, notes, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *`,
      [ticket_item_id, quantity_returned || 0, accessory_quantity_returned || 0, gross_weight || null, pallet_weight || null, net_weight || null, missing_weight || null, notes || null, created_by]
    );

    // Update status of main ticket - only use quantity_returned (BP chính) for status
    const checkRes = await client.query(
      `SELECT
        (SELECT COALESCE(SUM(quantity_out), 0) FROM outsourcing_ticket_items WHERE ticket_id = $1) as quantity_out,
        (SELECT COALESCE(SUM(r.quantity_returned), 0)
         FROM outsourcing_returns r
         JOIN outsourcing_ticket_items i ON r.ticket_item_id = i.id
         WHERE i.ticket_id = $1) as total_returned`,
      [ticket_id]
    );

    if (checkRes.rowCount > 0) {
      const { quantity_out, total_returned } = checkRes.rows[0];
      let newStatus = 'PENDING';
      if (parseFloat(total_returned) >= parseFloat(quantity_out)) {
        newStatus = 'COMPLETED';
      } else if (parseFloat(total_returned) > 0) {
        newStatus = 'PARTIAL';
      }

      await client.query(
        "UPDATE outsourcing_tickets SET status = $1, updated_at = CURRENT_TIMESTAMP, modified_by = $3 WHERE id = $2",
        [newStatus, ticket_id, created_by]
      );
    }

    await client.query(
      `INSERT INTO audit_logs (user_id, action, entity, entity_id, after_data) VALUES ($1, 'CREATE', 'OutsourcingReturn', $2, $3)`,
      [created_by, ticket_id, insertRes.rows[0]]
    );

    await client.query("COMMIT");
    res.status(201).json(insertRes.rows[0]);
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Add Return Entry Error:", error);
    res.status(500).json({ message: "Error adding return entry" });
  } finally {
    client.release();
  }
};

export const updateReturnEntry = async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { return_id } = req.params;
    const { quantity_returned, accessory_quantity_returned, gross_weight, pallet_weight, net_weight, missing_weight, notes } = req.body;
    const modified_by = req.user.id;

    // Get the current return entry to find the ticket_id
    const currentRes = await client.query(
      `SELECT r.*, i.ticket_id FROM outsourcing_returns r
       JOIN outsourcing_ticket_items i ON r.ticket_item_id = i.id
       WHERE r.id = $1`,
      [return_id]
    );

    if (currentRes.rowCount === 0) {
      return res.status(404).json({ message: "Return entry not found" });
    }

    const ticket_id = currentRes.rows[0].ticket_id;

    // Update return entry
    const updateRes = await client.query(
      `UPDATE outsourcing_returns
       SET quantity_returned = $1, accessory_quantity_returned = $2, gross_weight = $3, pallet_weight = $4,
           net_weight = $5, missing_weight = $6, notes = $7
       WHERE id = $8 RETURNING *`,
      [
        quantity_returned || 0,
        accessory_quantity_returned || 0,
        gross_weight ?? null,
        pallet_weight ?? null,
        net_weight ?? null,
        missing_weight ?? null,
        notes ?? null,
        return_id
      ]
    );

    // Recalculate ticket status - only use quantity_returned (BP chính)
    const checkRes = await client.query(
      `SELECT
        (SELECT COALESCE(SUM(quantity_out), 0) FROM outsourcing_ticket_items WHERE ticket_id = $1) as quantity_out,
        (SELECT COALESCE(SUM(r.quantity_returned), 0)
         FROM outsourcing_returns r
         JOIN outsourcing_ticket_items i ON r.ticket_item_id = i.id
         WHERE i.ticket_id = $1) as total_returned`,
      [ticket_id]
    );

    if (checkRes.rowCount > 0) {
      const { quantity_out, total_returned } = checkRes.rows[0];
      let newStatus = 'PENDING';
      if (parseFloat(total_returned) >= parseFloat(quantity_out)) {
        newStatus = 'COMPLETED';
      } else if (parseFloat(total_returned) > 0) {
        newStatus = 'PARTIAL';
      }

      await client.query(
        "UPDATE outsourcing_tickets SET status = $1, updated_at = CURRENT_TIMESTAMP, modified_by = $3 WHERE id = $2",
        [newStatus, ticket_id, modified_by]
      );
    }

    await client.query(
      `INSERT INTO audit_logs (user_id, action, entity, entity_id, after_data) VALUES ($1, 'UPDATE', 'OutsourcingReturn', $2, $3)`,
      [modified_by, ticket_id, updateRes.rows[0]]
    );

    await client.query("COMMIT");
    res.json(updateRes.rows[0]);
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Update Return Entry Error:", error);
    res.status(500).json({ message: "Error updating return entry" });
  } finally {
    client.release();
  }
};

export const deleteReturnEntry = async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { return_id } = req.params;
    const deleted_by = req.user.id;

    // Get the return entry and ticket_id before deleting
    const currentRes = await client.query(
      `SELECT r.*, i.ticket_id FROM outsourcing_returns r
       JOIN outsourcing_ticket_items i ON r.ticket_item_id = i.id
       WHERE r.id = $1`,
      [return_id]
    );

    if (currentRes.rowCount === 0) {
      return res.status(404).json({ message: "Return entry not found" });
    }

    const ticket_id = currentRes.rows[0].ticket_id;

    // Delete the return entry
    await client.query(
      `DELETE FROM outsourcing_returns WHERE id = $1`,
      [return_id]
    );

    // Recalculate ticket status
    const checkRes = await client.query(
      `SELECT
        (SELECT COALESCE(SUM(quantity_out), 0) FROM outsourcing_ticket_items WHERE ticket_id = $1) as quantity_out,
        (SELECT COALESCE(SUM(r.quantity_returned), 0)
         FROM outsourcing_returns r
         JOIN outsourcing_ticket_items i ON r.ticket_item_id = i.id
         WHERE i.ticket_id = $1) as total_returned`,
      [ticket_id]
    );

    if (checkRes.rowCount > 0) {
      const { quantity_out, total_returned } = checkRes.rows[0];
      let newStatus = 'PENDING';
      if (parseFloat(total_returned) >= parseFloat(quantity_out)) {
        newStatus = 'COMPLETED';
      } else if (parseFloat(total_returned) > 0) {
        newStatus = 'PARTIAL';
      }

      await client.query(
        "UPDATE outsourcing_tickets SET status = $1, updated_at = CURRENT_TIMESTAMP, modified_by = $3 WHERE id = $2",
        [newStatus, ticket_id, deleted_by]
      );
    }

    await client.query(
      `INSERT INTO audit_logs (user_id, action, entity, entity_id, after_data) VALUES ($1, 'DELETE', 'OutsourcingReturn', $2, $3)`,
      [deleted_by, ticket_id, JSON.stringify({ deleted_return_id: return_id })]
    );

    await client.query("COMMIT");
    res.json({ message: "Return entry deleted successfully" });
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Delete Return Entry Error:", error);
    res.status(500).json({ message: "Error deleting return entry" });
  } finally {
    client.release();
  }
};

// Danh sách dòng hàng còn tồn (chờ nhập về) — gộp nhiều phiếu PLATING theo bộ lọc linh hoạt
export const getPendingReturns = async (req, res) => {
  try {
    const { supplier_id, date_from, date_to, order_id, product_id, search } = req.query;
    const params = [];
    let where = "WHERE t.type = 'PLATING' AND t.deleted_at IS NULL";

    if (supplier_id) { params.push(supplier_id); where += ` AND t.supplier_id = $${params.length}`; }
    if (date_from) { params.push(date_from); where += ` AND t.dispatch_date >= $${params.length}`; }
    if (date_to) { params.push(date_to); where += ` AND t.dispatch_date <= $${params.length}`; }
    if (order_id) { params.push(order_id); where += ` AND i.order_id = $${params.length}`; }
    if (product_id) { params.push(product_id); where += ` AND i.product_id = $${params.length}`; }
    if (search) {
      params.push(`%${search}%`);
      const p = `$${params.length}`;
      where += ` AND (t.ticket_code ILIKE ${p} OR p.name ILIKE ${p} OR o.name ILIKE ${p} OR o.order_code ILIKE ${p})`;
    }

    const query = `
      SELECT
        i.id AS ticket_item_id,
        t.id AS ticket_id,
        t.ticket_code,
        t.dispatch_date,
        t.supplier_id,
        s.name AS supplier_name,
        i.order_id,
        o.order_code,
        o.name AS order_name,
        i.product_id,
        p.name AS product_name,
        i.processing_type,
        i.quantity_out,
        COALESCE(ra.total_returned, 0) AS total_returned,
        (i.quantity_out - COALESCE(ra.total_returned, 0)) AS remaining
      FROM outsourcing_ticket_items i
      JOIN outsourcing_tickets t ON i.ticket_id = t.id
      LEFT JOIN suppliers s ON t.supplier_id = s.id
      LEFT JOIN products p ON i.product_id = p.id
      LEFT JOIN orders o ON i.order_id = o.id
      LEFT JOIN (
        SELECT ticket_item_id, SUM(quantity_returned) AS total_returned
        FROM outsourcing_returns
        GROUP BY ticket_item_id
      ) ra ON ra.ticket_item_id = i.id
      ${where}
        AND (i.quantity_out - COALESCE(ra.total_returned, 0)) > 0
      ORDER BY o.name NULLS LAST, p.name NULLS LAST, t.dispatch_date NULLS LAST
    `;
    const result = await pool.query(query, params);
    res.json(result.rows);
  } catch (error) {
    console.error("Get Pending Returns Error:", error);
    res.status(500).json({ message: "Lỗi khi lấy danh sách chờ nhập về" });
  }
};

// Lịch sử các mẻ nhập về gộp (để in lại). Mỗi "mẻ" = các dòng cùng created_at + created_by
// (CURRENT_TIMESTAMP cố định theo transaction nên 1 lần addReturnBatch -> cùng created_at).
export const getReturnBatches = async (req, res) => {
  try {
    const { date_from, date_to, limit } = req.query;
    const params = [];
    let where = "WHERE t.type = 'PLATING' AND t.deleted_at IS NULL";
    if (date_from) { params.push(date_from); where += ` AND r.returned_at >= $${params.length}`; }
    if (date_to) { params.push(date_to); where += ` AND r.returned_at <= $${params.length}`; }

    const query = `
      SELECT
        r.created_at, r.created_by, r.returned_at,
        COALESCE(u.full_name, u.username) AS creator_name,
        t.id AS ticket_id, t.ticket_code,
        o.order_code, o.name AS order_name,
        p.name AS product_name,
        s.name AS supplier_name,
        r.quantity_returned, r.accessory_quantity_returned
      FROM outsourcing_returns r
      JOIN outsourcing_ticket_items i ON r.ticket_item_id = i.id
      JOIN outsourcing_tickets t ON i.ticket_id = t.id
      LEFT JOIN products p ON i.product_id = p.id
      LEFT JOIN orders o ON i.order_id = o.id
      LEFT JOIN suppliers s ON t.supplier_id = s.id
      LEFT JOIN users u ON r.created_by = u.id
      ${where}
      ORDER BY r.created_at DESC, t.ticket_code
    `;
    const result = await pool.query(query, params);

    // Gộp theo created_at + created_by
    const map = new Map();
    for (const row of result.rows) {
      const key = `${row.created_at?.toISOString?.() || row.created_at}__${row.created_by}`;
      let b = map.get(key);
      if (!b) {
        b = {
          batch_key: key,
          created_at: row.created_at,
          returned_at: row.returned_at,
          created_by: row.created_by,
          creator_name: row.creator_name,
          lines: [],
          total_main: 0,
          total_accessory: 0,
          ticket_ids: new Set(),
        };
        map.set(key, b);
      }
      b.lines.push({
        ticket_code: row.ticket_code,
        order_code: row.order_code,
        order_name: row.order_name,
        product_name: row.product_name,
        supplier_name: row.supplier_name,
        quantity_returned: parseFloat(row.quantity_returned || 0),
        accessory_quantity_returned: parseFloat(row.accessory_quantity_returned || 0),
      });
      b.total_main += parseFloat(row.quantity_returned || 0);
      b.total_accessory += parseFloat(row.accessory_quantity_returned || 0);
      b.ticket_ids.add(row.ticket_id);
    }

    const cap = Math.min(parseInt(limit, 10) || 50, 200);
    const batches = Array.from(map.values())
      .slice(0, cap)
      .map(b => ({
        batch_key: b.batch_key,
        created_at: b.created_at,
        returned_at: b.returned_at,
        creator_name: b.creator_name,
        line_count: b.lines.length,
        ticket_count: b.ticket_ids.size,
        total_main: b.total_main,
        total_accessory: b.total_accessory,
        lines: b.lines,
      }));

    res.json(batches);
  } catch (error) {
    console.error("Get Return Batches Error:", error);
    res.status(500).json({ message: "Lỗi khi lấy lịch sử nhập về" });
  }
};

// Nhập về gộp nhiều dòng (nhiều phiếu) trong 1 transaction
export const addReturnBatch = async (req, res) => {
  const { returned_at, lines } = req.body;
  const created_by = req.user.id;

  if (!Array.isArray(lines) || lines.length === 0) {
    return res.status(400).json({ message: "Danh sách nhập về trống" });
  }

  // Validate trước khi mở transaction
  for (let idx = 0; idx < lines.length; idx++) {
    const l = lines[idx];
    if (!l.ticket_item_id) {
      return res.status(400).json({ message: `Dòng ${idx + 1}: thiếu ticket_item_id` });
    }
    const q = parseFloat(l.quantity_returned || 0);
    const a = parseFloat(l.accessory_quantity_returned || 0);
    if (q <= 0 && a <= 0) {
      return res.status(400).json({ message: `Dòng ${idx + 1}: cần nhập ít nhất SL BP chính hoặc PK/lỗi` });
    }
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const created = [];
    const affectedTicketIds = new Set();

    for (const l of lines) {
      const itemRes = await client.query(
        `SELECT ticket_id FROM outsourcing_ticket_items WHERE id = $1`,
        [l.ticket_item_id]
      );
      if (itemRes.rowCount === 0) {
        throw new Error(`Không tìm thấy dòng hàng (ticket_item_id: ${l.ticket_item_id})`);
      }
      const ticketId = itemRes.rows[0].ticket_id;
      affectedTicketIds.add(ticketId);

      const insertRes = await client.query(
        `INSERT INTO outsourcing_returns
          (ticket_item_id, quantity_returned, accessory_quantity_returned, gross_weight, pallet_weight, net_weight, missing_weight, notes, created_by, returned_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, COALESCE($10::timestamp, CURRENT_TIMESTAMP)) RETURNING *`,
        [
          l.ticket_item_id,
          l.quantity_returned || 0,
          l.accessory_quantity_returned || 0,
          l.gross_weight || null,
          l.pallet_weight || null,
          l.net_weight || null,
          l.missing_weight || null,
          l.notes || null,
          created_by,
          returned_at || null,
        ]
      );
      created.push({ ...insertRes.rows[0], ticket_id: ticketId });
    }

    // Cập nhật lại status cho từng phiếu bị ảnh hưởng + ghi audit
    for (const ticketId of affectedTicketIds) {
      const checkRes = await client.query(
        `SELECT
          (SELECT COALESCE(SUM(quantity_out), 0) FROM outsourcing_ticket_items WHERE ticket_id = $1) as quantity_out,
          (SELECT COALESCE(SUM(r.quantity_returned), 0)
           FROM outsourcing_returns r
           JOIN outsourcing_ticket_items i ON r.ticket_item_id = i.id
           WHERE i.ticket_id = $1) as total_returned`,
        [ticketId]
      );
      const { quantity_out, total_returned } = checkRes.rows[0];
      let newStatus = 'PENDING';
      if (parseFloat(total_returned) >= parseFloat(quantity_out) && parseFloat(quantity_out) > 0) {
        newStatus = 'COMPLETED';
      } else if (parseFloat(total_returned) > 0) {
        newStatus = 'PARTIAL';
      }
      await client.query(
        "UPDATE outsourcing_tickets SET status = $1, updated_at = CURRENT_TIMESTAMP, modified_by = $3 WHERE id = $2",
        [newStatus, ticketId, created_by]
      );

      const ticketReturns = created.filter(r => r.ticket_id === ticketId);
      await client.query(
        `INSERT INTO audit_logs (user_id, action, entity, entity_id, after_data) VALUES ($1, 'CREATE', 'OutsourcingReturn', $2, $3)`,
        [created_by, ticketId, JSON.stringify(ticketReturns)]
      );
    }

    await client.query("COMMIT");
    res.status(201).json({ created, count: created.length, affected_tickets: affectedTicketIds.size });
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Add Return Batch Error:", error);
    res.status(400).json({ message: error.message || "Lỗi khi nhập về gộp" });
  } finally {
    client.release();
  }
};

// Xóa phiếu gia công
export const deleteTicket = async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { id } = req.params;
    const user_id = req.user.id;

    // Kiểm tra phiếu tồn tại
    const checkRes = await client.query(
      `SELECT id FROM outsourcing_tickets WHERE id = $1 AND deleted_at IS NULL`,
      [id]
    );

    if (checkRes.rowCount === 0) {
      return res.status(404).json({ message: "Không tìm thấy phiếu hoặc đã bị xoá" });
    }

    // Xóa outsourcing_returns trước (liên kết qua ticket_items)
    await client.query(
      `DELETE FROM outsourcing_returns
       WHERE ticket_item_id IN (
         SELECT id FROM outsourcing_ticket_items WHERE ticket_id = $1
       )`,
      [id]
    );

    // Xóa outsourcing_ticket_items
    await client.query(
      `DELETE FROM outsourcing_ticket_items WHERE ticket_id = $1`,
      [id]
    );

    // Soft delete phiếu chính
    await client.query(
      `UPDATE outsourcing_tickets
       SET deleted_at = CURRENT_TIMESTAMP, modified_by = $1
       WHERE id = $2`,
      [user_id, id]
    );

    await client.query(
      `INSERT INTO audit_logs (user_id, action, entity, entity_id)
       VALUES ($1, 'DELETE', 'OutsourcingTicket', $2)`,
      [user_id, id]
    );

    await client.query("COMMIT");
    res.json({ message: "Xoá phiếu gia công thành công" });
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Delete Outsourcing Ticket Error:", error);
    res.status(500).json({ message: "Lỗi khi xoá phiếu", error: error.message });
  } finally {
    client.release();
  }
};

// Cập nhật phiếu gia công
export const updateTicket = async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { id } = req.params;
    const user_id = req.user.id;
    const { supplier_id, dispatch_date, expected_return_date, items, status, type: ticketType } = req.body;

    const ticketRes = await client.query("SELECT * FROM outsourcing_tickets WHERE id = $1 AND deleted_at IS NULL", [id]);
    if (ticketRes.rowCount === 0) {
      return res.status(404).json({ message: "Không tìm thấy phiếu" });
    }

    await client.query(
      `UPDATE outsourcing_tickets
       SET supplier_id = $1, dispatch_date = $2, expected_return_date = $3, modified_by = $4,
           type = COALESCE($6, type), status = COALESCE($7, status), updated_at = CURRENT_TIMESTAMP
       WHERE id = $5`,
      [
        supplier_id || null,
        dispatch_date || null,
        expected_return_date || null,
        user_id,
        id,
        ticketType || null,
        status || null
      ]
    );

    if (Array.isArray(items) && items.length > 0) {
    // Get existing items with their returns count
    const existingItemsRes = await client.query(
      `SELECT i.id,
        (SELECT COALESCE(SUM(quantity_returned), 0) FROM outsourcing_returns r WHERE r.ticket_item_id = i.id) as returned_qty
       FROM outsourcing_ticket_items i
       WHERE i.ticket_id = $1`,
      [id]
    );
    const existingItemMap = new Map();
    existingItemsRes.rows.forEach(r => existingItemMap.set(r.id, parseFloat(r.returned_qty)));

    const newProvidedItemIds = new Set(items.map(i => i.id).filter(Boolean));

    // Delete items that are missing in the new payload, ONLY if returned_qty == 0
    for (const [existingId, returnedQty] of existingItemMap.entries()) {
      if (!newProvidedItemIds.has(existingId)) {
        if (returnedQty > 0) {
          throw new Error(`Không thể xoá dòng chi tiết (ID: ${existingId}) vì đã có ${returnedQty} hàng nhập về`);
        }
        await client.query("DELETE FROM outsourcing_ticket_items WHERE id = $1", [existingId]);
      }
    }

    // Insert or update items
    for (const item of items) {
      if (item.id && existingItemMap.has(item.id)) {
        const returnedQty = existingItemMap.get(item.id);
        const quantity_out = parseFloat(item.quantity_out || 0);
        if (quantity_out < returnedQty) {
          throw new Error(`Số lượng xuất không thể nhỏ hơn số lượng đã nhập về (${returnedQty})`);
        }

        await client.query(
          `UPDATE outsourcing_ticket_items
           SET order_id = $1, product_id = $2, order_quantity = $3, processing_type = $4, quantity_out = $5,
               accessory_quantity = $6, gross_weight = $7, pallet_weight = $8, net_weight = $9, notes = $10,
               packing_specification = $11, package_count = $12, unit_net_weight = $13
           WHERE id = $14`,
          [
            item.order_id, item.product_id, item.order_quantity || 0, item.processing_type || null, quantity_out,
            item.accessory_quantity || 0,
            item.gross_weight || null, item.pallet_weight || null, item.net_weight || null, item.notes || null,
            item.packing_specification || null, item.package_count || null, item.unit_net_weight || null,
            item.id
          ]
        );
      } else {
        await client.query(
          `INSERT INTO outsourcing_ticket_items
           (ticket_id, order_id, product_id, order_quantity, processing_type, quantity_out, accessory_quantity,
            gross_weight, pallet_weight, net_weight, notes, packing_specification, package_count, unit_net_weight)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)`,
          [
            id, item.order_id, item.product_id, item.order_quantity || 0, item.processing_type || null, item.quantity_out || 0,
            item.accessory_quantity || 0,
            item.gross_weight || null, item.pallet_weight || null, item.net_weight || null, item.notes || null,
            item.packing_specification || null, item.package_count || null, item.unit_net_weight || null
          ]
        );
      }
    }
    }

    // Re-evaluate total status when not manually set
    if (!status) {
      const checkStatusRes = await client.query(
        `SELECT
          (SELECT COALESCE(SUM(quantity_out), 0) FROM outsourcing_ticket_items WHERE ticket_id = $1) as total_out,
          (SELECT COALESCE(SUM(r.quantity_returned), 0)
           FROM outsourcing_returns r
           JOIN outsourcing_ticket_items i ON r.ticket_item_id = i.id
           WHERE i.ticket_id = $1) as total_returned`,
        [id]
      );

      if (checkStatusRes.rowCount > 0) {
        const { total_out, total_returned } = checkStatusRes.rows[0];
        let newStatus = 'PENDING';
        if (parseFloat(total_returned) >= parseFloat(total_out) && parseFloat(total_out) > 0) {
          newStatus = 'COMPLETED';
        } else if (parseFloat(total_returned) > 0) {
          newStatus = 'PARTIAL';
        }

        await client.query("UPDATE outsourcing_tickets SET status = $1 WHERE id = $2", [newStatus, id]);
      }
    }

    await client.query(
      `INSERT INTO audit_logs (user_id, action, entity, entity_id) VALUES ($1, 'UPDATE', 'OutsourcingTicket', $2)`,
      [user_id, id]
    );

    await client.query("COMMIT");
    res.json({ message: "Cập nhật phiếu thành công" });
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Update Outsourcing Ticket Error:", error);
    res.status(400).json({ message: error.message || "Lỗi khi cập nhật phiếu" });
  } finally {
    client.release();
  }
};
