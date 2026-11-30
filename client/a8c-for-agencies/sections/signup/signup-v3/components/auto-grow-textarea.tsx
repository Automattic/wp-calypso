/**
 * A textarea that starts one line tall and grows with what is typed. A plain
 * textarea with Calypso's `form-textarea` styles: `FormTextarea` can't take a
 * typed ref.
 */
import clsx from 'clsx';
import { useEffect, useLayoutEffect, useRef } from 'react';
import 'calypso/components/forms/form-textarea/style.scss';

type Props = {
	value: string;
	onChange: ( value: string ) => void;
	className?: string;
	placeholder?: string;
	// Focus it when it appears (it shows when Other is ticked).
	focusOnMount?: boolean;
	'aria-label'?: string;
};

export default function AutoGrowTextarea( {
	value,
	onChange,
	className,
	focusOnMount,
	...rest
}: Props ) {
	const ref = useRef< HTMLTextAreaElement >( null );

	useEffect( () => {
		if ( focusOnMount ) {
			ref.current?.focus();
		}
	}, [] ); // eslint-disable-line react-hooks/exhaustive-deps

	useLayoutEffect( () => {
		const node = ref.current;
		if ( ! node ) {
			return;
		}
		node.style.height = 'auto';
		const border = node.offsetHeight - node.clientHeight;
		node.style.height = `${ node.scrollHeight + border }px`;
	}, [ value ] );

	return (
		<textarea
			{ ...rest }
			ref={ ref }
			rows={ 1 }
			className={ clsx( 'form-textarea', 'a4a-signup-v3-autogrow', className ) }
			value={ value }
			onChange={ ( event: React.ChangeEvent< HTMLTextAreaElement > ) =>
				onChange( event.target.value )
			}
		/>
	);
}
