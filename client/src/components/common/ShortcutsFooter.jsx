import React from 'react';

const ShortcutsFooter = ({ shortcuts = [], footerContent = null }) => (
  <div className="shortcuts-footer">
    <div className="shortcuts-content">
      <div className="shortcuts-list">
        {shortcuts.map((item, i) => (
          <span key={i} className="shortcut-group">
            <kbd className="shortcut-tag">{item.key}</kbd> {item.label}
          </span>
        ))}
      </div>
      {footerContent != null && (
        <div style={{ textAlign: 'center', marginTop: '8px' }}>{footerContent}</div>
      )}
    </div>
  </div>
);

export default ShortcutsFooter;
