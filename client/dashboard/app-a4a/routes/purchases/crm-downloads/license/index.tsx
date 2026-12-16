import {
	jetpackCrmExtensionDownloadMutation,
	jetpackCrmExtensionsQuery,
} from '@automattic/api-queries';
import config from '@automattic/calypso-config';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Button } from '@wordpress/components';
import { useDispatch } from '@wordpress/data';
import { __, sprintf } from '@wordpress/i18n';
import { store as noticesStore } from '@wordpress/notices';
import { Link, Stack } from '@wordpress/ui';
import { useState } from 'react';
import {
	getConnectionErrorMessage,
	getDownloadErrorMessage,
	getExtensionsErrorMessage,
} from '../../../../../agency/marketplace/purchases/crm-downloads/errors';
import { getExtensionDescription } from '../../../../../agency/marketplace/purchases/crm-downloads/extension-descriptions';
import { isJetpackCrmLicenseKey } from '../../../../../agency/marketplace/purchases/license-status';
import Breadcrumbs from '../../../../../app/breadcrumbs';
import { ActionList } from '../../../../../components/action-list';
import { Card, CardBody } from '../../../../../components/card';
import ClipboardInputControl from '../../../../../components/clipboard-input-control';
import EmptyState from '../../../../../components/empty-state';
import { PageHeader } from '../../../../../components/page-header';
import PageLayout from '../../../../../components/page-layout';
import { Text } from '../../../../../components/text';
import { TextSkeleton } from '../../../../../components/text-skeleton';
import { marketplacePurchasesCrmDownloadsRoute } from './route';
import type { JetpackCrmExtension } from '@automattic/api-core';

const JETPACK_CRM_APP_URL =
	config( 'env' ) === 'development'
		? 'https://devapp.jetpackcrm.com'
		: 'https://app.jetpackcrm.com';

function LicenseKeyCard( { licenseKey }: { licenseKey: string } ) {
	const { createSuccessNotice } = useDispatch( noticesStore );

	return (
		<Card>
			<CardBody>
				<ClipboardInputControl
					label={ __( 'License key' ) }
					value={ licenseKey }
					readOnly
					help={
						<Link
							openInNewTab
							href="https://kb.jetpackcrm.com/knowledge-base/how-to-activate-your-license-key/"
						>
							{ __( 'How to activate' ) }
						</Link>
					}
					onCopy={ () =>
						createSuccessNotice( __( 'License key copied to clipboard.' ), { type: 'snackbar' } )
					}
				/>
			</CardBody>
		</Card>
	);
}

function ExtensionsList( { licenseKey }: { licenseKey: string } ) {
	const { createInfoNotice, createErrorNotice } = useDispatch( noticesStore );
	const {
		data: extensions,
		error,
		isLoading,
		refetch,
		isFetching,
	} = useQuery( jetpackCrmExtensionsQuery( JETPACK_CRM_APP_URL ) );
	const { mutateAsync: fetchDownload } = useMutation(
		jetpackCrmExtensionDownloadMutation( JETPACK_CRM_APP_URL, licenseKey )
	);
	// Several downloads can be in flight at once, so pending state is tracked per extension.
	const [ pendingSlugs, setPendingSlugs ] = useState< string[] >( [] );

	const download = ( extension: JetpackCrmExtension ) => {
		setPendingSlugs( ( slugs ) => [ ...slugs, extension.slug ] );
		// `mutate()` callbacks only fire for the latest call, so each download
		// handles its own promise to keep concurrent downloads independent.
		fetchDownload( extension.slug )
			.then( ( { download_url } ) => {
				window.location.assign( download_url );
				createInfoNotice(
					/* translators: %s is the name of a Jetpack CRM extension */
					sprintf( __( 'Downloading %s' ), extension.name ),
					{ type: 'snackbar' }
				);
			} )
			.catch( ( downloadError: Error ) =>
				createErrorNotice( getDownloadErrorMessage( downloadError ), { type: 'snackbar' } )
			)
			.finally( () =>
				setPendingSlugs( ( slugs ) => slugs.filter( ( slug ) => slug !== extension.slug ) )
			);
	};

	if ( isLoading ) {
		return (
			<Card>
				<CardBody>
					<Stack direction="column" gap="lg">
						<TextSkeleton length={ 20 } />
						<TextSkeleton length={ 40 } />
						<TextSkeleton length={ 30 } />
					</Stack>
				</CardBody>
			</Card>
		);
	}

	// A failed background refetch keeps the list already on screen.
	if ( ! extensions?.length ) {
		return (
			<Card>
				<CardBody>
					<Stack direction="column" gap="lg" align="flex-start" justify="center">
						<Text>
							{ error && ! extensions
								? getExtensionsErrorMessage( error )
								: getConnectionErrorMessage() }
						</Text>
						<Button
							variant="secondary"
							size="compact"
							isBusy={ isFetching }
							disabled={ isFetching }
							onClick={ () => refetch() }
						>
							{ __( 'Try again' ) }
						</Button>
					</Stack>
				</CardBody>
			</Card>
		);
	}

	return (
		<ActionList title={ __( 'Extensions' ) }>
			{ extensions.map( ( extension ) => {
				const isPending = pendingSlugs.includes( extension.slug );
				return (
					<ActionList.ActionItem
						key={ extension.slug }
						title={
							<Stack gap="sm" align="center" justify="flex-start">
								<span>{ extension.name }</span>
								<Text variant="muted">v{ extension.version }</Text>
							</Stack>
						}
						description={
							<Stack direction="column" gap="xs">
								{ extension.kbUrl && (
									<Link openInNewTab href={ extension.kbUrl }>
										{ __( 'Documentation' ) }
									</Link>
								) }
								<span>{ getExtensionDescription( extension.slug, extension.description ) }</span>
							</Stack>
						}
						actions={
							<Button
								variant="secondary"
								size="compact"
								isBusy={ isPending }
								disabled={ isPending }
								onClick={ () => download( extension ) }
							>
								{ isPending ? __( 'Downloading…' ) : __( 'Download' ) }
							</Button>
						}
					/>
				);
			} ) }
		</ActionList>
	);
}

export function CrmDownloadsContent( { licenseKey }: { licenseKey: string } ) {
	const isValidKey = isJetpackCrmLicenseKey( licenseKey );

	return (
		<PageLayout
			size="small"
			header={
				<PageHeader prefix={ <Breadcrumbs length={ 2 } /> } title={ __( 'CRM downloads' ) } />
			}
		>
			{ isValidKey ? (
				<>
					<LicenseKeyCard licenseKey={ licenseKey } />
					<ExtensionsList licenseKey={ licenseKey } />
				</>
			) : (
				<EmptyState.Wrapper>
					<EmptyState>
						<EmptyState.Header>
							<EmptyState.Title>{ __( 'Invalid license key' ) }</EmptyState.Title>
							<EmptyState.Description>
								{ __(
									'This page is only available for Jetpack Complete or Jetpack CRM license keys. Please check your license key and try again.'
								) }
							</EmptyState.Description>
						</EmptyState.Header>
					</EmptyState>
				</EmptyState.Wrapper>
			) }
		</PageLayout>
	);
}

export default function CrmDownloads() {
	const { licenseKey } = marketplacePurchasesCrmDownloadsRoute.useParams();
	return <CrmDownloadsContent licenseKey={ licenseKey } />;
}
