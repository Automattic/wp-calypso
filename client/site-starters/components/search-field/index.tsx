import { VisuallyHidden } from '@wordpress/components';
import { useId } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { Icon, search } from '@wordpress/icons';
import clsx from 'clsx';

import './style.scss';

type SearchFieldProps = {
	className?: string;
	name?: string;
} & (
	| { value: string; onChange: ( value: string ) => void; defaultValue?: never }
	| { value?: never; onChange?: never; defaultValue?: string }
);

/**
 * The rounded "Search starter projects" field, on the gallery and in the site header.
 */
export function SearchField( {
	className,
	name,
	value,
	onChange,
	defaultValue,
}: SearchFieldProps ) {
	const id = useId();

	return (
		<div className={ clsx( 'site-starters-search-field', className ) }>
			<VisuallyHidden as="label" htmlFor={ id }>
				{ __( 'Search starter projects' ) }
			</VisuallyHidden>
			<Icon icon={ search } size={ 20 } />
			<input
				id={ id }
				name={ name }
				type="search"
				value={ value }
				defaultValue={ defaultValue }
				onChange={ onChange ? ( event ) => onChange( event.target.value ) : undefined }
				placeholder={ __( 'Search starter projects' ) }
				autoComplete="off"
			/>
		</div>
	);
}
