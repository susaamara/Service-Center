import { useState, useMemo } from 'react';

const useSmartSearch = (items, searchKeys) => {
    const [query, setQuery] = useState('');

    const filteredItems = useMemo(() => {
        if (!query) return items;

        const lowerQuery = query.toLowerCase();

        // For 100k items, this synchronous filter might be slow on older devices.
        // In a real "Antigravity" heavy app, we'd move this to a Web Worker.
        return items.filter(item => {
            return searchKeys.some(key => {
                const val = item[key];
                return val && String(val).toLowerCase().includes(lowerQuery);
            });
        });
    }, [items, query, searchKeys]);

    return {
        query,
        setQuery,
        filteredItems
    };
};

export default useSmartSearch;
