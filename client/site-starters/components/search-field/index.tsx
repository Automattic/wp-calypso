import { Button, VisuallyHidden } from '@wordpress/components';
import { useId, useRef } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { Icon, closeSmall, search } from '@wordpress/icons';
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
	const inputRef = useRef< HTMLInputElement >( null );
	const hasClearButton = !! onChange && !! value;

	return (
		<div
			className={ clsx( 'site-starters-search-field', className, {
				'has-clear-button': hasClearButton,
			} ) }
		>
			<VisuallyHidden as="label" htmlFor={ id }>
				{ __( 'Search starter projects' ) }
			</VisuallyHidden>
			<Icon icon={ search } size={ 20 } />
			<input
				ref={ inputRef }
				id={ id }
				name={ name }
				type="search"
				value={ value }
				defaultValue={ defaultValue }
				onChange={ onChange ? ( event ) => onChange( event.target.value ) : undefined }
				placeholder={ __( 'Search starter projects' ) }
				autoComplete="off"
			/>
			{ hasClearButton && (
				<Button
					__next40pxDefaultSize
					className="site-starters-search-field__clear"
					size="small"
					icon={ closeSmall }
					label={ __( 'Clear search' ) }
					onClick={ () => {
						onChange( '' );
						inputRef.current?.focus();
					} }
				/>
			) }
		</div>
	);
}
