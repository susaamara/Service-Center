# System-Wide Test Plan – POS Application

This document outlines manual verification steps for all newly implemented features.

---

## Pre-requisites

- Application running (`npm run both` or separate client/server)
- Logged in as **ADMIN** or **MANAGER** (for full access)
- Fresh or seeded database with:
  - Warehouses: Main Store, Shop Floor, Cold Storage
  - Categories: Electronics, Groceries
  - Supplier: General Supplier
  - At least one product (e.g. Coca-Cola)

---

## 1. Category & Sub-category Test

### 1.1 Create parent category "Beverages"

| Step | Action | Expected Result |
|------|--------|-----------------|
| 1 | Go to **Product Management** → **Categories** tab (Alt+2) | Categories tab is shown |
| 2 | Press **F8** (or click "Add Category") | Add/Edit Category modal opens |
| 3 | Enter Name: `Beverages`, Description: `Drinks` (optional) | Fields accept input |
| 4 | Leave Parent Category empty | Root category |
| 5 | Press **F10** or click Save | Category saved, modal closes |
| 6 | Verify | "Beverages" appears in the category list |

### 1.2 Create sub-category "Soft Drinks" under "Beverages"

| Step | Action | Expected Result |
|------|--------|-----------------|
| 1 | Press **F8** again | Modal opens |
| 2 | Enter Name: `Soft Drinks`, Parent: `Beverages` | Parent dropdown shows Beverages |
| 3 | Press **F10** to save | Sub-category saved |
| 4 | Verify | "Soft Drinks" appears indented under "Beverages" (tree view) |
| 5 | Search for "Beverages" | Parent and child appear together |

### 1.3 Shortcut checks

| Shortcut | Action | Expected |
|----------|--------|----------|
| **F8** | Opens add/edit modal | Modal opens |
| **F10** | Saves category | Category saved, modal closes |
| **Esc** | Cancels modal | Modal closes without saving |

---

## 2. Quick Add Product & Warehouse Test

### 2.1 Add product with warehouse mapping

| Step | Action | Expected Result |
|------|--------|-----------------|
| 1 | Go to **Product Management** → **Products** tab | Product list is visible |
| 2 | Press **F8** (or click "Add Product") | Quick Add Product modal opens |
| 3 | Enter Name: `Coca-Cola`, Selling Price: `150` | Fields accept input |
| 4 | Select **Default Warehouse**: `Shop Floor` | Warehouse dropdown shows Shop Floor |
| 5 | Enter Quantity: `10` (initial stock) | Optional – backend may use this |
| 6 | Press **F10** or click Save | Product created successfully |
| 7 | Verify in product list | "Coca-Cola" appears |
| 8 | (If backend supports) | Product linked to Shop Floor warehouse |

### 2.2 Shortcut checks

| Shortcut | Action | Expected |
|----------|--------|----------|
| **F10** | Saves product | Product created, modal closes |
| **Esc** | Cancels modal | Modal closes without saving |

---

## 3. Standardized Shortcut Test (F8 / Esc / F10)

### 3.1 Category screen

| Shortcut | Expected |
|----------|----------|
| **F8** | Opens Add Category modal |
| **F10** (when modal open) | Saves category |
| **Esc** (when modal open) | Closes modal |

### 3.2 Supplier screen

| Shortcut | Expected |
|----------|----------|
| **F8** | Opens Add Supplier modal (via global handler) |
| **F10** (when modal open) | Saves supplier |
| **Esc** (when modal open) | Closes modal |

### 3.3 GRN screen (Stock Management → Receive Stock)

| Shortcut | Expected |
|----------|----------|
| **F8** | Opens New GRN / Receive Stock form |
| **F10** (when GRN form open) | Saves GRN |
| **Esc** (when modal open) | Closes form/modal |

### 3.4 Notes

- **F8** is global and triggers `[data-pos-action="add-new"]` on the current screen.
- **F10** and **Esc** are global and target `[data-pos-action="save"]` and `[data-pos-action="cancel"]` inside the active modal.

---

## 4. Enhanced GRN & Inventory Test

