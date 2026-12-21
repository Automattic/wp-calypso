import { InputControl, TextareaControl } from '@wordpress/ui';
import { z } from 'zod';
import { useFieldProps } from '../hooks/use-field-props';
import { createInputImplementation, useInputValue } from '../hooks/use-input-value';
import { ChecksSchema, StringValueSchema } from '../utils/schemas';

export const TextField = createInputImplementation(
	{
		name: 'TextField',
		schema: z.object( {
			label: StringValueSchema,
			value: StringValueSchema.optional(),
			placeholder: StringValueSchema.optional(),
			variant: z.enum( [ 'shortText', 'longText', 'number', 'obscured' ] ).optional(),
			'@checks': ChecksSchema,
		} ),
	},
	( { props } ) => {
		const [ value, setValue ] = useInputValue( props.value, props.setValue, '' );
		const { fieldProps, touch } = useFieldProps( props.validationErrors );

		const inputProps = {
			...fieldProps,
			label: props.label,
			placeholder: props.placeholder,
			value,
			onValueChange: setValue,
			onBlur: touch,
		};

		let type: 'number' | 'text' | 'password' = props.variant === 'number' ? 'number' : 'text';

		if ( props.variant === 'obscured' ) {
			type = 'password';
		}

		return props.variant === 'longText' ? (
			<TextareaControl { ...inputProps } />
		) : (
			<InputControl { ...inputProps } type={ type } />
		);
	}
);
