const JsBarcode = require('jsbarcode');
const fs = require('fs');
const path = require('path');
const { Product, Inventory } = require('../models');
const { printBarcodeLabel: thermalPrintLabel } = require('./thermalPrinter');

/**
 * Generates a 12-digit numeric barcode string
 * @returns {string} 12-digit numeric barcode
 */
const generateUniqueBarcode = () => {
  // Generate a 12-digit random number
  let barcode = '';
  for (let i = 0; i < 12; i++) {
    barcode += Math.floor(Math.random() * 10);
  }
  return barcode;
};

/**
 * Validates if a barcode already exists in the database
 * @param {string} barcode - The barcode to check
 * @returns {Promise<boolean>} True if barcode exists, false otherwise
 */
const barcodeExists = async (barcode) => {
  try {
    const existingProduct = await Product.findOne({ where: { barcode } });
    return !!existingProduct;
  } catch (error) {
    console.error('Error checking barcode existence:', error);
    return false;
  }
};

/**
 * Generates a unique barcode that doesn't exist in the database
 * @returns {Promise<string>} Unique 12-digit numeric barcode
 */
const generateUniqueBarcodeAsync = async () => {
  let barcode;
  let exists = true;
  
  // Keep generating until we find a unique barcode
  while (exists) {
    barcode = generateUniqueBarcode();
    exists = await barcodeExists(barcode);
  }
  
  return barcode;
};

/**
 * Creates a product with automatically generated barcode
 * @param {Object} productData - Product details (name, price, category, sku)
 * @returns {Promise<Object>} Created product with barcode
 */
const createProductWithBarcode = async (productData) => {
  try {
    const { name, sellingPrice, categoryId, warehouseId, sku, description, costPrice, wage, taxRate, unit, baseUnitId, minStockLevel, discountPercentage, discountFixedPrice, isActive, image, quantity } = productData;
    const parsedCategoryId = (categoryId != null && categoryId !== '') && !isNaN(parseInt(categoryId, 10)) ? parseInt(categoryId, 10) : null;
    const parsedWarehouseId = (warehouseId != null && warehouseId !== '') && !isNaN(parseInt(warehouseId, 10)) ? parseInt(warehouseId, 10) : null;

    // If no SKU is provided, use product name; otherwise fallback to unique generated SKU
    const skuTrimmed = sku && String(sku).trim();
    const finalSKU = skuTrimmed ? skuTrimmed : (name && name.trim() ? name.trim() : `PROD-${Date.now()}-${Math.floor(Math.random() * 10000)}`);

    // Generate or use provided barcode
    let finalBarcode;
    if (productData.barcode) {
      // Check if provided barcode already exists
      const exists = await barcodeExists(productData.barcode);
      if (exists) {
        throw new Error(`Barcode ${productData.barcode} already exists`);
      }
      finalBarcode = productData.barcode;
    } else {
      // Generate a unique barcode
      finalBarcode = await generateUniqueBarcodeAsync();
    }

    // Create the product record in the database
    const newProduct = await Product.create({
      name: name.trim(),
      barcode: finalBarcode,
      sku: finalSKU.trim(),
      categoryId: parsedCategoryId,
      warehouseId: parsedWarehouseId,
      description: description ? description.trim() : '',
      costPrice: costPrice != null && costPrice !== '' ? parseFloat(costPrice) : null,
      wage: wage != null && wage !== '' ? parseFloat(wage) : null,
      sellingPrice: parseFloat(sellingPrice),
      taxRate: taxRate ? parseFloat(taxRate) : 0,
      discountPercentage: discountPercentage != null && discountPercentage !== '' ? parseFloat(discountPercentage) : 0,
      discountFixedPrice: discountFixedPrice != null && discountFixedPrice !== '' ? parseFloat(discountFixedPrice) : null,
      unit: unit || 'pcs',
      baseUnitId: baseUnitId || null,
      minStockLevel: minStockLevel != null && minStockLevel !== '' ? parseInt(minStockLevel, 10) : 0,
      isActive: isActive !== undefined ? isActive : true,
      image: image || null
    });

    // Generate barcode image
    const barcodeImagePath = await generateBarcodeImage(finalBarcode, name, sellingPrice);

    // Update the product record with the barcode image path
    await newProduct.update({ 
      barcodeImagePath: barcodeImagePath 
    });



    return {
      success: true,
      message: 'Product created successfully with barcode',
      data: {
        ...newProduct.toJSON(),
        barcodeImagePath
      }
    };
  } catch (error) {
    console.error('Error creating product with barcode:', error);
    return {
      success: false,
      message: error.message || 'Error creating product with barcode'
    };
  }
};

