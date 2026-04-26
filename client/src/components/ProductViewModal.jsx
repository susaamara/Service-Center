import React from 'react';
import { useTranslation } from 'react-i18next';
import { useSettings } from '../context/SettingsContext';
import { formatCurrency } from '../utils/currency';

/**
 * ProductViewModal - Read-only detailed view of a product.
 */
const ProductViewModal = ({ isOpen, onClose, product, onEdit }) => {
  const { t } = useTranslation();
  const { settings } = useSettings();

  if (!isOpen || !product) return null;

  const qty = product.inventory?.quantity ?? 0;
  const minLevel = product.minStockLevel ?? 0;
  const stockStatus = qty <= 0 ? 'out-of-stock' : qty <= minLevel ? 'low-stock' : 'in-stock';

  const statusColors = {
    'in-stock': { bg: '#dcfce7', color: '#166534' },
    'low-stock': { bg: '#fef3c7', color: '#92400e' },
    'out-of-stock': { bg: '#fee2e2', color: '#991b1b' }
  };
  const statusStyle = statusColors[stockStatus] || statusColors['in-stock'];

  const imageSrc = product.image
    ? (product.image.startsWith('http') ? product.image : `/uploads/${product.image}`)
    : null;

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal-container"
        style={{
          maxWidth: '560px',
          width: '95vw',
          borderRadius: '16px',
          overflow: 'hidden',
          boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)'
        }}
        onClick={e => e.stopPropagation()}
      >
        <div
          className="modal-header"
          style={{
            padding: '1.5rem 1.75rem',
            borderBottom: '1px solid var(--border-light)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            backgroundColor: 'var(--bg-card)'
          }}
        >
          <h2 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 700, color: 'var(--text-main)' }}>
            {t('products.viewProduct')}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="modal-close"
            style={{
              background: 'transparent',
              border: 'none',
              cursor: 'pointer',
              padding: '0.5rem',
              color: 'var(--text-muted)'
            }}
            aria-label="Close"
          >
            ×
          </button>
        </div>

        <div className="modal-body" style={{ padding: '1.75rem' }}>
          <div style={{ display: 'flex', gap: '1.5rem', marginBottom: '1.5rem' }}>
            <div
              style={{
                width: 80,
                height: 80,
                borderRadius: '50%',
                overflow: 'hidden',
                flexShrink: 0,
                backgroundColor: 'var(--bg-main)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}
            >
              {imageSrc ? (
                <img src={imageSrc} alt={product.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              ) : (
                <svg style={{ width: 40, height: 40, color: 'var(--text-muted)' }} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 8h14M5 8a2 2 0 110-4h14a2 2 0 110 4M5 8v10a2 2 0 002 2h10a2 2 0 002-2V8m-9 4h4" />
                </svg>
              )}
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <h3 style={{ margin: '0 0 0.5rem 0', fontSize: '1.125rem', fontWeight: 700, color: 'var(--text-main)' }}>
                {product.name}
              </h3>
              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '0.5rem' }}>
                {product.barcode && (
                  <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{t('products.barcode')}: {product.barcode}</span>
                )}
                {product.sku && (
                  <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{t('products.sku')}: {product.sku}</span>
                )}
              </div>
              <span
                style={{
                  display: 'inline-block',
                  padding: '4px 10px',
                  borderRadius: '9999px',
                  fontSize: '0.75rem',
                  fontWeight: 600,
                  backgroundColor: statusStyle.bg,
                  color: statusStyle.color
                }}
              >
                {stockStatus === 'in-stock' && t('products.inStock')}
                {stockStatus === 'low-stock' && t('products.lowStock')}
                {stockStatus === 'out-of-stock' && t('products.outOfStock')}
              </span>
              <span
                style={{
                  marginLeft: '8px',
                  display: 'inline-block',
                  padding: '4px 10px',
                  borderRadius: '9999px',
                  fontSize: '0.75rem',
                  fontWeight: 600,
                  backgroundColor: product.isActive ? '#dcfce7' : '#f3f4f6',
                  color: product.isActive ? '#166534' : '#6b7280'
                }}
              >
                {product.isActive ? t('products.active') : t('products.inactive')}
              </span>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', fontSize: '0.9rem' }}>
            <div>
              <span style={{ color: 'var(--text-muted)', display: 'block', marginBottom: '2px' }}>{t('products.costPrice')}</span>
              <span style={{ fontWeight: 600 }}>{formatCurrency(Number(product.costPrice || 0), settings.currency || 'USD')}</span>
            </div>
            <div>
              <span style={{ color: 'var(--text-muted)', display: 'block', marginBottom: '2px' }}>{t('products.sellingPrice')}</span>
              <span style={{ fontWeight: 700, color: 'var(--primary)' }}>{formatCurrency(Number(product.sellingPrice || 0), settings.currency || 'USD')}</span>
            </div>
            <div>
              <span style={{ color: 'var(--text-muted)', display: 'block', marginBottom: '2px' }}>{t('products.stock')}</span>
              <span style={{ fontWeight: 600 }}>{qty}</span>
            </div>
            <div>
              <span style={{ color: 'var(--text-muted)', display: 'block', marginBottom: '2px' }}>{t('products.discount')}</span>
              <span>
                {product.discountPercentage > 0
                  ? `${product.discountPercentage}%`
                  : product.discountFixedPrice > 0
                    ? formatCurrency(Number(product.discountFixedPrice), settings.currency || 'USD')
                    : '-'}
              </span>
            </div>
            <div style={{ gridColumn: '1 / -1' }}>
              <span style={{ color: 'var(--text-muted)', display: 'block', marginBottom: '2px' }}>{t('products.category')}</span>
              <span>{product.category?.name || product.categoryName || '-'}</span>
            </div>
            {product.description && (
              <div style={{ gridColumn: '1 / -1' }}>
                <span style={{ color: 'var(--text-muted)', display: 'block', marginBottom: '2px' }}>Description</span>
                <span style={{ fontSize: '0.875rem' }}>{product.description}</span>
              </div>
            )}
          </div>
        </div>

        <div
          className="modal-footer"
          style={{
            padding: '1rem 1.75rem',
            borderTop: '1px solid var(--border-light)',
            display: 'flex',
            justifyContent: 'flex-end',
            gap: '0.75rem',
            backgroundColor: 'var(--bg-main)'
          }}
        >
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            {t('common.close')}
          </button>
          <button type="button" className="btn btn-primary" onClick={() => { onEdit?.(product); onClose(); }}>
            {t('common.edit')}
          </button>
        </div>
      </div>
    </div>
  );
};

export default ProductViewModal;
