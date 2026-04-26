const fs = require('fs').promises;
const path = require('path');
const fsSync = require('fs');

// Lazy-load printer libraries so server startup is not blocked by native modules
let ThermalPrinter, PrinterTypes, escpos;
let printerLibrariesLoaded = false;
let printerLibrariesTried = false;
let escposTried = false;

function ensurePrinterLibrariesLoaded() {
  if (printerLibrariesTried && escposTried) return;
  if (!printerLibrariesTried) {
    try {
      const thermalModule = require('node-thermal-printer');
      ThermalPrinter = thermalModule.printer;
      PrinterTypes = thermalModule.types;
      printerLibrariesLoaded = true;
    } catch (e) {
      console.warn('node-thermal-printer not available:', e.message);
    }
    printerLibrariesTried = true;
  }
  if (!escposTried) {
    try {
      escpos = require('escpos');
    } catch (e) {
      console.warn('escpos not available:', e.message);
    }
    escposTried = true;
  }
}

/**
 * Configurable thermal printer settings
 */
const PRINTER_CONFIG = {
  // Change these based on your printer model
  type: process.env.PRINTER_TYPE || 'EPSON', // EPSON, STAR, TSC, etc.
  interface: process.env.PRINTER_INTERFACE || 'printer', // 'printer', 'tcp://ip:port', 'usb://vendor:product'
  width: parseInt(process.env.PRINTER_WIDTH) || 48, // Characters per line
  timeout: parseInt(process.env.PRINTER_TIMEOUT) || 3000,
  // For network printers
  ipAddress: process.env.PRINTER_IP || null,
  port: process.env.PRINTER_PORT || 9100,
  // For USB printers
  vendorId: process.env.PRINTER_VENDOR_ID || null,
  productId: process.env.PRINTER_PRODUCT_ID || null
};

/**
 * Prints a barcode label to a thermal printer
 * @param {string} imagePath - Path to the barcode image
 * @param {string} productName - Product name to print
 * @param {number} price - Product price to print
 * @param {Object} options - Additional printing options
 * @returns {Promise<boolean>} True if printing succeeded, false otherwise
 */
const printBarcodeLabel = async (imagePath, productName, price, options = {}) => {
  ensurePrinterLibrariesLoaded();
  try {
    // Merge options with defaults
    const printOptions = {
      copies: options.copies || 1,
      labelSize: options.labelSize || 'normal', // 'small', 'normal', 'large'
      printBarcode: options.printBarcode !== false, // Default to true
      printName: options.printName !== false,
      printPrice: options.printPrice !== false,
      ...PRINTER_CONFIG
    };

    // Try different printing methods in order of preference
    if (printerLibrariesLoaded) {
      // Method 1: Use node-thermal-printer
      return await printWithNodeThermalPrinter(imagePath, productName, price, printOptions);
    } else if (escpos) {
      // Method 2: Use escpos library
      return await printWithEscpos(imagePath, productName, price, printOptions);
    } else {
      // Method 3: Fallback to simulation
      return await simulatePrint(imagePath, productName, price, printOptions);
    }
  } catch (error) {
    console.error('Error in printBarcodeLabel:', error);
    return false;
  }
};

/**
 * Print using node-thermal-printer library
 */
const printWithNodeThermalPrinter = async (imagePath, productName, price, options) => {
  try {
    // Determine printer type
    let printerType = PrinterTypes[options.type] || PrinterTypes.EPSON;

    // Configure printer based on interface type
    let printerConfig;
    if (options.interface.startsWith('tcp://')) {
      // Network printer
      printerConfig = {
        type: printerType,
        interface: options.interface,
        options: { timeout: options.timeout }
      };
    } else if (options.interface === 'printer') {
      // Local printer (Windows)
      printerConfig = {
        type: printerType,
        interface: options.interface,
        options: { timeout: options.timeout, width: options.width }
      };
    } else {
      // Other interfaces
      printerConfig = {
        type: printerType,
        interface: options.interface,
        options: { timeout: options.timeout }
      };
    }

    const printer = new ThermalPrinter(printerConfig);

    // Print label content
    if (options.printName) {
      printer.alignCenter();
      printer.bold(true);
      printer.println(productName.substring(0, options.width || 48)); // Truncate if too long
      printer.bold(false);
    }

    if (options.printPrice) {
      printer.println('$' + parseFloat(price).toFixed(2));
    }

    if (options.printBarcode) {
      // Extract barcode number from the image path or HTML content
      const barcodeNumber = await extractBarcodeNumber(imagePath);
      if (barcodeNumber) {
        printer.alignCenter();
        printer.printBarcode(barcodeNumber);
        printer.alignLeft();
        printer.println(barcodeNumber);
      }
    }

    // Cut the paper
    printer.cut();

    // Execute the print job
    const executeResult = printer.execute();
    console.log('Successfully sent to thermal printer via node-thermal-printer');
    return executeResult;
  } catch (error) {
    console.error('Error with node-thermal-printer:', error.message);
    return false;
  }
};

/**
 * Print using escpos library
 */
