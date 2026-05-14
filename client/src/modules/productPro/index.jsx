const ProductProModule = {
  id: 'productPro',
  // Product Pro UI is embedded inside the Products screen as extra tabs.
  // We don't add routes or sidebar entries here to avoid duplicating the Products menu.
  getNavItems: () => ([]),
  getRoutes: () => ([]),
};

export default ProductProModule;

