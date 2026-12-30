import {
	siteResetContentSummaryQuery,
	siteResetMutation,
	siteResetStatusQuery,
} from '@automattic/api-queries';
import { useQuery, useMutation } from '@tanstack/react-query';
import { Button, Modal } from '@wordpress/components';
import { useDispatch } from '@wordpress/data';
import { DataForm } from '@wordpress/dataviews';
import { createInterpolateElement } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { store as noticesStore } from '@wordpress/notices';
import { Link, Progress, Stack } from '@wordpress/ui';
import { useEffect, useState, useId } from 'react';
import { withSnackbar } from '../../../../app/snackbars/with-snackbar';
import { ButtonStack } from '../../../../components/button-stack';
import Notice from '../../../../components/notice';
import { Text } from '../../../../components/text';
import { wpcomLink } from '../../../../utils/link';
import ContentInfo from './content-info';
import type { Site, SiteResetContentSummary, SiteResetStatus } from '@automattic/api-core';
import type { Field } from '@wordpress/dataviews';

import './style.scss';

type SiteResetFormData = {
	domain: string;
};

function ErrorContent( { message, onClose }: { message: string; onClose: () => void } ) {
	return (
		<Stack direction="column" gap="xl">
			<Text>{ message }</Text>
			<ButtonStack justify="flex-end">
				<Button __next40pxDefaultSize variant="primary" onClick={ onClose }>
					{ __( 'OK' ) }
				</Button>
			</ButtonStack>
		</Stack>
	);
}

function InProgressContent( { progress }: { progress: number | undefined } ) {
	const progressValue = progress ? progress * 100 : 10;
	const messageId = useId();
	return (
		<Stack direction="column" gap="lg">
			<Progress.Root
				className="reset-site-modal-progress-bar"
				aria-labelledby={ messageId }
				value={ progressValue }
			>
				<Progress.Track>
					<Progress.Indicator />
				</Progress.Track>
			</Progress.Root>
			<Text id={ messageId }>
				{ __( 'We’re resetting your site. We’ll email you once it’s ready.' ) }
			</Text>
		</Stack>
	);
}

function SiteResetContent( {
	siteContent,
	siteDomain,
	isBusy,
	onSubmit,
	onClose,
}: {
	siteContent: SiteResetContentSummary;
	siteDomain: string;
	isBusy: boolean;
	onSubmit: () => void;
	onClose: () => void;
} ) {
	const [ formData, setFormData ] = useState< SiteResetFormData >( {
		domain: '',
	} );

	const fields: Field< SiteResetFormData >[] = [
		{
			id: 'domain',
			label: __( 'Type the site domain to confirm' ),
			type: 'text' as const,
			description: sprintf(
				/* translators: %s: site domain */
				__( 'The site domain is: %s' ),
				siteDomain
			),
		},
	];

	const handleSubmit = ( e: React.FormEvent ) => {
		e.preventDefault();
		onSubmit();
	};

	return (
		<Stack direction="column" gap="xl">
			<Notice variant="warning">
				<Text>
					{ createInterpolateElement(
						__(
							'Before resetting your site, consider <link>exporting your content as a backup</link>.'
						),
						{
							link: <Link openInNewTab href={ wpcomLink( `/export/${ siteDomain }` ) } />,
						}
					) }
				</Text>
			</Notice>
			<Text render={ <p /> }>
				{ createInterpolateElement(
					/* translators: <siteDomain />: site domain */
					__(
						'Resetting <siteDomain /> will remove all of its content but keep the site and its URL up and running. You’ll also lose any modifications you’ve made to your current theme. This cannot be undone.'
					),
					{
						siteDomain: <strong>{ siteDomain }</strong>,
					}
				) }
			</Text>
			<ContentInfo siteContent={ siteContent } siteDomain={ siteDomain } />

			<form onSubmit={ handleSubmit }>
				<Stack direction="column" gap="lg">
					<DataForm< SiteResetFormData >
						data={ formData }
						fields={ fields }
						form={ {
							layout: { type: 'regular' as const },
							fields: fields.map( ( field ) => field.id ),
						} }
						onChange={ ( edits: { domain?: string } ) => {
							setFormData( ( data ) => ( {
								...data,
								...edits,
								domain: edits.domain?.trim() ?? data.domain,
							} ) );
						} }
					/>
					<Stack gap="lg" align="center" justify="flex-end">
						<Button __next40pxDefaultSize variant="tertiary" onClick={ onClose }>
							{ __( 'Cancel' ) }
						</Button>
						<Button
							__next40pxDefaultSize
							variant="primary"
							type="submit"
							isBusy={ isBusy }
							disabled={ formData.domain !== siteDomain }
						>
							{ __( 'Reset site' ) }
						</Button>
					</Stack>
				</Stack>
			</form>
		</Stack>
	);
}

