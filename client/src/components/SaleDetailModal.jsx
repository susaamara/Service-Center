import React, { useState, useEffect } from 'react';
import ReceiptPrinter from './ReceiptPrinter';
import { put } from '../utils/api';
import { useTranslation } from 'react-i18next';

const SaleDetailModal = ({ isOpen, onClose, sale, onUpdate, settings }) => {
    const { t } = useTranslation();
    const [items, setItems] = useState([]);
    const [isEditing, setIsEditing] = useState(false);
    const [showReceipt, setShowReceipt] = useState(false);
    const [isPrinting, setIsPrinting] = useState(false);

    useEffect(() => {
        if (sale) {
            // Unify items source: live sales use .items, dummy use .payload.items (or items if mapped)
            const sourceItems = sale.items || sale.payload?.items || [];
            setItems(sourceItems.map(item => ({
                ...item,
                productId: item.productId || item.id,
                quantity: item.quantity,
                unitPrice: item.unitPrice || item.price,
                name: item.product?.name || item.name || 'Unknown'
            })));
        }
    }, [sale]);

    // Keyboard Shortcuts
    useEffect(() => {
        if (!isOpen) return;
        const handleKeyDown = (e) => {
            if (e.key === 'Escape') {
                if (showReceipt) setShowReceipt(false);
                else if (isEditing) setIsEditing(false);
                else onClose();
            }
            // Print shortcut (P)
            if (e.key.toLowerCase() === 'p' && !isEditing && !showReceipt) {
                e.preventDefault();
                handlePrint();
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isOpen, isEditing, showReceipt, onClose]);

    if (!isOpen || !sale) return null;

    const handleUpdateQuantity = (index, newQty) => {
        const newItems = [...items];
        newItems[index].quantity = Math.max(1, parseInt(newQty) || 1);
        setItems(newItems);
    };

    const handleRemoveItem = (index) => {
        if (items.length <= 1) {
            alert(t('detail.confirmRemove'));
            return;
        }
        setItems(items.filter((_, i) => i !== index));
    };

    const handleSave = async () => {
        try {
            const updateItems = items.map(item => ({
                productId: item.productId,
                quantity: item.quantity,
                unitPrice: item.unitPrice,
                discountAmount: item.discountAmount || item.discount || 0
            }));

            const endpoint = (sale.mode === 'DUMMY' || sale.type === 'dummy sales')
                ? `/dummy-transactions/${sale.id}`
                : `/sales/${sale.id}`;

            const response = await put(endpoint, {
                items: updateItems,
                // For dummy transactions, we might want to update the full payload
                ...(sale.mode === 'DUMMY' && {
                    payload: { ...sale.payload, items: updateItems },
                    totalAmount: updateItems.reduce((sum, i) => sum + (i.quantity * i.unitPrice) - i.discountAmount, 0)
                })
            });

            if (response.success) {
                onUpdate();
                setIsEditing(false);
                alert(t('detail.updated'));
            } else {
                alert(response.message || t('detail.updateError'));
            }
        } catch (error) {
            console.error('Error updating sale:', error);
            alert(t('detail.updateError'));
        }
    };

    const handlePrint = () => {
        setShowReceipt(true);
        setIsPrinting(true);
    };

    const businessInfo = {
        name: settings.storeName,
        address: settings.storeAddress,
        phone: settings.storePhone
    };

    return (
        <div className="modal-overlay" style={{ position: 'fixed', top: 0, left: 0, width: '100%', height: '100%', backgroundColor: 'rgba(0,0,0,0.6)', zIndex: 1100, display: 'flex', justifyContent: 'center', alignItems: 'center', backdropFilter: 'blur(4px)' }}>
            <div className="modal-content" style={{ backgroundColor: 'var(--bg-card)', borderRadius: 'var(--radius-lg)', width: '90%', maxWidth: '800px', maxHeight: '90vh', overflow: 'hidden', display: 'flex', flexDirection: 'column', boxShadow: 'var(--shadow-xl)' }}>

                {/* Modal Header */}
                <div style={{ padding: '1.5rem 2rem', borderBottom: '1px solid var(--border-light)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                        <h2 style={{ margin: 0, fontSize: '1.5rem', fontWeight: '800', color: 'var(--text-main)' }}>{t('detail.title')}</h2>
                        <p style={{ margin: '0.25rem 0 0 0', color: 'var(--text-muted)', fontSize: '0.875rem' }}>{t('detail.id')}: {sale.transactionId}</p>
                    </div>
                    <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: '1.5rem', cursor: 'pointer', color: 'var(--text-muted)' }}>&times;</button>
                </div>

                {/* Modal Body */}
                <div style={{ padding: '2rem', flex: 1, overflowY: 'auto' }}>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '2rem', marginBottom: '2rem' }}>
                        <div>
                            <p style={{ fontSize: '0.75rem', fontWeight: '800', color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '0.5rem' }}>{t('detail.dateTime')}</p>
                            <p style={{ fontSize: '1rem', fontWeight: '600', color: 'var(--text-main)' }}>{new Date(sale.createdAt).toLocaleString()}</p>
                        </div>
                        <div>
                            <p style={{ fontSize: '0.75rem', fontWeight: '800', color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '0.5rem' }}>{t('detail.cashier')}</p>
                            <p style={{ fontSize: '1rem', fontWeight: '600', color: 'var(--text-main)' }}>{sale.user?.username || 'System'}</p>
                        </div>
                        <div>
                            <p style={{ fontSize: '0.75rem', fontWeight: '800', color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '0.5rem' }}>{t('detail.status')}</p>
                            <span style={{ padding: '0.25rem 0.75rem', borderRadius: 'var(--radius-full)', fontSize: '0.75rem', fontWeight: '800', backgroundColor: sale.status === 'completed' ? 'hsl(150, 80%, 95%)' : '#fee2e2', color: sale.status === 'completed' ? 'var(--success)' : 'var(--danger)' }}>
                                {sale.status?.toUpperCase()}
                            </span>
                        </div>
                    </div>

                    <table className="modern-table">
                        <thead>
                            <tr>
                                <th style={{ textAlign: 'left' }}>{t('detail.product')}</th>
                                <th style={{ textAlign: 'center' }}>{t('detail.qty')}</th>
                                <th style={{ textAlign: 'right' }}>{t('detail.price')}</th>
                                <th style={{ textAlign: 'right' }}>{t('detail.total')}</th>
                                {isEditing && <th>{t('detail.actions')}</th>}
                            </tr>
                        </thead>
                        <tbody>
                            {items.map((item, index) => (
                                <tr key={index}>
                                    <td>{item.name}</td>
                                    <td style={{ textAlign: 'center' }}>
                                        {isEditing ? (
                                            <input
                                                type="number"
                                                value={item.quantity}
                                                onChange={(e) => handleUpdateQuantity(index, e.target.value)}
                                                style={{ width: '60px', padding: '4px', textAlign: 'center' }}
                                            />
                                        ) : item.quantity}
                                    </td>
                                    <td style={{ textAlign: 'right' }}>{settings.currency === 'USD' ? '$' : ''}{Number(item.unitPrice).toFixed(2)}</td>
                                    <td style={{ textAlign: 'right', fontWeight: '700' }}>{settings.currency === 'USD' ? '$' : ''}{(item.quantity * item.unitPrice).toFixed(2)}</td>
                                    {isEditing && (
                                        <td style={{ textAlign: 'center' }}>
                                            <button onClick={() => handleRemoveItem(index)} style={{ color: 'var(--danger)', border: 'none', background: 'none', cursor: 'pointer' }}>{t('detail.remove')}</button>
                                        </td>
                                    )}
                                </tr>
                            ))}
                        </tbody>
                        <tfoot>
                            <tr>
                                <td colSpan={isEditing ? 4 : 3} style={{ textAlign: 'right', fontWeight: '800', padding: '1.5rem 1rem' }}>{t('detail.netTotal')}</td>
                                <td style={{ textAlign: 'right', fontWeight: '900', color: 'var(--primary)', fontSize: '1.25rem', padding: '1.5rem 1rem' }}>
                                    {settings.currency === 'USD' ? '$' : ''}
                                    {items.reduce((sum, item) => sum + (item.quantity * item.unitPrice), 0).toFixed(2)}
                                </td>
                            </tr>
                        </tfoot>
                    </table>
                </div>

                {/* Modal Footer */}
                <div style={{ padding: '1.5rem 2rem', borderTop: '1px solid var(--border-light)', backgroundColor: 'var(--bg-main)', display: 'flex', justifyContent: 'flex-end', gap: '1rem' }}>
                    <button onClick={handlePrint} className="modal-button secondary">{t('detail.reprint')}</button>
                    {sale.status !== 'void' && (
                        isEditing ? (
                            <>
                                <button onClick={() => setIsEditing(false)} className="modal-button secondary">{t('detail.cancel')}</button>
                                <button onClick={handleSave} className="modal-button primary">{t('detail.save')}</button>
                            </>
                        ) : (
                            <button onClick={() => setIsEditing(true)} className="modal-button primary">{t('detail.edit')}</button>
                        )
                    )}
                    <button onClick={onClose} className="modal-button secondary">{t('detail.close')}</button>
                </div>
            </div>

            {showReceipt && (
                <div className="modal-overlay" style={{ position: 'fixed', top: 0, left: 0, width: '100%', height: '100%', backgroundColor: 'rgba(0,0,0,0.5)', zIndex: 1200, display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
                    <div className="receipt-modal" style={{ backgroundColor: 'var(--bg-card)', color: 'var(--text-main)', padding: '20px', borderRadius: 'var(--radius-lg)', maxWidth: '400px', width: '90%', border: '1px solid var(--border-light)' }}>
                        <ReceiptPrinter
                            saleData={sale}
                            businessInfo={businessInfo}
                            currency={settings.currency}
                            isPrinting={isPrinting}
                            onPrintComplete={() => { setIsPrinting(false); setShowReceipt(false); }}
                        />
                        <button onClick={() => setShowReceipt(false)} style={{ width: '100%', padding: '8px', marginTop: '10px' }} className="modal-button secondary">{t('detail.close')}</button>
                    </div>
                </div>
            )}
        </div>
    );
};

export default SaleDetailModal;
