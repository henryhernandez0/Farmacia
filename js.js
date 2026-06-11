const KEYS = {
  users: "farmacia_users_v4",
  session: "farmacia_session_v4",
  prefix: "farmacia_app_v4"
};

const state = {
  users: [],
  currentUser: null,
  inventory: [],
  sales: [],
  clients: [],
  cart: [],
  editingMedicineId: null,
  selectedClientId: null
};

const $ = (id) => document.getElementById(id);

let toastTimer = null;

function parseJSON(value, fallback) {
  try {
    const parsed = JSON.parse(value);
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

function clean(text) {
  return String(text ?? "").trim();
}

function uid() {
  return `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
}

function money(value) {
  const n = Number(value || 0);
  return new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "COP",
    maximumFractionDigits: 0
  }).format(n);
}

function escapeHtml(text) {
  return String(text ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function storageKey(type, user = state.currentUser) {
  return `${KEYS.prefix}_${type}_${encodeURIComponent(String(user || "").trim().toLowerCase())}`;
}

function generateInvoiceNumber() {
  const now = new Date();
  const datePart = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}`;
  const tail = String(now.getTime()).slice(-6);
  return `FAC-${datePart}-${tail}`;
}

function normalizeMedicine(med) {
  return {
    id: med.id || uid(),
    nombre: clean(med.nombre),
    precio: Number(med.precio) || 0,
    stock: Number(med.stock) || 0,
    createdAt: med.createdAt || new Date().toISOString()
  };
}

function normalizeSale(sale) {
  return {
    id: sale.id || uid(),
    invoiceNumber: sale.invoiceNumber || generateInvoiceNumber(),
    medicineId: sale.medicineId || "",
    clientName: clean(sale.clientName),
    clientId: clean(sale.clientId),
    items: Array.isArray(sale.items)
      ? sale.items.map((item) => ({
          medicineId: item.medicineId || "",
          nombre: clean(item.nombre),
          cantidad: Number(item.cantidad) || 0,
          unitPrice: Number(item.unitPrice) || 0,
          subtotal: Number(item.subtotal) || 0
        }))
      : [],
    total: Number(sale.total) || 0,
    date: sale.date || new Date().toISOString(),
    user: sale.user || state.currentUser || ""
  };
}

function normalizeClient(client) {
  return {
    idNumber: clean(client.idNumber),
    name: clean(client.name),
    purchasesCount: Number(client.purchasesCount) || 0,
    totalSpent: Number(client.totalSpent) || 0,
    purchases: Array.isArray(client.purchases)
      ? client.purchases.map((purchase) => ({
          invoiceNumber: purchase.invoiceNumber || generateInvoiceNumber(),
          date: purchase.date || new Date().toISOString(),
          total: Number(purchase.total) || 0,
          items: Array.isArray(purchase.items)
            ? purchase.items.map((item) => ({
                medicineId: item.medicineId || "",
                nombre: clean(item.nombre),
                cantidad: Number(item.cantidad) || 0,
                unitPrice: Number(item.unitPrice) || 0,
                subtotal: Number(item.subtotal) || 0
              }))
            : []
        }))
      : [],
    createdAt: client.createdAt || new Date().toISOString(),
    updatedAt: client.updatedAt || new Date().toISOString()
  };
}

function showToast(message, type = "info") {
  const toast = $("toast");
  if (!toast) return;

  clearTimeout(toastTimer);
  toast.className = `toast show ${type}`;
  toast.textContent = message;

  toastTimer = setTimeout(() => {
    toast.classList.remove("show");
  }, 2600);
}

function persist() {
  localStorage.setItem(KEYS.users, JSON.stringify(state.users));

  if (state.currentUser) {
    localStorage.setItem(KEYS.session, state.currentUser);
    localStorage.setItem(storageKey("inventory"), JSON.stringify(state.inventory));
    localStorage.setItem(storageKey("sales"), JSON.stringify(state.sales));
    localStorage.setItem(storageKey("clients"), JSON.stringify(state.clients));
  } else {
    localStorage.removeItem(KEYS.session);
  }
}

function loadUserData() {
  state.inventory = parseJSON(localStorage.getItem(storageKey("inventory")), []).map(normalizeMedicine);
  state.sales = parseJSON(localStorage.getItem(storageKey("sales")), []).map(normalizeSale);
  state.clients = parseJSON(localStorage.getItem(storageKey("clients")), []).map(normalizeClient);

  if (state.clients.length === 0 && state.sales.length > 0) {
    rebuildClientsFromSales();
  }
}

function rebuildClientsFromSales() {
  const rebuilt = [];

  state.sales.forEach((sale) => {
    const clientId = clean(sale.clientId);
    const clientName = clean(sale.clientName);

    if (!clientId) return;

    let client = rebuilt.find((item) => item.idNumber === clientId);

    if (!client) {
      client = {
        idNumber: clientId,
        name: clientName || "Sin nombre",
        purchasesCount: 0,
        totalSpent: 0,
        purchases: [],
        createdAt: sale.date,
        updatedAt: sale.date
      };
      rebuilt.push(client);
    }

    client.name = clientName || client.name;
    client.purchasesCount += 1;
    client.totalSpent += Number(sale.total || 0);
    client.updatedAt = sale.date;
    client.purchases.unshift({
      invoiceNumber: sale.invoiceNumber,
      date: sale.date,
      total: Number(sale.total || 0),
      items: sale.items || []
    });
  });

  state.clients = rebuilt.map(normalizeClient);
  persist();
}

function loadState() {
  state.users = parseJSON(localStorage.getItem(KEYS.users), []).map((u) => ({
    user: clean(u.user),
    pass: clean(u.pass)
  }));

  state.currentUser = localStorage.getItem(KEYS.session) || null;

  if (state.currentUser) {
    loadUserData();
  } else {
    state.inventory = [];
    state.sales = [];
    state.clients = [];
    state.cart = [];
  }
}

function showView(viewId) {
  ["loginView", "registerView", "appView"].forEach((id) => {
    $(id).classList.add("hidden");
  });
  $(viewId).classList.remove("hidden");
}

function showPanel(panelId) {
  document.querySelectorAll(".panel").forEach((panel) => {
    panel.classList.add("hidden");
  });

  $(panelId).classList.remove("hidden");

  document.querySelectorAll(".tab").forEach((tab) => {
    tab.classList.toggle("active", tab.dataset.section === panelId);
  });
}

function getReservedQty(medicineId) {
  return state.cart
    .filter((item) => item.medicineId === medicineId)
    .reduce((sum, item) => sum + item.quantity, 0);
}

function getAvailableStock(medicine) {
  return Number(medicine.stock || 0) - getReservedQty(medicine.id);
}

function renderSelect() {
  const select = $("ventaMedicamento");
  const available = state.inventory
    .map((med) => ({
      ...med,
      availableStock: getAvailableStock(med)
    }))
    .filter((med) => med.availableStock > 0)
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));

  select.innerHTML = "";

  if (available.length === 0) {
    const option = document.createElement("option");
    option.value = "";
    option.textContent = "No hay medicamentos disponibles";
    select.appendChild(option);
    select.disabled = true;
    return;
  }

  select.disabled = false;

  available.forEach((med, index) => {
    const option = document.createElement("option");
    option.value = med.id;
    option.textContent = `${med.nombre} - ${money(med.precio)} (${med.availableStock} disponibles)`;
    if (index === 0) option.selected = true;
    select.appendChild(option);
  });
}

