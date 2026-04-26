module.exports = {
  up: async (queryInterface, Sequelize) => {
    // No schema change required: sales.type already exists as STRING.
    // This migration is intentionally a no-op, kept for deployment tracking.
    // If you use validations/enums at DB-level in future, update here.
    return Promise.resolve();
  },
  down: async () => Promise.resolve(),
};

