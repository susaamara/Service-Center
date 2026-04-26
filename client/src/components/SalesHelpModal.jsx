import React, { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

const SalesHelpModal = ({ isOpen, onClose }) => {
    const { t } = useTranslation();

    useEffect(() => {
        const handleKeyDown = (e) => {
            if (e.key === 'Escape') {
                onClose();
            }
        };
        if (isOpen) {
            window.addEventListener('keydown', handleKeyDown);
        }
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isOpen, onClose]);

    if (!isOpen) return null;

    return (
        <div className="modal-overlay" style={{
            position: 'fixed', top: 0, left: 0, width: '100%', height: '100%',
            backgroundColor: 'rgba(0,0,0,0.6)', zIndex: 1200,
            display: 'flex', justifyContent: 'center', alignItems: 'center',
            backdropFilter: 'blur(4px)'
        }}>
            <div className="modal-content" style={{
                backgroundColor: 'var(--bg-card)', borderRadius: 'var(--radius-lg)',
                width: '90%', maxWidth: '600px', maxHeight: '90vh',
                overflow: 'hidden', display: 'flex', flexDirection: 'column',
                boxShadow: 'var(--shadow-xl)', border: '1px solid var(--border-light)'
            }}>
                <div style={{ padding: '1.5rem', borderBottom: '1px solid var(--border-light)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', backgroundColor: 'var(--bg-main)' }}>
                    <h2 style={{ margin: 0, fontSize: '1.25rem', fontWeight: '700' }}>{t('help.title')}</h2>
                    <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: '1.5rem', cursor: 'pointer', color: 'var(--text-muted)' }}>&times;</button>
                </div>

                <div style={{ padding: '2rem', overflowY: 'auto' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>

                        <div style={{ display: 'flex', gap: '1rem' }}>
                            <div style={{ fontSize: '2rem', minWidth: '3rem', textAlign: 'center' }}>🔍</div>
                            <div>
                                <h3 style={{ margin: '0 0 0.5rem 0', fontSize: '1.1rem' }}>{t('help.step1')}</h3>
                                <p style={{ margin: 0, color: 'var(--text-muted)', lineHeight: '1.5' }}>{t('help.step1Desc')}</p>
                            </div>
                        </div>

                        <div style={{ display: 'flex', gap: '1rem' }}>
                            <div style={{ fontSize: '2rem', minWidth: '3rem', textAlign: 'center' }}>🛒</div>
                            <div>
                                <h3 style={{ margin: '0 0 0.5rem 0', fontSize: '1.1rem' }}>{t('help.step2')}</h3>
                                <p style={{ margin: 0, color: 'var(--text-muted)', lineHeight: '1.5' }}>{t('help.step2Desc')}</p>
                            </div>
                        </div>

                        <div style={{ display: 'flex', gap: '1rem' }}>
                            <div style={{ fontSize: '2rem', minWidth: '3rem', textAlign: 'center' }}>💳</div>
                            <div>
                                <h3 style={{ margin: '0 0 0.5rem 0', fontSize: '1.1rem' }}>{t('help.step3')}</h3>
                                <p style={{ margin: 0, color: 'var(--text-muted)', lineHeight: '1.5' }}>{t('help.step3Desc')}</p>
                            </div>
                        </div>

                        <div style={{ display: 'flex', gap: '1rem' }}>
                            <div style={{ fontSize: '2rem', minWidth: '3rem', textAlign: 'center' }}>✅</div>
                            <div>
                                <h3 style={{ margin: '0 0 0.5rem 0', fontSize: '1.1rem' }}>{t('help.step4')}</h3>
                                <p style={{ margin: 0, color: 'var(--text-muted)', lineHeight: '1.5' }}>{t('help.step4Desc')}</p>
                            </div>
                        </div>

                        <div style={{ marginTop: '1rem', padding: '1rem', backgroundColor: 'var(--bg-main)', borderRadius: 'var(--radius-md)' }}>
                            <h4 style={{ margin: '0 0 0.5rem 0', fontSize: '0.9rem', textTransform: 'uppercase', color: 'var(--text-muted)' }}>{t('help.shortcutsTitle')}</h4>
                            <div style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '0.5rem 1rem', fontSize: '0.9rem' }}>
                                <kbd>F2</kbd> <span>{t('shortcuts.search')}</span>
                                <kbd>F8</kbd> <span>{t('sales.quickItemF8')}</span>
                                <kbd>F10</kbd> <span>{t('sales.completeSale')}</span>
                                <kbd>Alt+H</kbd> <span>{t('sales.history')}</span>
                            </div>
                        </div>

                    </div>
                </div>

                <div style={{ padding: '1rem 1.5rem', borderTop: '1px solid var(--border-light)', backgroundColor: 'var(--bg-main)', textAlign: 'right' }}>
                    <button onClick={onClose} className="modal-button primary">{t('help.close')}</button>
                </div>
            </div>
        </div>
    );
};

export default SalesHelpModal;
