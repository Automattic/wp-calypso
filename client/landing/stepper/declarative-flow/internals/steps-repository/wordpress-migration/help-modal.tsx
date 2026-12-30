import {
	siteWordPressMigrationHandoffMutation,
	siteWordPressMigrationStatusQuery,
} from '@automattic/api-queries';
import { HelpCenter } from '@automattic/data-stores';
import { Step } from '@automattic/onboarding';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button, Modal } from '@wordpress/components';
import { useDispatch } from '@wordpress/data';
import { useI18n } from '@wordpress/react-i18n';
import { Notice } from '@wordpress/ui';
import { useState, type ReactNode } from 'react';

export const HELP_CENTER_STORE = HelpCenter.register();

export type HandOff = ReturnType< typeof useHandOff >;

/**
 * Handing the migration to our team, then straight on to sharing access on the migration page, as handing off there
 * does.
 */
export function useHandOff( { siteId, onHandedOff }: { siteId: number; onHandedOff: () => void } ) {
	const queryClient = useQueryClient();
	const handOff = useMutation( {
		...siteWordPressMigrationHandoffMutation( siteId ),
		// Refused, it may already be running or with our team, which the step reads again to show.
		onError: () =>
			queryClient.invalidateQueries( {
				queryKey: siteWordPressMigrationStatusQuery( siteId ).queryKey,
			} ),
	} );
	return {
		start: () => handOff.mutate( undefined, { onSuccess: onHandedOff } ),
		// It stays busy from success until the page leaves.
		isPending: handOff.isPending || handOff.isSuccess,
		hasFailed: handOff.isError,
	};
}

/**
 * The ways out of being stuck: a key instead of the plugin's connect button, the guide, our team, or support.
 */
export function HelpModal( {
	title,
	onClose,
	onUseKey,
	onReadGuide,
	onContactSupport,
	handOff,
}: {
	title: string;
	onClose: () => void;
	// Left out once the key is already showing.
	onUseKey?: () => void;
	onReadGuide?: () => void;
	onContactSupport?: () => void;
	handOff: HandOff;
} ) {
	const { __ } = useI18n();

	return (
		<Modal
			className="wordpress-migration-help"
			title={ title }
			size="medium"
			onRequestClose={ onClose }
		>
			{ handOff.hasFailed && (
				<Notice.Root intent="error" role="alert" className="wordpress-migration-help__notice">
					<Notice.Description>
						{ __( 'We couldn’t send your migration to our team. Please try again.' ) }
					</Notice.Description>
				</Notice.Root>
			) }
			<ul className="wordpress-migration-help__options">
				{ onUseKey && (
					<HelpOption
						title={ __( 'Can’t connect?' ) }
						description={ __( 'Manually copy a migration key to your site instead.' ) }
					>
						<Button __next40pxDefaultSize size="compact" variant="secondary" onClick={ onUseKey }>
							{ __( 'Use a key' ) }
						</Button>
					</HelpOption>
				) }
				{ onReadGuide && (
					<HelpOption
						title={ __( 'Need the steps in more detail?' ) }
						description={ __( 'See how to install the plugin and connect it.' ) }
					>
						<Button
							__next40pxDefaultSize
							size="compact"
							variant="secondary"
							onClick={ onReadGuide }
						>
							{ __( 'Read the guide ↗' ) }
						</Button>
					</HelpOption>
				) }
				<HelpOption
					title={ __( 'Rather not do this yourself?' ) }
					description={ __( 'Our migration specialists can move your site for you.' ) }
				>
					<Button
						__next40pxDefaultSize
						size="compact"
						variant="secondary"
						isBusy={ handOff.isPending }
						disabled={ handOff.isPending }
						onClick={ handOff.start }
					>
						{ __( 'Ask our team' ) }
					</Button>
				</HelpOption>
				{ onContactSupport && (
					<HelpOption
						title={ __( 'Have a question?' ) }
						description={ __( 'Get in touch with our support team.' ) }
					>
						<Button
							__next40pxDefaultSize
							size="compact"
							variant="secondary"
							onClick={ onContactSupport }
						>
							{ __( 'Contact support' ) }
						</Button>
					</HelpOption>
				) }
			</ul>
		</Modal>
	);
}

function HelpOption( {
	title,
	description,
	children,
}: {
	title: string;
	description: string;
	children: ReactNode;
} ) {
	return (
		<li className="wordpress-migration-help__option">
			<div>
				<p className="wordpress-migration-help__title">{ title }</p>
				<p className="wordpress-migration-help__description">{ description }</p>
			</div>
			{ children }
		</li>
	);
}

/**
 * "Contact us": our team can take the migration over, or support can help with whatever's in the way.
 */
export function ContactUs( { handOff, disabled }: { handOff: HandOff; disabled?: boolean } ) {
	const { __ } = useI18n();
	const { setShowHelpCenter } = useDispatch( HELP_CENTER_STORE );
	const [ isOpen, setIsOpen ] = useState( false );
	return (
		<>
			<Step.LinkButton disabled={ disabled } onClick={ () => setIsOpen( true ) }>
				{ __( 'Contact us' ) }
			</Step.LinkButton>
			{ isOpen && (
				<HelpModal
					title={ __( 'How can we help?' ) }
					onClose={ () => setIsOpen( false ) }
					onContactSupport={ () => {
						setIsOpen( false );
						setShowHelpCenter( true );
					} }
					handOff={ handOff }
				/>
			) }
		</>
	);
}
