export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000/api';
export const API_V1_BASE_URL = import.meta.env.VITE_API_BASE_URL
  ? `${import.meta.env.VITE_API_BASE_URL}/v1`
  : 'http://127.0.0.1:8000/api/v1';

class ApiService {
  async login(email, password) {
    const response = await fetch(`${API_BASE_URL}/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
      body: JSON.stringify({ email, password }),
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.message || 'Login failed');
    }

    return response.json();
  }

  // Regular user registration removed - only shop owner registration is public
  async register(owner_name, shop_name, email, password) {
    return this.shopOwnerRegister(owner_name, shop_name, email, password);
  }

  async shopOwnerRegister(owner_name, shop_name, email, password) {
    const response = await fetch(`${API_BASE_URL}/shop-owner/register`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
      body: JSON.stringify({ owner_name, shop_name, email, password }),
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.message || 'Registration failed');
    }

    return response.json();
  }

  // shopOwnerLogin removed — /shop-owner/login no longer exists.
  // login() now handles every role; the backend returns `role` in
  // the response so the frontend doesn't need a separate endpoint.

  async logout(token) {
    const response = await fetch(`${API_V1_BASE_URL}/logout`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.message || 'Logout failed');
    }

    return response.json();
  }

  getUser(token) {
    return this.#authedRequest(token, '/user');
  }

  getDashboard(token, params = {}) {
    const qs = new URLSearchParams(params).toString();
    return this.#authedRequest(token, `/dashboard${qs ? `?${qs}` : ''}`);
  }

  // ---- Attendance (staff self-service) ----
  getMyAttendance(token) {
    return this.#authedRequest(token, '/attendance/me');
  }
  getAttendanceHistory(token, params = {}) {
    const qs = new URLSearchParams(params).toString();
    return this.#authedRequest(token, `/attendance/me/history${qs ? `?${qs}` : ''}`);
  }
  validateAttendanceQr(token, qrToken) {
    return this.#authedRequest(token, '/attendance/qr/validate', { method: 'POST', body: { token: qrToken } });
  }
  recordAttendance(token, payload) {
    return this.#authedRequest(token, '/attendance/qr/record', { method: 'POST', body: payload });
  }
  getAttendanceQrSettings(token) {
    return this.#authedRequest(token, '/attendance/qr/settings');
  }
  getAttendanceQrBranches(token) {
    return this.#authedRequest(token, '/attendance/qr/branches');
  }
  updateAttendanceQrSettings(token, settings) {
    return this.#authedRequest(token, '/attendance/qr/settings', { method: 'PUT', body: settings });
  }
  getAttendanceQrDisplay(token, branchId) {
    return this.#authedRequest(token, `/attendance/qr/branches/${branchId}/display`);
  }
  revokeAttendanceQr(token, branchId) {
    return this.#authedRequest(token, `/attendance/qr/branches/${branchId}/revoke`, { method: 'POST' });
  }
  getAttendanceDashboard(token, params = {}) {
    const clean = Object.fromEntries(Object.entries(params).filter(([, value]) => value !== '' && value != null));
    const qs = new URLSearchParams(clean).toString();
    return this.#authedRequest(token, `/attendance/dashboard${qs ? `?${qs}` : ''}`);
  }
  getAttendanceCalendar(token, params = {}) {
    const clean = Object.fromEntries(Object.entries(params).filter(([, value]) => value !== '' && value != null));
    const qs = new URLSearchParams(clean).toString();
    return this.#authedRequest(token, `/attendance/calendar${qs ? `?${qs}` : ''}`);
  }
  getAttendanceMatrix(token, params = {}) {
    const clean = Object.fromEntries(Object.entries(params).filter(([, value]) => value !== '' && value != null));
    return this.#authedRequest(token, `/attendance/matrix?${new URLSearchParams(clean)}`);
  }
  getAttendanceAudit(token, params = {}) {
    const clean = Object.fromEntries(Object.entries(params).filter(([, value]) => value !== '' && value != null));
    return this.#authedRequest(token, `/attendance/audit?${new URLSearchParams(clean)}`);
  }
  getAttendanceDaily(token, params = {}) {
    const clean = Object.fromEntries(Object.entries(params).filter(([, value]) => value !== '' && value != null));
    const qs = new URLSearchParams(clean).toString();
    return this.#authedRequest(token, `/attendance/daily${qs ? `?${qs}` : ''}`);
  }
  recordManualAttendance(token, data) {
    return this.#authedRequest(token, '/attendance/manual', { method: 'POST', body: data });
  }
  getAttendanceSessionHistory(token, id) {
    return this.#authedRequest(token, `/attendance/sessions/${id}/history`);
  }
  correctAttendanceEvent(token, eventId, data) {
    return this.#authedRequest(token, `/attendance/events/${eventId}/corrections`, { method: 'POST', body: data });
  }

  // ---- Attendance shifts ----
  getShiftTemplates(token) { return this.#authedRequest(token, '/attendance/shifts/templates'); }
  createShiftTemplate(token, data) {
    return this.#authedRequest(token, '/attendance/shifts/templates', { method: 'POST', body: data });
  }
  updateShiftTemplate(token, id, data) {
    return this.#authedRequest(token, `/attendance/shifts/templates/${id}`, { method: 'PUT', body: data });
  }
  getShiftAssignments(token, params = {}) {
    const clean = Object.fromEntries(Object.entries(params).filter(([, value]) => value !== '' && value != null));
    return this.#authedRequest(token, `/attendance/shifts/assignments?${new URLSearchParams(clean)}`);
  }
  assignShifts(token, data) {
    return this.#authedRequest(token, '/attendance/shifts/assignments', { method: 'POST', body: data });
  }
  deleteShiftAssignment(token, id) {
    return this.#authedRequest(token, `/attendance/shifts/assignments/${id}`, { method: 'DELETE' });
  }
  getMyShifts(token) { return this.#authedRequest(token, '/attendance/shifts/my'); }

  // ---- Attendance leave ----
  getLeaveTypes(token) { return this.#authedRequest(token, '/attendance/leave/types'); }
  createLeaveType(token, data) { return this.#authedRequest(token, '/attendance/leave/types', { method: 'POST', body: data }); }
  updateLeaveType(token, id, data) { return this.#authedRequest(token, `/attendance/leave/types/${id}`, { method: 'PUT', body: data }); }
  getMyLeave(token) { return this.#authedRequest(token, '/attendance/leave/my'); }
  requestLeave(token, data) { return this.#authedRequest(token, '/attendance/leave/requests', { method: 'POST', body: data }); }
  requestLeaveForStaff(token, data) { return this.#authedRequest(token, '/attendance/leave/requests/for-staff', { method: 'POST', body: data }); }
  cancelLeave(token, id) { return this.#authedRequest(token, `/attendance/leave/requests/${id}/cancel`, { method: 'POST' }); }
  getLeaveRequests(token, params = {}) {
    const clean = Object.fromEntries(Object.entries(params).filter(([, value]) => value !== '' && value != null));
    return this.#authedRequest(token, `/attendance/leave/requests?${new URLSearchParams(clean)}`);
  }
  getLeaveOverview(token, params = {}) {
    const clean = Object.fromEntries(Object.entries(params).filter(([, value]) => value !== '' && value != null));
    return this.#authedRequest(token, `/attendance/leave/overview?${new URLSearchParams(clean)}`);
  }
  decideLeave(token, id, data) { return this.#authedRequest(token, `/attendance/leave/requests/${id}/decision`, { method: 'POST', body: data }); }
  revokeLeave(token, id, data) { return this.#authedRequest(token, `/attendance/leave/requests/${id}/revoke`, { method: 'POST', body: data }); }

  async updateProfile(token, formData) {
    const response = await fetch(`${API_V1_BASE_URL}/profile`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Accept': 'application/json',
      },
      body: formData,
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.message || 'Failed to update profile');
    }

    return response.json();
  }

  changePassword(token, data) {
    return this.#authedRequest(token, '/profile/password', { method: 'POST', body: data });
  }

  // ---- Subscriptions (superadmin) ----
  getAdminShops(token, params = {}) {
    const qs = new URLSearchParams(params).toString();
    return this.#authedRequest(token, `/admin/shops${qs ? `?${qs}` : ''}`);
  }
  getAdminUsers(token, params = {}) {
    const qs = new URLSearchParams(params).toString();
    return this.#authedRequest(token, `/users${qs ? `?${qs}` : ''}`);
  }
  updateAdminShopStatus(token, id, is_active) {
    return this.#authedRequest(token, `/admin/shops/${id}/status`, { method: 'PUT', body: { is_active } });
  }
  getSubscriptions(token, params = {}) {
    const qs = new URLSearchParams(params).toString();
    return this.#authedRequest(token, `/admin/subscriptions${qs ? `?${qs}` : ''}`);
  }
  getSubscription(token, id) {
    return this.#authedRequest(token, `/admin/subscriptions/${id}`);
  }
  changeSubscriptionPlan(token, id, data) {
    return this.#authedRequest(token, `/admin/subscriptions/${id}/plan`, { method: 'PUT', body: data });
  }
  extendSubscriptionTrial(token, id, data) {
    return this.#authedRequest(token, `/admin/subscriptions/${id}/extend-trial`, { method: 'POST', body: data });
  }
  cancelSubscription(token, id, data) {
    return this.#authedRequest(token, `/admin/subscriptions/${id}/cancel`, { method: 'POST', body: data });
  }

  // ---- Subscription & billing (shop-owner) ----
  getMySubscription(token) {
    return this.#authedRequest(token, '/subscription');
  }
  getPaymentHistory(token) {
    return this.#authedRequest(token, '/subscription/payments');
  }
  initiatePayment(token, data) {
    return this.#authedRequest(token, '/subscription/initiate', { method: 'POST', body: data });
  }
  scheduleDowngrade(token, data) {
    return this.#authedRequest(token, '/subscription/downgrade', { method: 'POST', body: data });
  }
  async uploadPaymentProof(token, paymentId, file) {
    const formData = new FormData();
    formData.append('proof', file);
    const response = await fetch(`${API_V1_BASE_URL}/subscription/payments/${paymentId}/proof`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Accept': 'application/json',
      }, // no Content-Type — browser sets multipart boundary
      body: formData,
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.message || 'Upload failed');
    return data;
  }

  // ---- Payments queue (superadmin) ----
  getPayments(token, params = {}) {
    const qs = new URLSearchParams(params).toString();
    return this.#authedRequest(token, `/admin/payments${qs ? `?${qs}` : ''}`);
  }
  getPayment(token, id) {
    return this.#authedRequest(token, `/admin/payments/${id}`);
  }
  approvePayment(token, id) {
    return this.#authedRequest(token, `/admin/payments/${id}/approve`, { method: 'POST' });
  }
  rejectPayment(token, id, data) {
    return this.#authedRequest(token, `/admin/payments/${id}/reject`, { method: 'POST', body: data });
  }

  async #authedRequest(token, path, { method = 'GET', body } = {}) {
    const response = await fetch(`${API_V1_BASE_URL}${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
      body: body ? JSON.stringify(body) : undefined,
    });

    const data = response.status === 204 ? null : await response.json().catch(() => null);
    if (!response.ok) {
      const err = new Error(data?.message || 'Request failed');
      err.errors = data?.errors; // keep Laravel 422 field errors
      err.status = response.status;
      err.code = data?.code;
      throw err;
    }
    return data;
  }

