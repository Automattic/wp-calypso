import { Global, css } from '@emotion/react';
import styled from '@emotion/styled';
import { Button } from '@wordpress/components';
import { useTranslate } from 'i18n-calypso';
import { useEffect, useRef, useState } from 'react';
import ActionPanel from 'calypso/components/action-panel';
import DocumentHead from 'calypso/components/data/document-head';
import { LoadingBar } from 'calypso/components/loading-bar';
import Main from 'calypso/components/main';
import Notice from 'calypso/components/notice';
import { navigate } from 'calypso/lib/navigate';
import wpcom from 'calypso/lib/wp';
import MasterbarStyled from 'calypso/my-sites/checkout/checkout-thank-you/redesign-v2/masterbar-styled';
import normalizeInvite from 'calypso/my-sites/invites/invite-accept/utils/normalize-invite';
import { useSelector } from 'calypso/state';
import { getCurrentUserId } from 'calypso/state/current-user/selectors';
import { acceptInvite } from 'calypso/state/invites/actions';
import { requestSite } from 'calypso/state/sites/actions';
import { getSite } from 'calypso/state/sites/selectors';
import { setSelectedSiteId } from 'calypso/state/ui/actions';
import { getSelectedSiteId } from 'calypso/state/ui/selectors';
import type { SiteDetails } from '@automattic/data-stores';
import type { CalypsoDispatch } from 'calypso/state/types';

const ActionPanelStyled = styled( ActionPanel )( {
	fontSize: '14px',
	margin: '20% 30px 0 30px',
	fontWeight: 400,
	'.action-panel__body': {
		color: 'var(--studio-gray-70)',
	},
} );

type TransferProps = {
	siteId: string;
	inviteKey: string;
	redirectTo?: string;
	dispatch: CalypsoDispatch;
};

type InvitationResult =
	| { status: 'accepted'; ownerId?: number }
	| { status: 'lookup-failed' | 'unavailable' | 'rejected' };

const pendingAcceptances = new Map< string, Promise< InvitationResult > >();

function isTemporaryFailure( error: unknown ) {
	const status = ( error as { status?: number } | null )?.status;
	return ! status || status === 408 || status === 429 || status >= 500;
}

function startAcceptance( siteId: string, inviteKey: string, dispatch: CalypsoDispatch ) {
	const key = `${ siteId }/${ inviteKey }`;
	const pending = pendingAcceptances.get( key );
	if ( pending ) {
		return pending;
	}

	const acceptance = ( async (): Promise< InvitationResult > => {
		let invite: ReturnType< typeof normalizeInvite >;
		try {
			const pendingInvite = await wpcom.req.get(
				`/sites/${ encodeURIComponent( siteId ) }/invites/${ encodeURIComponent( inviteKey ) }`
			);
			invite = normalizeInvite( pendingInvite );
		} catch ( error ) {
			return { status: isTemporaryFailure( error ) ? 'lookup-failed' : 'unavailable' };
		}

		try {
			const accepted: { site?: Pick< SiteDetails, 'ID' | 'site_owner' > } = await dispatch(
				acceptInvite( { ...invite, inviteKey }, null, {
					showNotices: false,
					waitForUserRefresh: false,
				} )
			);
			const site = accepted?.site;
			return {
				status: 'accepted',
				ownerId: site?.ID === Number( siteId ) ? site.site_owner : undefined,
			};
		} catch ( error ) {
			return { status: isTemporaryFailure( error ) ? 'rejected' : 'unavailable' };
		}
	} )().finally( () => pendingAcceptances.delete( key ) );
	pendingAcceptances.set( key, acceptance );
	return acceptance;
}

