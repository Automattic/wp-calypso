import clsx from 'clsx';
import FormTextInput from 'calypso/components/forms/form-text-input';

export default function FormTelInput( { className, isError = false, isValid = false, ...props } ) {
	const classes = clsx( 'form-tel-input', className, {
		'is-error': isError,
		'is-valid': isValid,
	} );

	return <FormTextInput pattern="[0-9\-() +]*" { ...props } type="tel" className={ classes } />;
}