  // Multipart variant (file uploads) — no Content-Type, the browser sets the boundary.
  async #multipartRequest(token, path, formData) {
    const response = await fetch(`${API_V1_BASE_URL}${path}`, {
      method: 'POST',
      headers: {
        'Accept': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
      body: formData,
    });

    const data = response.status === 204 ? null : await response.json().catch(() => null);
    if (!response.ok) {
      const err = new Error(data?.message || 'Request failed');
      err.errors = data?.errors; // keep Laravel 422 field errors
      err.status = response.status;
      throw err;
    }
    return data;
  }

  // ---- Super Admin: Modules ----
  getModules(token) {
    return this.#authedRequest(token, '/admin/modules');
  }
  createModule(token, data) {
    return this.#authedRequest(token, '/admin/modules', { method: 'POST', body: data });
  }
  getModule(token, id) {
    return this.#authedRequest(token, `/admin/modules/${id}`);
  }
  updateModule(token, id, data) {
    return this.#authedRequest(token, `/admin/modules/${id}`, { method: 'PUT', body: data });
  }
  deleteModule(token, id) {
    return this.#authedRequest(token, `/admin/modules/${id}`, { method: 'DELETE' });
  }

  // ---- Super Admin: Features ----
  addFeature(token, moduleId, data) {
    return this.#authedRequest(token, `/admin/modules/${moduleId}/features`, { method: 'POST', body: data });
  }
  updateFeature(token, featureId, data) {
    return this.#authedRequest(token, `/admin/features/${featureId}`, { method: 'PUT', body: data });
  }
  deleteFeature(token, featureId) {
    return this.#authedRequest(token, `/admin/features/${featureId}`, { method: 'DELETE' });
  }