function renderInventory() {
  const tbody = $("tablaInventario");
  const search = clean($("searchMedicine").value).toLowerCase();

  const filtered = state.inventory
    .filter((med) => med.nombre.toLowerCase().includes(search))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));

  tbody.innerHTML = "";

  if (filtered.length === 0) {
    tbody.innerHTML = `
      <tr class="empty-row">
        <td colspan="5">No hay medicamentos registrados.</td>
      </tr>
    `;
    renderSelect();
    return;
  }

  filtered.forEach((med) => {
    const status =
      med.stock === 0
        ? `<span class="badge low">Agotado</span>`
        : med.stock < 5
        ? `<span class="badge low">Stock bajo</span>`
        : `<span class="badge ok">Disponible</span>`;

    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${escapeHtml(med.nombre)}</td>
      <td>${money(med.precio)}</td>
      <td>${med.stock}</td>
      <td>${status}</td>
      <td>
        <div class="actions">
          <button class="btn secondary small" type="button" data-action="edit-medicine" data-id="${med.id}">
            Editar
          </button>
          <button class="btn danger small" type="button" data-action="delete-medicine" data-id="${med.id}">
            Eliminar
          </button>
        </div>
      </td>
    `;
    tbody.appendChild(tr);
  });

  renderSelect();
}

function renderCart() {
  const tbody = $("tablaCarrito");
  tbody.innerHTML = "";

  if (state.cart.length === 0) {
    tbody.innerHTML = `
      <tr class="empty-row">
        <td colspan="5">El carrito está vacío.</td>
      </tr>
    `;
    $("cartTotal").textContent = money(0);
    return;
  }

  let total = 0;

  state.cart.forEach((item) => {
    total += item.subtotal;

    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${escapeHtml(item.nombre)}</td>
      <td>${item.quantity}</td>
      <td>${money(item.unitPrice)}</td>
      <td>${money(item.subtotal)}</td>
      <td>
        <div class="actions">
          <button class="btn primary small" type="button" data-action="cart-plus" data-id="${item.medicineId}">
            +
          </button>
          <button class="btn secondary small" type="button" data-action="cart-minus" data-id="${item.medicineId}">
            -
          </button>
          <button class="btn danger small" type="button" data-action="cart-remove" data-id="${item.medicineId}">
            Quitar
          </button>
        </div>
      </td>
    `;
    tbody.appendChild(tr);
  });

  $("cartTotal").textContent = money(total);
}

