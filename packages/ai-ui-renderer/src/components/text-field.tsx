import { createComponentImplementation } from '@a2ui/react';
import { InputControl, TextareaControl } from '@wordpress/ui';
import { z } from 'zod';
import { useFieldProps } from '../hooks/use-field-props';
import { useInputValue } from '../hooks/use-input-value';
import { ChecksSchema, StringValueSchema } from '../utils/schemas';

export const TextField = createComponentImplementation(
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
		const [ value, onChange ] = useInputValue( props.value ?? '', props.setValue );
		const { fieldProps, touch } = useFieldProps( props.validationErrors );

		const inputProps = {
			...fieldProps,
			label: props.label,
			placeholder: props.placeholder,
			value,
			onValueChange: onChange,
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
