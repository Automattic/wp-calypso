import { FormTokenField } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { useMemo } from 'react';
import { useIntlLocale } from '../../../../app/locale';
import { getCountryOptions } from '../../utils/countries';
import { getListError, joinList, splitList } from '../../utils/list-values';
import FieldError from '../field-error';
import type { ClipboardEvent, ReactNode } from 'react';

interface ListFieldProps {
	label: string;
	help?: ReactNode;
	placeholder?: string;
	/**
	 * The values, separated by commas.
	 */
	value: string;
	/**
	 * An error from the server, or for an empty list. One about a value replaces it.
	 */
	error?: string;
	disabled?: boolean;
	getValueError: ( value: string ) => string | undefined;
	/**
	 * What to show and suggest for each value, when that's not the value itself.
	 */
	options?: { value: string; label: string }[];
	/**
	 * Turns what the user entered into the value to save.
	 */
	normalize?: ( text: string ) => string;
	onChange: ( value: string ) => void;
}

/**
 * Takes several values, and checks each one as it's added. A value that's wrong stays in
 * the field, marked, so that it can't get lost without notice.
 */
export default function ListField( {
	label,
	help,
	placeholder,
	value,
	error,
	disabled,
	getValueError,
	options,
	normalize = ( text ) => text,
	onChange,
}: ListFieldProps ) {
	const values = [ ...new Set( splitList( value ) ) ];
	const message = getListError( values, getValueError ) ?? error;

	const labels = new Map( options?.map( ( option ) => [ option.value, option.label ] ) );
	const getLabel = ( item: string ) => labels.get( item ) ?? item;
	const getValue = ( text: string ) => {
		const lower = text.toLocaleLowerCase();
		const option =
			options?.find( ( item ) => item.label === text ) ??
			options?.find(
				( item ) =>
					item.label.toLocaleLowerCase() === lower || item.value.toLocaleLowerCase() === lower
			);
		return option?.value ?? normalize( text );
	};

	const setValues = ( items: string[] ) => onChange( joinList( [ ...new Set( items ) ] ) );

	// The input drops line breaks, which would join a pasted column into one value.
	const onPaste = ( event: ClipboardEvent ) => {
		const text = event.clipboardData.getData( 'text' );
		if ( ! disabled && /[\r\n]/.test( text.trim() ) ) {
			event.preventDefault();
			setValues( [ ...values, ...splitList( text.replace( /\r/g, '\n' ) ).map( getValue ) ] );
		}
	};

	return (
		<div onPaste={ onPaste }>
			<FormTokenField
				label={ label }
				placeholder={ placeholder }
				value={ values.map( ( item ) => {
					const valueError = getValueError( item );
					return {
						value: getLabel( item ),
						...( valueError && { status: 'error' as const, title: valueError } ),
					};
				} ) }
				suggestions={ options?.map( ( option ) => option.label ) }
				maxSuggestions={ options?.length }
				help={
					message || help ? (
						<Stack direction="column" gap="xs" render={ <span /> }>
							{ help && <span>{ help }</span> }
							<FieldError as="span" message={ message } />
						</Stack>
					) : undefined
				}
				disabled={ disabled }
				tokenizeOnBlur
				onChange={ ( tokens ) =>
					setValues(
						tokens.map( ( token ) => getValue( typeof token === 'string' ? token : token.value ) )
					)
				}
				__experimentalExpandOnFocus={ !! options }
				__experimentalAutoSelectFirstMatch={ !! options }
				__next40pxDefaultSize
				__nextHasNoMarginBottom
			/>
		</div>
	);
}

/**
 * Countries, picked by name and saved as codes. A code that isn't in the list is shown as it is.
 */
export function CountryListField(
	props: Omit< ListFieldProps, 'options' | 'normalize' | 'help' | 'placeholder' >
) {
	const locale = useIntlLocale();
	const options = useMemo(
		() => getCountryOptions( locale ).map( ( { code, name } ) => ( { value: code, label: name } ) ),
		[ locale ]
	);
	return (
		<ListField
			{ ...props }
			options={ options }
			help={ __( 'Search by name.' ) }
			placeholder={ __( 'Search countries' ) }
		/>
	);
}