function renderSales() {
  const tbody = $("tablaVentas");
  tbody.innerHTML = "";

  if (state.sales.length === 0) {
    tbody.innerHTML = `
      <tr class="empty-row">
        <td colspan="6">Todavía no hay ventas registradas.</td>
      </tr>
    `;
    return;
  }

  state.sales
    .slice()
    .reverse()
    .forEach((sale) => {
      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td>${escapeHtml(sale.invoiceNumber)}</td>
        <td>${escapeHtml(sale.clientName)}<br><span class="mini-note">${escapeHtml(sale.clientId)}</span></td>
        <td>${sale.items.length} producto(s)</td>
        <td>${money(sale.total)}</td>
        <td>${new Date(sale.date).toLocaleString("es-CO")}</td>
        <td>
          <div class="actions">
            <button class="btn primary small" type="button" data-action="invoice" data-id="${sale.id}">
              Factura
            </button>
          </div>
        </td>
      `;
      tbody.appendChild(tr);
    });
}

function renderIncome() {
  const tbody = $("tablaIngresos");
  tbody.innerHTML = "";

  if (state.sales.length === 0) {
    tbody.innerHTML = `
      <tr class="empty-row">
        <td colspan="2">Sin movimientos de ingresos.</td>
      </tr>
    `;
    return;
  }

  state.sales
    .slice(-10)
    .reverse()
    .forEach((sale) => {
      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td>${escapeHtml(sale.invoiceNumber)}</td>
        <td>${money(sale.total)}</td>
      `;
      tbody.appendChild(tr);
    });
}

function renderDashboard() {
  $("totalMedicamentos").textContent = state.inventory.length;
  $("totalVentas").textContent = state.sales.length;
  $("totalClientes").textContent = state.clients.length;

  const totalIncome = state.sales.reduce((acc, sale) => acc + Number(sale.total || 0), 0);
  $("dineroTotal").textContent = money(totalIncome);

  const tbody = $("ultimasVentas");
  tbody.innerHTML = "";

  if (state.sales.length === 0) {
    tbody.innerHTML = `
      <tr class="empty-row">
        <td colspan="4">Sin ventas recientes.</td>
      </tr>
    `;
    return;
  }

  state.sales
    .slice(-5)
    .reverse()
    .forEach((sale) => {
      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td>${escapeHtml(sale.invoiceNumber)}</td>
        <td>${escapeHtml(sale.clientName)}</td>
        <td>${money(sale.total)}</td>
        <td>${new Date(sale.date).toLocaleString("es-CO")}</td>
      `;
      tbody.appendChild(tr);
    });
}

function renderClients() {
  const tbody = $("tablaClientes");
  const search = clean($("searchClient").value).toLowerCase();

  const filtered = state.clients
    .filter((client) => {
      const name = client.name.toLowerCase();
      const id = client.idNumber.toLowerCase();
      return name.includes(search) || id.includes(search);
    })
    .sort((a, b) => (b.updatedAt || "").localeCompare(a.updatedAt || ""));

  tbody.innerHTML = "";

  if (filtered.length === 0) {
    tbody.innerHTML = `
      <tr class="empty-row">
        <td colspan="5">No hay clientes para mostrar.</td>
      </tr>
    `;
    renderClientDetail();
    return;
  }

  filtered.forEach((client) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${escapeHtml(client.name)}</td>
      <td>${escapeHtml(client.idNumber)}</td>
      <td>${client.purchasesCount}</td>
      <td>${money(client.totalSpent)}</td>
      <td>
        <div class="actions">
          <button class="btn primary small" type="button" data-action="view-client" data-id="${escapeHtml(client.idNumber)}">
            Ver compras
          </button>
        </div>
      </td>
    `;
    tbody.appendChild(tr);
  });

  if (!state.selectedClientId && filtered.length > 0) {
    state.selectedClientId = filtered[0].idNumber;
  }

  renderClientDetail();
}

