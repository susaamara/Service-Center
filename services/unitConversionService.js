/**
 * Unit of Measurement (UOM) conversion service
 * Handles converting quantities between units (e.g. 1 Box -> 12 Pieces)
 */
const { UnitConversion } = require('../models');

/**
 * Convert quantity from one unit to another
 * @param {number} quantity - Amount to convert
 * @param {number} fromUnitId - Source unit ID
 * @param {number} toUnitId - Target unit ID
 * @returns {Promise<{ success: boolean, convertedQuantity?: number, message?: string }>}
 */
async function convert(quantity, fromUnitId, toUnitId) {
  if (fromUnitId === toUnitId) {
    return { success: true, convertedQuantity: Number(quantity) };
  }

  if (!quantity || isNaN(Number(quantity)) || Number(quantity) < 0) {
    return { success: false, message: 'Invalid quantity' };
  }

  const qty = parseFloat(quantity);

  try {
    const direct = await UnitConversion.findOne({
      where: { fromUnitId, toUnitId }
    });
    if (direct) {
      const result = qty * parseFloat(direct.conversionFactor);
      return { success: true, convertedQuantity: result };
    }

    const reverse = await UnitConversion.findOne({
      where: { fromUnitId: toUnitId, toUnitId: fromUnitId }
    });
    if (reverse) {
      const result = qty / parseFloat(reverse.conversionFactor);
      return { success: true, convertedQuantity: result };
    }

    return { success: false, message: `No conversion path between units ${fromUnitId} and ${toUnitId}` };
  } catch (err) {
    console.error('Unit conversion error:', err);
    return { success: false, message: err.message };
  }
}

async function convertToBase(quantity, fromUnitId, baseUnitId) {
  return convert(quantity, fromUnitId, baseUnitId);
}

async function convertFromBase(quantity, baseUnitId, toUnitId) {
  return convert(quantity, baseUnitId, toUnitId);
}

module.exports = {
  convert,
  convertToBase,
  convertFromBase
};