function TransferStatus( { siteId, inviteKey, redirectTo, dispatch }: TransferProps ) {
	const translate = useTranslate();
	const selectedSiteId = useSelector( getSelectedSiteId );
	const site = useSelector( ( state ) => getSite( state, siteId ) );
	const userId = useSelector( getCurrentUserId );
	const acceptance = useRef< Promise< InvitationResult > | null >( null );
	const [ invitation, setInvitation ] = useState< { status: 'accepting' } | InvitationResult >( {
		status: 'accepting',
	} );
	const invitationStatus = invitation.status;
	const [ ownership, setOwnership ] = useState< 'checking' | 'unconfirmed' | 'confirmed' >(
		'checking'
	);
	const [ hasManagementAccess, setHasManagementAccess ] = useState( false );
	const ownershipConfirmed =
		ownership === 'confirmed' ||
		( invitation.status === 'accepted' && !! userId && invitation.ownerId === userId );

	// This route does not use siteSelection middleware to update the masterbar.
	useEffect( () => {
		if ( site && selectedSiteId !== site.ID ) {
			dispatch( setSelectedSiteId( site.ID ) );
		}
	}, [ selectedSiteId, site, dispatch ] );

	useEffect( () => {
		if ( invitationStatus !== 'accepting' ) {
			return;
		}

		let active = true;
		acceptance.current ??= startAcceptance( siteId, inviteKey, dispatch );
		acceptance.current.then( ( result ) => active && setInvitation( result ) );
		return () => {
			active = false;
		};
	}, [ dispatch, siteId, inviteKey, invitationStatus ] );

	useEffect( () => {
		if (
			invitation.status === 'accepting' ||
			invitation.status === 'lookup-failed' ||
			ownership !== 'checking' ||
			ownershipConfirmed
		) {
			return;
		}

		let active = true;
		let retry: ReturnType< typeof setTimeout >;
		const stopChecking = () => {
			active = false;
			clearTimeout( retry );
			setOwnership( 'unconfirmed' );
		};
		const deadline = setTimeout( stopChecking, 30_000 );

		async function checkOwnership() {
			const refreshedSite: SiteDetails | undefined = await dispatch( requestSite( siteId ) ).catch(
				() => undefined
			);
			if ( ! active ) {
				return;
			}

			if ( userId && refreshedSite?.site_owner === userId ) {
				setOwnership( 'confirmed' );
				return;
			}

			setHasManagementAccess( refreshedSite?.capabilities?.manage_options === true );
			if ( invitation.status !== 'accepted' ) {
				stopChecking();
				return;
			}

			retry = setTimeout( checkOwnership, 3000 );
		}

		void checkOwnership();
		return () => {
			active = false;
			clearTimeout( deadline );
			clearTimeout( retry );
		};
	}, [ dispatch, invitation, ownership, ownershipConfirmed, siteId, userId ] );

	const siteSlug = site?.slug;
	useEffect( () => {
		if ( ownershipConfirmed ) {
			navigate(
				redirectTo || ( siteSlug ? `/settings/site-transferred/${ siteSlug }` : '/sites' )
			);
		}
	}, [ ownershipConfirmed, redirectTo, siteSlug ] );

	const canRetryLookup = invitationStatus === 'lookup-failed';
	let errorMessage = translate( 'We couldn’t confirm the transfer yet.' );
	if ( canRetryLookup ) {
		errorMessage = translate( 'We couldn’t load the transfer invitation.' );
	} else if ( invitationStatus === 'unavailable' ) {
		errorMessage = translate(
			'We couldn’t open this invitation. Check that you’re signed in with the intended account, or ask the current site owner for a new invitation.'
		);
	}

	function retry() {
		if ( canRetryLookup ) {
			acceptance.current = null;
			setInvitation( { status: 'accepting' } );
		} else {
			setOwnership( 'checking' );
		}
	}

	return (
		<>
			<DocumentHead title={ translate( 'Site Transfer' ) } />
			<Global
				styles={ css`
					body.is-section-settings,
					body.is-section-settings .layout__content {
						background: var( --studio-white );
					}
				` }
			/>
			<MasterbarStyled canGoBack={ false } />
			<Main>
				<ActionPanelStyled>
					{ canRetryLookup || ownership === 'unconfirmed' ? (
						<Notice
							status="is-error"
							role="alert"
							showDismiss={ false }
							text={
								<>
									{ errorMessage }{ ' ' }
									{ hasManagementAccess && (
										<>{ translate( 'You can still manage this site.' ) } </>
									) }
									{ translate( '{{link}}Contact support{{/link}} if you need help.', {
										components: { link: <a href="/help" /> },
									} ) }
									<br />
									<Button __next40pxDefaultSize variant="link" onClick={ retry }>
										{ canRetryLookup
											? translate( 'Try again' )
											: translate( 'Check ownership again' ) }
									</Button>
								</>
							}
						/>
					) : (
						<>
							<p role="status">{ translate( 'Transferring site ownership…' ) }</p>
							<LoadingBar progress={ 0.15 } />
						</>
					) }
				</ActionPanelStyled>
			</Main>
		</>
	);
}

export function AcceptSiteTransfer( props: TransferProps ) {
	return <TransferStatus key={ `${ props.siteId }/${ props.inviteKey }` } { ...props } />;
}
