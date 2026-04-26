/* eslint-disable no-restricted-globals */

self.onmessage = function (e) {
    const { type, data, options } = e.data;

    if (type === 'AGGREGATE_SALES') {
        const { sales, excludeDummy } = data;

        // Simulate heavy calculation
        let totalSales = 0;
        let totalTransactions = 0;
        let categoryBreakdown = {};
        let timeSeries = {};

        const filteredSales = sales.filter(sale => {
            // Data Integrity Check: Exclude Dummy Transactions if flag is set
            if (excludeDummy && (sale.mode === 'dummy' || sale.isDummy)) return false;
            return true;
        });

        filteredSales.forEach(sale => {
            totalSales += parseFloat(sale.netAmount || 0);
            totalTransactions++;

            // Time Series Aggregation (Hourly)
            const date = new Date(sale.createdAt);
            const hourKey = `${date.getHours()}:00`;

            if (!timeSeries[hourKey]) timeSeries[hourKey] = 0;
            timeSeries[hourKey] += parseFloat(sale.netAmount || 0);

            // Category Breakdown (assuming items are populated or passed differently)
            // This is a simplified example. Real processing would iterate items.
            (sale.items || []).forEach(item => {
                const cat = item.product?.category?.name || item.product?.category || 'Uncategorized';
                if (!categoryBreakdown[cat]) categoryBreakdown[cat] = 0;
                categoryBreakdown[cat] += parseFloat(item.totalPrice || 0);
            });
        });

        self.postMessage({
            type: 'AGGREGATION_COMPLETE',
            result: {
                totalSales,
                totalTransactions,
                timeSeries,
                categoryBreakdown,
                recordCount: filteredSales.length
            }
        });
    }
};