function renderClientDetail() {
  const container = $("clientDetail");
  const client = state.clients.find((item) => item.idNumber === state.selectedClientId);

  if (!client) {
    container.innerHTML = `<p class="empty-helper">Selecciona un cliente para ver sus compras.</p>`;
    return;
  }

  const lastPurchase = client.purchases[0] || null;

  container.innerHTML = `
    <div class="client-summary">
      <div class="summary-box">
        <span>Cliente</span>
        <strong>${escapeHtml(client.name)}</strong>
      </div>
      <div class="summary-box">
        <span>Identificación</span>
        <strong>${escapeHtml(client.idNumber)}</strong>
      </div>
      <div class="summary-box">
        <span>Compras</span>
        <strong>${client.purchasesCount}</strong>
      </div>
      <div class="summary-box">
        <span>Total gastado</span>
        <strong>${money(client.totalSpent)}</strong>
      </div>
    </div>

    <div class="purchase-list">
      ${
        lastPurchase
          ? client.purchases
              .map((purchase) => {
                const itemList = purchase.items
                  .map((item) => `<li>${escapeHtml(item.nombre)} x ${item.cantidad} — ${money(item.subtotal)}</li>`)
                  .join("");

                return `
                  <div class="purchase-card">
                    <div class="purchase-meta">
                      <div>
                        <strong>${escapeHtml(purchase.invoiceNumber)}</strong>
                        <span>${new Date(purchase.date).toLocaleString("es-CO")}</span>
                      </div>
                      <strong>${money(purchase.total)}</strong>
                    </div>
                    <ul class="purchase-items">
                      ${itemList}
                    </ul>
                  </div>
                `;
              })
              .join("")
          : `<p class="empty-helper">Este cliente aún no tiene compras registradas.</p>`
      }
    </div>
  `;
}

function renderAll() {
  renderInventory();
  renderCart();
  renderSales();
  renderIncome();
  renderDashboard();
  renderClients();
}

function resetMedicineForm() {
  state.editingMedicineId = null;
  $("medicineForm").reset();
  $("btnAddMedicine").textContent = "Agregar medicamento";
  $("btnCancelEdit").classList.add("hidden");
}

function enterEditMode(medicine) {
  state.editingMedicineId = medicine.id;
  $("medNombre").value = medicine.nombre;
  $("medPrecio").value = medicine.precio;
  $("medStock").value = medicine.stock;
  $("btnAddMedicine").textContent = "Guardar cambios";
  $("btnCancelEdit").classList.remove("hidden");
  $("medNombre").focus();
  $("medicineForm").scrollIntoView({ behavior: "smooth", block: "start" });
}

function saveMedicine() {
  const nombre = clean($("medNombre").value);
  const precio = Number($("medPrecio").value);
  const stock = Number($("medStock").value);

  if (!nombre || Number.isNaN(precio) || Number.isNaN(stock)) {
    showToast("Completa todos los campos del medicamento.", "error");
    return;
  }

  if (precio <= 0 || stock < 0) {
    showToast("El precio debe ser mayor que 0 y el stock no puede ser negativo.", "error");
    return;
  }

  if (state.editingMedicineId) {
    const current = state.inventory.find((item) => item.id === state.editingMedicineId);
    if (!current) {
      showToast("No fue posible editar el medicamento.", "error");
      return;
    }

    const duplicate = state.inventory.find(
      (item) =>
        item.id !== current.id &&
        item.nombre.toLowerCase() === nombre.toLowerCase()
    );

    if (duplicate) {
      showToast("Ya existe otro medicamento con ese nombre.", "error");
      return;
    }

    current.nombre = nombre;
    current.precio = precio;
    current.stock = stock;

    persist();
    renderAll();
    resetMedicineForm();
    showToast("Medicamento actualizado correctamente.", "success");
    return;
  }

  const existing = state.inventory.find(
    (item) => item.nombre.toLowerCase() === nombre.toLowerCase()
  );

  if (existing) {
    existing.precio = precio;
    existing.stock += stock;
    persist();
    renderAll();
    $("medicineForm").reset();
    showToast("El medicamento ya existía y se actualizó su stock/precio.", "success");
    return;
  }

  state.inventory.push({
    id: uid(),
    nombre,
    precio,
    stock,
    createdAt: new Date().toISOString()
  });

  persist();
  renderAll();
  $("medicineForm").reset();
  $("medNombre").focus();
  showToast("Medicamento agregado correctamente.", "success");
}