### 4.1 Create a new GRN

| Step | Action | Expected Result |
|------|--------|-----------------|
| 1 | Go to **Stock Management** → **GRN Data** tab | GRN list visible |
| 2 | Press **F8** | New GRN form opens |
| 3 | Select Supplier: `General Supplier` | Dropdown shows General Supplier |
| 4 | Select Warehouse: `Main Store` | Dropdown shows Main Store |
| 5 | Add item: Product `Coca-Cola`, Qty `50`, Batch `BATCH-001`, Expiry `2026-12-31` | Fields accept input |
| 6 | Press **F10** to save | GRN created successfully |
| 7 | Verify | New GRN appears in the list |

### 4.2 Verify stock update

| Step | Action | Expected Result |
|------|--------|-----------------|
| 1 | Go to **Stock** tab | Stock view visible |
| 2 | Select Warehouse: `Main Store` | Warehouse selected |
| 3 | Search for "Coca-Cola" | Product appears in stock |
| 4 | Verify quantity | Stock for Coca-Cola in Main Store reflects GRN (e.g. +50 or total 50) |

---

## 5. Sales Screen Warehouse Logic Test

### 5.1 Add product and verify warehouse dropdown

| Step | Action | Expected Result |
|------|--------|-----------------|
| 1 | Go to **Sales** screen | Sales screen loads |
| 2 | Verify warehouse dropdown | Dropdown shows Main Store, Shop Floor, Cold Storage |
| 3 | Add "Coca-Cola" to cart (scan or search) | Item appears in cart |
| 4 | Press **Alt+W** (or use dropdown) | Warehouse selector focuses / opens |
| 5 | Change warehouse to "Shop Floor" | Selection changes |
| 6 | (CASHIER role) | Manager Authorization modal appears if changing warehouse |
| 7 | (ADMIN/MANAGER) | Can change warehouse freely |

### 5.2 Stock deduction on checkout

| Step | Action | Expected Result |
|------|--------|-----------------|
| 1 | Note stock level for Coca-Cola in selected warehouse | Record before sale |
| 2 | Complete sale (F10 or Complete Sale button) | Sale completes, receipt may print |
| 3 | Check stock in **Stock** tab for that warehouse | Stock decreased by sold quantity |

### 5.3 Important note

- The sales API may not yet send `warehouseId`. If stock is not deducted per warehouse, backend must be updated to:
  - Accept `warehouseId` in sale payload.
  - Deduct stock from the specified warehouse.

---

## 6. RBAC Verification (Optional)

| Role | Warehouse change (Alt+W) | Warehouse/Stock Transfer tabs | Delete buttons |
|------|--------------------------|-------------------------------|----------------|
| **ADMIN** | Allowed | Visible | Visible |
| **MANAGER** | Allowed | Visible | Visible |
| **CASHIER** | Manager auth required | Hidden | Hidden |

---

## Test Result Template

Use this template to record results:

```
Date: _______________
Tester: _______________

1. Category & Sub-category:     [ ] Pass  [ ] Fail  Notes: _________
2. Quick Add Product:           [ ] Pass  [ ] Fail  Notes: _________
3. Shortcuts (F8/F10/Esc):      [ ] Pass  [ ] Fail  Notes: _________
4. GRN & Inventory:             [ ] Pass  [ ] Fail  Notes: _________
5. Sales Warehouse Logic:       [ ] Pass  [ ] Fail  Notes: _________

Overall: [ ] All Pass  [ ] Issues Found
```

---

## Known Limitations / Gaps

1. **Sales warehouse deduction**: `completeSale` in `SalesContext.jsx` does not currently pass `selectedWarehouseId` to the sales API. Backend must support `warehouseId` in the sale payload for warehouse-specific stock deduction.

2. **Quick Add warehouse**: Quick Add Product passes `warehouseId` and `quantity` to `/products/create-with-barcode`. Backend must handle initial stock allocation to the chosen warehouse.

3. **Product list warehouse column**: Product list may not show warehouse assignment; verify per-product warehouse display if required.
