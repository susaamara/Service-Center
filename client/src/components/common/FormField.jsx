import React from 'react';
import './FormField.css';

/**
 * FormField component - Reusable form field with consistent styling
 * Provides theme-aware styling for all form inputs across the application
 * 
 * @param {string} label - Field label text
 * @param {string} type - Input type (text, number, select, textarea, etc.)
 * @param {string} name - Input name attribute
 * @param {any} value - Input value
 * @param {function} onChange - Change handler
 * @param {boolean} required - Whether field is required
 * @param {string} placeholder - Placeholder text
 * @param {string} error - Error message to display
 * @param {array} options - Options for select inputs [{value, label}]
 * @param {object} inputProps - Additional props to pass to input element
 * @param {string} helperText - Helper text to display below input
 */
const FormField = ({
    label,
    type = 'text',
    name,
    value,
    onChange,
    required = false,
    placeholder,
    error,
    options = [],
    inputProps = {},
    helperText,
    disabled = false
}) => {
    const renderInput = () => {
        const commonProps = {
            name,
            value: value || '',
            onChange,
            required,
            placeholder,
            disabled,
            className: `form-field-input ${error ? 'form-field-error' : ''}`,
            ...inputProps
        };

        switch (type) {
            case 'select':
                return (
                    <select {...commonProps}>
                        {placeholder && <option value="">{placeholder}</option>}
                        {options.map((option, index) => (
                            <option key={index} value={option.value}>
                                {option.label}
                            </option>
                        ))}
                    </select>
                );

            case 'textarea':
                return <textarea {...commonProps} rows={inputProps.rows || 3} />;

            case 'number':
                return (
                    <input
                        {...commonProps}
                        type="number"
                        step={inputProps.step || 'any'}
                    />
                );

            default:
                return <input {...commonProps} type={type} />;
        }
    };

    return (
        <div className="form-field-container">
            {label && (
                <label className="form-field-label">
                    {label}
                    {required && <span className="form-field-required">*</span>}
                </label>
            )}
            {renderInput()}
            {helperText && !error && (
                <span className="form-field-helper">{helperText}</span>
            )}
            {error && <span className="form-field-error-text">{error}</span>}
        </div>
    );
};

export default FormField;