function deleteMedicine(id) {
  const med = state.inventory.find((item) => item.id === id);
  if (!med) return;

  const ok = confirm(`¿Seguro que deseas eliminar "${med.nombre}"?`);
  if (!ok) return;

  state.inventory = state.inventory.filter((item) => item.id !== id);

  state.cart = state.cart.filter((item) => item.medicineId !== id);

  persist();
  renderAll();

  if (state.editingMedicineId === id) {
    resetMedicineForm();
  }

  showToast("Medicamento eliminado.", "info");
}

function addToCart() {
  if (state.inventory.length === 0) {
    showToast("Primero debes agregar medicamentos al inventario.", "error");
    return;
  }

  const medicine = state.inventory.find((item) => item.id === $("ventaMedicamento").value);
  const quantity = Number($("ventaCantidad").value);

  if (!medicine) {
    showToast("Selecciona un medicamento válido.", "error");
    return;
  }

  if (!Number.isInteger(quantity) || quantity <= 0) {
    showToast("Ingresa una cantidad válida.", "error");
    return;
  }

  const available = getAvailableStock(medicine);
  if (quantity > available) {
    showToast(`Solo hay ${available} unidad(es) disponibles de ${medicine.nombre}.`, "error");
    return;
  }

  const existing = state.cart.find((item) => item.medicineId === medicine.id);

  if (existing) {
    const totalQty = existing.quantity + quantity;
    if (totalQty > medicine.stock) {
      showToast(`No puedes superar el stock disponible de ${medicine.nombre}.`, "error");
      return;
    }
    existing.quantity = totalQty;
    existing.subtotal = existing.quantity * existing.unitPrice;
  } else {
    state.cart.push({
      medicineId: medicine.id,
      nombre: medicine.nombre,
      quantity,
      unitPrice: medicine.precio,
      subtotal: quantity * medicine.precio
    });
  }

  $("ventaCantidad").value = "";
  persist();
  renderAll();
  showToast("Producto agregado al carrito.", "success");
}

function changeCartQty(medicineId, delta) {
  const item = state.cart.find((x) => x.medicineId === medicineId);
  const medicine = state.inventory.find((x) => x.id === medicineId);

  if (!item || !medicine) return;

  const nextQty = item.quantity + delta;
  if (nextQty <= 0) {
    state.cart = state.cart.filter((x) => x.medicineId !== medicineId);
  } else if (nextQty > medicine.stock) {
    showToast(`No puedes superar el stock disponible de ${medicine.nombre}.`, "error");
    return;
  } else {
    item.quantity = nextQty;
    item.subtotal = nextQty * item.unitPrice;
  }

  persist();
  renderAll();
}

function removeFromCart(medicineId) {
  state.cart = state.cart.filter((item) => item.medicineId !== medicineId);
  persist();
  renderAll();
  showToast("Producto quitado del carrito.", "info");
}

function clearCart() {
  if (state.cart.length === 0) return;
  state.cart = [];
  persist();
  renderAll();
  showToast("Carrito vaciado.", "info");
}

function updateClientFromSale(sale) {
  const clientId = clean(sale.clientId);
  const clientName = clean(sale.clientName);

  let client = state.clients.find((item) => item.idNumber === clientId);

  if (!client) {
    client = {
      idNumber: clientId,
      name: clientName || "Sin nombre",
      purchasesCount: 0,
      totalSpent: 0,
      purchases: [],
      createdAt: sale.date,
      updatedAt: sale.date
    };
    state.clients.push(client);
  }

  client.name = clientName || client.name;
  client.purchasesCount += 1;
  client.totalSpent += Number(sale.total || 0);
  client.updatedAt = sale.date;
  client.purchases.unshift({
    invoiceNumber: sale.invoiceNumber,
    date: sale.date,
    total: Number(sale.total || 0),
    items: sale.items || []
  });
}