  // ---- Super Admin: Plans ----
  getPlans(token) {
    return this.#authedRequest(token, '/admin/plans');
  }
  createPlan(token, data) {
    return this.#authedRequest(token, '/admin/plans', { method: 'POST', body: data });
  }
  getPlan(token, id) {
    return this.#authedRequest(token, `/admin/plans/${id}`);
  }
  updatePlan(token, id, data) {
    return this.#authedRequest(token, `/admin/plans/${id}`, { method: 'PUT', body: data });
  }
  deletePlan(token, id) {
    return this.#authedRequest(token, `/admin/plans/${id}`, { method: 'DELETE' });
  }

  // ---- Employees (shop_owner / branch_head) ----
  getEmployees(token, params = {}) {
    const qs = new URLSearchParams(params).toString();
    return this.#authedRequest(token, `/employees${qs ? `?${qs}` : ''}`);
  }
  addEmployee(token, data) {
    return this.#authedRequest(token, '/employees', { method: 'POST', body: data });
  }
  updateEmployee(token, staffId, data) {
    return this.#authedRequest(token, `/employees/${staffId}`, { method: 'PUT', body: data });
  }
  resetEmployeePassword(token, staffId) {
    return this.#authedRequest(token, `/employees/${staffId}/reset-password`, { method: 'POST' });
  }
  deleteEmployee(token, staffId) {
    return this.#authedRequest(token, `/employees/${staffId}`, { method: 'DELETE' });
  }

