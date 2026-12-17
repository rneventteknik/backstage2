import React, { InputHTMLAttributes, useState } from 'react';
import { FormControlProps } from 'react-bootstrap';
import currency from 'currency.js';
import { FormNumberFieldWithoutScroll } from './FormNumberFieldWithoutScroll';

type Props = Omit<FormControlProps & InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> & {
    value: currency | null | undefined;
    onChange: (value: currency) => void;
};

// A number input reports partial input such as "12." or "-" as "" with validity.badInput set. Parsing that and
// writing it back would replace what the user is typing with 0, so the typed text is kept in local state, and
// while the input is partial the field is left alone and the parent keeps the last complete value.
export const FormCurrencyField: React.FC<Props> = ({ value, onChange, ...props }: Props) => {
    const [text, setText] = useState(value?.value.toString() ?? '');
    // The value from props when the input became partial, so that a change from outside the field is still shown.
    const [valueWhenPartial, setValueWhenPartial] = useState<number | null>(null);

    const currentValue = value?.value ?? 0;
    const getDisplayedText = () => {
        if (valueWhenPartial === currentValue) {
            return '';
        }
        // Show the value from props if it has been changed from outside this field, e.g. by selecting another price.
        return currency(text).value === currentValue ? text : (value?.value.toString() ?? '');
    };

    return (
        <FormNumberFieldWithoutScroll
            {...props}
            value={getDisplayedText()}
            // React skips onChange when the reported value stays "", e.g. when partial input is deleted, so every
            // input event is handled here and onChange is only set to mark the field as controlled.
            onInput={(e: React.FormEvent<HTMLInputElement>) => {
                const input = e.currentTarget;
                if (input.validity.badInput) {
                    setValueWhenPartial(currentValue);
                    return;
                }
                setValueWhenPartial(null);
                setText(input.value);
                onChange(currency(input.value));
            }}
            onChange={() => undefined}
        />
    );
};
