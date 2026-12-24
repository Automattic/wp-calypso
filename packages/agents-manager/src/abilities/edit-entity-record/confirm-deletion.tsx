import { Button, Modal } from '@wordpress/components';
import { createRoot } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import './style.scss';

interface DialogProps {
	titles: string[];
	onAnswer: ( isConfirmed: boolean ) => void;
}

// Not `ConfirmDialog`: Enter confirms there, and the user may be typing in the chat when this opens.
function DeletionDialog( { titles, onAnswer }: DialogProps ) {
	return (
		<Modal
			title={ __( 'Move to trash?', __i18n_text_domain__ ) }
			size="small"
			overlayClassName="agents-manager-confirm-deletion"
			onRequestClose={ () => onAnswer( false ) }
		>
			<p>{ __( 'The agent wants to move the following to the trash:', __i18n_text_domain__ ) }</p>
			<ul className="agents-manager-confirm-deletion__titles">
				{ titles.map( ( title, index ) => (
					<li key={ index }>{ title || __( '(no title)', __i18n_text_domain__ ) }</li>
				) ) }
			</ul>
			<div className="agents-manager-confirm-deletion__actions">
				<Button variant="tertiary" onClick={ () => onAnswer( false ) } __next40pxDefaultSize>
					{ __( 'Cancel', __i18n_text_domain__ ) }
				</Button>
				<Button
					variant="primary"
					isDestructive
					onClick={ () => onAnswer( true ) }
					__next40pxDefaultSize
				>
					{ __( 'Move to trash', __i18n_text_domain__ ) }
				</Button>
			</div>
		</Modal>
	);
}

/** Asks the user, outside the chat, whether the records may go to the trash. */
export function confirmDeletion( titles: string[] ): Promise< boolean > {
	return new Promise( ( resolve ) => {
		const container = document.body.appendChild( document.createElement( 'div' ) );
		const root = createRoot( container );

		const handleAnswer = ( isConfirmed: boolean ) => {
			root.unmount();
			container.remove();
			resolve( isConfirmed );
		};

		root.render( <DeletionDialog titles={ titles } onAnswer={ handleAnswer } /> );
	} );
}
