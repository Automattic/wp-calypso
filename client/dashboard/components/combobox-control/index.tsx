import { __ } from '@wordpress/i18n';
import { search } from '@wordpress/icons';
import { Combobox, Field, Icon, Input, InputLayout, Spinner } from '@wordpress/ui';
import type { ReactNode } from 'react';

type Option = {
	label: string;
	value: string;
};

type ComboboxControlProps< T extends Option > = {
	label: string;
	value: string | undefined;
	options: T[];
	renderOption?: ( option: T ) => ReactNode;
	// Only an explicit reset emits an empty value. Deleting the search text keeps the selection.
	allowReset?: boolean;
	disabled?: boolean;
	hideLabelFromVision?: boolean;
	isLoading?: boolean;
	itemClassName?: string;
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
export default function ComboboxControl< T extends Option >( {
	label,
	value,
	options,
	onChange,
	itemClassName,
	help,
	placeholder,
	renderOption,
	allowReset = false,
	disabled,
	hideLabelFromVision,
	isLoading,
}: ComboboxControlProps< T > ) {
	const selectedOption = options.find( ( option ) => option.value === value ) ?? null;
	const input =
		isLoading || allowReset ? (
			<Input
				prefix={
					<InputLayout.Slot padding="minimal">
						<Icon icon={ search } />
					</InputLayout.Slot>
				}
				suffix={
					<InputLayout.Slot padding="minimal">
						{ isLoading ? (
							<Spinner />
						) : (
							<Combobox.Clear tabIndex={ 0 } aria-label={ __( 'Reset' ) } />
						) }
					</InputLayout.Slot>
				}
			/>
		) : undefined;

	return (
		<Field.Root>
			<Field.Label hideFromVision={ hideLabelFromVision }>{ label }</Field.Label>
			<Combobox.Root
				items={ options }
				disabled={ disabled || isLoading }
				value={ selectedOption }
				onValueChange={ ( option, { reason } ) => {
					if ( option ) {
						onChange( option.value );
					} else if ( allowReset && reason === 'clear-press' ) {
						onChange( '' );
					}
				} }
				autoHighlight
			>
				<Combobox.InputGroup>
					<Combobox.Input
						placeholder={ placeholder }
						render={ input }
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
								{ ( option: T ) => (
									<Combobox.Item
										key={ option.value }
										className={ itemClassName }
										value={ option }
										style={ { alignItems: 'center' } }
									>
										<Combobox.ItemLabel>
											{ renderOption ? renderOption( option ) : option.label }
										</Combobox.ItemLabel>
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