/**
 * Generates a barcode image and saves it to file
 * @param {string} barcode - The barcode string to generate
 * @param {string} productName - Product name to include in image
 * @param {number} price - Product price to include in image
 * @returns {Promise<string>} Path to the generated barcode image
 */
const generateBarcodeImage = async (barcode, productName, price) => {
  try {
    // Ensure uploads directory exists
    const uploadDir = path.join(__dirname, '..', 'uploads');
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }

    // Create an HTML-based representation of the barcode
    const htmlContent = `
<!DOCTYPE html>
<html>
<head>
  <style>
    body { font-family: Arial, sans-serif; margin: 0; padding: 10px; text-align: center; }
    .product-info { margin-bottom: 10px; }
    .product-name { font-weight: bold; font-size: 14px; }
    .product-price { font-size: 14px; margin: 5px 0; }
    .barcode-text { font-family: monospace; font-size: 12px; margin-top: 5px; }
  </style>
</head>
<body>
  <div class="product-info">
    <div class="product-name">${productName}</div>
    <div class="product-price">$${parseFloat(price).toFixed(2)}</div>
  </div>
  <div id="barcode-container" style="margin: 10px auto; width: fit-content;">
    <canvas id="barcode-canvas"></canvas>
  </div>
  <div class="barcode-text">${barcode}</div>
  
  <script src="https://cdn.jsdelivr.net/npm/jsbarcode@3.11.6/dist/barcodes/JsBarcode.all.min.js"></script>
  <script>
    // This script will run on the client side to generate the barcode
    if (typeof JsBarcode !== 'undefined') {
      JsBarcode('#barcode-canvas', '${barcode}', {
        format: 'CODE128',
        width: 1.5,
        height: 40,
        displayValue: false,
        fontOptions: '',
        font: 'monospace',
        textAlign: 'center',
        textBaseline: 'middle',
        fontSize: 12
      });
    }
  </script>
</body>
</html>`;

    // Create a unique filename
    const fileName = `barcode-${Date.now()}-${Math.random().toString(36).substr(2, 9)}.html`;
    const filePath = path.join(uploadDir, fileName);

    // Write the HTML to file
    fs.writeFileSync(filePath, htmlContent);

    return `/uploads/${fileName}`;
  } catch (error) {
    console.error('Error generating barcode image:', error);
    throw error;
  }
};



/**
 * Prints a barcode label to a thermal printer
 * @param {string} imagePath - Path to the barcode image
 * @param {string} productName - Product name to print
 * @param {number} price - Product price to print
 * @returns {Promise<boolean>} True if printing succeeded, false otherwise
 */
const printBarcodeLabel = async (imagePath, productName, price) => {
  try {
    // Delegate to the thermalPrinter module
    return await thermalPrintLabel(imagePath, productName, price);
  } catch (error) {
    console.error('Error in printBarcodeLabel:', error);
    return false;
  }
};

/**
 * Creates a product with barcode and prints the label
 * @param {Object} productData - Product details
 * @returns {Promise<Object>} Result of the operation
 */
const createProductWithBarcodeAndPrint = async (productData) => {
  try {
    // Create product with barcode
    const createResult = await createProductWithBarcode(productData);
    
    if (!createResult.success) {
      return createResult;
    }

    const product = createResult.data;
    
    // Print the barcode label
    const printSuccess = await printBarcodeLabel(
      product.barcodeImagePath, 
      product.name, 
      product.sellingPrice
    );

    return {
      ...createResult,
      printSuccess
    };
  } catch (error) {
    console.error('Error in createProductWithBarcodeAndPrint:', error);
    return {
      success: false,
      message: error.message || 'Error creating product with barcode and printing'
    };
  }
};

module.exports = {
  createProductWithBarcode,
  createProductWithBarcodeAndPrint,
  generateUniqueBarcode,
  generateUniqueBarcodeAsync,
  generateBarcodeImage,
  printBarcodeLabel,
  barcodeExists
};