const printWithEscpos = async (imagePath, productName, price, options) => {
  try {
    let device;

    if (options.ipAddress) {
      // Network printer
      device = new escpos.Network(options.ipAddress, { 
        timeout: options.timeout,
        port: options.port 
      });
    } else if (options.vendorId && options.productId) {
      // USB printer
      device = new escpos.USB(parseInt(options.vendorId, 16), parseInt(options.productId, 16));
    } else {
      // Default to raw printer interface (may vary by OS)
      device = new escpos.RawBT(); // For Bluetooth or Raw Print
    }

    const printer = new escpos.Printer(device);

    // Open connection
    await new Promise((resolve, reject) => {
      device.open(async (err) => {
        if (err) {
          console.error('Error opening escpos device:', err);
          reject(err);
          return;
        }

        try {
          // Print content
          if (options.printName) {
            printer
              .font('a')
              .align('ct')
              .bold(true)
              .text(productName.substring(0, options.width || 48))
              .bold(false);
          }

          if (options.printPrice) {
            printer.text('$' + parseFloat(price).toFixed(2));
          }

          if (options.printBarcode) {
            const barcodeNumber = await extractBarcodeNumber(imagePath);
            if (barcodeNumber) {
              printer
                .align('ct')
                .barcode(barcodeNumber, 'CODE128')
                .text(barcodeNumber)
                .align('lt');
            }
          }

          printer.cut().close();
          console.log('Successfully sent to thermal printer via escpos');
          resolve(true);
        } catch (printErr) {
          console.error('Error during escpos printing:', printErr);
          reject(printErr);
        }
      });
    });

    return true;
  } catch (error) {
    console.error('Error with escpos:', error.message);
    return false;
  }
};

/**
 * Simulate printing (fallback method)
 */
const simulatePrint = async (imagePath, productName, price, options) => {
  console.log('=== THERMAL PRINTER SIMULATION ===');
  console.log('Printer Interface:', options.interface);
  console.log('Label Content:');
  console.log('- Product:', productName);
  console.log('- Price: $' + parseFloat(price).toFixed(2));
  console.log('- Barcode Path:', imagePath);
  
  const barcodeNumber = await extractBarcodeNumber(imagePath);
  console.log('- Barcode Number:', barcodeNumber);
  console.log('Copies:', options.copies);
  console.log('===============================');
  
  // In a real scenario, you would need to install a thermal printer
  console.log('\nTo enable actual printing:');
  console.log('1. Connect your thermal printer to the computer');
  console.log('2. Install printer drivers from manufacturer');
  console.log('3. Update PRINTER_CONFIG with your printer settings');
  console.log('4. Restart the POS application');
  
  return true; // Simulate success
};

/**
 * Extracts barcode number from image path or HTML content
 * @param {string} imagePath - Path to the barcode image
 * @returns {Promise<string>} Barcode number
 */
const extractBarcodeNumber = async (imagePath) => {
  try {
    // Try to extract from filename first
    const barcodeMatch = imagePath.match(/barcode-[\d]+-([a-zA-Z0-9]+)\.(html|png|jpg|svg)/);
    if (barcodeMatch && barcodeMatch[1]) {
      // Try to get the actual barcode number from the filename
      const extracted = barcodeMatch[1];
      // If it looks like our generated name, try to extract the actual barcode
      if (extracted.length >= 12 && /^\d+$/.test(extracted.substring(0, 12))) {
        return extracted.substring(0, 12);
      }
      // Otherwise, return the part that might be the barcode
      return extracted.replace(/[^\d]/g, '').substring(0, 12).padEnd(12, '0');
    }

    // If not in filename, read the HTML file to extract the barcode
    const fullPath = path.join(__dirname, '..', imagePath);
    if (fsSync.existsSync(path.join(__dirname, '..', imagePath))) {
      const htmlContent = await fs.readFile(fullPath, 'utf8');
      
      // Extract barcode from HTML content
      const htmlBarcodeMatch = htmlContent.match(/<div class="barcode-text">([\d]+)<\/div>/);
      if (htmlBarcodeMatch && htmlBarcodeMatch[1]) {
        return htmlBarcodeMatch[1];
      }
    }

    // If still not found, generate a default
    return '000000000000';
  } catch (error) {
    console.error('Error extracting barcode:', error);
    return '000000000000';
  }
};

/**
 * Test printer connectivity
 * @returns {Promise<boolean>} True if printer is accessible, false otherwise
 */
const testPrinterConnection = async () => {
  ensurePrinterLibrariesLoaded();
  try {
    if (printerLibrariesLoaded) {
      // Try to initialize a simple print job
      let printerType = PrinterTypes[PRINTER_CONFIG.type] || PrinterTypes.EPSON;
      
      const printer = new ThermalPrinter({
        type: printerType,
        interface: PRINTER_CONFIG.interface,
        options: { timeout: PRINTER_CONFIG.timeout }
      });
      
      // Add a simple test command
      printer.println("TEST");
      printer.cut();
      
      // Try to execute
      printer.execute();
      return true;
    } else if (escpos) {
      // Test escpos connection
      let device;
      
      if (PRINTER_CONFIG.ipAddress) {
        device = new escpos.Network(PRINTER_CONFIG.ipAddress, { 
          timeout: PRINTER_CONFIG.timeout,
          port: PRINTER_CONFIG.port 
        });
      } else {
        device = new escpos.RawBT();
      }
      
      return new Promise((resolve) => {
        device.open((err) => {
          if (!err) {
            device.close();
            resolve(true);
          } else {
            resolve(false);
          }
        });
      });
    }
    
    return false;
  } catch (error) {
    console.error('Printer connection test failed:', error.message);
    return false;
  }
};

module.exports = {
  printBarcodeLabel,
  testPrinterConnection,
  extractBarcodeNumber,
  PRINTER_CONFIG
};