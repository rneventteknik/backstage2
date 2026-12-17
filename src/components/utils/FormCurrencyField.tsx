import React, { InputHTMLAttributes, useState } from 'react';
import { FormControlProps } from 'react-bootstrap';
import currency from 'currency.js';
import { FormNumberFieldWithoutScroll } from './FormNumberFieldWithoutScroll';

type Props = Omit<FormControlProps & InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'onInput'> & {
    value: currency | null | undefined;
    onChange: (value: currency) => void;
};

// Parsed as a number first, since currency.js drops characters it doesn't understand and would read "1e5" as 15.
const parseNumberText = (text: string) => currency(text === '' ? 0 : Number(text));

// A number input can report partial input such as "12." or "-" as "" with validity.badInput set. Parsing that and
// writing it back would replace what the user is typing with 0, so the typed text is kept in local state, and while
// the input is partial the field is left alone and the parent keeps the last complete value. The input itself stays
// invalid, so a form that checks validity before saving rejects it.
export const FormCurrencyField: React.FC<Props> = ({ value, onChange, ...props }: Props) => {
    const [text, setText] = useState(value?.value.toString() ?? '');
    // The value from props when the input became partial. A price set from outside the field is a different object,
    // so it is shown even if it is equal to the value the field had.
    const [partialInputFor, setPartialInputFor] = useState<{ value: currency | null | undefined } | null>(null);

    const getDisplayedText = () => {
        if (partialInputFor && partialInputFor.value === value) {
            return '';
        }

        return parseNumberText(text).value === (value?.value ?? 0) ? text : (value?.value.toString() ?? '');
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
                    setPartialInputFor({ value });
                    return;
                }
                setPartialInputFor(null);
                setText(input.value);
                onChange(parseNumberText(input.value));
            }}
            onChange={() => undefined}
        />
    );
};
