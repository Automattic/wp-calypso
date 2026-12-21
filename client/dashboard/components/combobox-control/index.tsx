import { __ } from '@wordpress/i18n';
import { Combobox, Field } from '@wordpress/ui';
import type { ReactNode } from 'react';

type Option = {
	label: string;
	value: string;
};

type ComboboxControlProps = {
	label: string;
	value: string | undefined;
	options: Option[];
	onChange: ( value: string ) => void;
	help?: ReactNode;
	placeholder?: string;
};

/**
 * Use for single selection when users should be able to type in the field
 * and filter results without moving the surrounding form.
 *
 * Keeps search inline like ComboboxControl from `@wordpress/components`
 * and floats the results over the form like SearchableSelectControl from `@wordpress/ui`.
 */
export default function ComboboxControl( {
	label,
	value,
	options,
	onChange,
	help,
	placeholder,
}: ComboboxControlProps ) {
	const selectedOption = options.find( ( option ) => option.value === value ) ?? null;

	return (
		<Field.Root>
			<Field.Label>{ label }</Field.Label>
			<Combobox.Root
				items={ options }
				value={ selectedOption }
				onValueChange={ ( option ) => {
					if ( option ) {
						onChange( option.value );
					}
				} }
				autoHighlight
			>
				<Combobox.InputGroup>
					<Combobox.Input
						placeholder={ placeholder }
						onFocus={ ( event ) => event.currentTarget.select() }
						onClick={ ( event ) => {
							if ( event.currentTarget.value === selectedOption?.label ) {
								event.currentTarget.select();
							}
						} }
					/>
				</Combobox.InputGroup>
				<Combobox.Popup>
					<Combobox.Empty>{ __( 'No results found.' ) }</Combobox.Empty>
					<Combobox.List>
						<Combobox.ListBody>
							<Combobox.Collection>
								{ ( option: Option ) => (
									<Combobox.Item key={ option.value } value={ option }>
										<Combobox.ItemLabel>{ option.label }</Combobox.ItemLabel>
									</Combobox.Item>
								) }
							</Combobox.Collection>
						</Combobox.ListBody>
					</Combobox.List>
				</Combobox.Popup>
			</Combobox.Root>
			{ help && <Field.Details>{ help }</Field.Details> }
		</Field.Root>
	);
}
