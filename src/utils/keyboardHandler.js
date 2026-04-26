// Keyboard event handler for POS system
class POSKeyboardHandler {
  constructor() {
    this.handlers = new Map();
    this.isActive = false;
    this.lastKeyPressTime = {};
    this.keyPressDelay = 300; // 300ms delay between key presses
  }

  // Initialize keyboard event listeners
  init() {
    if (this.isActive) return;
    
    document.addEventListener('keydown', this.handleKeyDown.bind(this));
    this.isActive = true;
  }

  // Clean up keyboard event listeners
  destroy() {
    if (!this.isActive) return;
    
    document.removeEventListener('keydown', this.handleKeyDown.bind(this));
    this.isActive = false;
  }

  // Register a handler for a specific key
  registerKey(key, callback, options = {}) {
    const keyConfig = {
      callback,
      preventDefault: options.preventDefault !== false, // Default to true
      condition: options.condition || (() => true), // Default to always execute
      description: options.description || ''
    };
    
    this.handlers.set(key.toLowerCase(), keyConfig);
  }

  // Unregister a handler for a specific key
  unregisterKey(key) {
    this.handlers.delete(key.toLowerCase());
  }

  // Handle keydown events
  handleKeyDown(event) {
    // Skip if modifier keys are pressed (Ctrl, Alt, Meta) unless specifically handled
    if (event.ctrlKey || event.altKey || event.metaKey) {
      return;
    }

    // Convert key to lowercase for consistent matching
    const key = event.key.toLowerCase();

    // Check if we have a handler for this key
    if (this.handlers.has(key)) {
      const handler = this.handlers.get(key);
      
      // Check if the condition is met
      if (handler.condition()) {
        // Debounce mechanism to prevent multiple rapid key presses
        const currentTime = Date.now();
        if (this.lastKeyPressTime[key] && 
            (currentTime - this.lastKeyPressTime[key]) < this.keyPressDelay) {
          return; // Ignore rapid key press
        }
        
        this.lastKeyPressTime[key] = currentTime;
        
        if (handler.preventDefault) {
          event.preventDefault();
        }
        
        // Execute the callback
        handler.callback(event);
      }
    }
  }

  // Get all registered shortcuts for display in help
  getShortcuts() {
    const shortcuts = [];
    for (const [key, config] of this.handlers) {
      if (config.description) {
        shortcuts.push({
          key: key.toUpperCase(),
          description: config.description
        });
      }
    }
    return shortcuts;
  }
}

// Create a singleton instance
const posKeyboardHandler = new POSKeyboardHandler();

// Predefined POS shortcuts
export const registerPOSShortcuts = (callbacks = {}) => {
  // F2: Search product by name
  posKeyboardHandler.registerKey('F2', callbacks.searchProduct || (() => {
    console.log('F2: Search Product Modal Opened');
    // This would typically open a search modal
  }), {
    description: 'Search product by name'
  });

  // F4: Edit selected row
  posKeyboardHandler.registerKey('F4', callbacks.editRow || (() => {
    console.log('F4: Edit Selected Row');
    // This would typically open an edit modal for the selected row
  }), {
    description: 'Edit selected row'
  });

  // F8: Add "Quick Product"
  posKeyboardHandler.registerKey('F8', callbacks.addQuickProduct || (() => {
    console.log('F8: Add Quick Product');
    // This would typically open a quick product modal
  }), {
    description: 'Add quick product'
  });

  // F10: Complete Sale and Print Receipt
  posKeyboardHandler.registerKey('F10', callbacks.completeSale || (() => {
    console.log('F10: Complete Sale and Print Receipt');
    // This would typically complete the current transaction
  }), {
    description: 'Complete sale and print receipt'
  });

  // ESC: Cancel/Clear transaction
  posKeyboardHandler.registerKey('Escape', callbacks.clearTransaction || (() => {
    console.log('ESC: Clear Transaction');
    // This would typically clear the current transaction
  }), {
    description: 'Cancel/clear transaction'
  });

  // Arrow Up: Navigate up in list
  posKeyboardHandler.registerKey('ArrowUp', callbacks.navigateUp || (() => {
    console.log('Arrow Up: Navigate up in list');
    // This would typically select the previous item in a list
  }), {
    description: 'Navigate up in list'
  });

  // Arrow Down: Navigate down in list
  posKeyboardHandler.registerKey('ArrowDown', callbacks.navigateDown || (() => {
    console.log('Arrow Down: Navigate down in list');
    // This would typically select the next item in a list
  }), {
    description: 'Navigate down in list'
  });

  // Enter: Confirm selection
  posKeyboardHandler.registerKey('Enter', callbacks.confirmSelection || (() => {
    console.log('Enter: Confirm selection');
    // This would typically confirm a selection or submit a form
  }), {
    description: 'Confirm selection'
  });

  // '+' key: Increase quantity
  posKeyboardHandler.registerKey('+', callbacks.increaseQuantity || (() => {
    console.log('+ key: Increase quantity');
    // This would typically increase the quantity of the selected item
  }), {
    description: 'Increase quantity'
  });

  // '-' key: Decrease quantity
  posKeyboardHandler.registerKey('-', callbacks.decreaseQuantity || (() => {
    console.log('- key: Decrease quantity');
    // This would typically decrease the quantity of the selected item
  }), {
    description: 'Decrease quantity'
  });

  // Alt + S: Focus barcode scanner
  posKeyboardHandler.registerKey('s', callbacks.focusScanner || (() => {
    console.log('Alt+S: Focus barcode scanner');
    // This would typically focus the barcode scanner input
  }), {
    condition: () => event.altKey,
    description: 'Focus barcode scanner'
  });
};

// Initialize the keyboard handler
export const initPOSKeyboardHandler = () => {
  posKeyboardHandler.init();
  return posKeyboardHandler;
};

// Destroy the keyboard handler
export const destroyPOSKeyboardHandler = () => {
  posKeyboardHandler.destroy();
};

// Get the keyboard handler instance
export const getPOSKeyboardHandler = () => {
  return posKeyboardHandler;
};

// Export the class for direct use if needed
export default POSKeyboardHandler;