function finalizeSale() {
  const clientName = clean($("clientName").value);
  const clientId = clean($("clientId").value);

  if (!clientName || !clientId) {
    showToast("Debes ingresar el nombre y la identificación del cliente.", "error");
    return;
  }

  if (state.cart.length === 0) {
    showToast("Agrega al menos un producto al carrito.", "error");
    return;
  }

  for (const item of state.cart) {
    const med = state.inventory.find((x) => x.id === item.medicineId);
    if (!med || med.stock < item.quantity) {
      showToast(`Stock insuficiente para ${item.nombre}.`, "error");
      return;
    }
  }

  const confirmSale = confirm(
    `Vas a registrar una venta para ${clientName} (${clientId}) con ${state.cart.length} producto(s).\n\n¿Deseas continuar?`
  );

  if (!confirmSale) return;

  const saleItems = state.cart.map((item) => ({
    medicineId: item.medicineId,
    nombre: item.nombre,
    cantidad: item.quantity,
    unitPrice: item.unitPrice,
    subtotal: item.subtotal
  }));

  const total = saleItems.reduce((sum, item) => sum + item.subtotal, 0);

  saleItems.forEach((item) => {
    const med = state.inventory.find((x) => x.id === item.medicineId);
    if (med) {
      med.stock -= item.cantidad;
    }
  });

  const sale = {
    id: uid(),
    invoiceNumber: generateInvoiceNumber(),
    clientName,
    clientId,
    items: saleItems,
    total,
    date: new Date().toISOString(),
    user: state.currentUser
  };

  state.sales.push(sale);
  updateClientFromSale(sale);

  state.cart = [];
  $("saleForm")?.reset?.();
  $("clientName").value = "";
  $("clientId").value = "";

  persist();
  renderAll();

  showToast(`Venta registrada. Factura ${sale.invoiceNumber}.`, "success");

  const printNow = confirm("La venta se registró correctamente.\n\n¿Deseas imprimir la factura ahora?");
  if (printNow) {
    printInvoice(sale.id);
  }
}

