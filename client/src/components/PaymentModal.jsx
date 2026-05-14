import React, { useState, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { formatCurrency } from '../utils/currency';
import { useSettings } from '../context/SettingsContext';

const inputStyle = {
    width: '100%',
    padding: '12px 14px',
    fontSize: '15px',
    border: '2px solid var(--border-light)',
    borderRadius: '8px',
    boxSizing: 'border-box',
    background: 'var(--bg-card)',
    color: 'var(--text-main)'
};

const PaymentModal = ({
    isOpen,
    onClose,
    onConfirm,
    totalAmount,
    currency = 'USD',
    paymentMethod = 'cash',
    initialNextServiceKm = '',
    initialNextServiceDate = ''
}) => {
    const { t } = useTranslation();
    const { settings } = useSettings();
    const uiLabels = settings?.uiLabels && typeof settings.uiLabels === 'object' ? settings.uiLabels : {};
    const uiVisibility = settings?.uiVisibility && typeof settings.uiVisibility === 'object' ? settings.uiVisibility : {};
    const showNextServiceDate = uiVisibility?.payment?.nextServiceDate !== false;
    const showNextServiceKm = uiVisibility?.payment?.nextServiceKm !== false;
    const [tenderedAmount, setTenderedAmount] = useState('');
    const [change, setChange] = useState(0);
    const [nextServiceDate, setNextServiceDate] = useState('');
    const [nextServiceKm, setNextServiceKm] = useState('');
    const inputRef = useRef(null);

    useEffect(() => {
        const tendered = parseFloat(tenderedAmount) || 0;
        const changeAmount = tendered - totalAmount;
        setChange(changeAmount);
    }, [tenderedAmount, totalAmount]);

    useEffect(() => {
        if (isOpen) {
            setTenderedAmount(totalAmount.toString());
            setNextServiceDate(initialNextServiceDate || '');
            setNextServiceKm(initialNextServiceKm === null || initialNextServiceKm === undefined ? '' : String(initialNextServiceKm));
            setTimeout(() => inputRef.current?.focus(), 120);
            setTimeout(() => inputRef.current?.select(), 180);
        }
    }, [isOpen, totalAmount, initialNextServiceKm, initialNextServiceDate]);

    const handleConfirm = () => {
        const tendered = parseFloat(tenderedAmount) || 0;

        if (paymentMethod === 'cash' && tendered < totalAmount) {
            alert(`${t('payment.insufficient')}: ${formatCurrency(totalAmount, currency)}`);
            return;
        }

        onConfirm({
            tenderedAmount: tendered,
            change: Math.max(0, tendered - totalAmount),
            nextServiceDate: nextServiceDate || null,
            nextServiceKm: nextServiceKm ? Number(nextServiceKm) : null,
        });
    };

    const handleKeyDown = (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            handleConfirm();
        } else if (e.key === 'Escape') {
            e.preventDefault();
            onClose();
        }
    };

    if (!isOpen) return null;

    return (
        <div
            className="modal-overlay"
            style={{
                position: 'fixed',
                top: 0,
                left: 0,
                right: 0,
                bottom: 0,
                backgroundColor: 'rgba(0, 0, 0, 0.7)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                zIndex: 9999
            }}
        >
            <div
                className="modal-content"
                style={{
                    backgroundColor: 'var(--bg-card)',
                    color: 'var(--text-main)',
                    borderRadius: '12px',
                    padding: '28px',
                    maxWidth: '560px',
                    width: '92%',
                    maxHeight: '92vh',
                    overflowY: 'auto',
                    boxShadow: 'var(--shadow-lg)',
                    position: 'relative'
                }}
            >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '20px' }}>
                    <h2 style={{ margin: 0, fontSize: '22px', fontWeight: '800', color: 'var(--text-main)' }}>
                        {t('payment.title')}
                    </h2>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Close"
                        style={{
                            background: 'var(--secondary)',
                            border: 'none',
                            width: '40px',
                            height: '40px',
                            borderRadius: '10px',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            color: 'var(--text-main)',
                            fontSize: '20px',
                            lineHeight: 1,
                            padding: 0
                        }}
                    >
                        ×
                    </button>
                </div>

                <div
                    style={{
                        backgroundColor: 'var(--secondary)',
                        padding: '16px',
                        borderRadius: '8px',
                        marginBottom: '16px',
                        textAlign: 'center'
                    }}
                >
                    <div style={{ fontSize: '13px', color: 'var(--text-muted)', marginBottom: '6px', fontWeight: '600' }}>
                        {t('payment.totalDue').toUpperCase()}
                    </div>
                    <div style={{ fontSize: '32px', fontWeight: '800', color: 'var(--text-main)' }}>
                        {formatCurrency(totalAmount, currency)}
                    </div>
                </div>

                <div
                    style={{
                        marginBottom: '16px',
                        padding: '10px',
                        backgroundColor: 'var(--primary-subtle)',
                        borderRadius: '6px',
                        textAlign: 'center'
                    }}
                >
                    <span style={{ fontSize: '13px', color: 'var(--primary)', fontWeight: '700' }}>
                        {t('payment.method').toUpperCase()}: {paymentMethod.toUpperCase()}
                    </span>
                </div>

                <div style={{ marginBottom: '18px' }}>
                    <label style={{ display: 'block', marginBottom: '8px', fontSize: '14px', fontWeight: '700', color: 'var(--text-main)' }}>
                        {t('payment.tendered')}
                    </label>
                    <input
                        ref={inputRef}
                        type="number"
                        step="0.01"
                        min={paymentMethod === 'cash' ? totalAmount : 0}
                        value={tenderedAmount}
                        onChange={(e) => setTenderedAmount(e.target.value)}
                        onKeyDown={handleKeyDown}
                        placeholder="0.00"
                        style={{
                            ...inputStyle,
                            padding: '14px',
                            fontSize: '22px',
                            fontWeight: '700',
                            textAlign: 'right'
                        }}
                    />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: (showNextServiceDate && showNextServiceKm) ? '1fr 1fr' : '1fr', gap: '12px', marginBottom: '18px' }}>
                    {showNextServiceDate && (
                    <div>
                        <label style={{ display: 'block', marginBottom: '8px', fontSize: '14px', fontWeight: '700', color: 'var(--text-main)' }}>
                            {uiLabels.nextServiceDate || 'Next service date'}
                        </label>
                        <input
                            type="date"
                            value={nextServiceDate}
                            onChange={(e) => setNextServiceDate(e.target.value)}
                            style={inputStyle}
                        />
                    </div>
                    )}
                    {showNextServiceKm && (
                    <div>
                        <label style={{ display: 'block', marginBottom: '8px', fontSize: '14px', fontWeight: '700', color: 'var(--text-main)' }}>
                            {uiLabels.nextServiceKm || 'Next service KM'}
                        </label>
                        <input
                            type="number"
                            min="0"
                            step="1"
                            value={nextServiceKm}
                            onChange={(e) => setNextServiceKm(e.target.value)}
                            placeholder="0"
                            style={inputStyle}
                        />
                    </div>
                    )}
                </div>

                <div
                    style={{
                        backgroundColor: change >= 0 ? 'var(--primary-subtle)' : 'var(--danger)',
                        padding: '16px',
                        borderRadius: '8px',
                        marginBottom: '20px',
                        textAlign: 'center',
                        color: change >= 0 ? 'var(--text-main)' : '#fff'
                    }}
                >
                    <div style={{ fontSize: '13px', color: 'inherit', marginBottom: '6px', fontWeight: '600', opacity: 0.9 }}>
                        {change >= 0 ? t('payment.changeReturn').toUpperCase() : t('payment.insufficient').toUpperCase()}
                    </div>
                    <div style={{ fontSize: '28px', fontWeight: '800', color: 'inherit' }}>
                        {formatCurrency(Math.abs(change), currency)}
                    </div>
                </div>

                <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                    <button
                        type="button"
                        onClick={onClose}
                        style={{
                            padding: '14px 20px',
                            fontSize: '16px',
                            fontWeight: '700',
                            backgroundColor: 'var(--secondary)',
                            color: 'var(--text-main)',
                            border: 'none',
                            borderRadius: '8px',
                            cursor: 'pointer',
                            width: 'auto',
                            minWidth: 'min-content'
                        }}
                    >
                        {t('payment.cancel')}
                    </button>
                    <button
                        type="button"
                        onClick={handleConfirm}
                        style={{
                            padding: '14px 20px',
                            fontSize: '16px',
                            fontWeight: '700',
                            backgroundColor: 'var(--success)',
                            color: '#fff',
                            border: 'none',
                            borderRadius: '8px',
                            cursor: 'pointer',
                            width: 'auto',
                            minWidth: 'min-content'
                        }}
                    >
                        {t('payment.confirm')}
                    </button>
                </div>
            </div>
        </div>
    );
};

export default PaymentModal;
