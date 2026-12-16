import { Text } from '../../../../components/text';

/**
 * A server or required-field error shown under the field it belongs to.
 */
export default function FieldError( { id, message }: { id?: string; message?: string } ) {
	if ( ! message ) {
		return null;
	}
	return (
		<Text variant="body-sm" render={ <p /> } id={ id } intent="error">
			{ message }
		</Text>
	);
}