function printInvoice(saleId) {
  const sale = state.sales.find((item) => item.id === saleId);
  if (!sale) {
    showToast("No se encontró la factura.", "error");
    return;
  }

  const printWindow = window.open("", "_blank", "width=920,height=720");
  if (!printWindow) {
    showToast("Activa las ventanas emergentes para imprimir la factura.", "error");
    return;
  }

  const rows = sale.items
    .map(
      (item) => `
        <tr>
          <td>${escapeHtml(item.nombre)}</td>
          <td>${item.cantidad}</td>
          <td>${money(item.unitPrice)}</td>
          <td>${money(item.subtotal)}</td>
        </tr>
      `
    )
    .join("");

  const html = `
    <!DOCTYPE html>
    <html lang="es">
    <head>
      <meta charset="UTF-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1.0" />
      <title>Factura ${escapeHtml(sale.invoiceNumber)}</title>
      <style>
        *{box-sizing:border-box}
        body{
          margin:0;
          font-family:Segoe UI, Arial, sans-serif;
          background:#f8fafc;
          color:#0f172a;
        }
        .sheet{
          max-width:860px;
          margin:24px auto;
          background:#fff;
          border:1px solid #e5e7eb;
          border-radius:20px;
          box-shadow:0 20px 50px rgba(15,23,42,.10);
          padding:28px;
        }
        .head{
          display:flex;
          justify-content:space-between;
          gap:20px;
          align-items:flex-start;
          border-bottom:2px solid #eff6ff;
          padding-bottom:16px;
          margin-bottom:18px;
        }
        .brand{
          display:flex;
          align-items:center;
          gap:12px;
        }
        .brand-mark{
          width:54px;
          height:54px;
          border-radius:16px;
          display:grid;
          place-items:center;
          background:#eff6ff;
          font-size:1.6rem;
        }
        .brand h1{
          margin:0;
          font-size:1.45rem;
        }
        .brand p, .meta p{
          margin:4px 0 0;
          color:#64748b;
          font-size:.95rem;
        }
        .pill{
          display:inline-flex;
          padding:8px 12px;
          border-radius:999px;
          background:#eff6ff;
          color:#1e3a8a;
          font-weight:700;
          font-size:.9rem;
        }
        .meta{
          text-align:right;
        }
        .info-grid{
          display:grid;
          grid-template-columns:repeat(2, minmax(0,1fr));
          gap:14px;
          margin:18px 0;
        }
        .box{
          border:1px solid #e5e7eb;
          border-radius:16px;
          padding:14px 16px;
          background:#fafafa;
        }
        .box strong{
          display:block;
          margin-bottom:6px;
          font-size:.92rem;
        }
        table{
          width:100%;
          border-collapse:collapse;
          margin-top:8px;
        }
        th, td{
          text-align:left;
          padding:12px 10px;
          border-bottom:1px solid #e5e7eb;
        }
        th{
          background:#eff6ff;
          color:#1e3a8a;
        }
        .totals{
          margin-top:18px;
          display:flex;
          justify-content:flex-end;
        }
        .totals .total-box{
          min-width:280px;
          border:1px solid #e5e7eb;
          border-radius:16px;
          padding:16px;
          background:#fafafa;
        }
        .totals .row{
          display:flex;
          justify-content:space-between;
          gap:20px;
          margin-bottom:8px;
        }
        .totals .row strong{
          font-size:1.35rem;
          color:#4f7cff;
        }
        .footer{
          margin-top:24px;
          color:#64748b;
          text-align:center;
          font-size:.92rem;
          line-height:1.6;
        }
        .actions{
          margin-top:18px;
          display:flex;
          gap:10px;
          justify-content:flex-end;
          flex-wrap:wrap;
        }
        button{
          border:none;
          border-radius:12px;
          padding:12px 16px;
          font-weight:700;
          cursor:pointer;
          color:#fff;
          background:#4f7cff;
        }
        button.secondary{
          background:#64748b;
        }
        @media print{
          body{background:#fff}
          .sheet{box-shadow:none; margin:0; border:none; border-radius:0}
          .actions{display:none !important}
        }
        @media (max-width:720px){
          .head{flex-direction:column}
          .meta{text-align:left}
          .info-grid{grid-template-columns:1fr}
          .totals{justify-content:stretch}
          .totals .total-box{width:100%}
        }
      </style>
    </head>
    <body>
      <div class="sheet">
        <div class="head">
          <div class="brand">
            <div class="brand-mark">💊</div>
            <div>
              <h1>Sistema de Farmacia</h1>
              <p>Factura de venta</p>
            </div>
          </div>

          <div class="meta">
            <span class="pill">${escapeHtml(sale.invoiceNumber)}</span>
            <p>${new Date(sale.date).toLocaleString("es-CO")}</p>
          </div>
        </div>

        <div class="info-grid">
          <div class="box">
            <strong>Cliente</strong>
            <span>${escapeHtml(sale.clientName)}</span>
          </div>
          <div class="box">
            <strong>Identificación</strong>
            <span>${escapeHtml(sale.clientId)}</span>
          </div>
        </div>

        <table>
          <thead>
            <tr>
              <th>Medicamento</th>
              <th>Cantidad</th>
              <th>Precio unitario</th>
              <th>Subtotal</th>
            </tr>
          </thead>
          <tbody>
            ${rows}
          </tbody>
        </table>

        <div class="totals">
          <div class="total-box">
            <div class="row">
              <span>Total factura</span>
              <strong>${money(sale.total)}</strong>
            </div>
            <div class="row">
              <span>Factura</span>
              <span>${escapeHtml(sale.invoiceNumber)}</span>
            </div>
          </div>
        </div>

        <div class="footer">
          Gracias por su compra.<br />
          Sistema de Farmacia · Facturación automática e historial de clientes.
        </div>

        <div class="actions">
          <button onclick="window.print()">Imprimir</button>
          <button class="secondary" onclick="window.close()">Cerrar</button>
        </div>
      </div>

      <script>
        window.addEventListener('load', () => {
          setTimeout(() => window.print(), 300);
        });
        window.addEventListener('afterprint', () => {
          setTimeout(() => window.close(), 300);
        });
      </script>
    </body>
    </html>
  `;

  printWindow.document.open();
  printWindow.document.write(html);
  printWindow.document.close();
  printWindow.focus();
}

function login() {
  const user = clean($("loginUser").value);
  const pass = clean($("loginPass").value);

  if (!user || !pass) {
    showToast("Completa usuario y contraseña.", "error");
    return;
  }

  const match = state.users.find(
    (u) => u.user.toLowerCase() === user.toLowerCase() && u.pass === pass
  );

  if (!match) {
    showToast("Usuario o contraseña incorrectos.", "error");
    return;
  }

  state.currentUser = match.user;
  loadUserData();
  persist();

  $("welcomeText").textContent = `Sesión iniciada como ${state.currentUser}`;
  showView("appView");
  showPanel("dashboard");
  renderAll();
  showToast(`Bienvenido, ${state.currentUser}.`, "success");
}

