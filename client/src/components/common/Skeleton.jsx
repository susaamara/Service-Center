import React from 'react';

const Skeleton = ({
    width = '100%',
    height = '1rem',
    borderRadius = '4px',
    className = '',
    style = {}
}) => {
    return (
        <div
            className={`skeleton-loader ${className}`}
            style={{
                width,
                height,
                borderRadius,
                backgroundColor: 'rgba(255, 255, 255, 0.05)',
                position: 'relative',
                overflow: 'hidden',
                ...style
            }}
        >
            <div
                style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    height: '100%',
                    width: '100%',
                    background: 'linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.08), transparent)',
                    animation: 'shimmer 1.5s infinite',
                }}
            />
        </div>
    );
};

export default Skeleton;
