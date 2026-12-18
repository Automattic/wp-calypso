import { STATIC_SITE_IMPORT_TERMINAL_STATES } from '@automattic/api-core';
import {
	activeAgencyQuery,
	createStaticSiteImportSessionMutation,
	isPermanentStaticSiteImportError,
	pollStaticSiteImportSessionUntil,
	staticSiteImportSessionQuery,
} from '@automattic/api-queries';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Button, Modal, Spinner, TextControl } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { useState } from 'react';
import { useAnalytics } from '../../../../app/analytics';
import { ButtonStack } from '../../../../components/button-stack';
import Notice from '../../../../components/notice';
import { Text } from '../../../../components/text';
import { SiteConfigurationForm } from '../../../licenses/components/site-configuration-modal';
import './style.scss';

/**
 * Follows one import after its dev site is created, until the server has
 * delivered it or given up.
 *
 * All three states stay mounted and only `hidden` flips: swapping the moving
 * text for a notice once the session settles can crash a translated page
 * (react/react#11538).
 */
function ImportProgress( {
	sessionId,
	onStartAgain,
	onClose,
}: {
	sessionId: string;
	onStartAgain: () => void;
	onClose: () => void;
} ) {
	const { data: session, error } = useQuery( {
		...staticSiteImportSessionQuery( sessionId ),
		refetchInterval: pollStaticSiteImportSessionUntil( STATIC_SITE_IMPORT_TERMINAL_STATES ),
	} );
	const isFailed = isPermanentStaticSiteImportError( error ) || session?.state === 'failed';
	const isFinished = ! isFailed && session?.state === 'finished';
	const isMoving = ! isFailed && ! isFinished;

	return (
		<Stack direction="column" gap="lg">
			<Stack
				direction="column"
				gap="lg"
				className="a4a-import-from-platform__state"
				hidden={ ! isMoving }
			>
				<Text>
					<Spinner />
					{ __( 'Moving your site…' ) }
				</Text>
				<Text tone="muted">
					{ __(
						'Moving a site can take up to an hour. You don’t need to wait here. We’ll email you when it’s ready.'
					) }
				</Text>
				<ButtonStack justify="flex-end">
					<Button __next40pxDefaultSize variant="secondary" onClick={ onClose }>
						{ __( 'Go to Sites' ) }
					</Button>
				</ButtonStack>
			</Stack>
			<Stack
				direction="column"
				gap="lg"
				className="a4a-import-from-platform__state"
				hidden={ ! isFinished }
			>
				<Notice variant="success" title={ __( 'Your site is ready to review' ) }>
					{ __(
						'The import is on your development site. Review it, then launch it when the client is ready.'
					) }
				</Notice>
				<ButtonStack justify="flex-end">
					<Button __next40pxDefaultSize variant="secondary" onClick={ onClose }>
						{ __( 'Go to Sites' ) }
					</Button>
					<Button
						__next40pxDefaultSize
						variant="primary"
						href={ session?.site_url || undefined }
						hidden={ ! session?.site_url }
						target="_blank"
						rel="noreferrer"
					>
						{ __( 'Review the site' ) }
					</Button>
				</ButtonStack>
			</Stack>
			<Stack
				direction="column"
				gap="lg"
				className="a4a-import-from-platform__state"
				hidden={ ! isFailed }
			>
				<Notice variant="error" title={ __( 'We couldn’t move this site' ) }>
					{ __(
						'Your development site was created, but the import did not finish. Start again with the address to try once more.'
					) }
				</Notice>
				<ButtonStack justify="flex-end">
					<Button __next40pxDefaultSize variant="primary" onClick={ onStartAgain }>
						{ __( 'Start again' ) }
					</Button>
				</ButtonStack>
			</Stack>
		</Stack>
	);
}

/**
 * Moves a site from another platform onto a new dev site: the import starts
 * here, and the server delivers it onto the dev site once the site exists and
 * the build lands.
 */
export default function ImportFromPlatformModal( { onClose }: { onClose: () => void } ) {
	const { recordTracksEvent } = useAnalytics();
	const { data: agency } = useQuery( activeAgencyQuery() );
	const [ sourceUrl, setSourceUrl ] = useState( '' );
	const [ sessionId, setSessionId ] = useState< string >();
	const [ isCreating, setIsCreating ] = useState( false );
	const [ isSiteCreated, setIsSiteCreated ] = useState( false );
	const createSession = useMutation( createStaticSiteImportSessionMutation() );

	const startAgain = () => {
		setSessionId( undefined );
		setIsSiteCreated( false );
		createSession.reset();
	};

	const onSubmit = ( event: React.FormEvent ) => {
		event.preventDefault();
		recordTracksEvent( 'calypso_a4a_sites_import_from_platform_submit' );
		const address = sourceUrl.trim();
		const withScheme = /^https?:\/\//i.test( address ) ? address : `https://${ address }`;
		createSession.mutate( withScheme, {
			onSuccess: ( session ) => setSessionId( session.session_id ),
		} );
	};

	let body;
	if ( sessionId && isSiteCreated ) {
		body = (
			<ImportProgress sessionId={ sessionId } onStartAgain={ startAgain } onClose={ onClose } />
		);
	} else if ( sessionId && agency?.id ) {
		body = (
			<SiteConfigurationForm
				agencyId={ agency.id }
				isDevSite
				importSessionId={ sessionId }
				closeModal={ onClose }
				onCreatingChange={ setIsCreating }
				onCreated={ () => {
					// The form unmounts here, before it can report that creation ended.
					setIsCreating( false );
					setIsSiteCreated( true );
				} }
			/>
		);
	} else {
		body = (
			<form onSubmit={ onSubmit }>
				<Stack direction="column" gap="lg">
					<Text>
						{ __(
							'Enter the address of a Wix, Squarespace, or other non-WordPress site. We build it on a free development site you can review before you pay.'
						) }
					</Text>
					{ createSession.error && (
						<Notice variant="error">
							{ createSession.error.message || __( 'Something went wrong. Please try again.' ) }
						</Notice>
					) }
					<TextControl
						__next40pxDefaultSize
						__nextHasNoMarginBottom
						label={ __( 'Current site address' ) }
						type="text"
						required
						placeholder="https://example.com"
						value={ sourceUrl }
						disabled={ createSession.isPending }
						onChange={ setSourceUrl }
					/>
					<ButtonStack justify="flex-end">
						<Button __next40pxDefaultSize variant="tertiary" onClick={ onClose }>
							{ __( 'Cancel' ) }
						</Button>
						<Button
							__next40pxDefaultSize
							variant="primary"
							type="submit"
							isBusy={ createSession.isPending }
							disabled={ createSession.isPending }
						>
							{ __( 'Continue' ) }
						</Button>
					</ButtonStack>
				</Stack>
			</form>
		);
	}

	return (
		<Modal
			title={ __( 'Move a site from another platform' ) }
			size="medium"
			onRequestClose={ onClose }
			// Closing mid-creation unmounts the observer, so the site lands
			// server-side and nothing tracks it or says how it went.
			isDismissible={ ! isCreating }
			shouldCloseOnEsc={ ! isCreating }
			shouldCloseOnClickOutside={ ! isCreating }
		>
			{ body }
		</Modal>
	);
}
