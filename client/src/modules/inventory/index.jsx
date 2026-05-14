const InventoryModule = {
  id: 'inventory',
  // Inventory UI is currently part of Stock Management tabs.
  // Avoid duplicating sidebar items/routes (Stock module already links to Inventory Levels).
  getNavItems: () => ([]),
  getRoutes: () => ([]),
};

export default InventoryModule;

