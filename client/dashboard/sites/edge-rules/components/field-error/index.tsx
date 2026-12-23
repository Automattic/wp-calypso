import { Text } from '../../../../components/text';

/**
 * A server or required-field error shown under the field it belongs to.
 */
export default function FieldError( {
	id,
	message,
	as = 'p',
}: {
	id?: string;
	message?: string;
	/**
	 * `span` where the parent is already a paragraph.
	 */
	as?: 'p' | 'span';
} ) {
	if ( ! message ) {
		return null;
	}
	return (
		<Text id={ id } as={ as } intent="error" size={ 12 }>
			{ message }
		</Text>
	);
}