function register() {
  const user = clean($("regUser").value);
  const pass = clean($("regPass").value);

  if (!user || !pass) {
    showToast("Completa usuario y contraseña.", "error");
    return;
  }

  if (user.length < 3 || pass.length < 4) {
    showToast("El usuario debe tener al menos 3 caracteres y la contraseña 4.", "error");
    return;
  }

  const exists = state.users.some((u) => u.user.toLowerCase() === user.toLowerCase());
  if (exists) {
    showToast("Ese usuario ya existe.", "error");
    return;
  }

  state.users.push({ user, pass });
  persist();

  $("registerForm").reset();
  showView("loginView");
  showToast("Cuenta creada correctamente. Ya puedes iniciar sesión.", "success");
}

function logout() {
  state.currentUser = null;
  state.inventory = [];
  state.sales = [];
  state.clients = [];
  state.cart = [];
  state.selectedClientId = null;
  state.editingMedicineId = null;

  persist();

  $("loginForm").reset();
  $("medicineForm").reset();
  $("clientName").value = "";
  $("clientId").value = "";
  $("ventaCantidad").value = "";
  resetMedicineForm();

  showView("loginView");
  showToast("Sesión cerrada.", "info");
}

function wireEvents() {
  $("btnGoRegister").addEventListener("click", () => showView("registerView"));
  $("btnGoLogin").addEventListener("click", () => showView("loginView"));
  $("btnLogout").addEventListener("click", logout);

  $("loginForm").addEventListener("submit", (e) => {
    e.preventDefault();
    login();
  });

  $("registerForm").addEventListener("submit", (e) => {
    e.preventDefault();
    register();
  });

  $("medicineForm").addEventListener("submit", (e) => {
    e.preventDefault();
    saveMedicine();
  });

  $("btnCancelEdit").addEventListener("click", () => {
    resetMedicineForm();
    showToast("Edición cancelada.", "info");
  });

  $("btnAddToCart").addEventListener("click", addToCart);
  $("btnClearCart").addEventListener("click", clearCart);
  $("btnFinalizeSale").addEventListener("click", finalizeSale);

  $("searchMedicine").addEventListener("input", renderInventory);
  $("searchClient").addEventListener("input", renderClients);

  document.querySelectorAll(".tab").forEach((tab) => {
    tab.addEventListener("click", () => showPanel(tab.dataset.section));
  });

  $("tablaInventario").addEventListener("click", (e) => {
    const editBtn = e.target.closest("[data-action='edit-medicine']");
    const deleteBtn = e.target.closest("[data-action='delete-medicine']");

    if (editBtn) {
      const med = state.inventory.find((item) => item.id === editBtn.dataset.id);
      if (med) enterEditMode(med);
    }

    if (deleteBtn) {
      deleteMedicine(deleteBtn.dataset.id);
    }
  });

  $("tablaCarrito").addEventListener("click", (e) => {
    const plusBtn = e.target.closest("[data-action='cart-plus']");
    const minusBtn = e.target.closest("[data-action='cart-minus']");
    const removeBtn = e.target.closest("[data-action='cart-remove']");

    if (plusBtn) changeCartQty(plusBtn.dataset.id, 1);
    if (minusBtn) changeCartQty(minusBtn.dataset.id, -1);
    if (removeBtn) removeFromCart(removeBtn.dataset.id);
  });

  $("tablaVentas").addEventListener("click", (e) => {
    const invoiceBtn = e.target.closest("[data-action='invoice']");
    if (invoiceBtn) {
      printInvoice(invoiceBtn.dataset.id);
    }
  });

  $("tablaClientes").addEventListener("click", (e) => {
    const viewBtn = e.target.closest("[data-action='view-client']");
    if (viewBtn) {
      state.selectedClientId = viewBtn.dataset.id;
      renderClientDetail();
      showToast("Cliente seleccionado.", "info");
    }
  });
}

document.addEventListener("DOMContentLoaded", () => {
  loadState();
  wireEvents();

  if (state.currentUser) {
    $("welcomeText").textContent = `Sesión iniciada como ${state.currentUser}`;
    showView("appView");
    showPanel("dashboard");
  } else {
    showView("loginView");
  }

  renderAll();
  resetMedicineForm();
});