export default function SiteResetModal( { site, onClose }: { site: Site; onClose: () => void } ) {
	const { createSuccessNotice } = useDispatch( noticesStore );
	const [ error, setError ] = useState< string | null >( null );

	const { data: siteContentSummary } = useQuery( siteResetContentSummaryQuery( site.ID ) );

	const statusQuery = {
		...siteResetStatusQuery( site.ID ),
		...( site.is_wpcom_atomic && {
			refetchInterval: ( query: { state: { data?: SiteResetStatus } } ) => {
				const { data } = query.state;

				if ( data?.status === 'ready' || data?.status === 'completed' ) {
					return false;
				}
				return 5000;
			},
			gcTime: 0,
			meta: {
				persist: false,
			},
		} ),
	};

	const { data: resetStatus, refetch: refetchResetStatus } = useQuery( statusQuery );

	const successMessage = sprintf(
		/* translators: %s: site domain */
		__( '%s has been reset.' ),
		site.slug
	);
	const { mutate, isPending: isMutationPending } = useMutation(
		withSnackbar( siteResetMutation( site.ID ), {
			// Atomic sites finish resetting after the request, once the polled status completes.
			success: site.is_wpcom_atomic ? undefined : successMessage,
		} )
	);

	useEffect( () => {
		if ( resetStatus?.status === 'completed' ) {
			createSuccessNotice( successMessage, { type: 'snackbar' } );
			onClose();
		}
	}, [ resetStatus?.status, createSuccessNotice, successMessage, onClose ] );

	if ( ! siteContentSummary || ! resetStatus ) {
		return null;
	}

	const handleReset = () => {
		if ( isMutationPending ) {
			return;
		}

		mutate( undefined, {
			onSuccess: () => {
				if ( site.is_wpcom_atomic ) {
					refetchResetStatus();
				} else {
					onClose();
				}
			},
			onError: ( error: Error ) => {
				setError(
					error.message || __( 'The site could not be reset due to an error. Please try again.' )
				);
			},
		} );
	};

	let modalConfig;

	if ( error ) {
		modalConfig = {
			title: __( 'Error resetting site' ),
			size: 'small' as const,
			content: <ErrorContent message={ error } onClose={ onClose } />,
		};
	} else if ( resetStatus?.status === 'in-progress' ) {
		modalConfig = {
			title: __( 'Resetting site' ),
			size: 'small' as const,
			content: <InProgressContent progress={ resetStatus?.progress } />,
		};
	} else {
		modalConfig = {
			title: __( 'Reset site' ),
			size: 'medium' as const,
			content: (
				<SiteResetContent
					siteContent={ siteContentSummary }
					siteDomain={ site.slug }
					isBusy={ isMutationPending }
					onSubmit={ handleReset }
					onClose={ onClose }
				/>
			),
		};
	}

	return (
		<Modal
			title={ modalConfig.title }
			onRequestClose={ onClose }
			size={ modalConfig.size }
			isDismissible={ ! error && ! isMutationPending }
			shouldCloseOnClickOutside={ ! isMutationPending }
		>
			{ modalConfig.content }
		</Modal>
	);
}
