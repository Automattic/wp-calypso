import { TextControl } from '@wordpress/components';
import { Stack } from '@wordpress/ui';
import FieldError from '../field-error';

/**
 * A text field whose help and error both describe it to screen readers.
 */
export default function TextField( {
	label,
	help,
	placeholder,
	value,
	error,
	disabled,
	onChange,
}: {
	label: string;
	help?: string;
	placeholder?: string;
	value: string;
	error?: string;
	disabled?: boolean;
	onChange: ( value: string ) => void;
} ) {
	return (
		<TextControl
			label={ label }
			help={
				help || error ? (
					<Stack direction="column" gap="xs" render={ <span /> }>
						{ help && <span>{ help }</span> }
						<FieldError as="span" message={ error } />
					</Stack>
				) : undefined
			}
			placeholder={ placeholder }
			value={ value }
			disabled={ disabled }
			aria-invalid={ !! error }
			onChange={ onChange }
			__next40pxDefaultSize
			__nextHasNoMarginBottom
		/>
	);
}
