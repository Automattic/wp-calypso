import { __experimentalInputControl as InputControl, Button } from '@wordpress/components';
import { useCopyToClipboard } from '@wordpress/compose';
import { useI18n } from '@wordpress/react-i18n';
import { useEffect, useState } from 'react';

/**
 * The migration key, read-only, with a button to copy it.
 */
export function MigrationKey( { value }: { value: string } ) {
	const { __ } = useI18n();
	const [ isCopied, setIsCopied ] = useState( false );
	const copyRef = useCopyToClipboard< HTMLButtonElement >( value, () => setIsCopied( true ) );

	useEffect( () => {
		if ( isCopied ) {
			const timeout = setTimeout( () => setIsCopied( false ), 4000 );
			return () => clearTimeout( timeout );
		}
	}, [ isCopied ] );

	return (
		<div className="wordpress-migration-step__key">
			<InputControl
				__next40pxDefaultSize
				label={ __( 'Migration key' ) }
				hideLabelFromVision
				value={ value }
				readOnly
				onFocus={ ( event ) => event.target.select() }
			/>
			<Button __next40pxDefaultSize variant="secondary" ref={ copyRef } disabled={ ! value }>
				{ isCopied ? __( 'Copied' ) : __( 'Copy' ) }
			</Button>
		</div>
	);
}
