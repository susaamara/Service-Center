import { useState, useEffect, useRef, useMemo } from 'react';

const useVirtualScroll = (items, itemHeight = 50, containerHeight = 600) => {
    const [scrollTop, setScrollTop] = useState(0);
    const containerRef = useRef(null);

    const totalHeight = items.length * itemHeight;

    // Calculate visible range
    const startIndex = Math.max(0, Math.floor(scrollTop / itemHeight) - 5); // 5 items buffer
    const visibleCount = Math.ceil(containerHeight / itemHeight) + 10; // 10 items buffer
    const endIndex = Math.min(items.length, startIndex + visibleCount);

    const visibleItems = useMemo(() => {
        return items.slice(startIndex, endIndex).map((item, index) => ({
            ...item,
            virtualIndex: startIndex + index,
            style: {
                position: 'absolute',
                top: (startIndex + index) * itemHeight,
                left: 0,
                width: '100%',
                height: itemHeight,
            },
        }));
    }, [items, startIndex, endIndex, itemHeight]);

    const onScroll = (e) => {
        setScrollTop(e.currentTarget.scrollTop);
    };

    return {
        containerRef,
        onScroll,
        totalHeight,
        visibleItems,
    };
};

export default useVirtualScroll;