  // ---- Roles & Permissions ----
  getRoles(token) {
    return this.#authedRequest(token, '/roles');
  }
  getRoleMatrix(token, roleId) {
    return this.#authedRequest(token, `/roles/${roleId}/matrix`);
  }
  createRole(token, data) {
    return this.#authedRequest(token, '/roles', { method: 'POST', body: data });
  }
  updateRolePermissions(token, roleId, permissionIds) {
    return this.#authedRequest(token, `/roles/${roleId}/permissions`, {
      method: 'PUT',
      body: { permission_ids: permissionIds },
    });
  }
  updateRole(token, roleId, data) {
    return this.#authedRequest(token, `/roles/${roleId}`, { method: 'PUT', body: data });
  }
  deleteRole(token, roleId) {
    return this.#authedRequest(token, `/roles/${roleId}`, { method: 'DELETE' });
  }

  // ---- Branches ----
  getBranches(token, params = {}) {
    const clean = Object.fromEntries(
      Object.entries(params).filter(([, v]) => v !== '' && v !== null && v !== undefined)
    );
    const qs = new URLSearchParams(clean).toString();
    return this.#authedRequest(token, `/branches${qs ? `?${qs}` : ''}`);
  }
  addBranch(token, data) {
    return this.#authedRequest(token, '/branches', { method: 'POST', body: data });
  }
  updateBranch(token, branchId, data) {
    return this.#authedRequest(token, `/branches/${branchId}`, { method: 'PUT', body: data });
  }
  deleteBranch(token, branchId) {
    return this.#authedRequest(token, `/branches/${branchId}`, { method: 'DELETE' });
  }

  // ---- Warehouses, suppliers, purchasing, and stock transfers ----
  getWarehouses(token) { return this.#authedRequest(token, '/warehouses'); }
  getWarehouseStocks(token, warehouseId, page = 1) { return this.#authedRequest(token, `/warehouses/${warehouseId}/stocks?page=${page}`); }
  getWarehouseMovements(token, warehouseId, page = 1) { return this.#authedRequest(token, `/warehouses/${warehouseId}/movements?page=${page}`); }
  createWarehouse(token, data) { return this.#authedRequest(token, '/warehouses', { method: 'POST', body: data }); }
  updateWarehouse(token, id, data) { return this.#authedRequest(token, `/warehouses/${id}`, { method: 'PUT', body: data }); }
  deleteWarehouse(token, id) { return this.#authedRequest(token, `/warehouses/${id}`, { method: 'DELETE' }); }
  getSuppliers(token) { return this.#authedRequest(token, '/suppliers'); }
  createSupplier(token, data) { return this.#authedRequest(token, '/suppliers', { method: 'POST', body: data }); }
  updateSupplier(token, id, data) { return this.#authedRequest(token, `/suppliers/${id}`, { method: 'PUT', body: data }); }
  deleteSupplier(token, id) { return this.#authedRequest(token, `/suppliers/${id}`, { method: 'DELETE' }); }
  getPurchases(token, page = 1) { return this.#authedRequest(token, `/purchases?page=${page}`); }
  getPurchase(token, id) { return this.#authedRequest(token, `/purchases/${id}`); }
  createPurchase(token, data) { return this.#authedRequest(token, '/purchases', { method: 'POST', body: data }); }
  receivePurchase(token, id) { return this.#authedRequest(token, `/purchases/${id}/receive`, { method: 'POST' }); }
  deletePurchase(token, id) { return this.#authedRequest(token, `/purchases/${id}`, { method: 'DELETE' }); }
  getStockTransfers(token, page = 1) { return this.#authedRequest(token, `/stock-transfers?page=${page}`); }
  createStockTransfer(token, data) { return this.#authedRequest(token, '/stock-transfers', { method: 'POST', body: data }); }
  dispatchStockTransfer(token, id) { return this.#authedRequest(token, `/stock-transfers/${id}/dispatch`, { method: 'POST' }); }
  receiveStockTransfer(token, id) { return this.#authedRequest(token, `/stock-transfers/${id}/receive`, { method: 'POST' }); }
  cancelStockTransfer(token, id) { return this.#authedRequest(token, `/stock-transfers/${id}/cancel`, { method: 'POST' }); }

  // ---- Products ----
  getProducts(token, params = {}) {
    const clean = Object.fromEntries(
      Object.entries(params).filter(([, v]) => v !== '' && v !== null && v !== undefined)
    );
    const qs = new URLSearchParams(clean).toString();
    return this.#authedRequest(token, `/products${qs ? `?${qs}` : ''}`);
  }
  getProduct(token, id, params = {}) {
    const qs = new URLSearchParams(Object.fromEntries(Object.entries(params).filter(([, v]) => v != null && v !== ""))).toString();
    return this.#authedRequest(token, `/products/${id}${qs ? `?${qs}` : ''}`);
  }
  getProductActivity(token, id, page = 1) {
    return this.#authedRequest(token, `/products/${id}/activity?page=${page}`);
  }
  // formData carries the optional image file, so it goes out as multipart.
  createProduct(token, formData) {
    return this.#multipartRequest(token, '/products', formData);
  }
  createBundleProduct(token, formData) {
    return this.#multipartRequest(token, '/products/bundles', formData);
  }
  // POST (not PUT): PHP only parses multipart bodies on POST. The API accepts
  // POST /products/{id} as an update for this reason.
  updateProduct(token, id, formData) {
    return this.#multipartRequest(token, `/products/${id}`, formData);
  }
  deleteProduct(token, id) {
    return this.#authedRequest(token, `/products/${id}`, { method: 'DELETE' });
  }
  restoreProduct(token, id) {
    return this.#authedRequest(token, `/products/${id}/restore`, { method: 'POST' });
  }
  lookupBarcode(token, barcode, branchId = null) {
    return this.#authedRequest(token, '/products/lookup-barcode', { method: 'POST', body: { barcode, ...(branchId ? { branch_id: branchId } : {}) } });
  }

  // ---- Blueprints ----
  getBlueprints(token) {
    return this.#authedRequest(token, '/blueprints');
  }
  getBlueprint(token, id) {
    return this.#authedRequest(token, `/blueprints/${id}`);
  }
  createBlueprint(token, data) {
    return this.#authedRequest(token, '/blueprints', { method: 'POST', body: data });
  }
  updateBlueprint(token, id, data) {
    return this.#authedRequest(token, `/blueprints/${id}`, { method: 'PUT', body: data });
  }
  deleteBlueprint(token, id) {
    return this.#authedRequest(token, `/blueprints/${id}`, { method: 'DELETE' });
  }
  getBlueprintSchema(token, id) {
    return this.#authedRequest(token, `/blueprints/${id}/schema`);
  }
  getBlueprintForm(token, id) {
    return this.#authedRequest(token, `/blueprints/${id}/form`);
  }
  duplicateBlueprint(token, id) {
    return this.#authedRequest(token, `/blueprints/${id}/duplicate`, { method: 'POST' });
  }
  getBlueprintPresets(token) {
    return this.#authedRequest(token, '/blueprints/presets');
  }

  // ---- Categories & Brands ----
  getCategories(token) {
    return this.#authedRequest(token, '/categories');
  }
  getCategory(token, id) {
    return this.#authedRequest(token, `/categories/${id}`);
  }
  createCategory(token, data) {
    return this.#authedRequest(token, '/categories', { method: 'POST', body: data });
  }
  updateCategory(token, id, data) {
    return this.#authedRequest(token, `/categories/${id}`, { method: 'PUT', body: data });
  }
  deleteCategory(token, id) {
    return this.#authedRequest(token, `/categories/${id}`, { method: 'DELETE' });
  }

  getBrands(token) {
    return this.#authedRequest(token, '/brands');
  }
  getBrand(token, id) {
    return this.#authedRequest(token, `/brands/${id}`);
  }
  createBrand(token, formData) {
    return this.#multipartRequest(token, '/brands', formData);
  }
  updateBrand(token, id, formData) {
    formData.append('_method', 'PUT');
    return this.#multipartRequest(token, `/brands/${id}`, formData);
  }
  deleteBrand(token, id) {
    return this.#authedRequest(token, `/brands/${id}`, { method: 'DELETE' });
  }

  // ---- Units ----
  getUnits(token) {
    return this.#authedRequest(token, '/units');
  }
  createUnit(token, data) {
    return this.#authedRequest(token, '/units', { method: 'POST', body: data });
  }
  updateUnit(token, id, data) {
    return this.#authedRequest(token, `/units/${id}`, { method: 'PUT', body: data });
  }
  deleteUnit(token, id) {
    return this.#authedRequest(token, `/units/${id}`, { method: 'DELETE' });
  }

  // ---- Global Activity Feed ----
  getAllActivity(token, params = {}) {
    const qs = new URLSearchParams(params).toString();
    return this.#authedRequest(token, `/activity${qs ? `?${qs}` : ''}`);
  }

  // ---- All Bundles ----
  getBundles(token) {
    return this.#authedRequest(token, '/bundles');
  }

  // ---- POS ----
  quotePrice(token, data) {
    return this.#authedRequest(token, '/pos/price-quote', { method: 'POST', body: data });
  }
  completeSale(token, data) {
    return this.#authedRequest(token, '/pos/sales', { method: 'POST', body: data });
  }

  // ---- Returns ----
  getReturns(token, params = {}) {
    const qs = new URLSearchParams(params).toString();
    return this.#authedRequest(token, `/returns${qs ? `?${qs}` : ''}`);
  }
  getReturn(token, id) {
    return this.#authedRequest(token, `/returns/${id}`);
  }
  createReturn(token, data) {
    return this.#authedRequest(token, '/returns', { method: 'POST', body: data });
  }
  updateReturn(token, id, data) {
    return this.#authedRequest(token, `/returns/${id}`, { method: 'PUT', body: data });
  }
  deleteReturn(token, id) {
    return this.#authedRequest(token, `/returns/${id}`, { method: 'DELETE' });
  }
  getRefunds(token, returnId) {
    return this.#authedRequest(token, `/returns/${returnId}/refunds`);
  }
  processRefund(token, returnId, data) {
    return this.#authedRequest(token, `/returns/${returnId}/refunds`, { method: 'POST', body: data });
  }
  getRefundPreview(token, returnId) { return this.#authedRequest(token, `/returns/${returnId}/refunds/preview`); }
  getRefund(token, id) {
    return this.#authedRequest(token, `/refunds/${id}`);
  }

  // ---- Cash Registers ----
  getCashRegisters(token) {
    return this.#authedRequest(token, '/cash-registers');
  }
  getCashRegister(token, id) {
    return this.#authedRequest(token, `/cash-registers/${id}`);
  }
  createCashRegister(token, data) {
    return this.#authedRequest(token, '/cash-registers', { method: 'POST', body: data });
  }
  openCashRegister(token, id, data) {
    return this.#authedRequest(token, `/cash-registers/${id}/open`, { method: 'POST', body: data });
  }
  closeCashRegister(token, id, data) {
    return this.#authedRequest(token, `/cash-registers/${id}/close`, { method: 'POST', body: data });
  }
  getCashRegisterTransactions(token, id) {
    return this.#authedRequest(token, `/cash-registers/${id}/transactions`);
  }
  addCashRegisterTransaction(token, id, data) {
    return this.#authedRequest(token, `/cash-registers/${id}/transactions`, { method: 'POST', body: data });
  }
  getCashRegisterAuditLog(token, params) {
    return this.#authedRequest(token, `/cash-registers/audit-log${params ? `?${new URLSearchParams(params)}` : ''}`);
  }

  // ---- Shop Settings ----
  getShopSettings(token) {
    return this.#authedRequest(token, '/settings');
  }
  updateFeatureSettings(token, data) {
    return this.#authedRequest(token, '/settings/features', { method: 'PUT', body: data });
  }

  // ---- Expenses ----
  getExpenses(token, params = {}) {
    const clean = Object.fromEntries(Object.entries(params).filter(([, v]) => v !== '' && v != null));
    const qs = new URLSearchParams(clean).toString();
    return this.#authedRequest(token, `/expenses${qs ? `?${qs}` : ''}`);
  }
  getExpenseSummary(token, params = {}) {
    const clean = Object.fromEntries(Object.entries(params).filter(([, v]) => v !== '' && v != null));
    const qs = new URLSearchParams(clean).toString();
    return this.#authedRequest(token, `/expenses/summary${qs ? `?${qs}` : ''}`);
  }
  createExpense(token, formData) {
    return this.#multipartRequest(token, '/expenses', formData);
  }
  updateExpense(token, id, formData) {
    return this.#multipartRequest(token, `/expenses/${id}`, formData);
  }
  voidExpense(token, id, reason) {
    return this.#authedRequest(token, `/expenses/${id}/void`, { method: 'POST', body: { reason } });
  }
  getExpenseCategories(token) {
    return this.#authedRequest(token, '/expense-categories');
  }
  createExpenseCategory(token, data) {
    return this.#authedRequest(token, '/expense-categories', { method: 'POST', body: data });
  }

  // ---- Recurring expenses ----
  getRecurringExpenses(token, params = {}) {
    const qs = new URLSearchParams(params).toString();
    return this.#authedRequest(token, `/recurring-expenses${qs ? `?${qs}` : ''}`);
  }
  createRecurringExpense(token, data) {
    return this.#authedRequest(token, '/recurring-expenses', { method: 'POST', body: data });
  }
  updateRecurringExpense(token, id, data) {
    return this.#authedRequest(token, `/recurring-expenses/${id}`, { method: 'POST', body: data });
  }
  skipRecurringExpense(token, id) {
    return this.#authedRequest(token, `/recurring-expenses/${id}/skip`, { method: 'POST' });
  }
  payRecurringExpense(token, id, data) {
    return this.#authedRequest(token, `/recurring-expenses/${id}/pay`, { method: 'POST', body: data });
  }
  deleteRecurringExpense(token, id) {
    return this.#authedRequest(token, `/recurring-expenses/${id}`, { method: 'DELETE' });
  }

  // ---- Bank accounts ----
  getBankAccounts(token, params = {}) {
    const qs = new URLSearchParams(params).toString();
    return this.#authedRequest(token, `/bank-accounts${qs ? `?${qs}` : ''}`);
  }
  createBankAccount(token, data) {
    return this.#authedRequest(token, '/bank-accounts', { method: 'POST', body: data });
  }
  updateBankAccount(token, id, data) {
    return this.#authedRequest(token, `/bank-accounts/${id}`, { method: 'PUT', body: data });
  }
  getBankAccountTransactions(token, id, params = {}) {
    const qs = new URLSearchParams(params).toString();
    return this.#authedRequest(token, `/bank-accounts/${id}/transactions${qs ? `?${qs}` : ''}`);
  }
  getBankAccountAuditLog(token, params = {}) {
    const clean = Object.fromEntries(Object.entries(params).filter(([, v]) => v !== '' && v != null));
    const qs = new URLSearchParams(clean).toString();
    return this.#authedRequest(token, `/bank-accounts/audit-log${qs ? `?${qs}` : ''}`);
  }
  getBankAccountIntegrity(token) {
    return this.#authedRequest(token, '/bank-accounts/integrity');
  }

  // ---- Sales workflows ----
  getPosWorkflows(token, branchId) {
    return this.#authedRequest(token, `/pos/workflows${branchId ? `?branch_id=${encodeURIComponent(branchId)}` : ''}`);
  }
  getSalesWorkflows(token) {
    return this.#authedRequest(token, '/sales-workflows');
  }
  createSalesWorkflow(token, data) {
    return this.#authedRequest(token, '/sales-workflows', { method: 'POST', body: data });
  }
  updateSalesWorkflow(token, id, data) {
    return this.#authedRequest(token, `/sales-workflows/${id}`, { method: 'PUT', body: data });
  }
  getCustomerLedgerAudit(token, params = {}) {
    const clean = Object.fromEntries(Object.entries(params).filter(([, v]) => v !== '' && v != null));
    const qs = new URLSearchParams(clean).toString();
    return this.#authedRequest(token, `/customers/ledger-audit${qs ? `?${qs}` : ''}`);
  }
  getCustomerLedgerIntegrity(token) {
    return this.#authedRequest(token, '/customers/ledger-audit/integrity');
  }
  getCustomerLedger(token, id, page = 1) { return this.#authedRequest(token, `/customers/${id}/ledger?page=${page}`); }
  receiveCustomerPayment(token, id, data) { return this.#authedRequest(token, `/customers/${id}/payments`, { method: 'POST', body: data }); }
  deleteSalesWorkflow(token, id) {
    return this.#authedRequest(token, `/sales-workflows/${id}`, { method: 'DELETE' });
  }

  // ---- Expense budgets ----
  getExpenseBudgets(token, params = {}) {
    const qs = new URLSearchParams(params).toString();
    return this.#authedRequest(token, `/expense-budgets${qs ? `?${qs}` : ''}`);
  }
  createExpenseBudget(token, data) {
    return this.#authedRequest(token, '/expense-budgets', { method: 'POST', body: data });
  }
  getExpenseBudget(token, id) {
    return this.#authedRequest(token, `/expense-budgets/${id}`);
  }
  updateExpenseBudget(token, id, data) {
    return this.#authedRequest(token, `/expense-budgets/${id}`, { method: 'POST', body: data });
  }
  settleExpenseBudget(token, id) {
    return this.#authedRequest(token, `/expense-budgets/${id}/settle`, { method: 'POST' });
  }
  deleteExpenseBudget(token, id) {
    return this.#authedRequest(token, `/expense-budgets/${id}`, { method: 'DELETE' });
  }
  getExpenseBudgetTransactions(token, id) {
    return this.#authedRequest(token, `/expense-budgets/${id}/transactions`);
  }

  // ---- Owner reimbursements ----
  getOwnerReimbursements(token, params = {}) {
    const qs = new URLSearchParams(params).toString();
    return this.#authedRequest(token, `/owner-reimbursements${qs ? `?${qs}` : ''}`);
  }
  getOwnerReimbursementSummary(token) {
    return this.#authedRequest(token, '/owner-reimbursements/summary');
  }
  getOwnerReimbursement(token, id) {
    return this.#authedRequest(token, `/owner-reimbursements/${id}`);
  }
  payOwnerReimbursement(token, id, data) {
    return this.#authedRequest(token, `/owner-reimbursements/${id}/pay`, { method: 'POST', body: data });
  }
  getOwnerReimbursementPayments(token, id) {
    return this.#authedRequest(token, `/owner-reimbursements/${id}/payments`);
  }

  // ---- Variants ----
  getVariants(token, productId, branchId = null) {
    return this.#authedRequest(token, `/products/${productId}/variants${branchId ? `?branch_id=${encodeURIComponent(branchId)}` : ''}`);
  }
  getVariantAxes(token, productId, branchId = null) {
    return this.#authedRequest(token, `/products/${productId}/variant-axes${branchId ? `?branch_id=${encodeURIComponent(branchId)}` : ''}`);
  }
  addVariant(token, productId, formData) {
    return this.#multipartRequest(token, `/products/${productId}/variants`, formData);
  }
  bulkAddVariants(token, productId, data) {
    return this.#authedRequest(token, `/products/${productId}/variants/bulk`, { method: 'POST', body: data });
  }
  updateVariant(token, productId, variantId, formData) {
    formData.append('_method', 'PUT');
    return this.#multipartRequest(token, `/products/${productId}/variants/${variantId}`, formData);
  }
  deleteVariant(token, productId, variantId) {
    return this.#authedRequest(token, `/products/${productId}/variants/${variantId}`, { method: 'DELETE' });
  }
  assignVariantStock(token, productId, variantId, quantity, branchId = null) {
    return this.#authedRequest(token, `/products/${productId}/variants/${variantId}/assign-stock`, { method: 'POST', body: { quantity, ...(branchId ? { branch_id: branchId } : {}) } });
  }

  // ---- Stock counts ----
  getStocktakes(token, page = 1) { return this.#authedRequest(token, `/stocktakes?page=${page}`); }
  getStocktake(token, id) { return this.#authedRequest(token, `/stocktakes/${id}`); }
  createStocktake(token, data) { return this.#authedRequest(token, '/stocktakes', { method: 'POST', body: data }); }
  saveStocktakeCounts(token, id, counts) { return this.#authedRequest(token, `/stocktakes/${id}/counts`, { method: 'PUT', body: { counts } }); }
  approveStocktake(token, id) { return this.#authedRequest(token, `/stocktakes/${id}/approve`, { method: 'POST' }); }
  cancelStocktake(token, id) { return this.#authedRequest(token, `/stocktakes/${id}/cancel`, { method: 'POST' }); }
  adjustWarehouseStock(token, id, data) { return this.#authedRequest(token, `/warehouses/${id}/adjustments`, { method: 'POST', body: data }); }
  getStockActivity(token, params) { return this.#authedRequest(token, `/stock-activity?${new URLSearchParams(params)}`); }
  getStockEvents(token, params) { return this.#authedRequest(token, `/stock-activity/events?${new URLSearchParams(params)}`); }
  getSupplierReturns(token) { return this.#authedRequest(token, '/supplier-returns'); }
  getSupplierReturn(token, id) { return this.#authedRequest(token, `/supplier-returns/${id}`); }
  createSupplierReturn(token, data) { return this.#authedRequest(token, '/supplier-returns', { method: 'POST', body: data }); }
  updateSupplierReturn(token, id, data) { return this.#authedRequest(token, `/supplier-returns/${id}`, { method: 'PUT', body: data }); }

  // ---- Product Units ----
  addProductUnit(token, productId, data) {
    return this.#authedRequest(token, `/products/${productId}/units`, { method: 'POST', body: data });
  }
  updateProductUnit(token, productId, productUnitId, data) {
    return this.#authedRequest(token, `/products/${productId}/units/${productUnitId}`, { method: 'PUT', body: data });
  }

  // ---- Price Rules ----
  addPriceRule(token, productId, data) {
    return this.#authedRequest(token, `/products/${productId}/price-rules`, { method: 'POST', body: data });
  }
  getPriceRules(token, productId) {
    return this.#authedRequest(token, `/products/${productId}/price-rules`);
  }
  updatePriceRule(token, productId, ruleId, data) {
    return this.#authedRequest(token, `/products/${productId}/price-rules/${ruleId}`, { method: 'PUT', body: data });
  }
  deletePriceRule(token, productId, ruleId) {
    return this.#authedRequest(token, `/products/${productId}/price-rules/${ruleId}`, { method: 'DELETE' });
  }

  // ---- Inventory Movements ----
  getMovements(token, productId, branchId = null) {
    return this.#authedRequest(token, `/products/${productId}/movements${branchId ? `?branch_id=${encodeURIComponent(branchId)}` : ''}`);
  }
  addMovement(token, productId, data) {
    return this.#authedRequest(token, `/products/${productId}/movements`, { method: 'POST', body: data });
  }

  // ---- Labels ----
  getProductLabel(token, productId) {
    return this.#authedRequest(token, `/products/${productId}/label`);
  }
  getVariantLabel(token, productId, variantId) {
    return this.#authedRequest(token, `/products/${productId}/variants/${variantId}/label`);
  }

  // ---- Bundles ----
  getProductBundles(token, productId, branchId = null) {
    return this.#authedRequest(token, `/products/${productId}/bundle${branchId ? `?branch_id=${encodeURIComponent(branchId)}` : ''}`);
  }
  createBundle(token, productId, data, branchId = null) {
    return this.#authedRequest(token, `/products/${productId}/bundle${branchId ? `?branch_id=${encodeURIComponent(branchId)}` : ''}`, { method: 'POST', body: data });
  }
  updateBundle(token, productId, data, branchId = null) {
    return this.#authedRequest(token, `/products/${productId}/bundle${branchId ? `?branch_id=${encodeURIComponent(branchId)}` : ''}`, { method: 'PUT', body: data });
  }
  deleteBundle(token, productId) {
    return this.#authedRequest(token, `/products/${productId}/bundle`, { method: 'DELETE' });
  }

  // ---- Sales ----
  getSalesOverview(token, params = {}) {
    const qs = new URLSearchParams(params).toString();
    return this.#authedRequest(token, `/sales/overview${qs ? `?${qs}` : ''}`);
  }
  getSales(token, params = {}) {
    const qs = new URLSearchParams(params).toString();
    return this.#authedRequest(token, `/sales${qs ? `?${qs}` : ''}`);
  }

  getReportCatalog(token) {
    return this.#authedRequest(token, '/reports/catalog');
  }
  getReport(token, slug, params = {}) {
    const qs = new URLSearchParams(params).toString();
    return this.#authedRequest(token, `/reports/${encodeURIComponent(slug)}${qs ? `?${qs}` : ''}`);
  }
  async downloadReport(token, slug, params = {}) {
    const qs = new URLSearchParams(params).toString();
    const response = await fetch(`${API_V1_BASE_URL}/reports/${encodeURIComponent(slug)}/export${qs ? `?${qs}` : ''}`, {
      headers: { Accept: 'text/csv', Authorization: `Bearer ${token}` },
    });
    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      throw new Error(error.message || 'Could not export report.');
    }
    return response.blob();
  }
  getSale(token, id) {
    return this.#authedRequest(token, `/sales/${id}`);
  }
  voidSale(token, id, reason) {
    return this.#authedRequest(token, `/sales/${id}/void`, { method: 'POST', body: { reason } });
  }

  // ---- Receipts ----
  getReceipts(token, params = {}) {
    const qs = new URLSearchParams(params).toString();
    return this.#authedRequest(token, `/receipts${qs ? `?${qs}` : ''}`);
  }
  getReceipt(token, id) {
    return this.#authedRequest(token, `/receipts/${id}`);
  }
  logReceiptPrint(token, id, action = 'print') {
    return this.#authedRequest(token, `/receipts/${id}/print-log`, { method: 'POST', body: { action } });
  }
  // ---- Customers ----
  getCustomers(token, params = {}) {
    const qs = new URLSearchParams(params).toString();
    return this.#authedRequest(token, `/customers${qs ? `?${qs}` : ''}`);
  }
  getCustomer(token, id) {
    return this.#authedRequest(token, `/customers/${id}`);
  }
  createCustomer(token, data) {
    return this.#authedRequest(token, '/customers', { method: 'POST', body: data });
  }
  updateCustomer(token, id, data) {
    return this.#authedRequest(token, `/customers/${id}`, { method: 'PUT', body: data });
  }
  deleteCustomer(token, id) {
    return this.#authedRequest(token, `/customers/${id}`, { method: 'DELETE' });
  }
}

const apiService = new ApiService();
export default apiService;
